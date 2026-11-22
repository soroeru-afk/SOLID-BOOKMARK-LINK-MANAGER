import { Category } from '../types';

/**
 * Returns categories ordered hierarchically (Parent -> Children recursively).
 * Subfolders will immediately follow their parent category in the array.
 */
export function getHierarchicalCategories(categories: Category[]): Category[] {
  const catMap = new Map<string, Category>();
  const childrenMap = new Map<string, Category[]>();

  for (const cat of categories) {
    catMap.set(cat.id, cat);
  }

  const roots: Category[] = [];

  for (const cat of categories) {
    if (cat.parentId && catMap.has(cat.parentId)) {
      const parentId = cat.parentId;
      if (!childrenMap.has(parentId)) {
        childrenMap.set(parentId, []);
      }
      childrenMap.get(parentId)!.push(cat);
    } else {
      roots.push(cat);
    }
  }

  const result: Category[] = [];

  function traverse(cat: Category) {
    result.push(cat);
    const children = childrenMap.get(cat.id);
    if (children && children.length > 0) {
      for (const child of children) {
        traverse(child);
      }
    }
  }

  for (const root of roots) {
    traverse(root);
  }

  return result;
}

/**
 * Inserts a new category immediately after its parent (or parent's existing children).
 */
export function insertCategoryInHierarchy(categories: Category[], newCat: Category): Category[] {
  if (!newCat.parentId) {
    return [...categories, newCat];
  }

  const hierarchical = getHierarchicalCategories(categories);
  const parentId = newCat.parentId;
  
  // Find last descendant of parentId in hierarchical order
  let targetIndex = -1;
  for (let i = 0; i < hierarchical.length; i++) {
    if (hierarchical[i].id === parentId) {
      targetIndex = i;
    } else if (targetIndex !== -1 && (hierarchical[i].parentId === parentId || isDescendantOf(hierarchical[i], parentId, categories))) {
      targetIndex = i;
    }
  }

  if (targetIndex !== -1) {
    const updated = [...hierarchical];
    updated.splice(targetIndex + 1, 0, newCat);
    return updated;
  }

  return [...categories, newCat];
}

function isDescendantOf(cat: Category, parentId: string, allCategories: Category[]): boolean {
  const catMap = new Map(allCategories.map(c => [c.id, c]));
  let curr = cat;
  while (curr.parentId) {
    if (curr.parentId === parentId) return true;
    const parent = catMap.get(curr.parentId);
    if (!parent) break;
    curr = parent;
  }
  return false;
}

/**
 * Formats category name with visual hierarchy prefix (e.g. "  └ 001") for select dropdowns.
 */
export function getCategoryIndentedLabel(cat: Category, allCategories: Category[]): string {
  const catMap = new Map(allCategories.map(c => [c.id, c]));
  let depth = 0;
  let curr = cat;
  while (curr.parentId && catMap.has(curr.parentId)) {
    depth++;
    curr = catMap.get(curr.parentId)!;
  }
  if (depth === 0) return cat.name;
  const indent = '  '.repeat(depth - 1);
  return `${indent}└ ${cat.name}`;
}

/**
 * Identifies the root Stock List category node.
 */
export function isStockRootCategory(cat: { id: string; name: string }): boolean {
  return (
    cat.id === 'stock_root' ||
    cat.name.includes('ストックリスト') ||
    cat.name.toLowerCase().includes('stock list')
  );
}

/**
 * Partitions categories into Stock List (root + descendants) and general Bookmarks hierarchy.
 * When multiple Stock List root nodes exist (e.g., default empty stock_root + imported/populated ストックリスト),
 * selects the populated one as stockRoot and collects descendants from all stock root nodes so none leak into Bookmarks.
 */
export function partitionCategories(categories: Category[]): {
  stockRoot: Category | null;
  stockCategories: Category[];
  stockSubCategories: Category[];
  stockCategoryIds: Set<string>;
  bookmarkCategories: Category[];
} {
  const hierarchical = getHierarchicalCategories(categories);
  const stockRootCandidates = hierarchical.filter(c => !c.parentId && isStockRootCategory(c));
  const fallbackCandidates = stockRootCandidates.length > 0
    ? stockRootCandidates
    : hierarchical.filter(c => isStockRootCategory(c));

  // 各候補が子カテゴリーを持っているか確認し、子カテゴリーがある実体ノード（最後に出現したもの含む）を優先
  const hasChildren = (id: string) => categories.some(c => c.parentId === id);
  let stockRoot: Category | null = null;
  for (const candidate of fallbackCandidates) {
    if (!stockRoot) {
      stockRoot = candidate;
    } else if (hasChildren(candidate.id) || !hasChildren(stockRoot.id)) {
      // 子カテゴリーを持つ実体、または双方子なしなら後発ノードを優先（Sidebarの表示と完全一致）
      stockRoot = candidate;
    }
  }

  const stockCategoryIds = new Set<string>();
  for (const rootCandidate of fallbackCandidates) {
    stockCategoryIds.add(rootCandidate.id);
  }
  if (stockCategoryIds.size > 0) {
    // すべてのストックリスト候補の子孫を再帰的に収集
    let added = true;
    while (added) {
      added = false;
      for (const c of categories) {
        if (c.parentId && stockCategoryIds.has(c.parentId) && !stockCategoryIds.has(c.id)) {
          stockCategoryIds.add(c.id);
          added = true;
        }
      }
    }
  }

  // 空の重複ダミー候補（stockRoot以外の別stock rootで子要素を持たないもの）はプルダウン重複を防ぐため除外
  const redundantEmptyRootIds = new Set<string>();
  for (const candidate of fallbackCandidates) {
    if (stockRoot && candidate.id !== stockRoot.id && !hasChildren(candidate.id)) {
      redundantEmptyRootIds.add(candidate.id);
    }
  }

  const stockCategories: Category[] = [];
  const stockSubCategories: Category[] = [];
  const bookmarkCategories: Category[] = [];

  for (const cat of hierarchical) {
    if (stockCategoryIds.has(cat.id)) {
      if (redundantEmptyRootIds.has(cat.id)) {
        continue;
      }
      stockCategories.push(cat);
      if (!stockRoot || cat.id !== stockRoot.id) {
        stockSubCategories.push(cat);
      }
    } else {
      bookmarkCategories.push(cat);
    }
  }

  return {
    stockRoot,
    stockCategories,
    stockSubCategories,
    stockCategoryIds,
    bookmarkCategories,
  };
}

/**
 * Formats a Stock List category label cleanly for dropdowns (strips redundant root level indent).
 */
export function getStockCategoryOptionLabel(
  cat: Category,
  stockRoot: Category | null,
  allCategories: Category[],
  language: 'JP' | 'EN' = 'JP'
): string {
  if ((stockRoot && cat.id === stockRoot.id) || (!cat.parentId && isStockRootCategory(cat))) {
    return language === 'JP' ? '★ ストックリスト（直下）' : '★ STOCK LIST (Root)';
  }
  const catMap = new Map(allCategories.map(c => [c.id, c]));
  let depthFromStockRoot = 0;
  let curr = cat;
  while (curr.parentId && catMap.has(curr.parentId)) {
    const parent = catMap.get(curr.parentId)!;
    if ((stockRoot && parent.id === stockRoot.id) || (!parent.parentId && isStockRootCategory(parent))) {
      depthFromStockRoot++;
      break;
    }
    depthFromStockRoot++;
    curr = parent;
  }
  if (depthFromStockRoot <= 1) {
    return cat.name;
  }
  const indent = '  '.repeat(depthFromStockRoot - 2);
  return `${indent}└ ${cat.name}`;
}


