import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { Database, FileText, Trash2, CheckSquare, Square, Pencil, FolderOpen, Folder, ChevronRight, CornerDownRight, Layers, Plus, BookmarkPlus, GripVertical, AppWindow, ExternalLink, ChevronDown, ChevronUp, SlidersHorizontal, Maximize2, Save, Check, LayoutGrid, List, Copy, Globe, RotateCcw, ArrowUpToLine, ArrowDownToLine, ArrowUp, ArrowDown, X, Palette, Sliders, Link2, Star, Bookmark, ArrowUpDown } from 'lucide-react';
import { Notebook, Category } from '../types';
import { Language, i18n } from '../i18n';
import AddNotebookForm from './AddNotebookForm';
import { openLink, LinkOpenMode, WindowSizePreset, CustomWindowDimensions } from '../utils/windowOpener';
import { ColorPreset, getColorPresetById } from '../utils/colorPresets';
import { getCategoryIndentedLabel, partitionCategories, getStockCategoryOptionLabel } from '../utils/categoryUtils';
import {
  MARK_PRESETS,
  MARK_COLOR_SWATCHES,
  MarkColorMode,
  getMarkPresetById,
  resolveMarkColor,
  MarkIcon,
} from '../utils/markPresets';
import { CreateShortcutModal } from './CreateShortcutModal';

export type ViewMode = 'list' | 'grid';
export type SortOrder = 'manual' | 'date-desc' | 'date-asc';

export interface ColumnWidths {
  source: number;
  timestamp: number;
  directory: number;
}

const DEFAULT_COLUMN_WIDTHS: ColumnWidths = {
  source: 140,
  timestamp: 122,
  directory: 130,
};

const MIN_COLUMN_WIDTHS: Record<keyof ColumnWidths, number> = {
  source: 80,
  timestamp: 70,
  directory: 80,
};

interface Props {
  notebooks: Notebook[];
  allNotebooks: Notebook[];
  categories: Category[];
  activeCategoryId: string | null;
  includeSubfolders: boolean;
  onToggleIncludeSubfolders: (val: boolean) => void;
  onSelectCategory: (id: string | null) => void;
  onDelete: (ids: string[]) => void;
  onDeleteCategory?: (id: string) => void;
  onUpdate: (id: string, updates: Partial<Notebook>) => void;
  onBulkUpdate?: (ids: string[], updates: Partial<Notebook>) => void;
  onMoveNotebooks?: (notebookIds: string[], targetCategoryId: string) => void;
  onReorder?: (sourceId: string, targetId: string) => void;
  onMoveOrder?: (selectedIds: string[], direction: 'top' | 'up' | 'down' | 'bottom', contextIds: string[]) => void;
  onAdd: (items: {title: string, url: string, categoryId: string, color?: string, mark?: string}[]) => void;
  onAddCategory?: (name: string, parentId?: string | null) => string | void;
  searchQuery: string;
  language: Language;
  listFontSize?: number;
  linkFontSize?: number;
  linkOpenMode?: LinkOpenMode;
  onLinkOpenModeChange?: (mode: LinkOpenMode) => void;
  windowSizePreset?: WindowSizePreset;
  onWindowSizePresetChange?: (preset: WindowSizePreset) => void;
  customDimensions?: CustomWindowDimensions;
  onCustomDimensionsChange?: (dims: CustomWindowDimensions) => void;
  colorPresets?: ColorPreset[];
  showColors?: boolean;
  showListColors?: boolean;
  onToggleShowListColors?: () => void;
  showCardColors?: boolean;
  onToggleShowCardColors?: () => void;
  onResetAllColors?: () => void;
  markColorMode?: MarkColorMode;
  onSetMarkColorMode?: (mode: MarkColorMode) => void;
  customMarkColors?: Record<string, string>;
  onUpdateMarkColor?: (markId: string, color: string) => void;
  onResetMarkColors?: () => void;
  theme?: string;
  customMonoColor?: string | null;
  onUpdateMonoColor?: (color: string | null) => void;
  onCreateShortcut?: (targetNotebook: Notebook, destinationCategoryId: string) => void;
  onBulkCreateShortcuts?: (selectedIds: string[], destinationCategoryId: string) => void;
}

