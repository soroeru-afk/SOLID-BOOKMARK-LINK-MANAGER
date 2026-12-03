export interface Category {
  id: string;
  name: string;
  parentId?: string | null;
  path?: string;
}

export interface Notebook {
  id: string;
  title: string;
  url: string;
  categoryId: string;
  createdAt: number;
  color?: string; // Color preset ID (e.g. 'red', 'blue', 'green') or hex
  mark?: string; // Mark preset ID (e.g. 'pin', 'star', 'check', ...)
  isShortcut?: boolean; // ショートカットフラグ
  targetId?: string; // ショートカット元の本体ブックマークID
}
