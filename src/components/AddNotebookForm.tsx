import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown, Database, Type, X, Plus, FolderPlus, Loader2, Star, Bookmark } from 'lucide-react';
import { Category } from '../types';
import { Language, i18n } from '../i18n';
import {
  getCategoryIndentedLabel,
  partitionCategories,
  getStockCategoryOptionLabel,
} from '../utils/categoryUtils';
import { fetchPageTitle } from '../utils/titleFetcher';

interface Props {
  categories: Category[];
  activeCategoryId: string | null;
  onAdd: (items: {title: string, url: string, categoryId: string}[]) => void;
  onAddCategory?: (name: string, parentId?: string | null) => string | void;
  onClose: () => void;
  language: Language;
}

export default function AddNotebookForm({ categories, activeCategoryId, onAdd, onAddCategory, onClose, language }: Props) {
  const {
    stockRoot,
    stockCategories,
    stockCategoryIds,
    bookmarkCategories,
  } = useMemo(() => partitionCategories(categories), [categories]);

  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [targetSection, setTargetSection] = useState<'stock' | 'bookmarks'>('stock');
  const [categoryId, setCategoryId] = useState('');
  const [isFetching, setIsFetching] = useState(false);

  // インライン新規フォルダ作成用ステート
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState<string>('');

  const t = i18n[language];

  // 現在選択されているカテゴリに応じて初期区分・初期フォルダを決定（通常はストックリスト優先）
  useEffect(() => {
    if (activeCategoryId === '__UNASSIGNED__') {
      setTargetSection('bookmarks');
      setCategoryId('');
    } else if (activeCategoryId && !stockCategoryIds.has(activeCategoryId)) {
      setTargetSection('bookmarks');
      setCategoryId(activeCategoryId);
    } else if (stockRoot) {
      setTargetSection('stock');
      if (activeCategoryId && stockCategoryIds.has(activeCategoryId)) {
        setCategoryId(activeCategoryId);
      } else {
        setCategoryId(stockRoot.id);
      }
    } else {
      setTargetSection('bookmarks');
      setCategoryId('');
    }
  }, [activeCategoryId, stockRoot, stockCategoryIds]);

  const handleSwitchSection = (section: 'stock' | 'bookmarks') => {
    setTargetSection(section);
    setIsCreatingFolder(false);
    setNewFolderName('');
    setNewFolderParentId('');

    if (section === 'stock') {
      if (!stockCategoryIds.has(categoryId)) {
        setCategoryId(stockRoot?.id || '');
      }
    } else {
      if (stockCategoryIds.has(categoryId)) {
        setCategoryId('');
      }
    }
  };

  // 二重貼り付けや重複プロトコルを自動修復・クリーンアップする関数
  const sanitizeUrl = (input: string): string => {
    let clean = input.trim();
    if (!clean) return '';

    // https://...https://... のように二重貼り付けされた場合の自動修復
    const secondHttpIdx = clean.slice(7).search(/https?:\/\//i);
    if (secondHttpIdx !== -1) {
      const splitIdx = secondHttpIdx + 7;
      const firstPart = clean.slice(0, splitIdx);
      const secondPart = clean.slice(splitIdx);
      if (firstPart === secondPart || firstPart.startsWith(secondPart) || secondPart.startsWith(firstPart)) {
        clean = secondPart;
      } else {
        clean = secondPart;
      }
    }

    return clean;
  };

  const fetchTitle = async (targetUrl: string) => {
    let cleanUrl = sanitizeUrl(targetUrl);
    if (!cleanUrl) return;
    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = 'https://' + cleanUrl;
    }

    setIsFetching(true);
    try {
      const pageTitle = await fetchPageTitle(cleanUrl);
      if (pageTitle && pageTitle.trim()) {
        setTitle(pageTitle.trim());
      }
    } catch (error) {
      console.error('Failed to fetch title', error);
    } finally {
      setIsFetching(false);
    }
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const clean = sanitizeUrl(rawVal);
    setUrl(clean);
    if (!title.trim() && clean.length > 7 && (clean.startsWith('http://') || clean.startsWith('https://') || clean.includes('.'))) {
      fetchTitle(clean);
    }
  };

  const handleUrlPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    // ブラウザのデフォルト貼り付け動作による二重入力を完全遮断
    e.preventDefault();
    const pastedText = e.clipboardData.getData('text');
    if (pastedText && pastedText.trim()) {
      const clean = sanitizeUrl(pastedText);
      setUrl(clean);
      if (!title.trim()) {
        fetchTitle(clean);
      }
    }
  };

  const handleCreateFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!newFolderName.trim() || !onAddCategory) return;
    
    const name = newFolderName.trim();
    const pId = targetSection === 'stock'
      ? (stockRoot ? stockRoot.id : null)
      : (newFolderParentId || null);
    
    const createdId = onAddCategory(name, pId);
    if (typeof createdId === 'string' && createdId) {
      setCategoryId(createdId);
    }
    setNewFolderName('');
    setNewFolderParentId('');
    setIsCreatingFolder(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'single') {
      if (!url.trim()) return;
      let finalTitle = title.trim();
      let finalUrl = url.trim();
      if (!/^https?:\/\//i.test(finalUrl)) {
        finalUrl = 'https://' + finalUrl;
      }
      if (!finalTitle) {
        try {
          finalTitle = new URL(finalUrl).hostname;
        } catch {
          finalTitle = 'New Link';
        }
      }

      onAdd([{ title: finalTitle, url: finalUrl, categoryId }]);
      setTitle('');
      setUrl('');
      onClose();
    } else {
      if (!bulkText.trim()) return;
      const rawUrls = bulkText.split(/\s+/).filter(u => u.trim().length > 0);
      if (rawUrls.length === 0) return;
      
      const items = rawUrls.map(u => {
        let cleanU = u.trim();
        if (!/^https?:\/\//i.test(cleanU)) {
          cleanU = 'https://' + cleanU;
        }
        let parsedTitle = cleanU;
        try {
          const urlObj = new URL(cleanU);
          parsedTitle = urlObj.hostname;
        } catch {
          // fallback
        }
        
        return {
          title: parsedTitle,
          url: cleanU,
          categoryId
        };
      });
      
      onAdd(items);
      setBulkText('');
      setMode('single');
      onClose();
    }
  };

  // 共通の保存先セレクター（ストックリスト / ブックマーク 切替タブ＋分離プルダウン）
  const renderDestinationSelector = () => (
    <div className="flex flex-col gap-1.5 w-full">
      <div className="flex items-center justify-between gap-2">
        {/* コンパクトな2択区分トグル */}
        <div className="inline-flex p-0.5 bg-panel-bg border border-border-main rounded-2xs text-[9px] font-mono">
          <button
            type="button"
            onClick={() => handleSwitchSection('stock')}
            disabled={!stockRoot}
            className={`px-2 py-0.5 flex items-center gap-1 rounded-2xs transition-colors cursor-pointer disabled:opacity-40 ${
              targetSection === 'stock'
                ? 'bg-accent-bg text-white font-bold'
                : 'text-text-dim hover:text-text-bright'
            }`}
          >
            <Star size={9.5} className={targetSection === 'stock' ? 'fill-current text-white' : 'text-amber-500'} />
            <span>{language === 'JP' ? 'ストックリスト' : 'STOCK'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSwitchSection('bookmarks')}
            className={`px-2 py-0.5 flex items-center gap-1 rounded-2xs transition-colors cursor-pointer ${
              targetSection === 'bookmarks'
                ? 'bg-accent-bg text-white font-bold'
                : 'text-text-dim hover:text-text-bright'
            }`}
          >
            <Bookmark size={9.5} className={targetSection === 'bookmarks' ? 'text-white' : 'text-text-dim'} />
            <span>{language === 'JP' ? 'ブックマーク' : 'BOOKMARKS'}</span>
          </button>
        </div>

        {onAddCategory && (
          <button
            type="button"
            onClick={() => setIsCreatingFolder(prev => !prev)}
            className="px-1.5 py-0.5 text-[9px] bg-panel-bg border border-border-main text-text-bright hover:bg-accent-bg hover:border-accent-bg hover:text-white flex items-center gap-1 cursor-pointer font-bold rounded-2xs transition-colors shrink-0"
            title={targetSection === 'stock'
              ? (language === 'JP' ? 'ストックリストに新しいカテゴリーを作成' : 'Create new Stock category')
              : (language === 'JP' ? 'ブックマーク側に新しいフォルダを作成' : 'Create new Bookmark folder')}
          >
            {isCreatingFolder ? <X size={10} /> : <FolderPlus size={10} />}
            <span>
              {isCreatingFolder
                ? (language === 'JP' ? '閉じる' : 'Close')
                : targetSection === 'stock'
                  ? (language === 'JP' ? '+ カテゴリ追加' : '+ New Cat')
                  : (language === 'JP' ? '+ 新規フォルダ' : '+ New Folder')}
            </span>
          </button>
        )}
      </div>

      <div className="relative">
        {targetSection === 'stock' ? (
          <select
            value={categoryId}
            onChange={e => setCategoryId(e.target.value)}
            className="appearance-none w-full h-8 px-2.5 pr-7 bg-panel-bg border border-border-main text-text-bright focus:outline-none focus:border-border-light transition-colors text-[10.5px] cursor-pointer"
          >
            {stockCategories.map(c => (
              <option key={c.id} value={c.id}>
                {getStockCategoryOptionLabel(c, stockRoot, categories, language)}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={categoryId}
            onChange={e => setCategoryId(e.target.value)}
            className="appearance-none w-full h-8 px-2.5 pr-7 bg-panel-bg border border-border-main text-text-bright focus:outline-none focus:border-border-light transition-colors text-[10.5px] cursor-pointer"
          >
            <option value="">{t.unassigned}</option>
            {bookmarkCategories.map(c => (
              <option key={c.id} value={c.id}>
                {getCategoryIndentedLabel(c, categories)}
              </option>
            ))}
          </select>
        )}
        <div className="absolute inset-y-0 right-0 flex items-center px-2 pointer-events-none text-text-dim">
          <ChevronDown size={13} />
        </div>
      </div>
    </div>
  );

  // 共通のインライン新規作成フォーム
  const renderInlineCreateFolder = () => (
    isCreatingFolder && onAddCategory && (
      <div className="flex flex-col sm:flex-row items-end gap-2 p-2.5 bg-panel-bg border border-border-light rounded-xs animate-in fade-in duration-150">
        <div className="flex-1 w-full">
          <label className="block text-[9px] text-text-bright font-bold mb-1">
            {targetSection === 'stock'
              ? (language === 'JP' ? 'ストックリストに追加するカテゴリー名:' : 'New Stock Category Name:')
              : (language === 'JP' ? '新規フォルダ名:' : 'New Folder Name:')}
          </label>
          <input
            type="text"
            value={newFolderName}
            onChange={e => setNewFolderName(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setIsCreatingFolder(false);
                setNewFolderName('');
              } else if (e.key === 'Enter') {
                e.preventDefault();
                handleCreateFolderSubmit(e);
              }
            }}
            placeholder={targetSection === 'stock'
              ? (language === 'JP' ? '例: ニュース / ガジェット' : 'Category name')
              : (language === 'JP' ? '例: 資料 / アーカイブ' : 'Folder name')}
            className="w-full h-7 px-2 bg-base-bg border border-border-main text-text-bright text-[10.5px] focus:border-border-light outline-none"
            autoFocus
          />
        </div>
        {targetSection === 'bookmarks' && (
          <div className="flex-1 w-full max-w-[220px]">
            <label className="block text-[9px] text-text-dim font-bold mb-1">
              {language === 'JP' ? '親フォルダ（任意）:' : 'Parent Folder:'}
            </label>
            <select
              value={newFolderParentId}
              onChange={e => setNewFolderParentId(e.target.value)}
              className="w-full h-7 px-1.5 bg-base-bg border border-border-main text-text-bright text-[10px] outline-none cursor-pointer"
            >
              <option value="">{language === 'JP' ? '-- ルート（最上位） --' : '-- Root --'}</option>
              {bookmarkCategories.map(c => (
                <option key={c.id} value={c.id}>{getCategoryIndentedLabel(c, categories)}</option>
              ))}
            </select>
          </div>
        )}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCreateFolderSubmit}
            disabled={!newFolderName.trim()}
            className="h-7 px-3 bg-accent-bg text-white border border-accent-bg font-bold text-[9.5px] cursor-pointer disabled:opacity-40 hover:brightness-110 rounded-2xs"
          >
            {language === 'JP' ? '作成して選択' : 'Create & Select'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsCreatingFolder(false);
              setNewFolderName('');
            }}
            className="h-7 px-2 bg-base-bg border border-border-main text-text-dim hover:text-text-bright text-[9.5px] cursor-pointer rounded-2xs"
          >
            {t.cancel}
          </button>
        </div>
      </div>
    )
  );

  return (
    <div className="border border-border-main bg-base-bg p-3.5 mb-3 relative w-full shrink-0 flex flex-col gap-3 animate-in fade-in duration-150">
      {/* フォームヘッダー */}
      <div className="flex items-center justify-between border-b border-border-main/50 pb-2">
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-bold text-text-bright tracking-wider flex items-center gap-1">
            <Plus size={12} className="text-text-bright" />
            {t.addBookmark}
          </span>
          <div className="flex items-center gap-2 border-l border-border-main/50 pl-3">
            <button 
              type="button"
              onClick={() => setMode('single')}
              className={`flex items-center gap-1.5 text-[10px] tracking-wide transition-colors cursor-pointer ${
                mode === 'single' ? 'text-text-bright font-bold' : 'text-text-dim hover:text-text-normal'
              }`}
            >
              <Type size={11} /> {t.manualInput}
            </button>
            <button 
              type="button"
              onClick={() => setMode('bulk')}
              className={`flex items-center gap-1.5 text-[10px] tracking-wide transition-colors cursor-pointer ${
                mode === 'bulk' ? 'text-text-bright font-bold' : 'text-text-dim hover:text-text-normal'
              }`}
            >
              <Database size={11} /> {t.bulkExtract}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="text-text-dim hover:text-text-bright transition-colors p-1 cursor-pointer flex items-center gap-1 text-[10px]"
          title={t.closeForm}
        >
          <X size={13} />
          <span>{t.closeForm}</span>
        </button>
      </div>
      
      {/* フォームボディ */}
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        {mode === 'single' ? (
          <div className="flex flex-col gap-3 w-full">
            <div className="flex flex-col lg:flex-row items-end gap-3 w-full">
              {/* URL入力（自動タイトル取得連動） */}
              <div className="flex-[1.3] w-full">
                <label className="block text-[9.5px] text-text-dim mb-1 tracking-wider flex items-center justify-between">
                  <span>{t.dataStreamUrl} <strong className="text-amber-500">*</strong></span>
                  {isFetching && (
                    <span className="text-[9px] text-amber-500 flex items-center gap-1 font-bold animate-pulse">
                      <Loader2 size={10} className="animate-spin" />
                      {language === 'JP' ? 'タイトル自動取得中...' : 'FETCHING TITLE...'}
                    </span>
                  )}
                </label>
                <input
                  type="url"
                  value={url}
                  onChange={handleUrlChange}
                  onPaste={handleUrlPaste}
                  onBlur={() => fetchTitle(url)}
                  placeholder="https://..."
                  className="w-full h-8 px-2.5 bg-panel-bg border border-border-main text-text-normal placeholder:text-text-dim/50 focus:outline-none focus:border-border-light transition-colors text-[11px] font-mono"
                  autoFocus
                  required
                />
              </div>

              {/* タイトル入力 */}
              <div className="flex-[1.3] w-full">
                <label className="block text-[9.5px] text-text-dim mb-1 tracking-wider flex items-center justify-between">
                  <span>{t.title}</span>
                  <span className="text-[8.5px] text-text-dim/70">{language === 'JP' ? '※URL入力で自動補完' : 'Auto-filled'}</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={e => setTitle(e.target.value)}
                  placeholder={language === 'JP' ? 'タイトル（空欄でURLから自動設定）' : t.enterNodeId}
                  className="w-full h-8 px-2.5 bg-panel-bg border border-border-main text-text-normal placeholder:text-text-dim/50 focus:outline-none focus:border-border-light transition-colors text-[11px]"
                />
              </div>

              {/* 保存先（ストックリスト / ブックマーク 分離セレクター） */}
              <div className="flex-[1.4] w-full min-w-[230px]">
                {renderDestinationSelector()}
              </div>

              {/* 登録ボタン */}
              <button 
                type="submit"
                disabled={!url.trim()}
                className="h-8 px-4 bg-accent-bg hover:brightness-110 text-white transition-all border border-accent-bg shrink-0 tracking-wider font-bold text-[10px] disabled:bg-panel-bg disabled:text-text-dim disabled:border-border-main disabled:cursor-not-allowed cursor-pointer rounded-2xs"
              >
                {t.allocate}
              </button>
            </div>

            {renderInlineCreateFolder()}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="w-full">
              <label className="block text-[9.5px] text-text-dim mb-1 tracking-wider">{t.pasteText}</label>
              <textarea
                value={bulkText}
                onChange={e => setBulkText(e.target.value)}
                placeholder="https://example.com/link1&#10;https://example.com/link2&#10;..."
                className="w-full h-20 p-2.5 bg-panel-bg border border-border-main text-text-normal placeholder:text-text-dim/50 focus:outline-none focus:border-border-light transition-colors resize-none font-mono text-[10px]"
                autoFocus
              />
            </div>
            <div className="flex flex-col sm:flex-row justify-between items-end gap-3">
              <div className="flex-1 w-full max-w-[380px]">
                {renderDestinationSelector()}
              </div>
              <button 
                type="submit"
                disabled={!bulkText.trim()}
                className="h-8 px-4 bg-accent-bg hover:brightness-110 text-white transition-all border border-accent-bg shrink-0 tracking-wider flex items-center gap-1.5 font-bold text-[10px] disabled:bg-panel-bg disabled:text-text-dim disabled:border-border-main disabled:cursor-not-allowed cursor-pointer rounded-2xs"
              >
                <Database size={11} /> {t.extractAllocate}
              </button>
            </div>

            {renderInlineCreateFolder()}
          </div>
        )}
      </form>
    </div>
  );
}