export default function NotebookList({ 
  notebooks, 
  allNotebooks,
  categories, 
  activeCategoryId,
  includeSubfolders,
  onToggleIncludeSubfolders,
  onSelectCategory,
  onDelete, 
  onDeleteCategory,
  onUpdate, 
  onBulkUpdate,
  onMoveNotebooks,
  onReorder,
  onMoveOrder,
  onAdd,
  onAddCategory,
  searchQuery,
  language,
  listFontSize = 11,
  linkFontSize = 13,
  linkOpenMode = 'window',
  onLinkOpenModeChange,
  windowSizePreset = 'standard',
  onWindowSizePresetChange,
  customDimensions = { width: 1560, height: 980 },
  onCustomDimensionsChange,
  colorPresets,
  showColors = true,
  showListColors = true,
  onToggleShowListColors,
  showCardColors = true,
  onToggleShowCardColors,
  onResetAllColors,
  markColorMode = 'preset',
  onSetMarkColorMode,
  customMarkColors = {},
  onUpdateMarkColor,
  onResetMarkColors,
  theme = 'black',
  customMonoColor = null,
  onUpdateMonoColor,
  onCreateShortcut,
  onBulkCreateShortcuts
}: Props) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [lastClickedId, setLastClickedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shortcutTargetNb, setShortcutTargetNb] = useState<Notebook | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editCategoryId, setEditCategoryId] = useState('');
  const [editTargetSection, setEditTargetSection] = useState<'stock' | 'bookmarks'>('stock');
  const [isAddFormOpen, setIsAddFormOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bulkTargetSection, setBulkTargetSection] = useState<'stock' | 'bookmarks'>('stock');
  const [bulkMoveTargetCategory, setBulkMoveTargetCategory] = useState<string>('');

  // ストックリストとブックマーク階層を明確に分離
  const {
    stockRoot,
    stockCategories,
    stockCategoryIds,
    bookmarkCategories,
  } = useMemo(() => partitionCategories(categories), [categories]);

  // サブフォルダセクションの折りたたみ状態（デフォルトは折りたたんでブックマーク領域を広く確保）
  const [isSubfoldersOpen, setIsSubfoldersOpen] = useState<boolean>(() => {
    const saved = localStorage.getItem('subfolders_panel_open');
    return saved !== null ? saved === 'true' : false;
  });

  const toggleSubfoldersOpen = () => {
    setIsSubfoldersOpen(prev => {
      const next = !prev;
      localStorage.setItem('subfolders_panel_open', String(next));
      return next;
    });
  };

  // カード表示サイズ（スライダー）
  const [cardSize, setCardSize] = useState<number>(() => {
    const saved = localStorage.getItem('grid_card_size');
    const parsed = saved ? parseInt(saved, 10) : 240;
    return isNaN(parsed) ? 240 : Math.max(160, Math.min(parsed, 400));
  });

  useEffect(() => {
    localStorage.setItem('grid_card_size', String(cardSize));
  }, [cardSize]);

  // アクティブなカラーピッカーのID
  const [activeColorPickerId, setActiveColorPickerId] = useState<string | null>(null);

  // マーク絞り込み・マーク選択ポップオーバー・並び順ステート
  const [activeMarkFilter, setActiveMarkFilter] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<SortOrder>(() => {
    const saved = localStorage.getItem('bookmark_sort_order');
    return (saved === 'manual' || saved === 'date-desc' || saved === 'date-asc') ? saved : 'manual';
  });
  useEffect(() => {
    localStorage.setItem('bookmark_sort_order', sortOrder);
  }, [sortOrder]);

  const [markPickerState, setMarkPickerState] = useState<{
    mode: 'bulk' | 'single';
    targetId?: string;
    top: number;
    left: number;
  } | null>(null);
  const [isEditingMarkColors, setIsEditingMarkColors] = useState(false);
  const [editingColorMarkId, setEditingColorMarkId] = useState<string>('pin');
  const markPopoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!markPickerState) return;
    const handleOutside = (ev: MouseEvent) => {
      if (markPopoverRef.current && !markPopoverRef.current.contains(ev.target as Node)) {
        setMarkPickerState(null);
      }
    };
    const handleEsc = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setMarkPickerState(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [markPickerState]);

  // ポップオーバーの高さが変化した時に画面外へはみ出さないよう補正
  useEffect(() => {
    if (!markPickerState || !markPopoverRef.current) return;
    const rect = markPopoverRef.current.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 8) {
      const newTop = Math.max(8, window.innerHeight - rect.height - 8);
      if (Math.abs(newTop - markPickerState.top) > 2) {
        setMarkPickerState(prev => (prev ? { ...prev, top: newTop } : prev));
      }
    }
  }, [markPickerState, isEditingMarkColors]);

  const openMarkPicker = (
    e: React.MouseEvent<HTMLElement>,
    mode: 'bulk' | 'single',
    targetId?: string,
    startColorEdit = false
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (
      markPickerState &&
      markPickerState.mode === mode &&
      markPickerState.targetId === targetId &&
      isEditingMarkColors === startColorEdit
    ) {
      setMarkPickerState(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const popoverWidth = 248;
    const popoverHeight = startColorEdit ? 380 : 260;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - popoverWidth - 8));
    const openAbove = rect.bottom + popoverHeight + 8 > window.innerHeight && rect.top > popoverHeight + 8;
    const top = openAbove ? Math.max(8, rect.top - popoverHeight - 6) : Math.min(rect.bottom + 6, window.innerHeight - popoverHeight - 8);
    setIsEditingMarkColors(startColorEdit);
    if (targetId) {
      const nbItem = allNotebooksMap.get(targetId) || notebooks.find(n => n.id === targetId);
      const nbTarget = (nbItem?.isShortcut && nbItem?.targetId) ? allNotebooksMap.get(nbItem.targetId) : nbItem;
      const mId = nbItem?.mark || nbTarget?.mark;
      if (mId) setEditingColorMarkId(mId);
    }
    setMarkPickerState({ mode, targetId, top, left });
  };

  const handleApplyMark = (markId: string | undefined) => {
    if (!markPickerState) return;
    if (markPickerState.mode === 'bulk') {
      if (selectedIds.size === 0) return;
      const ids = Array.from<string>(selectedIds);
      if (onBulkUpdate) {
        onBulkUpdate(ids, { mark: markId });
      } else {
        ids.forEach((id) => onUpdate(id, { mark: markId }));
      }
      setMarkPickerState(null);
    } else if (markPickerState.targetId) {
      onUpdate(markPickerState.targetId, { mark: markId });
      setMarkPickerState(null);
    }
  };

  // ビューモード（リスト表示 / カード表示）
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('bookmark_view_mode');
    return (saved === 'grid' || saved === 'list') ? saved : 'list';
  });

  useEffect(() => {
    localStorage.setItem('bookmark_view_mode', viewMode);
  }, [viewMode]);

  // リスト表示のカラム幅ステート（ローカルストレージ永続化）
  const [columnWidths, setColumnWidths] = useState<ColumnWidths>(() => {
    try {
      const saved = localStorage.getItem('solid_col_widths');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          source: typeof parsed.source === 'number' ? Math.max(MIN_COLUMN_WIDTHS.source, parsed.source) : DEFAULT_COLUMN_WIDTHS.source,
          timestamp: typeof parsed.timestamp === 'number' ? Math.max(MIN_COLUMN_WIDTHS.timestamp, parsed.timestamp) : DEFAULT_COLUMN_WIDTHS.timestamp,
          directory: typeof parsed.directory === 'number' ? Math.max(MIN_COLUMN_WIDTHS.directory, parsed.directory) : DEFAULT_COLUMN_WIDTHS.directory,
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_COLUMN_WIDTHS;
  });

  const [activeResizingCol, setActiveResizingCol] = useState<string | null>(null);
  const resizingRef = useRef<{
    targetKey: keyof ColumnWidths;
    startX: number;
    startWidth: number;
    isInverse: boolean;
  } | null>(null);

  const startResizing = useCallback((colKey: 'title' | 'source' | 'timestamp' | 'directory', e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const targetKey: keyof ColumnWidths = colKey === 'title' ? 'source' : colKey;
    const isInverse = colKey === 'title';

    resizingRef.current = {
      targetKey,
      startX: e.clientX,
      startWidth: columnWidths[targetKey],
      isInverse,
    };
    setActiveResizingCol(colKey);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!resizingRef.current) return;
      const delta = moveEvent.clientX - resizingRef.current.startX;
      // タイトルの右仕切り線を右に引っ張ると、ソース幅を縮めてタイトルを広げる
      const adjustedDelta = resizingRef.current.isInverse ? -delta : delta;
      const newWidth = Math.max(
        MIN_COLUMN_WIDTHS[resizingRef.current.targetKey],
        Math.min(320, resizingRef.current.startWidth + adjustedDelta)
      );
      setColumnWidths(prev => {
        const updated = { ...prev, [resizingRef.current!.targetKey]: newWidth };
        try {
          localStorage.setItem('solid_col_widths', JSON.stringify(updated));
        } catch {
          // ignore
        }
        return updated;
      });
    };

    const handleMouseUp = () => {
      resizingRef.current = null;
      setActiveResizingCol(null);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, [columnWidths]);

  const handleResetWidths = () => {
    setColumnWidths(DEFAULT_COLUMN_WIDTHS);
    try {
      localStorage.removeItem('solid_col_widths');
    } catch {
      // ignore
    }
  };

  const handleCopyUrl = (e: React.MouseEvent, id: string, url: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1800);
      });
    }
  };

  // 初回スクロール位置に応じた初期件数の計算（スクロール位置復元用）
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = localStorage.getItem('notebook_list_scroll_top');
    const top = saved ? parseInt(saved, 10) : 0;
    return top > 0 ? Math.max(80, Math.ceil((top + 1500) / 40)) : 80;
  });

  // ドラッグ＆ドロップ用ステート
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  
  const listContainerRef = useRef<HTMLDivElement>(null);
  const prevCategoryRef = useRef(activeCategoryId);
  const prevSearchRef = useRef(searchQuery);

  const t = i18n[language];

  // 初回マウント時に保存されたスクロール位置を復元
  useEffect(() => {
    const savedScroll = localStorage.getItem('notebook_list_scroll_top');
    if (savedScroll && listContainerRef.current) {
      const parsedScroll = parseInt(savedScroll, 10);
      if (!isNaN(parsedScroll) && parsedScroll > 0) {
        requestAnimationFrame(() => {
          if (listContainerRef.current) {
            listContainerRef.current.scrollTop = parsedScroll;
          }
        });
      }
    }
  }, []);

  // ユーザーが能動的にフォルダや検索条件を変更した時のみスクロールと件数をリセット
  useEffect(() => {
    if (prevCategoryRef.current !== activeCategoryId || prevSearchRef.current !== searchQuery) {
      prevCategoryRef.current = activeCategoryId;
      prevSearchRef.current = searchQuery;
      setVisibleCount(80);
      if (listContainerRef.current) {
        listContainerRef.current.scrollTop = 0;
      }
      localStorage.setItem('notebook_list_scroll_top', '0');
    }
  }, [activeCategoryId, searchQuery]);

  // カテゴリマップ
  const catMap = useMemo(() => new Map<string, Category>(categories.map(c => [c.id, c])), [categories]);

  // 各カテゴリ配下のアイテム総数を計算（直接＋全サブフォルダ内）
  const folderTotalCounts = useMemo(() => {
    const directCounts = new Map<string, number>();
    for (const nb of allNotebooks) {
      if (nb.categoryId) {
        directCounts.set(nb.categoryId, (directCounts.get(nb.categoryId) || 0) + 1);
      }
    }

    const childrenMap = new Map<string, string[]>();
    for (const c of categories) {
      if (c.parentId) {
        const arr = childrenMap.get(c.parentId) || [];
        arr.push(c.id);
        childrenMap.set(c.parentId, arr);
      }
    }

    const memo = new Map<string, number>();
    function countTotal(catId: string): number {
      if (memo.has(catId)) return memo.get(catId)!;
      let sum = directCounts.get(catId) || 0;
      const childIds = childrenMap.get(catId) || [];
      for (const cid of childIds) {
        sum += countTotal(cid);
      }
      memo.set(catId, sum);
      return sum;
    }

    for (const c of categories) {
      countTotal(c.id);
    }
    return memo;
  }, [categories, allNotebooks]);

  // 現在選択されているフォルダの直下にあるサブフォルダ一覧
  // カオルさまのご要望：中身が空（直接のアイテムもサブフォルダ内のアイテムも0件）のフォルダはカード表示しない
  const currentSubCategories = useMemo(() => {
    let list: Category[];
    if (activeCategoryId === '__UNASSIGNED__') return [];
    if (!activeCategoryId) {
      list = categories.filter(c => !c.parentId);
    } else {
      list = categories.filter(c => c.parentId === activeCategoryId);
    }
    // アイテム総数が0件のフォルダ（区切り線目的などの空フォルダ）は除外
    return list.filter(sub => {
      const count = folderTotalCounts.get(sub.id) || 0;
      return count > 0;
    });
  }, [categories, activeCategoryId, folderTotalCounts]);

  const getCategoryName = (id: string) => {
    if (!id) return t.unassigned;
    const c = catMap.get(id);
    return c ? (c.path || c.name) : t.unassigned;
  };

  const getCategoryShortName = (id: string) => {
    if (!id) return t.unassigned;
    const c = catMap.get(id);
    return c ? c.name : t.unassigned;
  };

  // パンくずリスト用の階層配列を取得
  const breadcrumbs = useMemo((): Category[] => {
    if (!activeCategoryId || activeCategoryId === '__UNASSIGNED__') return [];
    const crumbs: Category[] = [];
    let curr: Category | undefined = catMap.get(activeCategoryId);
    while (curr) {
      crumbs.unshift(curr);
      curr = curr.parentId ? catMap.get(curr.parentId) : undefined;
    }
    return crumbs;
  }, [activeCategoryId, catMap]);

  // 全ブックマークIDマップ (O(1)参照)
  const allNotebooksMap = useMemo(() => new Map<string, Notebook>(allNotebooks.map(n => [n.id, n])), [allNotebooks]);

  // 検索フィルタ適用後のベースリスト
  const baseFilteredNotebooks = useMemo(() => {
    if (!searchQuery.trim()) return notebooks;
    const q = searchQuery.toLowerCase().trim();
    return notebooks.filter(nb => 
      nb.title.toLowerCase().includes(q) || 
      nb.url.toLowerCase().includes(q)
    );
  }, [notebooks, searchQuery]);

  // 現在の表示プール内におけるマーク別件数集計
  const { markCounts, anyMarkedCount } = useMemo(() => {
    const counts = new Map<string, number>();
    let anyCount = 0;
    for (const nb of baseFilteredNotebooks) {
      const target = (nb.isShortcut && nb.targetId) ? allNotebooksMap.get(nb.targetId) : undefined;
      const effMark = nb.mark || target?.mark;
      if (effMark) {
        anyCount++;
        counts.set(effMark, (counts.get(effMark) || 0) + 1);
      }
    }
    return { markCounts: counts, anyMarkedCount: anyCount };
  }, [baseFilteredNotebooks, allNotebooksMap]);

  // マーク絞り込み＋登録日時並び替えを適用した最終リスト
  const filteredNotebooks = useMemo(() => {
    let list = baseFilteredNotebooks;
    if (activeMarkFilter) {
      list = list.filter(nb => {
        const target = (nb.isShortcut && nb.targetId) ? allNotebooksMap.get(nb.targetId) : undefined;
        const effMark = nb.mark || target?.mark;
        if (activeMarkFilter === '__ANY__') return Boolean(effMark);
        return effMark === activeMarkFilter;
      });
    }
    if (sortOrder === 'date-desc') {
      return [...list].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    if (sortOrder === 'date-asc') {
      return [...list].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
    }
    return list;
  }, [baseFilteredNotebooks, activeMarkFilter, sortOrder, allNotebooksMap]);

  // 高速なインクリメンタル描画スライス
  const displayedNotebooks = useMemo(() => {
    return filteredNotebooks.slice(0, visibleCount);
  }, [filteredNotebooks, visibleCount]);

  const getHostname = (url: string): string => {
    try {
      const match = url.match(/^(?:https?:\/\/)?(?:www\.)?([^\/:]+)/i);
      return match ? match[1] : 'external';
    } catch {
      return 'external';
    }
  };

  const formatDate = (ms: number) => {
    if (!ms || isNaN(ms)) return '----/--/--';
    const d = new Date(ms);
    return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')}`;
  };

  const formatDateTime = (ms: number) => {
    if (!ms || isNaN(ms)) return '----/--/-- --:--';
    const d = new Date(ms);
    return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  };

  const formatFullDateTime = (ms: number) => {
    if (!ms || isNaN(ms)) return '';
    const d = new Date(ms);
    return `${d.getFullYear()}/${String(d.getMonth()+1).padStart(2,'0')}/${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}`;
  };

  const cycleTimestampSort = () => {
    setSortOrder(prev => {
      if (prev === 'manual') return 'date-desc';
      if (prev === 'date-desc') return 'date-asc';
      return 'manual';
    });
  };

  const handleOpenLink = (e: React.MouseEvent<HTMLAnchorElement>, url: string) => {
    // Ctrl / Cmd / Shift クリックはブラウザ本来のタブ動作を尊重
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    openLink(url);
  };

  /**
   * カオルさまご指定: Shiftキーでの範囲複数選択 & トグル選択（K-Navigator仕様）
   */
  const toggleSelect = (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const currIdx = filteredNotebooks.findIndex(nb => nb.id === id);
    if (currIdx === -1) return;

    if (e.shiftKey && lastClickedId) {
      const lastIdx = filteredNotebooks.findIndex(nb => nb.id === lastClickedId);
      if (lastIdx !== -1) {
        const start = Math.min(lastIdx, currIdx);
        const end = Math.max(lastIdx, currIdx);
        const newIds = new Set(selectedIds);
        for (let i = start; i <= end; i++) {
          newIds.add(filteredNotebooks[i].id);
        }
        setSelectedIds(newIds);
        return;
      }
    }

    const newIds = new Set(selectedIds);
    if (newIds.has(id)) {
      newIds.delete(id);
    } else {
      newIds.add(id);
      setLastClickedId(id);
    }
    setSelectedIds(newIds);
    if (!selectedIds.has(id)) {
      setLastClickedId(id);
    }
  };

  const handleRowClick = (id: string, e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('a') || target.closest('button') || target.closest('input') || target.closest('select')) {
      return;
    }
    toggleSelect(id, e);
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredNotebooks.length && filteredNotebooks.length > 0) {
      setSelectedIds(new Set());
      setLastClickedId(null);
    } else {
      setSelectedIds(new Set(filteredNotebooks.map(nb => nb.id)));
      if (filteredNotebooks.length > 0) {
        setLastClickedId(filteredNotebooks[0].id);
      }
    }
  };

  /**
   * カオルさまご指定: セレクトキャンセル（選択状態をすべて解除）
   */
  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setLastClickedId(null);
    setConfirmBulkDelete(false);
  };

  /**
   * カオルさまご指定: 選択したブックマークを上下・最上部・最下部へ移動
   */
  const handleMove = (direction: 'top' | 'up' | 'down' | 'bottom') => {
    if (selectedIds.size === 0 || !onMoveOrder) return;
    const contextIds = filteredNotebooks.map(nb => nb.id);
    onMoveOrder(Array.from(selectedIds), direction, contextIds);
  };

  // 2段階削除用の確認ステートとタイマー（誤操作防止）
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [confirmRowDeleteId, setConfirmRowDeleteId] = useState<string | null>(null);
  const [confirmFolderDeleteId, setConfirmFolderDeleteId] = useState<string | null>(null);
  const bulkDeleteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const rowDeleteTimerRef = useRef<NodeJS.Timeout | null>(null);
  const folderDeleteTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (bulkDeleteTimerRef.current) clearTimeout(bulkDeleteTimerRef.current);
      if (rowDeleteTimerRef.current) clearTimeout(rowDeleteTimerRef.current);
      if (folderDeleteTimerRef.current) clearTimeout(folderDeleteTimerRef.current);
    };
  }, []);

  const handleFolderDeleteClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onDeleteCategory) return;
    if (confirmFolderDeleteId !== id) {
      setConfirmFolderDeleteId(id);
      if (folderDeleteTimerRef.current) clearTimeout(folderDeleteTimerRef.current);
      folderDeleteTimerRef.current = setTimeout(() => {
        setConfirmFolderDeleteId(null);
      }, 4000);
    } else {
      if (folderDeleteTimerRef.current) clearTimeout(folderDeleteTimerRef.current);
      setConfirmFolderDeleteId(null);
      onDeleteCategory(id);
    }
  };

  const handleBulkDeleteClick = () => {
    if (selectedIds.size === 0) return;
    if (!confirmBulkDelete) {
      setConfirmBulkDelete(true);
      if (bulkDeleteTimerRef.current) clearTimeout(bulkDeleteTimerRef.current);
      bulkDeleteTimerRef.current = setTimeout(() => {
        setConfirmBulkDelete(false);
      }, 4000);
    } else {
      if (bulkDeleteTimerRef.current) clearTimeout(bulkDeleteTimerRef.current);
      setConfirmBulkDelete(false);
      onDelete(Array.from(selectedIds));
      setSelectedIds(new Set());
    }
  };

  const handleBulkMove = () => {
    if (selectedIds.size === 0 || !bulkMoveTargetCategory) return;
    onMoveNotebooks?.(Array.from(selectedIds), bulkMoveTargetCategory);
    setSelectedIds(new Set());
    setBulkMoveTargetCategory('');
  };

  const handleBulkCreateShortcuts = () => {
    if (selectedIds.size === 0 || !bulkMoveTargetCategory) return;
    onBulkCreateShortcuts?.(Array.from(selectedIds), bulkMoveTargetCategory);
    setSelectedIds(new Set());
    setBulkMoveTargetCategory('');
  };

  const handleRowDeleteClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (confirmRowDeleteId !== id) {
      setConfirmRowDeleteId(id);
      if (rowDeleteTimerRef.current) clearTimeout(rowDeleteTimerRef.current);
      rowDeleteTimerRef.current = setTimeout(() => {
        setConfirmRowDeleteId(null);
      }, 4000);
    } else {
      if (rowDeleteTimerRef.current) clearTimeout(rowDeleteTimerRef.current);
      setConfirmRowDeleteId(null);
      onDelete([id]);
      if (selectedIds.has(id)) {
        const next = new Set(selectedIds);
        next.delete(id);
        setSelectedIds(next);
      }
    }
  };

  const startEdit = (e: React.MouseEvent, nb: Notebook) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingId(nb.id);
    setEditTitle(nb.title);
    setEditUrl(nb.url);
    const catId = nb.categoryId || '';
    setEditCategoryId(catId);
    if (catId && stockCategoryIds.has(catId)) {
      setEditTargetSection('stock');
    } else if (!catId && stockRoot && activeCategoryId && stockCategoryIds.has(activeCategoryId)) {
      setEditTargetSection('stock');
    } else {
      setEditTargetSection('bookmarks');
    }
  };

  const handleSwitchBulkTargetSection = (section: 'stock' | 'bookmarks') => {
    setBulkTargetSection(section);
    setBulkMoveTargetCategory('');
  };

  const handleSwitchEditTargetSection = (section: 'stock' | 'bookmarks') => {
    setEditTargetSection(section);
    if (section === 'stock') {
      if (!stockCategoryIds.has(editCategoryId)) {
        setEditCategoryId(stockRoot?.id || '');
      }
    } else {
      if (stockCategoryIds.has(editCategoryId)) {
        setEditCategoryId('');
      }
    }
  };

  const saveEdit = (id: string) => {
    if (editTitle.trim()) {
      let formattedUrl = editUrl.trim();
      if (formattedUrl && !/^https?:\/\//i.test(formattedUrl)) {
        formattedUrl = 'https://' + formattedUrl;
      }
      onUpdate(id, {
        title: editTitle.trim(),
        url: formattedUrl || undefined,
        categoryId: editCategoryId
      });
    }
    setEditingId(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  // ドラッグ＆ドロップハンドラー
  const handleDragStart = (e: React.DragEvent, id: string) => {
    e.stopPropagation();
    setDraggingId(id);
    e.dataTransfer.effectAllowed = 'move';
    const itemsToDrag = selectedIds.has(id) ? Array.from(selectedIds) : [id];
    const dragPayload = JSON.stringify({ type: 'BOOKMARK_ITEMS', ids: itemsToDrag });
    e.dataTransfer.setData('application/json', dragPayload);
    e.dataTransfer.setData('text/plain', dragPayload);
  };

  const handleDragOver = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggingId && draggingId !== id) {
      setDragOverId(id);
      e.dataTransfer.dropEffect = 'move';
    }
  };

  const handleDragLeave = (e: React.DragEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragOverId === id) {
      setDragOverId(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const sourceId = draggingId || e.dataTransfer.getData('text/plain');
    if (sourceId && sourceId !== targetId && onReorder) {
      onReorder(sourceId, targetId);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  return (
    <div className="border border-border-main bg-panel-bg p-4 pt-6 relative w-full flex-1 flex flex-col min-h-0 mt-3 shadow-sm">
      <div className="absolute -top-3 left-4 bg-base-bg px-2.5 py-0.5 text-[10px] text-text-bright font-bold tracking-widest flex items-center gap-1.5 z-30 border border-border-main shadow-sm font-mono">
        <Layers size={12} className="text-text-bright" />
        <span>{t.dataBanks}</span>
      </div>

      {/* パンくずリスト & サブフォルダ展開トグル */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-3 py-2 bg-base-bg border border-border-main text-[10px] shrink-0">
        <div className="flex items-center gap-1.5 overflow-hidden flex-1 min-w-[200px]">
          <FolderOpen size={13} className="shrink-0 text-text-bright" />
          <span className="shrink-0 font-bold text-text-dim">{t.currentLocation}</span>
          
          <button
            type="button"
            onClick={() => onSelectCategory(null)}
            className={`hover:text-text-bright transition-colors font-medium shrink-0 ${!activeCategoryId ? 'text-text-bright font-bold' : 'text-text-dim'}`}
          >
            [ {t.allData} ]
          </button>

          {activeCategoryId === '__UNASSIGNED__' && (
            <>
              <ChevronRight size={11} className="shrink-0 text-text-dim" />
              <span className="text-text-bright font-bold italic">{t.unassigned}</span>
            </>
          )}

          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                <ChevronRight size={11} className="shrink-0 text-text-dim" />
                {isLast ? (
                  <span className="text-text-bright font-bold truncate max-w-[240px]" title={crumb.path || crumb.name}>
                    {crumb.name}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSelectCategory(crumb.id)}
                    className="text-text-dim hover:text-text-bright transition-colors truncate max-w-[140px]"
                    title={crumb.path || crumb.name}
                  >
                    {crumb.name}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* 現在のフォルダの削除ボタン（2段階確認） */}
        {activeCategoryId && activeCategoryId !== '__UNASSIGNED__' && onDeleteCategory && (
          <button
            type="button"
            onClick={(e) => handleFolderDeleteClick(e, activeCategoryId)}
            className={`flex items-center gap-1 text-[9.5px] px-2 py-1 border transition-all cursor-pointer shrink-0 ${
              confirmFolderDeleteId === activeCategoryId
                ? 'bg-red-900/60 text-red-200 border-red-500 font-bold animate-pulse'
                : 'border-border-main/60 text-text-dim hover:text-[#ff7b72] hover:border-red-500/30 bg-panel-bg'
            }`}
            title={confirmFolderDeleteId === activeCategoryId ? (language === 'JP' ? '再クリックでこのフォルダを削除' : 'Click again to confirm delete') : (language === 'JP' ? 'フォルダ削除' : 'DELETE FOLDER')}
          >
            <Trash2 size={11} className={confirmFolderDeleteId === activeCategoryId ? 'animate-bounce' : ''} />
            <span>{confirmFolderDeleteId === activeCategoryId ? (language === 'JP' ? '削除確定？' : 'CONFIRM?') : (language === 'JP' ? 'フォルダ削除' : 'DELETE FOLDER')}</span>
          </button>
        )}

        {/* 全サブフォルダのブックマークを展開するトグル */}
        {activeCategoryId !== '__UNASSIGNED__' && (
          <label className="flex items-center gap-1.5 shrink-0 cursor-pointer text-text-dim hover:text-text-bright text-[9.5px] font-medium tracking-wide bg-panel-bg px-2 py-1 border border-border-main/60">
            <input
              type="checkbox"
              checked={includeSubfolders}
              onChange={e => onToggleIncludeSubfolders(e.target.checked)}
              className="cursor-pointer accent-border-light"
            />
            <span>{t.includeSubfolders}</span>
          </label>
        )}
      </div>

      {/* 1. 直下のサブフォルダ一覧セクション（折りたたみ可能） */}
      {currentSubCategories.length > 0 && !searchQuery && (
        <div className="border border-border-main bg-base-bg/60 p-2 relative flex flex-col shrink-0 mb-2 transition-all shadow-xs">
          <div 
            className="text-[10px] font-bold text-text-bright flex items-center justify-between tracking-wider cursor-pointer select-none py-0.5"
            onClick={toggleSubfoldersOpen}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Folder size={12} className="text-text-bright shrink-0" />
              <span>{t.subFolders} ({currentSubCategories.length})</span>
              {!isSubfoldersOpen && (
                <span className="text-[9px] text-text-dim/80 font-normal font-mono hidden sm:inline">
                  {language === 'JP' ? '[ クリックしてサブフォルダを展開 ]' : '[ Click to expand subfolders ]'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleSubfoldersOpen();
              }}
              className="flex items-center gap-1 text-[9px] px-2 py-0.5 border border-border-main bg-panel-bg text-text-dim hover:text-text-bright hover:border-border-light transition-colors font-mono cursor-pointer shrink-0"
              title={isSubfoldersOpen ? (language === 'JP' ? 'サブフォルダ一覧を折りたたむ' : 'Collapse subfolders') : (language === 'JP' ? 'サブフォルダ一覧を展開する' : 'Expand subfolders')}
            >
              {isSubfoldersOpen ? (
                <>
                  <ChevronUp size={11} className="shrink-0" />
                  <span>{language === 'JP' ? '折りたたむ' : 'COLLAPSE'}</span>
                </>
              ) : (
                <>
                  <ChevronDown size={11} className="shrink-0" />
                  <span>{language === 'JP' ? '展開' : 'EXPAND'}</span>
                </>
              )}
            </button>
          </div>

          {isSubfoldersOpen && (
            <div className="mt-2 pt-2 border-t border-border-main/40 max-h-[170px] overflow-y-auto pr-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                {currentSubCategories.map(sub => {
                  const count = folderTotalCounts.get(sub.id) || 0;
                  return (
                    <div
                      key={sub.id}
                      onClick={() => onSelectCategory(sub.id)}
                      className="flex items-center justify-between p-2 bg-panel-bg border border-border-main hover:border-border-light hover:bg-border-main/30 text-left transition-all group cursor-pointer"
                      title={`${sub.name}\nパス: ${sub.path || sub.name}`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1 mr-1.5">
                        <Folder size={13} className="text-text-normal group-hover:text-text-bright shrink-0 transition-colors" />
                        <span 
                          className="font-bold text-text-bright truncate"
                          style={{ fontSize: `${listFontSize}px` }}
                        >
                          {sub.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[8.5px] font-mono text-text-bright font-bold px-1.5 py-0.2 bg-base-bg border border-border-main/60">
                          {count}
                        </span>
                        {onDeleteCategory && (
                          <button
                            type="button"
                            onClick={(e) => handleFolderDeleteClick(e, sub.id)}
                            className={`p-0.5 transition-all border cursor-pointer ${
                              confirmFolderDeleteId === sub.id
                                ? 'bg-red-900/60 text-red-200 border-red-500 font-bold px-1.5 animate-pulse'
                                : 'opacity-0 group-hover:opacity-100 border-transparent text-text-dim/60 hover:text-[#ff7b72] hover:border-red-500/30 hover:bg-red-950/20'
                            }`}
                            title={confirmFolderDeleteId === sub.id ? (language === 'JP' ? '再クリックでフォルダ削除' : 'Click again to confirm delete') : t.delete}
                          >
                            {confirmFolderDeleteId === sub.id ? (
                              <span className="flex items-center gap-1 text-[8.5px] text-red-200 font-mono">
                                <Trash2 size={10} className="shrink-0 animate-bounce" />
                                {language === 'JP' ? '削除' : 'CONFIRM'}
                              </span>
                            ) : (
                              <Trash2 size={11} className="shrink-0" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. リスト制御ヘッダー (常時固定表示: スクロールしても常に最上部に見えている) */}
      <div className="flex flex-col gap-1.5 border-b border-border-main pb-2 mb-2 px-1 shrink-0">
            {/* 上段: 基本情報 ＆ 表示・追加コントロール */}
            <div className="flex items-center justify-between gap-2 text-[10px] text-text-dim">
              <div className="flex items-center gap-2 overflow-hidden flex-wrap">
                <span className="font-bold text-text-normal flex items-center gap-1 shrink-0">
                  <FileText size={11} className="text-text-bright" />
                  {t.directBookmarks}
                </span>
                <span className="text-border-main">|</span>
                {/* 登録日・手動順 並び替えトグル */}
                <div className="inline-flex items-center border border-border-main bg-base-bg rounded-2xs text-[9px] font-mono overflow-hidden shrink-0">
                  <button
                    type="button"
                    onClick={() => setSortOrder('manual')}
                    className={`px-1.5 py-0.5 transition-colors cursor-pointer ${
                      sortOrder === 'manual' ? 'bg-border-light text-white font-bold' : 'text-text-dim hover:text-text-bright'
                    }`}
                    title={language === 'JP' ? '手動並び替え順（ドラッグ・上下ボタン順）' : 'Manual order'}
                  >
                    {language === 'JP' ? '手動順' : 'MANUAL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOrder('date-desc')}
                    className={`px-1.5 py-0.5 border-l border-border-main/60 transition-colors cursor-pointer ${
                      sortOrder === 'date-desc' ? 'bg-border-light text-white font-bold' : 'text-text-dim hover:text-text-bright'
                    }`}
                    title={language === 'JP' ? '登録日時が新しい順に並び替え' : 'Sort newest first'}
                  >
                    {language === 'JP' ? '日付 ↓' : 'DATE ↓'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortOrder('date-asc')}
                    className={`px-1.5 py-0.5 border-l border-border-main/60 transition-colors cursor-pointer ${
                      sortOrder === 'date-asc' ? 'bg-border-light text-white font-bold' : 'text-text-dim hover:text-text-bright'
                    }`}
                    title={language === 'JP' ? '登録日時が古い順に並び替え' : 'Sort oldest first'}
                  >
                    {language === 'JP' ? '日付 ↑' : 'DATE ↑'}
                  </button>
                </div>
                <span className="truncate text-[10px]">
                  {t.totalRecs} <strong className="text-text-bright font-mono">{filteredNotebooks.length}</strong>
                  {activeMarkFilter && baseFilteredNotebooks.length !== filteredNotebooks.length && (
                    <span className="text-text-dim/80 font-mono"> / {baseFilteredNotebooks.length}</span>
                  )}
                </span>
                {selectedIds.size > 0 && (
                  <span className="ml-1 px-1.5 py-0.5 bg-border-main text-text-bright text-[9px] font-mono font-bold shrink-0">
                    {language === 'JP' ? `選択中: ${selectedIds.size}件` : `SELECTED: ${selectedIds.size}`}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* ブックマーク追加ボタン */}
                <button 
                  type="button"
                  onClick={() => setIsAddFormOpen(prev => !prev)}
                  className={`flex items-center gap-1.5 px-3 py-1 border-2 transition-all font-bold text-[10px] tracking-wide cursor-pointer shadow-xs shrink-0 ${
                    isAddFormOpen 
                      ? 'bg-border-light text-white border-border-light' 
                      : 'bg-base-bg hover:bg-panel-bg text-text-bright border-border-light hover:border-text-bright'
                  }`}
                  title={isAddFormOpen ? t.closeForm : t.addBookmark}
                >
                  {isAddFormOpen ? (
                    <X size={13} className="shrink-0" />
                  ) : (
                    <BookmarkPlus size={13} className="shrink-0" />
                  )}
                  <span>{isAddFormOpen ? t.closeForm : t.addBookmark}</span>
                </button>

                {/* モード別コントロール領域（厳密な固定幅 w-[266px] を確保し、カード/リスト切替時に「ブックマーク追加」ボタンの位置がブレないよう固定） */}
                <div className="w-[266px] flex items-center justify-end gap-1.5 shrink-0">
                  {viewMode === 'list' && (
                    <>
                      {/* リスト列幅リセット */}
                      <button
                        type="button"
                        onClick={handleResetWidths}
                        className="h-6 px-2 flex items-center gap-1 border border-border-main bg-base-bg text-text-dim hover:text-text-bright hover:border-border-light transition-colors text-[9px] font-mono font-bold cursor-pointer shrink-0"
                        title={language === 'JP' ? '列の幅を初期状態に戻す' : 'Reset column widths to default'}
                      >
                        <RotateCcw size={10} className="shrink-0" />
                        <span>{t.resetWidths}</span>
                      </button>

                      {/* リスト表示カラー表示/非表示切替 */}
                      {onToggleShowListColors && (
                        <button
                          type="button"
                          onClick={onToggleShowListColors}
                          className={`w-[115px] h-6 flex items-center justify-center gap-1 border transition-colors text-[9px] font-mono font-bold cursor-pointer shrink-0 select-none ${
                            (showColors && showListColors)
                              ? 'border-border-light bg-accent-bg text-accent-text'
                              : 'border-border-main bg-base-bg text-text-dim hover:text-text-bright'
                          }`}
                          title={language === 'JP' ? 'リスト表示でのカラーハイライトの表示/非表示を切り替え' : 'Toggle list row color highlight'}
                        >
                          <Palette size={10} className="shrink-0" />
                          <span className="w-[82px] inline-block text-center font-mono leading-none">
                            {(showColors && showListColors) ? (language === 'JP' ? 'リスト色: ON' : 'LIST COLOR: ON') : (language === 'JP' ? 'リスト色: OFF' : 'LIST COLOR: OFF')}
                          </span>
                        </button>
                      )}
                    </>
                  )}

                  {viewMode === 'grid' && (
                    <>
                      {/* カードサイズ調整スライダー（カード表示時） */}
                      <div 
                        className="flex-1 min-w-0 h-6 flex items-center gap-1 px-1.5 border border-border-main bg-base-bg text-text-dim hover:text-text-bright transition-colors select-none justify-between"
                        title={language === 'JP' ? 'カード表示のサイズを調整' : 'Adjust card size'}
                      >
                        <div className="flex items-center gap-1 shrink-0">
                          <Sliders size={10} className="text-text-dim shrink-0" />
                        </div>
                        <input 
                          type="range"
                          min={160}
                          max={380}
                          step={10}
                          value={cardSize}
                          onChange={(e) => setCardSize(Number(e.target.value))}
                          className="solid-slider flex-1 min-w-[48px]"
                        />
                        <span className="font-mono font-bold text-text-bright text-[9px] w-[32px] text-right shrink-0">
                          {cardSize}PX
                        </span>
                      </div>

                      {/* カード表示カラー ON/OFF ボタン */}
                      {onToggleShowCardColors && (
                        <button
                          type="button"
                          onClick={onToggleShowCardColors}
                          className={`w-[100px] h-6 flex items-center justify-center gap-1 border transition-colors text-[9px] font-mono font-bold cursor-pointer shrink-0 select-none ${
                            (showColors && showCardColors)
                              ? 'border-border-light bg-accent-bg text-accent-text'
                              : 'border-border-main bg-base-bg text-text-dim hover:text-text-bright'
                          }`}
                          title={language === 'JP' ? 'カード表示での背景色・カラー表示のオン/オフを切り替え' : 'Toggle card background colors'}
                        >
                          <Palette size={10} className="shrink-0" />
                          <span className="font-mono leading-none">
                            {(showColors && showCardColors) ? (language === 'JP' ? 'カラー: ON' : 'COLOR: ON') : (language === 'JP' ? 'カラー: OFF' : 'COLOR: OFF')}
                          </span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* カード / リスト 切り替えトグル（内側にカード、外側にリスト） */}
                <div className="flex items-center border border-border-main bg-base-bg overflow-hidden leading-none text-[9px] font-mono font-bold">
                  {/* カード（内側） */}
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    className={`flex items-center gap-1 px-2 py-1 transition-colors cursor-pointer border-r border-border-main/40 ${
                      viewMode === 'grid'
                        ? 'bg-border-light text-white font-bold'
                        : 'text-text-dim hover:text-text-bright'
                    }`}
                    title={t.viewModeGrid}
                  >
                    <LayoutGrid size={11} />
                    <span className="hidden sm:inline">{t.viewModeGrid}</span>
                  </button>
                  {/* リスト（外側・右端） */}
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    className={`flex items-center gap-1 px-2 py-1 transition-colors cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-border-light text-white font-bold'
                        : 'text-text-dim hover:text-text-bright'
                    }`}
                    title={t.viewModeList}
                  >
                    <List size={11} />
                    <span className="hidden sm:inline">{t.viewModeList}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 下段: アクションバー（ミュージックプレイヤー風の洗練されたシンプルボタン配置・横スクロールバーなし） */}
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-text-dim bg-panel-bg border border-border-main px-2 py-1 shadow-2xs">
              {/* カオルさまご指定: ミュージックプレイヤー風のシンプルな移動操作デッキ (一番上 / 上へ / 下へ / 一番下) */}
              <div 
                className="flex items-center border border-border-main bg-base-bg rounded-xs overflow-hidden leading-none shrink-0"
                title={language === 'JP' ? '選択したブックマークを移動（一番上 / 上へ / 下へ / 一番下）' : 'Reorder selected (Top / Up / Down / Bottom)'}
              >
                {/* 一番上へ (Top / Skip to start) */}
                <button
                  type="button"
                  onClick={() => handleMove('top')}
                  className="w-6 h-6 flex items-center justify-center border-r border-border-main/50 text-text-dim hover:text-text-bright hover:bg-border-main/20 cursor-pointer transition-colors"
                  title={language === 'JP' ? '一番上へ移動' : 'Move to top'}
                >
                  <ArrowUpToLine size={12} />
                </button>
                {/* 1つ上へ (Up / Prev) */}
                <button
                  type="button"
                  onClick={() => handleMove('up')}
                  className="w-6 h-6 flex items-center justify-center border-r border-border-main/50 text-text-dim hover:text-text-bright hover:bg-border-main/20 cursor-pointer transition-colors"
                  title={language === 'JP' ? '上へ移動' : 'Move up'}
                >
                  <ArrowUp size={12} />
                </button>
                {/* 1つ下へ (Down / Next) */}
                <button
                  type="button"
                  onClick={() => handleMove('down')}
                  className="w-6 h-6 flex items-center justify-center border-r border-border-main/50 text-text-dim hover:text-text-bright hover:bg-border-main/20 cursor-pointer transition-colors"
                  title={language === 'JP' ? '下へ移動' : 'Move down'}
                >
                  <ArrowDown size={12} />
                </button>
                {/* 一番下へ (Bottom / Skip to end) */}
                <button
                  type="button"
                  onClick={() => handleMove('bottom')}
                  className="w-6 h-6 flex items-center justify-center text-text-dim hover:text-text-bright hover:bg-border-main/20 cursor-pointer transition-colors"
                  title={language === 'JP' ? '一番下へ移動' : 'Move to bottom'}
                >
                  <ArrowDownToLine size={12} />
                </button>
              </div>

              {/* 仕切り線 */}
              <div className="h-4 w-px bg-border-main shrink-0" />

              {/* 2. 選択操作エリア (全選択 ＆ カオルさまご指定の「セレクトキャンセル」) */}
              <div className="flex items-center gap-1 shrink-0">
                {/* 全選択 */}
                <button 
                  type="button"
                  onClick={toggleSelectAll}
                  className="h-6 px-1.5 flex items-center gap-1 border border-border-main bg-base-bg text-text-dim hover:text-text-bright hover:border-border-light text-[9px] font-mono font-bold transition-colors cursor-pointer rounded-xs"
                  title={language === 'JP' ? 'すべてのブックマークを選択' : 'Select all bookmarks'}
                >
                  {selectedIds.size === filteredNotebooks.length && filteredNotebooks.length > 0 ? (
                    <CheckSquare size={11} className="text-text-bright" />
                  ) : (
                    <Square size={11} />
                  )}
                  <span>{t.selectAll}</span>
                </button>

                {/* カオルさまご指定: セレクトキャンセル (選択解除) */}
                <button 
                  type="button"
                  onClick={handleClearSelection}
                  className="h-6 px-1.5 flex items-center gap-1 border border-border-main bg-base-bg text-text-dim hover:text-text-bright hover:border-border-light text-[9px] font-mono font-bold transition-colors cursor-pointer rounded-xs"
                  title={language === 'JP' ? '選択状態を解除（セレクトキャンセル）' : 'Cancel selection'}
                >
                  <X size={11} />
                  <span>{t.cancelSelect || (language === 'JP' ? 'セレクトキャンセル' : 'DESELECT')}</span>
                </button>
              </div>

              {/* 仕切り線 */}
              <div className="h-4 w-px bg-border-main shrink-0" />

              {/* ☆ マーク一括付与・解除ボタン */}
              <button
                type="button"
                onClick={(e) => openMarkPicker(e, 'bulk')}
                className={`h-6 px-2 flex items-center gap-1 border text-[9.5px] font-mono font-bold transition-colors cursor-pointer rounded-xs shrink-0 ${
                  markPickerState?.mode === 'bulk'
                    ? 'bg-border-light text-white border-border-light'
                    : 'bg-base-bg border-border-main text-text-bright hover:border-border-light hover:bg-panel-bg'
                }`}
                title={language === 'JP' ? '選択した項目にマークを設定・解除' : 'Assign or clear mark for selected items'}
              >
                <Star size={11} className="shrink-0" />
                <span>{language === 'JP' ? 'マーク' : 'MARK'}</span>
                {selectedIds.size > 0 && (
                  <span className="text-[8.5px] opacity-85">({selectedIds.size})</span>
                )}
              </button>

              {/* 仕切り線 */}
              <div className="h-4 w-px bg-border-main shrink-0" />

              {/* 3. 一括フォルダ移動 ＆ ショートカット作成（ストックリスト / ブックマーク 明確分離） */}
              {onMoveNotebooks && (
                <div className="flex items-center gap-1 h-6 bg-base-bg border border-border-main px-1.5 rounded-xs shrink-0">
                  {/* コンパクトな2択区分トグル */}
                  <div className="inline-flex bg-panel-bg border border-border-main rounded-2xs text-[8.5px] font-mono overflow-hidden shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSwitchBulkTargetSection('stock')}
                      disabled={!stockRoot}
                      className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer disabled:opacity-40 ${
                        bulkTargetSection === 'stock'
                          ? 'bg-accent-bg text-white font-bold'
                          : 'text-text-dim hover:text-text-bright'
                      }`}
                      title={language === 'JP' ? 'ストックリストのカテゴリーから選択' : 'Select from Stock List'}
                    >
                      <Star size={8.5} className={bulkTargetSection === 'stock' ? 'fill-current text-white' : 'text-amber-500'} />
                      <span>{language === 'JP' ? 'ストック' : 'STOCK'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchBulkTargetSection('bookmarks')}
                      className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer ${
                        bulkTargetSection === 'bookmarks'
                          ? 'bg-accent-bg text-white font-bold'
                          : 'text-text-dim hover:text-text-bright'
                      }`}
                      title={language === 'JP' ? 'ブックマークのフォルダから選択' : 'Select from Bookmarks'}
                    >
                      <Bookmark size={8.5} className={bulkTargetSection === 'bookmarks' ? 'text-white' : 'text-text-dim'} />
                      <span>{language === 'JP' ? 'BM' : 'BM'}</span>
                    </button>
                  </div>

                  {bulkTargetSection === 'stock' ? (
                    <select
                      value={bulkMoveTargetCategory}
                      onChange={(e) => setBulkMoveTargetCategory(e.target.value)}
                      className="bg-transparent text-text-bright text-[10px] outline-none font-mono cursor-pointer max-w-[120px] sm:max-w-[155px] truncate"
                    >
                      <option value="" disabled>{language === 'JP' ? 'ストック先を選択...' : 'STOCK CATEGORY...'}</option>
                      {stockCategories.map(c => (
                        <option key={c.id} value={c.id}>{getStockCategoryOptionLabel(c, stockRoot, categories, language)}</option>
                      ))}
                    </select>
                  ) : (
                    <select
                      value={bulkMoveTargetCategory}
                      onChange={(e) => setBulkMoveTargetCategory(e.target.value)}
                      className="bg-transparent text-text-bright text-[10px] outline-none font-mono cursor-pointer max-w-[120px] sm:max-w-[155px] truncate"
                    >
                      <option value="" disabled>{language === 'JP' ? 'BMフォルダを選択...' : 'BOOKMARK FOLDER...'}</option>
                      <option value="__UNASSIGNED__">{t.unassigned}</option>
                      {bookmarkCategories.map(c => (
                        <option key={c.id} value={c.id}>{getCategoryIndentedLabel(c, categories)}</option>
                      ))}
                    </select>
                  )}
                  <button
                    type="button"
                    onClick={handleBulkMove}
                    className="bg-border-light text-white hover:bg-text-bright hover:text-base-bg px-2 py-0.5 text-[9px] font-bold font-mono transition-colors cursor-pointer rounded-xs"
                    title={language === 'JP' ? '選択したブックマークを指定フォルダへ移動' : 'Move selected to folder'}
                  >
                    {language === 'JP' ? '移動' : 'MOVE'}
                  </button>
                  {onBulkCreateShortcuts && (
                    <button
                      type="button"
                      onClick={handleBulkCreateShortcuts}
                      className="border border-border-light bg-accent-bg text-accent-text hover:opacity-90 px-2 py-0.5 text-[9px] font-bold font-mono transition-colors cursor-pointer rounded-xs flex items-center gap-1"
                      title={language === 'JP' ? '選択したブックマークのショートカットを指定フォルダに作成' : 'Create shortcuts for selected in folder'}
                    >
                      <Link2 size={10} className="shrink-0" />
                      <span>{language === 'JP' ? 'ショートカット作成' : 'SHORTCUT'}</span>
                    </button>
                  )}
                </div>
              )}

              {/* 仕切り線 */}
              <div className="h-4 w-px bg-border-main shrink-0" />

              {/* 4. 一括削除 */}
              <button 
                type="button"
                onClick={handleBulkDeleteClick}
                className={`h-6 px-2 flex items-center gap-1 font-bold border text-[9px] font-mono shrink-0 rounded-xs transition-all cursor-pointer ${
                  confirmBulkDelete 
                    ? 'bg-red-900/60 text-red-200 border-red-500 animate-pulse' 
                    : 'text-[#d9532f] hover:text-red-600 bg-base-bg border-border-main hover:border-border-light'
                }`}
                title={confirmBulkDelete ? t.confirmDelete : (language === 'JP' ? '選択したブックマークを削除' : 'Delete selected')}
              >
                <Trash2 size={11} className={confirmBulkDelete ? 'animate-bounce' : ''} />
                <span>
                  {confirmBulkDelete 
                    ? (language === 'JP' ? '削除実行？' : 'CONFIRM?') 
                    : (selectedIds.size > 0 ? `${language === 'JP' ? '削除' : 'DELETE'} (${selectedIds.size})` : (language === 'JP' ? '削除' : 'DELETE'))
                  }
                </span>
              </button>
            </div>

            {/* マーク絞り込みフィルターバー */}
            <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-mono bg-base-bg/70 border border-border-main px-2 py-1">
              <span className="text-text-dim font-bold mr-1 shrink-0 flex items-center gap-1">
                <Star size={10} className="text-text-dim" />
                <span>{language === 'JP' ? 'マーク絞込:' : 'MARK FILTER:'}</span>
              </span>

              <button
                type="button"
                onClick={() => setActiveMarkFilter(null)}
                className={`h-5 px-2 border text-[9px] transition-colors cursor-pointer rounded-2xs shrink-0 ${
                  activeMarkFilter === null
                    ? 'bg-border-light text-white border-border-light font-bold'
                    : 'bg-panel-bg border-border-main text-text-dim hover:text-text-bright'
                }`}
              >
                {language === 'JP' ? `すべて (${baseFilteredNotebooks.length})` : `ALL (${baseFilteredNotebooks.length})`}
              </button>

              <button
                type="button"
                onClick={() => setActiveMarkFilter(prev => prev === '__ANY__' ? null : '__ANY__')}
                className={`h-5 px-2 border text-[9px] transition-colors cursor-pointer rounded-2xs shrink-0 ${
                  activeMarkFilter === '__ANY__'
                    ? 'bg-border-light text-white border-border-light font-bold'
                    : anyMarkedCount > 0
                      ? 'bg-panel-bg border-border-main text-text-normal hover:text-text-bright'
                      : 'bg-panel-bg border-border-main text-text-dim/50 hover:text-text-dim'
                }`}
                title={language === 'JP' ? 'マークが付いている項目のみ表示' : 'Show only items with any mark'}
              >
                {language === 'JP' ? `マーク付 (${anyMarkedCount})` : `MARKED (${anyMarkedCount})`}
              </button>

              <div className="h-3.5 w-px bg-border-main mx-0.5 shrink-0" />

              <div className="flex flex-wrap items-center gap-1">
                {MARK_PRESETS.map(m => {
                  const count = markCounts.get(m.id) || 0;
                  const isActive = activeMarkFilter === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setActiveMarkFilter(prev => prev === m.id ? null : m.id)}
                      className={`h-5 px-1.5 flex items-center gap-1 border rounded-2xs transition-all cursor-pointer shrink-0 ${
                        isActive
                          ? 'bg-panel-bg border-text-bright ring-1 ring-border-light font-bold text-text-bright shadow-2xs'
                          : count > 0
                            ? 'bg-panel-bg border-border-main hover:border-border-light text-text-normal'
                            : 'bg-panel-bg/60 border-border-main/60 opacity-40 hover:opacity-85 text-text-dim'
                      }`}
                      title={`${language === 'JP' ? m.labelJa : m.labelEn} (${count})`}
                    >
                      <MarkIcon markId={m.id} size={12} colorMode={markColorMode} customColors={customMarkColors} monoColor={customMonoColor} />
                      {count > 0 && (
                        <span className="text-[8.5px] font-bold leading-none">{count}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="ml-auto flex items-center gap-1 shrink-0">
                {activeMarkFilter && (
                  <button
                    type="button"
                    onClick={() => setActiveMarkFilter(null)}
                    className="h-5 px-1.5 flex items-center gap-0.5 border border-border-main bg-panel-bg text-text-dim hover:text-text-bright text-[8.5px] rounded-2xs cursor-pointer shrink-0"
                    title={language === 'JP' ? 'マーク絞り込みを解除' : 'Clear mark filter'}
                  >
                    <X size={9} />
                    <span>{language === 'JP' ? '解除' : 'CLEAR'}</span>
                  </button>
                )}

                {/* マーク配色モード切替（個別カラー / 単色・テーマ連動） */}
                {onSetMarkColorMode && (
                  <button
                    type="button"
                    onClick={() => onSetMarkColorMode(markColorMode === 'theme' ? 'preset' : 'theme')}
                    className={`h-5 px-2 flex items-center gap-1 border text-[8.5px] rounded-2xs cursor-pointer transition-colors shrink-0 ${
                      markColorMode === 'theme'
                        ? 'bg-border-light text-white border-border-light font-bold'
                        : 'bg-panel-bg border-border-main text-text-dim hover:text-text-bright'
                    }`}
                    title={
                      language === 'JP'
                        ? 'マークの色を切り替え（個別カラー / 単色統一: テーマごとに自動またはお好みの1色を保存）'
                        : 'Switch mark color mode (Custom Colors / Per-Theme Uniform Monochrome)'
                    }
                  >
                    {markColorMode === 'theme' && customMonoColor && (
                      <span
                        className="w-2.5 h-2.5 rounded-2xs border border-white/50 shrink-0"
                        style={{ backgroundColor: customMonoColor }}
                      />
                    )}
                    <span>
                      {markColorMode === 'theme'
                        ? (customMonoColor
                            ? (language === 'JP' ? 'マーク色: 統一単色' : 'MARK: UNIFORM')
                            : (language === 'JP' ? 'マーク色: テーマ単色' : 'MARK: THEME MONO'))
                        : (language === 'JP' ? 'マーク色: 個別カラー' : 'MARK: CUSTOM COLOR')}
                    </span>
                  </button>
                )}

                {/* マーク色編集ショートカット */}
                {(onUpdateMarkColor || onUpdateMonoColor) && (
                  <button
                    type="button"
                    onClick={(e) => openMarkPicker(e, 'bulk', undefined, true)}
                    className="h-5 px-1.5 flex items-center gap-1 border border-border-main bg-panel-bg text-text-dim hover:text-text-bright hover:border-border-light text-[8.5px] rounded-2xs cursor-pointer transition-colors shrink-0"
                    title={language === 'JP' ? 'マークの色を変更（個別／単色一括）' : 'Customize mark colors'}
                  >
                    <Palette size={10} />
                    <span className="hidden sm:inline">{language === 'JP' ? '色変更' : 'COLORS'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

      {/* インライン ブックマーク追加フォーム (常時固定表示エリア) */}
      {isAddFormOpen && (
        <div className="shrink-0 mb-2">
          <AddNotebookForm
            categories={categories}
            activeCategoryId={activeCategoryId}
            onAdd={(items) => {
              onAdd(items);
              setIsAddFormOpen(false);
            }}
            onAddCategory={onAddCategory}
            onClose={() => setIsAddFormOpen(false)}
            language={language}
          />
        </div>
      )}
      
      {/* 3. ブックマークリスト（独立スクロールエリア: コントロールバーは画面上部に完全固定） */}
      <div 
        ref={listContainerRef}
        onScroll={(e) => {
          const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
          localStorage.setItem('notebook_list_scroll_top', String(scrollTop));
          if (scrollHeight - scrollTop - clientHeight < 250) {
            if (visibleCount < filteredNotebooks.length) {
              setVisibleCount(prev => Math.min(prev + 100, filteredNotebooks.length));
            }
          }
        }}
        className="flex-1 flex flex-col overflow-y-auto pr-1 min-h-0"
      >
        {filteredNotebooks.length === 0 ? (
          <div className="py-12 flex flex-col items-center justify-center text-text-dim/80 text-[10px] gap-2">
            {activeMarkFilter ? (
              <div className="flex flex-col items-center gap-2 px-4 py-3 bg-base-bg border border-border-main">
                <span className="font-mono">{language === 'JP' ? 'このマークが付いたブックマークはありません' : 'NO ITEMS WITH THIS MARK'}</span>
                <button
                  type="button"
                  onClick={() => setActiveMarkFilter(null)}
                  className="px-2.5 py-1 bg-panel-bg border border-border-light text-text-bright hover:bg-border-light hover:text-white transition-colors font-mono text-[9.5px] cursor-pointer"
                >
                  {language === 'JP' ? '絞り込みを解除してすべて表示' : 'CLEAR MARK FILTER'}
                </button>
              </div>
            ) : currentSubCategories.length > 0 && !includeSubfolders ? (
              <div className="flex flex-col items-center gap-1.5 max-w-md text-center px-4 py-3 bg-base-bg border border-border-main/50">
                <CornerDownRight size={14} className="text-text-bright mb-1" />
                <span className="text-text-normal font-medium">{t.noDirectBookmarksInFolder}</span>
              </div>
            ) : (
              <span>{notebooks.length === 0 ? t.awaitingInit : 'NO MATCHING RESULTS'}</span>
            )}
          </div>
        ) : viewMode === 'list' ? (
          <div className="flex flex-col pb-4 w-full">
            <div className="w-full flex flex-col">
              {/* テーブル列ヘッダー (sticky top-0 でリストスクロール中も常に上部に吸着固定) */}
              <div className="sticky top-0 bg-panel-bg z-20 w-full flex items-center text-[10px] font-bold text-text-dim border-b border-border-main py-2 px-2 shrink-0 tracking-wider select-none gap-2 sm:gap-3 shadow-2xs">
                  <span className="w-5 shrink-0" title="並び替え用ドラッグハンドル"></span>
                  <span className="w-8 shrink-0"></span>

                  {/* ノードタイトル */}
                  <div className="flex-1 min-w-[140px] relative flex items-center pr-3">
                    <span className="truncate">{t.nodeTitle}</span>
                    {/* リサイズ仕切り線 */}
                    <div 
                      onMouseDown={(e) => startResizing('title', e)}
                      className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize flex justify-center items-center group/resizer z-20"
                      title={language === 'JP' ? 'ドラッグして列幅を変更' : 'Drag to resize column'}
                    >
                      <div className={`w-[1px] h-3.5 transition-colors ${
                        activeResizingCol === 'title' ? 'bg-text-bright w-[2px]' : 'bg-border-main group-hover/resizer:bg-text-bright group-hover/resizer:w-[2px]'
                      }`} />
                    </div>
                  </div>

                  {/* ソース */}
                  <div 
                    style={{ width: `${columnWidths.source}px` }} 
                    className="shrink-0 relative hidden md:flex items-center px-2 pr-3"
                  >
                    <span className="truncate">{t.source}</span>
                    <div 
                      onMouseDown={(e) => startResizing('source', e)}
                      className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize flex justify-center items-center group/resizer z-20"
                      title={language === 'JP' ? 'ドラッグして列幅を変更' : 'Drag to resize column'}
                    >
                      <div className={`w-[1px] h-3.5 transition-colors ${
                        activeResizingCol === 'source' ? 'bg-text-bright w-[2px]' : 'bg-border-main group-hover/resizer:bg-text-bright group-hover/resizer:w-[2px]'
                      }`} />
                    </div>
                  </div>

                  {/* タイムスタンプ（クリックで新しい順 / 古い順 / 手動順を切替） */}
                  <div 
                    style={{ width: `${columnWidths.timestamp}px` }} 
                    className="shrink-0 relative hidden sm:flex items-center justify-end px-2 pr-3"
                  >
                    <button
                      type="button"
                      onClick={cycleTimestampSort}
                      className={`flex items-center gap-1 truncate cursor-pointer transition-colors ${
                        sortOrder !== 'manual' ? 'text-text-bright font-bold' : 'text-text-dim hover:text-text-bright'
                      }`}
                      title={language === 'JP' ? 'クリックして登録日時で並び替え（新しい順 / 古い順 / 手動順）' : 'Click to sort by registration date'}
                    >
                      <span className="truncate">{t.timestamp}</span>
                      {sortOrder === 'date-desc' ? (
                        <ChevronDown size={11} className="shrink-0" />
                      ) : sortOrder === 'date-asc' ? (
                        <ChevronUp size={11} className="shrink-0" />
                      ) : (
                        <ArrowUpDown size={9.5} className="shrink-0 opacity-60" />
                      )}
                    </button>
                    <div 
                      onMouseDown={(e) => startResizing('timestamp', e)}
                      className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize flex justify-center items-center group/resizer z-20"
                      title={language === 'JP' ? 'ドラッグして列幅を変更' : 'Drag to resize column'}
                    >
                      <div className={`w-[1px] h-3.5 transition-colors ${
                        activeResizingCol === 'timestamp' ? 'bg-text-bright w-[2px]' : 'bg-border-main group-hover/resizer:bg-text-bright group-hover/resizer:w-[2px]'
                      }`} />
                    </div>
                  </div>

                  {/* ディレクトリ */}
                  <div 
                    style={{ width: `${columnWidths.directory}px` }} 
                    className="shrink-0 relative hidden lg:flex items-center justify-end px-2 pr-3"
                  >
                    <span className="truncate">{t.directory}</span>
                    <div 
                      onMouseDown={(e) => startResizing('directory', e)}
                      className="absolute right-0 top-0 bottom-0 w-3 cursor-col-resize flex justify-center items-center group/resizer z-20"
                      title={language === 'JP' ? 'ドラッグして列幅を変更' : 'Drag to resize column'}
                    >
                      <div className={`w-[1px] h-3.5 transition-colors ${
                        activeResizingCol === 'directory' ? 'bg-text-bright w-[2px]' : 'bg-border-main group-hover/resizer:bg-text-bright group-hover/resizer:w-[2px]'
                      }`} />
                    </div>
                  </div>

                  {/* 権限 / 操作（右端にピッタリ固定） */}
                  <div className="w-20 shrink-0 relative flex items-center justify-end pr-1">
                    <span className="truncate">{t.role}</span>
                  </div>
                </div>

                {displayedNotebooks.map((nb) => {
                const effectiveNb = (nb.isShortcut && nb.targetId) 
                  ? (allNotebooksMap.get(nb.targetId) || nb) 
                  : nb;
                const host = getHostname(effectiveNb.url);
                const isDragging = draggingId === nb.id;
                const isDragOver = dragOverId === nb.id;
                const effectiveColor = nb.color || effectiveNb.color;
                const preset = getColorPresetById(effectiveColor, colorPresets);
                const effectiveMark = nb.mark || effectiveNb.mark;
                const markPreset = getMarkPresetById(effectiveMark);

                return (
                  <div
                    key={nb.id}
                    draggable={!editingId && sortOrder === 'manual'}
                    onDragStart={(e) => handleDragStart(e, nb.id)}
                    onDragOver={(e) => handleDragOver(e, nb.id)}
                    onDragLeave={(e) => handleDragLeave(e, nb.id)}
                    onDrop={(e) => handleDrop(e, nb.id)}
                    onDragEnd={handleDragEnd}
                    className={`w-full flex items-center py-2.5 px-2 border-b border-border-main hover:bg-border-main/15 group transition-all gap-2 sm:gap-3 cursor-pointer select-none ${
                      selectedIds.has(nb.id) ? 'bg-border-main/20' : ''
                    } ${isDragging ? 'opacity-40 bg-border-main/30 border-dashed border-border-light' : ''} ${
                      isDragOver ? 'border-t-2 border-t-text-bright bg-border-main/25' : ''
                    }`}
                    style={{
                      backgroundColor: (showColors && showListColors && preset) ? preset.bgStyle : undefined,
                      borderLeft: (showColors && showListColors && preset) ? `4px solid ${preset.color}` : undefined
                    }}
                    onClick={(e) => handleRowClick(nb.id, e)}
                  >
                    {/* ドラッグハンドル */}
                    <div 
                      className="w-5 flex justify-center items-center shrink-0 cursor-grab active:cursor-grabbing text-text-dim hover:text-text-bright transition-colors"
                      title={language === 'JP' ? 'ドラッグして並び替え' : 'Drag to reorder'}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <GripVertical size={13} />
                    </div>

                    {/* 選択チェックボックス */}
                    <div 
                       className="w-8 flex justify-center shrink-0 cursor-pointer"
                       onClick={(e) => toggleSelect(nb.id, e)}
                       title={selectedIds.has(nb.id) ? (language === 'JP' ? '選択解除' : 'Deselect') : (language === 'JP' ? '選択（Shift+クリックで範囲複数選択）' : 'Select (Shift+Click for range)')}
                    >
                       {selectedIds.has(nb.id) ? 
                          <CheckSquare size={14} className="text-text-bright" /> : 
                          <Square size={14} className="text-text-dim group-hover:text-text-normal" />
                       }
                    </div>

                    {editingId === nb.id ? (
                      <div 
                        className="flex-1 min-w-0 bg-base-bg border border-border-light p-2.5 my-1 flex flex-col gap-2 rounded-xs shadow-md z-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <div className="flex flex-col gap-1">
                            <label className="text-[9px] font-mono text-text-dim font-bold">{t.editTitleLabel}</label>
                            <input
                              type="text"
                              style={{ fontSize: `${linkFontSize}px` }}
                              className="w-full bg-input-bg border border-border-main focus:border-border-light text-text-bright px-2 py-1 outline-none font-bold"
                              value={editTitle}
                              onChange={e => setEditTitle(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') saveEdit(nb.id);
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              autoFocus
                              placeholder="Title"
                            />
                          </div>
                          <div className="flex flex-col gap-1">
                            <label className="text-[9px] font-mono text-text-dim font-bold">{t.editUrlLabel}</label>
                            <input
                              type="text"
                              className="w-full bg-input-bg border border-border-main focus:border-border-light text-text-bright px-2 py-1 outline-none font-mono text-[12px]"
                              value={editUrl}
                              onChange={e => setEditUrl(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') saveEdit(nb.id);
                                if (e.key === 'Escape') cancelEdit();
                              }}
                              placeholder="https://..."
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-main/40">
                          <div className="flex flex-wrap items-center gap-1.5 min-w-[240px] max-w-[460px]">
                            <label className="text-[9px] font-mono text-text-dim font-bold shrink-0">{t.editFolderLabel}:</label>
                            <div className="inline-flex bg-panel-bg border border-border-main rounded-2xs text-[8.5px] font-mono overflow-hidden shrink-0">
                              <button
                                type="button"
                                onClick={() => handleSwitchEditTargetSection('stock')}
                                disabled={!stockRoot}
                                className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer disabled:opacity-40 ${
                                  editTargetSection === 'stock'
                                    ? 'bg-accent-bg text-white font-bold'
                                    : 'text-text-dim hover:text-text-bright'
                                }`}
                              >
                                <Star size={8.5} className={editTargetSection === 'stock' ? 'fill-current text-white' : 'text-amber-500'} />
                                <span>{language === 'JP' ? 'ストック' : 'STOCK'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSwitchEditTargetSection('bookmarks')}
                                className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer ${
                                  editTargetSection === 'bookmarks'
                                    ? 'bg-accent-bg text-white font-bold'
                                    : 'text-text-dim hover:text-text-bright'
                                }`}
                              >
                                <Bookmark size={8.5} className={editTargetSection === 'bookmarks' ? 'text-white' : 'text-text-dim'} />
                                <span>{language === 'JP' ? 'ブックマーク' : 'BM'}</span>
                              </button>
                            </div>
                            {editTargetSection === 'stock' ? (
                              <select
                                value={editCategoryId}
                                onChange={(e) => setEditCategoryId(e.target.value)}
                                className="flex-1 min-w-[140px] bg-input-bg border border-border-main text-text-bright text-[11px] px-2 py-0.5 outline-none font-mono truncate cursor-pointer"
                              >
                                {stockCategories.map(c => (
                                  <option key={c.id} value={c.id}>{getStockCategoryOptionLabel(c, stockRoot, categories, language)}</option>
                                ))}
                              </select>
                            ) : (
                              <select
                                value={editCategoryId}
                                onChange={(e) => setEditCategoryId(e.target.value)}
                                className="flex-1 min-w-[140px] bg-input-bg border border-border-main text-text-bright text-[11px] px-2 py-0.5 outline-none font-mono truncate cursor-pointer"
                              >
                                <option value="">{t.unassigned}</option>
                                {bookmarkCategories.map(c => (
                                  <option key={c.id} value={c.id}>{getCategoryIndentedLabel(c, categories)}</option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                            <button
                              type="button"
                              onClick={() => saveEdit(nb.id)}
                              className="bg-border-light text-text-bright hover:bg-white hover:text-black px-3 py-1 text-[10px] font-mono font-bold transition-colors cursor-pointer"
                            >
                              {t.save}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              className="border border-border-main text-text-dim hover:text-text-bright px-2.5 py-1 text-[10px] font-mono transition-colors cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* ノードタイトル・リンク（タイトル前にクリック可能な大きめマークを表示） */}
                        <div className="flex-1 min-w-[140px] flex items-center gap-2 overflow-hidden pr-3">
                          <button
                            type="button"
                            onClick={(e) => openMarkPicker(e, 'single', nb.id)}
                            className={`w-7 h-7 flex items-center justify-center shrink-0 border transition-colors cursor-pointer rounded-xs ${
                              effectiveMark
                                ? 'bg-base-bg border-border-light/80 hover:border-text-bright shadow-2xs'
                                : 'bg-base-bg text-text-normal border-border-main/50 hover:border-border-light hover:text-text-bright'
                            }`}
                            title={
                              effectiveMark && markPreset
                                ? `${language === 'JP' ? 'マーク変更' : 'Change mark'}: ${language === 'JP' ? markPreset.labelJa : markPreset.labelEn}`
                                : (language === 'JP' ? 'クリックしてマークを選択' : 'Click to set mark')
                            }
                          >
                            {effectiveMark ? (
                              <MarkIcon markId={effectiveMark} size={18} colorMode={markColorMode} customColors={customMarkColors} monoColor={customMonoColor} />
                            ) : nb.isShortcut ? (
                              <Link2 size={12} className="text-text-bright font-bold" />
                            ) : (
                              <FileText size={12} />
                            )}
                          </button>
                          <div className="flex items-center gap-1.5 overflow-hidden flex-1 group/edit min-w-0">
                            {nb.isShortcut && (
                              <span 
                                className="text-[8.5px] px-1.5 py-0.5 bg-border-main/30 text-text-bright font-mono font-bold border border-border-light/60 rounded-xs flex items-center gap-1 shrink-0" 
                                title={language === 'JP' ? `ショートカット (本体: ${effectiveNb.title})` : `Shortcut (Target: ${effectiveNb.title})`}
                              >
                                <Link2 size={9.5} />
                                <span>{language === 'JP' ? 'ショートカット' : 'SHORTCUT'}</span>
                              </span>
                            )}
                            <a 
                              href={effectiveNb.url}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => handleOpenLink(e, effectiveNb.url)}
                              style={{ fontSize: `${linkFontSize}px` }}
                              className="text-text-bright hover:underline truncate font-bold transition-colors cursor-pointer"
                              title={language === 'JP' ? `${effectiveNb.title} (${effectiveNb.url})` : `${effectiveNb.title} (${effectiveNb.url})`}
                            >
                              {effectiveNb.title}
                            </a>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setShortcutTargetNb(effectiveNb);
                              }}
                              className="text-text-dim hover:text-text-bright opacity-0 group-hover/edit:opacity-100 transition-opacity p-0.5 shrink-0 cursor-pointer"
                              title={language === 'JP' ? 'このブックマークのショートカットを作成' : 'Create shortcut for this bookmark'}
                            >
                              <Link2 size={11} />
                            </button>
                            <button 
                                onClick={(e) => startEdit(e, nb)}
                                className="text-text-dim hover:text-text-bright opacity-0 group-hover/edit:opacity-100 transition-opacity p-1 shrink-0 cursor-pointer"
                                title="Edit Title"
                            >
                                <Pencil size={11} />
                            </button>
                          </div>
                        </div>

                        {/* ソース */}
                        <div 
                          style={{ width: `${columnWidths.source}px` }} 
                          className="shrink-0 hidden md:flex items-center gap-1.5 text-[10px] text-text-dim truncate font-mono px-2"
                          title={host}
                        >
                          <Database size={10} className="shrink-0 text-text-dim" />
                          <span className="truncate">{host}</span>
                        </div>

                        {/* タイムスタンプ */}
                        <div 
                          style={{ width: `${columnWidths.timestamp}px` }} 
                          className="shrink-0 hidden sm:block text-right text-text-dim text-[10px] font-mono px-2 truncate"
                          title={formatFullDateTime(nb.createdAt)}
                        >
                          {columnWidths.timestamp >= 118 ? formatDateTime(nb.createdAt) : formatDate(nb.createdAt)}
                        </div>

                        {/* ディレクトリ */}
                        <div 
                          style={{ width: `${columnWidths.directory}px` }} 
                          className="shrink-0 hidden lg:block text-right text-text-dim text-[10px] truncate px-2"
                          title={getCategoryName(nb.categoryId)}
                        >
                          <span className="hover:text-text-normal truncate block">
                            {getCategoryShortName(nb.categoryId)}
                          </span>
                        </div>

                        {/* 権限 / 操作（ブラウザ右端枠にピッタリ固定） */}
                        <div className="shrink-0 flex items-center justify-end gap-1 text-text-dim text-[10px] font-bold pr-1">
                          {/* 配色カラーピッカー */}
                          <div className="relative shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setActiveColorPickerId(prev => prev === nb.id ? null : nb.id);
                              }}
                              className="p-1.5 transition-all border border-transparent text-text-dim hover:text-text-bright hover:border-border-light/60 hover:bg-border-main/30 cursor-pointer rounded-xs"
                              title={language === 'JP' ? '配色カラーラベルの変更' : 'Set Color'}
                            >
                              <Palette size={11} style={{ color: preset ? preset.color : undefined }} />
                            </button>

                            {/* カラーポップオーバー */}
                            {activeColorPickerId === nb.id && (
                              <div 
                                className="absolute right-0 top-full mt-1 w-48 bg-panel-bg border-2 border-border-light shadow-2xl z-50 p-2 rounded-xs font-mono text-[10px]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="text-[9px] text-text-dim font-bold border-b border-border-main pb-1 mb-1.5 flex items-center justify-between">
                                  <span>{language === 'JP' ? '配色カラーラベル' : 'COLOR LABEL'}</span>
                                  <button type="button" onClick={() => setActiveColorPickerId(null)} className="text-text-dim hover:text-text-bright p-0.5">
                                    <X size={10} />
                                  </button>
                                </div>

                                <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                                  {(colorPresets || []).map(p => {
                                    const isCurrent = (effectiveColor || 'none') === p.id;
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                          onUpdate(nb.id, { color: p.id === 'none' ? undefined : p.id });
                                          setActiveColorPickerId(null);
                                        }}
                                        className={`flex items-center justify-between p-1 rounded-xs transition-colors cursor-pointer text-left ${
                                          isCurrent ? 'bg-accent-bg text-accent-text font-bold' : 'hover:bg-base-bg text-text-normal hover:text-text-bright'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/30" 
                                            style={{ backgroundColor: p.color }}
                                          />
                                          <span className="truncate text-[9.5px]">{p.name}</span>
                                        </div>
                                        {isCurrent && <Check size={11} className="shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={(e) => startEdit(e, nb)}
                            className="p-1.5 transition-all border border-transparent text-text-dim hover:text-text-bright hover:border-border-light/60 hover:bg-border-main/30 cursor-pointer rounded-xs"
                            title={t.edit || "編集"}
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleRowDeleteClick(e, nb.id)}
                            className={`p-1.5 transition-all border cursor-pointer rounded-xs ${
                              confirmRowDeleteId === nb.id
                                ? 'bg-red-900/60 text-red-200 border-red-500 font-bold px-2 animate-pulse'
                                : 'border-transparent text-text-dim/50 hover:text-[#ff7b72] hover:border-red-500/30 hover:bg-red-950/20'
                            }`}
                            title={confirmRowDeleteId === nb.id ? t.confirmDeleteRow : t.delete}
                          >
                            {confirmRowDeleteId === nb.id ? (
                              <span className="flex items-center gap-1 text-[9px] text-red-200 font-mono">
                                <Trash2 size={11} className="shrink-0 animate-bounce" />
                                {t.confirmDeleteRow}
                              </span>
                            ) : (
                              <Trash2 size={12} className="shrink-0" />
                            )}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
              </div>

              {/* さらに読み込むボタン & 表示件数サマリー */}
              {visibleCount < filteredNotebooks.length && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-3 mt-3 bg-panel-bg border border-border-main text-[11px]">
                  <span className="text-text-dim font-mono">
                    {t.showingCount}: <strong className="text-text-bright font-bold">{displayedNotebooks.length}</strong> / {filteredNotebooks.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(prev => Math.min(prev + 100, filteredNotebooks.length))}
                    className="px-4 py-1.5 bg-border-main hover:bg-border-light text-text-bright font-bold tracking-wider transition-colors cursor-pointer text-[10px]"
                  >
                    {t.loadMore}
                  </button>
                </div>
              )}
            </div>
          ) : (
            /* カード型表示（K-Navigatorスタイルのカードグリッド） */
            <div className="flex flex-col pb-6">
              <div 
                className="grid gap-3.5 pt-1" 
                style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize}px, 1fr))` }}
              >
                {displayedNotebooks.map((nb) => {
                  const effectiveNb = (nb.isShortcut && nb.targetId) 
                    ? (allNotebooksMap.get(nb.targetId) || nb) 
                    : nb;
                  const host = getHostname(effectiveNb.url);
                  const isSelected = selectedIds.has(nb.id);
                  const isEditing = editingId === nb.id;
                  const catName = getCategoryName(nb.categoryId);
                  const isCopied = copiedId === nb.id;
                  const effectiveColor = nb.color || effectiveNb.color;
                  const preset = getColorPresetById(effectiveColor, colorPresets);
                  const effectiveMark = nb.mark || effectiveNb.mark;
                  const markPreset = getMarkPresetById(effectiveMark);

                  const isDragging = draggingId === nb.id;
                  const isDragOver = dragOverId === nb.id;

                  return (
                    <div
                      key={nb.id}
                      draggable={!editingId && sortOrder === 'manual'}
                      onDragStart={(e) => handleDragStart(e, nb.id)}
                      onDragOver={(e) => handleDragOver(e, nb.id)}
                      onDragLeave={(e) => handleDragLeave(e, nb.id)}
                      onDrop={(e) => handleDrop(e, nb.id)}
                      onDragEnd={handleDragEnd}
                      className={`border transition-all p-3.5 flex flex-col justify-between group/card relative rounded-xs select-none cursor-pointer ${
                        isSelected 
                          ? 'border-border-light bg-border-main/20 ring-1 ring-border-light shadow-md' 
                          : 'border-border-main hover:border-border-light hover:bg-border-main/10'
                      } ${
                        isDragging ? 'opacity-40 bg-border-main/30 border-dashed border-border-light' : ''
                      } ${
                        isDragOver ? 'ring-2 ring-text-bright border-text-bright bg-border-main/30 scale-[1.01]' : ''
                      }`}
                      style={{
                        backgroundColor: (showColors && showCardColors && preset) ? preset.bgStyle : undefined,
                        borderColor: (showColors && showCardColors && preset) ? preset.borderStyle : undefined
                      }}
                      onClick={(e) => handleRowClick(nb.id, e)}
                    >
                      {/* 上部ヘッダー: ドラッグハンドル + チェックボックス + ドメインバッジ + アクションボタン群 */}
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {/* ドラッグハンドル */}
                            <div
                              className="p-1 -ml-1 text-text-dim/40 hover:text-text-bright group-hover/card:text-text-dim transition-colors cursor-grab active:cursor-grabbing shrink-0"
                              title={language === 'JP' ? 'ドラッグして並び替え' : 'Drag to reorder'}
                              onClick={(e) => e.stopPropagation()}
                            >
                              <GripVertical size={13} />
                            </div>

                            {/* 選択チェックボックス */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleSelect(nb.id, e);
                              }}
                              onDragStart={(e) => e.stopPropagation()}
                              className="text-text-dim hover:text-text-bright transition-colors cursor-pointer shrink-0"
                              title={isSelected ? (language === 'JP' ? '選択解除' : "Deselect") : (language === 'JP' ? '選択（Shift+クリックで範囲複数選択）' : "Select (Shift+Click for range)")}
                            >
                              {isSelected ? <CheckSquare size={13} className="text-text-bright" /> : <Square size={13} />}
                            </button>

                            {/* ドメイン/ホスト名バッジ */}
                            <div 
                              className="flex items-center gap-1.5 px-2 py-0.5 bg-input-bg border border-border-main rounded-xs text-[10px] font-mono font-bold text-text-bright truncate max-w-[140px] shadow-xs"
                              title={host}
                            >
                              <img 
                                src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=32`} 
                                alt="" 
                                className="w-3.5 h-3.5 shrink-0 object-contain"
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                              />
                              <span className="truncate text-text-bright">{host}</span>
                            </div>
                          </div>

                          {/* アクションボタングループ */}
                          <div className="flex items-center gap-0.5 shrink-0 relative" onDragStart={(e) => e.stopPropagation()}>
                            {/* マーク設定ボタン */}
                            <button
                              type="button"
                              onClick={(e) => openMarkPicker(e, 'single', nb.id)}
                              className="p-1 text-text-dim hover:text-text-bright hover:bg-border-main/50 transition-colors rounded-xs cursor-pointer"
                              title={
                                effectiveMark && markPreset
                                  ? `${language === 'JP' ? 'マーク変更' : 'Change mark'}: ${language === 'JP' ? markPreset.labelJa : markPreset.labelEn}`
                                  : (language === 'JP' ? 'マークを設定' : 'Set Mark')
                              }
                            >
                              {effectiveMark ? <MarkIcon markId={effectiveMark} size={13} colorMode={markColorMode} customColors={customMarkColors} monoColor={customMonoColor} /> : <Star size={12} />}
                            </button>

                            {/* 配色カラーラベル設定ボタン */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setActiveColorPickerId(prev => prev === nb.id ? null : nb.id);
                              }}
                              className="p-1 text-text-dim hover:text-text-bright hover:bg-border-main/50 transition-colors rounded-xs cursor-pointer"
                              title={language === 'JP' ? 'カード背景色・カラーラベルの選択' : 'Set Card Color'}
                            >
                              <Palette size={12} style={{ color: preset ? preset.color : undefined }} />
                            </button>

                            {/* ショートカット作成ボタン */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setShortcutTargetNb(effectiveNb);
                              }}
                              className="p-1 text-text-dim hover:text-text-bright hover:bg-border-main/50 transition-colors rounded-xs cursor-pointer"
                              title={language === 'JP' ? 'ショートカット作成' : 'Create Shortcut'}
                            >
                              <Link2 size={12} />
                            </button>

                            {/* URLコピー */}
                            <button
                              type="button"
                              onClick={(e) => handleCopyUrl(e, nb.id, effectiveNb.url)}
                              className="p-1 text-text-dim hover:text-text-bright hover:bg-border-main/50 transition-colors rounded-xs cursor-pointer"
                              title={isCopied ? t.copied : t.copyUrl}
                            >
                              {isCopied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                            </button>

                            {/* 編集 */}
                            <button
                              type="button"
                              onClick={(e) => startEdit(e, nb)}
                              className="p-1 text-text-dim hover:text-text-bright hover:bg-border-main/50 transition-colors rounded-xs cursor-pointer"
                              title={t.edit}
                            >
                              <Pencil size={12} />
                            </button>

                            {/* 削除 */}
                            <button
                              type="button"
                              onClick={(e) => handleRowDeleteClick(e, nb.id)}
                              className={`p-1 transition-all rounded-xs cursor-pointer ${
                                confirmRowDeleteId === nb.id
                                  ? 'bg-red-900/60 text-red-200 border border-red-500 animate-pulse px-1.5'
                                  : 'text-text-dim hover:text-red-400 hover:bg-red-950/20'
                              }`}
                              title={confirmRowDeleteId === nb.id ? t.confirmDeleteRow : t.delete}
                            >
                              {confirmRowDeleteId === nb.id ? (
                                <span className="flex items-center gap-0.5 text-[9px] text-red-200 font-mono font-bold">
                                  <Trash2 size={11} className="shrink-0" />
                                  <span>{t.confirmDeleteRow}</span>
                                </span>
                              ) : (
                                <Trash2 size={12} />
                              )}
                            </button>

                            {/* カラーポップオーバー: アクションボタングループ右端基準で下部に展開（左端が画面外にクリップされない） */}
                            {activeColorPickerId === nb.id && (
                              <div 
                                className="absolute right-0 top-full mt-1.5 w-48 bg-panel-bg border-2 border-border-light shadow-2xl z-50 p-2 rounded-xs font-mono text-[10px]"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="text-[9px] text-text-dim font-bold border-b border-border-main pb-1 mb-1.5 flex items-center justify-between">
                                  <span>{language === 'JP' ? '配色カラーラベル' : 'COLOR LABEL'}</span>
                                  <button type="button" onClick={() => setActiveColorPickerId(null)} className="text-text-dim hover:text-text-bright p-0.5">
                                    <X size={10} />
                                  </button>
                                </div>

                                <div className="flex flex-col gap-1 max-h-48 overflow-y-auto">
                                  {(colorPresets || []).map(p => {
                                    const isCurrent = (effectiveColor || 'none') === p.id;
                                    return (
                                      <button
                                        key={p.id}
                                        type="button"
                                        onClick={() => {
                                          onUpdate(nb.id, { color: p.id === 'none' ? undefined : p.id });
                                          setActiveColorPickerId(null);
                                        }}
                                        className={`flex items-center justify-between p-1 rounded-xs transition-colors cursor-pointer text-left ${
                                          isCurrent ? 'bg-accent-bg text-accent-text font-bold' : 'hover:bg-base-bg text-text-normal hover:text-text-bright'
                                        }`}
                                      >
                                        <div className="flex items-center gap-1.5 min-w-0">
                                          <span 
                                            className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/30" 
                                            style={{ backgroundColor: p.color }}
                                          />
                                          <span className="truncate text-[9.5px]">{p.name}</span>
                                        </div>
                                        {isCurrent && <Check size={11} className="shrink-0" />}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* タイトル & リンク編集 / 通常表示エリア */}
                        {isEditing ? (
                          <div className="flex flex-col gap-2 p-2 bg-input-bg border border-border-light rounded-xs mb-3" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-col gap-0.5">
                              <label className="text-[9px] font-mono text-text-dim font-bold">{t.editTitleLabel}</label>
                              <input
                                type="text"
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                className="w-full bg-base-bg border border-border-main focus:border-border-light text-text-bright px-2 py-1 text-[12px] font-bold outline-none font-sans"
                                placeholder="Title"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveEdit(nb.id);
                                  if (e.key === 'Escape') cancelEdit();
                                }}
                              />
                            </div>

                            <div className="flex flex-col gap-0.5">
                              <label className="text-[9px] font-mono text-text-dim font-bold">{t.editUrlLabel}</label>
                              <input
                                type="text"
                                value={editUrl}
                                onChange={(e) => setEditUrl(e.target.value)}
                                className="w-full bg-base-bg border border-border-main focus:border-border-light text-text-bright px-2 py-1 text-[11px] font-mono outline-none"
                                placeholder="https://..."
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') saveEdit(nb.id);
                                  if (e.key === 'Escape') cancelEdit();
                                }}
                              />
                            </div>

                            <div className="flex flex-col gap-1">
                              <div className="flex items-center justify-between gap-1">
                                <label className="text-[9px] font-mono text-text-dim font-bold">{t.editFolderLabel}</label>
                                <div className="inline-flex bg-panel-bg border border-border-main rounded-2xs text-[8px] font-mono overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchEditTargetSection('stock')}
                                    disabled={!stockRoot}
                                    className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer disabled:opacity-40 ${
                                      editTargetSection === 'stock'
                                        ? 'bg-accent-bg text-white font-bold'
                                        : 'text-text-dim hover:text-text-bright'
                                    }`}
                                  >
                                    <Star size={8} className={editTargetSection === 'stock' ? 'fill-current text-white' : 'text-amber-500'} />
                                    <span>{language === 'JP' ? 'ストック' : 'STOCK'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSwitchEditTargetSection('bookmarks')}
                                    className={`px-1.5 py-0.5 flex items-center gap-0.5 transition-colors cursor-pointer ${
                                      editTargetSection === 'bookmarks'
                                        ? 'bg-accent-bg text-white font-bold'
                                        : 'text-text-dim hover:text-text-bright'
                                    }`}
                                  >
                                    <Bookmark size={8} className={editTargetSection === 'bookmarks' ? 'text-white' : 'text-text-dim'} />
                                    <span>{language === 'JP' ? 'BM' : 'BM'}</span>
                                  </button>
                                </div>
                              </div>
                              {editTargetSection === 'stock' ? (
                                <select
                                  value={editCategoryId}
                                  onChange={(e) => setEditCategoryId(e.target.value)}
                                  className="w-full bg-base-bg border border-border-main text-text-bright text-[10px] px-1.5 py-1 outline-none font-mono truncate font-bold cursor-pointer"
                                >
                                  {stockCategories.map(c => (
                                    <option key={c.id} value={c.id}>{getStockCategoryOptionLabel(c, stockRoot, categories, language)}</option>
                                  ))}
                                </select>
                              ) : (
                                <select
                                  value={editCategoryId}
                                  onChange={(e) => setEditCategoryId(e.target.value)}
                                  className="w-full bg-base-bg border border-border-main text-text-bright text-[10px] px-1.5 py-1 outline-none font-mono truncate font-bold cursor-pointer"
                                >
                                  <option value="">{t.unassigned}</option>
                                  {bookmarkCategories.map(c => (
                                    <option key={c.id} value={c.id}>{getCategoryIndentedLabel(c, categories)}</option>
                                  ))}
                                </select>
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-border-main/50">
                              <button
                                type="button"
                                onClick={() => saveEdit(nb.id)}
                                className="bg-border-light text-white px-2.5 py-1 text-[10px] font-mono font-bold hover:bg-white hover:text-black transition-colors cursor-pointer"
                              >
                                {t.save}
                              </button>
                              <button
                                type="button"
                                onClick={cancelEdit}
                                className="border border-border-main text-text-dim hover:text-text-bright px-2 py-1 text-[10px] font-mono cursor-pointer"
                              >
                                {t.cancel}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            {/* タイトルエリア（マークがある場合はタイトル前に大きめ表示） */}
                            <div className="mb-3">
                              {nb.isShortcut && (
                                <span 
                                  className="inline-flex items-center gap-1 text-[8.5px] px-1.5 py-0.5 bg-border-main/30 text-text-bright font-mono font-bold border border-border-light/60 rounded-xs mb-1" 
                                  title={language === 'JP' ? `ショートカット (本体: ${effectiveNb.title})` : `Shortcut (Target: ${effectiveNb.title})`}
                                >
                                  <Link2 size={9.5} />
                                  <span>{language === 'JP' ? 'ショートカット' : 'SHORTCUT'}</span>
                                </span>
                              )}
                              <div className="flex items-start gap-2">
                                {effectiveMark && (
                                  <button
                                    type="button"
                                    onClick={(e) => openMarkPicker(e, 'single', nb.id)}
                                    className="mt-0.5 p-1 bg-base-bg border border-border-light/80 hover:border-text-bright rounded-xs shrink-0 cursor-pointer transition-colors shadow-2xs"
                                    title={markPreset ? `${language === 'JP' ? 'マーク変更' : 'Change mark'}: ${language === 'JP' ? markPreset.labelJa : markPreset.labelEn}` : undefined}
                                  >
                                    <MarkIcon markId={effectiveMark} size={19} colorMode={markColorMode} customColors={customMarkColors} monoColor={customMonoColor} />
                                  </button>
                                )}
                                <a
                                  href={effectiveNb.url}
                                  onClick={(e) => handleOpenLink(e, effectiveNb.url)}
                                  draggable={false}
                                  onDragStart={(e) => e.preventDefault()}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  style={{ fontSize: `${linkFontSize}px` }}
                                  className="font-bold text-text-bright hover:underline line-clamp-2 leading-snug cursor-pointer transition-colors block flex-1 min-w-0"
                                  title={effectiveNb.title}
                                >
                                  {effectiveNb.title}
                                </a>
                              </div>
                            </div>

                            {/* 詳細メタ情報（URL & 所属フォルダ） */}
                            <div className="flex flex-col gap-1.5 mb-4 text-[10px] font-mono text-text-dim">
                              {/* URL表示 */}
                              <div className="flex items-center gap-1.5 text-text-bright truncate" title={effectiveNb.url}>
                                <Globe size={11} className="shrink-0 text-text-dim" />
                                <span className="truncate text-[10px] select-all font-medium text-text-bright">{effectiveNb.url}</span>
                              </div>

                              {/* 所属フォルダ */}
                              <div className="flex items-center gap-1.5 text-text-dim/80 truncate" title={catName}>
                                <Folder size={11} className="shrink-0 text-text-dim/60" />
                                <span className="truncate text-[10px]">{catName}</span>
                              </div>
                            </div>
                          </>
                        )}
                      </div>

                      {/* フッター行: カラーラベル + 日付 + OPEN → ボタン */}
                      <div className="pt-2.5 border-t border-border-main/50 flex items-center justify-between text-[10px] font-mono">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {showColors && showCardColors && preset && (
                            <span 
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[8.5px] font-mono font-bold rounded-xs border shadow-2xs shrink-0 truncate max-w-[100px]"
                              style={{ backgroundColor: preset.bgStyle, color: preset.color, borderColor: preset.borderStyle }}
                              title={preset.name}
                            >
                              <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: preset.color }} />
                              <span className="truncate">{preset.name}</span>
                            </span>
                          )}
                          <span className="text-text-dim text-[9px] shrink-0" title={formatFullDateTime(nb.createdAt)}>
                            {formatDateTime(nb.createdAt)}
                          </span>
                        </div>

                        {/* OPEN → ボタン */}
                        <button
                          type="button"
                          onClick={(e) => handleOpenLink(e as any, effectiveNb.url)}
                          onDragStart={(e) => e.stopPropagation()}
                          className="flex items-center gap-1 text-text-bright hover:underline font-mono font-bold text-[10px] tracking-wider transition-colors cursor-pointer"
                          title={language === 'JP' ? 'リンクを開く' : 'Open Link'}
                        >
                          <span>{t.openLinkBtn}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* さらに読み込むボタン & 表示件数サマリー */}
              {visibleCount < filteredNotebooks.length && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2 p-3 mt-3 bg-panel-bg border border-border-main text-[11px]">
                  <span className="text-text-dim font-mono">
                    {t.showingCount}: <strong className="text-text-bright font-bold">{displayedNotebooks.length}</strong> / {filteredNotebooks.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(prev => Math.min(prev + 100, filteredNotebooks.length))}
                    className="px-4 py-1.5 bg-border-main hover:bg-border-light text-text-bright font-bold tracking-wider transition-colors cursor-pointer text-[10px]"
                  >
                    {t.loadMore}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

      {/* マーク選択 ＆ 色カスタマイズ ポップオーバー */}
      {markPickerState && (() => {
        const singleTarget = markPickerState.mode === 'single' && markPickerState.targetId
          ? (allNotebooksMap.get(markPickerState.targetId) || notebooks.find(n => n.id === markPickerState.targetId))
          : undefined;
        const singleResolved = (singleTarget?.isShortcut && singleTarget?.targetId)
          ? (allNotebooksMap.get(singleTarget.targetId) || singleTarget)
          : singleTarget;
        const currentSingleMark = singleTarget?.mark || singleResolved?.mark;
        const isBulkEmpty = markPickerState.mode === 'bulk' && selectedIds.size === 0;
        const activeEditingPreset = getMarkPresetById(editingColorMarkId) || MARK_PRESETS[0];
        const activeEditingColor = resolveMarkColor(activeEditingPreset.id, 'preset', customMarkColors);
        const activeThemeLabel =
          theme === 'dark' ? 'NAVY' :
          theme === 'black' ? 'BLACK' :
          theme === 'paper' ? 'PAPER' :
          theme === 'pink' ? 'PINK' :
          theme === 'light' ? 'LIGHT' :
          theme === 'gray' ? 'GRAY' :
          theme === 'red' ? 'RED' : String(theme).toUpperCase();
        const isLightSurfaceTheme = theme === 'light' || theme === 'paper' || theme === 'gray';

        return (
          <div
            ref={markPopoverRef}
            style={{ top: `${markPickerState.top}px`, left: `${markPickerState.left}px` }}
            className="fixed z-[100] w-[248px] max-h-[calc(100vh-16px)] overflow-y-auto bg-panel-bg border-2 border-border-light shadow-2xl rounded-xs p-2.5 font-mono select-none animate-in fade-in duration-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-main pb-1.5 mb-2 gap-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[11px] font-bold text-text-bright truncate">
                  {isEditingMarkColors
                    ? (language === 'JP' ? 'マーク色を変更' : 'Mark Colors')
                    : (language === 'JP' ? 'マークを選択' : 'Select Mark')}
                </span>
                {!isEditingMarkColors && markPickerState.mode === 'bulk' && selectedIds.size > 0 && (
                  <span className="text-[9px] px-1.5 py-0.2 bg-border-light text-white font-bold rounded-2xs shrink-0">
                    {language === 'JP' ? `${selectedIds.size}件` : `${selectedIds.size}`}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onSetMarkColorMode && (
                  <button
                    type="button"
                    onClick={() => onSetMarkColorMode(markColorMode === 'theme' ? 'preset' : 'theme')}
                    className={`px-1.5 py-0.5 border text-[8.5px] font-bold rounded-2xs cursor-pointer transition-colors ${
                      markColorMode === 'theme'
                        ? 'bg-border-light text-white border-border-light'
                        : 'bg-base-bg border-border-main text-text-dim hover:text-text-bright'
                    }`}
                    title={language === 'JP' ? 'テーマ連動単色（Light=黒 / Black=白）と個別カラーを切替' : 'Toggle theme monochrome / custom color'}
                  >
                    {markColorMode === 'theme'
                      ? (language === 'JP' ? '単色' : 'MONO')
                      : (language === 'JP' ? '個別' : 'COLOR')}
                  </button>
                )}
                {onUpdateMarkColor && (
                  <button
                    type="button"
                    onClick={() => setIsEditingMarkColors(prev => !prev)}
                    className={`p-1 border rounded-2xs cursor-pointer transition-colors ${
                      isEditingMarkColors
                        ? 'bg-border-light text-white border-border-light'
                        : 'bg-base-bg border-border-main text-text-dim hover:text-text-bright'
                    }`}
                    title={language === 'JP' ? '各マークの色をカスタマイズ' : 'Edit mark colors'}
                  >
                    <Palette size={10} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMarkPickerState(null)}
                  className="text-text-dim hover:text-text-bright p-0.5 cursor-pointer"
                  title={t.closeForm}
                >
                  <X size={11} />
                </button>
              </div>
            </div>

            {!isEditingMarkColors && isBulkEmpty && (
              <div className="mb-2 px-2 py-1.5 bg-base-bg border border-border-main text-[9px] text-text-dim leading-snug">
                {language === 'JP'
                  ? '※一覧でチェック選択してから選ぶか、各タイトル横のアイコンをクリックしてください。'
                  : 'Select items first, or click the icon next to any title.'}
              </div>
            )}

            {isEditingMarkColors && (
              <div className="mb-2 px-2 py-1 bg-base-bg border border-border-main text-[9px] text-text-dim leading-snug">
                {markColorMode === 'theme'
                  ? (language === 'JP'
                      ? `単色モード（${activeThemeLabel}）：このテーマ専用の12マーク統一色を保存します`
                      : `Mono (${activeThemeLabel}): saved separately per theme for all 12 marks`)
                  : (language === 'JP'
                      ? '色を変更したいマークを下の12個から選択してください：'
                      : 'Click a mark below to change its individual color:')}
              </div>
            )}

            <div className="grid grid-cols-4 gap-1.5">
              {MARK_PRESETS.map(m => {
                const isSelectedMark = isEditingMarkColors
                  ? (markColorMode === 'preset' && editingColorMarkId === m.id)
                  : (markPickerState.mode === 'single' && currentSingleMark === m.id);
                const disabledBtn = !isEditingMarkColors && isBulkEmpty;

                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={disabledBtn}
                    onClick={() => {
                      if (isEditingMarkColors) {
                        if (markColorMode === 'preset') {
                          setEditingColorMarkId(m.id);
                        }
                      } else {
                        handleApplyMark(m.id);
                      }
                    }}
                    className={`h-10 flex items-center justify-center border rounded-xs transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      isSelectedMark
                        ? 'bg-base-bg border-text-bright ring-2 ring-border-light shadow-xs'
                        : 'bg-base-bg border-border-main hover:border-border-light hover:bg-border-main/20'
                    }`}
                    title={language === 'JP' ? m.labelJa : m.labelEn}
                  >
                    <MarkIcon
                      markId={m.id}
                      size={20}
                      colorMode={markColorMode}
                      customColors={customMarkColors}
                      monoColor={customMonoColor}
                    />
                  </button>
                );
              })}
            </div>

            {isEditingMarkColors && (onUpdateMarkColor || onUpdateMonoColor) ? (
              markColorMode === 'theme' ? (
                <div className="mt-2.5 pt-2 border-t border-border-main flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[9.5px]">
                    <div className="flex items-center gap-1.5 font-bold text-text-bright min-w-0">
                      <span
                        className="w-3.5 h-3.5 rounded-2xs border border-border-light shrink-0"
                        style={{ backgroundColor: customMonoColor || 'var(--theme-text-bright)' }}
                      />
                      <span className="truncate">
                        {language === 'JP' ? `統一色 (${activeThemeLabel})` : `Mono (${activeThemeLabel})`}
                      </span>
                      <span className="text-[8.5px] text-text-dim font-normal shrink-0">
                        {customMonoColor ? customMonoColor : (language === 'JP' ? 'テーマ自動' : 'AUTO')}
                      </span>
                    </div>
                    {onUpdateMonoColor && (
                      <button
                        type="button"
                        onClick={() => onUpdateMonoColor(null)}
                        className={`text-[8.5px] px-1.5 py-0.5 border rounded-2xs cursor-pointer shrink-0 ${
                          !customMonoColor
                            ? 'bg-border-light text-white border-border-light font-bold'
                            : 'bg-base-bg border-border-main text-text-dim hover:text-text-bright'
                        }`}
                        title={
                          language === 'JP'
                            ? `このテーマ（${activeThemeLabel}）の色をテーマ自動（Lightは黒・Blackは白など）に戻す`
                            : `Reset ${activeThemeLabel} theme to auto color`
                        }
                      >
                        {language === 'JP' ? 'テーマ自動' : 'THEME AUTO'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {MARK_COLOR_SWATCHES.map(hex => {
                      const isActiveHex = customMonoColor?.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateMonoColor?.(hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-2xs border cursor-pointer transition-transform hover:scale-110 ${
                            isActiveHex
                              ? 'ring-2 ring-text-bright border-panel-bg'
                              : 'border-border-light/60'
                          }`}
                          title={hex}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-text-dim cursor-pointer">
                      <span>{language === 'JP' ? '自由配色:' : 'Custom:'}</span>
                      <input
                        type="color"
                        value={
                          customMonoColor && customMonoColor.startsWith('#')
                            ? customMonoColor
                            : (isLightSurfaceTheme ? '#000000' : '#ffffff')
                        }
                        onChange={(e) => onUpdateMonoColor?.(e.target.value)}
                        className="w-7 h-5 p-0 border border-border-main bg-transparent cursor-pointer"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsEditingMarkColors(false)}
                      className="px-2.5 py-1 bg-border-light text-white font-bold text-[9px] rounded-xs cursor-pointer hover:opacity-90"
                    >
                      {language === 'JP' ? '選択に戻る' : 'DONE'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 pt-2 border-t border-border-main flex flex-col gap-2">
                  <div className="flex items-center justify-between text-[9.5px]">
                    <div className="flex items-center gap-1.5 font-bold text-text-bright">
                      <MarkIcon
                        markId={activeEditingPreset.id}
                        size={14}
                        colorMode="preset"
                        customColors={customMarkColors}
                      />
                      <span>{language === 'JP' ? activeEditingPreset.labelJa : activeEditingPreset.labelEn}</span>
                      <span className="text-[8.5px] text-text-dim font-normal">{activeEditingColor}</span>
                    </div>
                    {onResetMarkColors && (
                      <button
                        type="button"
                        onClick={() => onResetMarkColors()}
                        className="text-[8.5px] px-1.5 py-0.5 border border-border-main bg-base-bg text-text-dim hover:text-text-bright rounded-2xs cursor-pointer"
                        title={language === 'JP' ? '全マークの色を初期値に戻す' : 'Reset all mark colors'}
                      >
                        {language === 'JP' ? '初期色へ' : 'RESET'}
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {MARK_COLOR_SWATCHES.map(hex => {
                      const isActiveHex = activeEditingColor.toLowerCase() === hex.toLowerCase();
                      return (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateMarkColor?.(activeEditingPreset.id, hex)}
                          style={{ backgroundColor: hex }}
                          className={`w-6 h-6 rounded-2xs border cursor-pointer transition-transform hover:scale-110 ${
                            isActiveHex
                              ? 'ring-2 ring-text-bright border-panel-bg'
                              : 'border-border-light/60'
                          }`}
                          title={hex}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <label className="flex items-center gap-1.5 text-[9px] text-text-dim cursor-pointer">
                      <span>{language === 'JP' ? '自由配色:' : 'Custom:'}</span>
                      <input
                        type="color"
                        value={activeEditingColor.startsWith('#') ? activeEditingColor : '#ef4444'}
                        onChange={(e) => onUpdateMarkColor?.(activeEditingPreset.id, e.target.value)}
                        className="w-7 h-5 p-0 border border-border-main bg-transparent cursor-pointer"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsEditingMarkColors(false)}
                      className="px-2.5 py-1 bg-border-light text-white font-bold text-[9px] rounded-xs cursor-pointer hover:opacity-90"
                    >
                      {language === 'JP' ? '選択に戻る' : 'DONE'}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <button
                type="button"
                disabled={isBulkEmpty}
                onClick={() => handleApplyMark(undefined)}
                className="mt-2.5 w-full py-1.5 flex items-center justify-center gap-1.5 border border-red-500/45 bg-red-500/10 hover:bg-red-500/20 text-red-500 font-bold text-[10.5px] rounded-xs cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <X size={12} />
                <span>{language === 'JP' ? 'マークを解除' : 'Clear Mark'}</span>
              </button>
            )}
          </div>
        );
      })()}

      {shortcutTargetNb && onCreateShortcut && (
        <CreateShortcutModal
          isOpen={!!shortcutTargetNb}
          targetNotebook={shortcutTargetNb}
          categories={categories}
          language={language}
          onClose={() => setShortcutTargetNb(null)}
          onCreateShortcut={(target, destCatId) => {
            onCreateShortcut(target, destCatId);
            setShortcutTargetNb(null);
          }}
        />
      )}
    </div>
  );
}
