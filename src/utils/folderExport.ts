// File System Access API + IndexedDB を使って
// ストックリストの保存先フォルダハンドルを永続化・直接書き込みするためのユーティリティ

const DB_NAME = 'solid_bookmark_fs';
const STORE_NAME = 'handles';
const STOCK_EXPORT_DIR_KEY = 'stock_export_dir';

interface PermissionCapableDirectoryHandle extends FileSystemDirectoryHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos' | FileSystemHandle;
  }) => Promise<FileSystemDirectoryHandle>;
}

export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithDirectoryPicker).showDirectoryPicker === 'function'
  );
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available'));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });
}

export async function getSavedStockExportDirHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(STOCK_EXPORT_DIR_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

export async function saveStockExportDirHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(handle, STOCK_EXPORT_DIR_KEY);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
    tx.oncomplete = () => db.close();
  });
}

export async function clearStockExportDirHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(STOCK_EXPORT_DIR_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    // ignore cleanup error
  }
}

export type PickDirectoryResult =
  | { status: 'picked'; handle: FileSystemDirectoryHandle }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'security_error' }
  | { status: 'error'; error: unknown };

export async function pickStockExportDirectory(): Promise<PickDirectoryResult> {
  const picker = (window as WindowWithDirectoryPicker).showDirectoryPicker;
  if (typeof picker !== 'function') {
    return { status: 'unsupported' };
  }

  try {
    const handle = await picker({
      id: 'stock-list-export-dir',
      mode: 'readwrite',
    });
    await saveStockExportDirHandle(handle);
    return { status: 'picked', handle };
  } catch (err) {
    if (err instanceof DOMException) {
      if (err.name === 'AbortError') {
        return { status: 'cancelled' };
      }
      if (err.name === 'SecurityError') {
        return { status: 'security_error' };
      }
    }
    return { status: 'error', error: err };
  }
}

export type WriteFileResult =
  | { status: 'written' }
  | { status: 'permission_denied' }
  | { status: 'not_found' }
  | { status: 'error'; error: unknown };

export async function writeJsonFileToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  fileName: string,
  jsonContent: string
): Promise<WriteFileResult> {
  try {
    const extHandle = dirHandle as PermissionCapableDirectoryHandle;
    if (typeof extHandle.queryPermission === 'function') {
      let perm = await extHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && typeof extHandle.requestPermission === 'function') {
        perm = await extHandle.requestPermission({ mode: 'readwrite' });
      }
      if (perm !== 'granted') {
        return { status: 'permission_denied' };
      }
    }

    const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(jsonContent);
    await writable.close();
    return { status: 'written' };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'NotFoundError') {
      return { status: 'not_found' };
    }
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      return { status: 'permission_denied' };
    }
    return { status: 'error', error: err };
  }
}
