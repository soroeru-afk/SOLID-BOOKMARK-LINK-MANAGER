import React, { useState, useEffect, useMemo } from 'react';
import { Bookmark, Folder, FolderPlus, Check, X, Star, Link2 } from 'lucide-react';
import { Category } from '../types';
import { Language, i18n } from '../i18n';
import {
  getCategoryIndentedLabel,
  partitionCategories,
  getStockCategoryOptionLabel,
} from '../utils/categoryUtils';
import { fetchPageTitle } from '../utils/titleFetcher';

interface Props {
  isOpen: boolean;
  initialTitle: string;
  initialUrl: string;
  initialCategoryId?: string;
  categories: Category[];
  language: Language;
  onSave: (title: string, url: string, categoryId: string) => void;
  onAddCategory?: (name: string, parentId?: string | null) => string | void;
  onCancel: () => void;
}

export function IncomingBookmarkModal({
  isOpen,
  initialTitle,
  initialUrl,
  initialCategoryId = '',
  categories,
  language,
  onSave,
  onAddCategory,
  onCancel
}: Props) {
  const {
    stockRoot,
    stockCategories,
    stockCategoryIds,
    bookmarkCategories,
  } = useMemo(() => partitionCategories(categories), [categories]);

  const [title, setTitle] = useState(initialTitle);
  const [url, setUrl] = useState(initialUrl);
  // デフォルトは「ストックリスト」タブを優先（ブックマーク側フォルダが明示指定された場合のみブックマークタブ）
  const [targetSection, setTargetSection] = useState<'stock' | 'bookmarks'>('stock');
  const [categoryId, setCategoryId] = useState(initialCategoryId);

  // インライン新規カテゴリ・フォルダ作成ステート
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParentId, setNewFolderParentId] = useState('');

  useEffect(() => {
    if (!isOpen) return;

    setTitle(initialTitle);
    setUrl(initialUrl);
    setIsCreatingFolder(false);
    setNewFolderName('');
    setNewFolderParentId('');

    // 初期タブ＆初期保存先の決定：通常はストックリストをデフォルトに
    const isExplicitBookmarkFolder = Boolean(
      initialCategoryId && !stockCategoryIds.has(initialCategoryId)
    );

    if (isExplicitBookmarkFolder || !stockRoot) {
      setTargetSection(stockRoot ? 'bookmarks' : 'bookmarks');
      setCategoryId(initialCategoryId);
    } else {
      setTargetSection('stock');
      if (initialCategoryId && stockCategoryIds.has(initialCategoryId)) {
        setCategoryId(initialCategoryId);
      } else {
        setCategoryId(stockRoot.id);
      }
    }

    // PWA共有などでタイトルが未設定、またはURLと同じ場合に自動タイトル取得を実行
    if (initialUrl && (!initialTitle || initialTitle.trim() === initialUrl.trim() || initialTitle === 'Shared Link')) {
      fetchPageTitle(initialUrl).then((fetchedTitle) => {
        if (fetchedTitle && fetchedTitle.trim()) {
          setTitle(fetchedTitle.trim());
        }
      }).catch(() => {});
    }
  }, [initialTitle, initialUrl, initialCategoryId, isOpen, stockRoot, stockCategoryIds]);

  if (!isOpen) return null;

  const t = i18n[language];

  const handleSwitchSection = (section: 'stock' | 'bookmarks') => {
    setTargetSection(section);
    setIsCreatingFolder(false);
    setNewFolderName('');
    setNewFolderParentId('');

    if (section === 'stock') {
      // ストックリスト側へ切替：現在選択中がストックリスト外ならストックリスト直下を選択
      if (!stockCategoryIds.has(categoryId)) {
        setCategoryId(stockRoot?.id || '');
      }
    } else {
      // ブックマーク側へ切替：現在選択中がストックリスト内なら未割り当てへリセット
      if (stockCategoryIds.has(categoryId)) {
        setCategoryId('');
      }
    }
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!newFolderName.trim() || !onAddCategory) return;

    const name = newFolderName.trim();
    // ストックリストタブの場合は常にストックリスト直下へ作成（親フォルダ選択不要）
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
    if (!url.trim()) return;
    onSave(title.trim() || 'New Bookmark', url.trim(), categoryId);
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div 
        className="bg-panel-bg border-2 border-border-light max-w-md w-full p-5 relative shadow-2xl rounded-xs text-text-normal font-sans animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          className="absolute top-3 right-3 text-text-dim hover:text-text-bright p-1 cursor-pointer transition-colors"
          title={t.cancel}
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2 text-text-bright font-bold text-sm border-b border-border-main pb-2.5 mb-4">
          <Bookmark size={15} className="text-text-bright shrink-0" />
          <span>{language === 'JP' ? '1クリック保存：保存先の選択' : '1-Click Saver: Select Destination'}</span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5 text-xs">
          <p className="text-text-dim leading-relaxed text-[11px]">
            {language === 'JP' 
              ? 'Webページから受け取ったリンクです。「ストックリスト」または「ブックマーク」から保存先を選択してください。' 
              : 'Webpage link captured. Choose a destination in Stock List or Bookmarks.'}
          </p>

          {/* タイトル入力 */}
          <div className="flex flex-col gap-1">
            <label className="font-bold text-text-bright flex items-center gap-1.5 text-[11px]">
              <Bookmark size={12} className="text-text-dim" />
              <span>{language === 'JP' ? 'ページタイトル:' : 'Page Title:'}</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full h-8 px-2.5 bg-input-bg border border-border-main text-text-bright text-xs focus:border-border-light outline-none rounded-xs font-sans"
              required
            />
          </div>

          {/* URL入力 */}
          <div className="flex flex-col gap-1">
            <label className="font-bold text-text-bright flex items-center gap-1.5 text-[11px]">
              <Link2 size={12} className="text-text-dim" />
              <span>{language === 'JP' ? 'URLアドレス:' : 'URL:'}</span>
            </label>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full h-8 px-2.5 bg-input-bg border border-border-main text-text-bright text-xs font-mono focus:border-border-light outline-none rounded-xs"
              required
            />
          </div>

          {/* 保存先エリア（ストックリスト / ブックマーク 明確分離） */}
          <div className="flex flex-col gap-2.5 bg-base-bg p-3 border border-border-main rounded-xs">
            {/* 区分切り替えセグメントタブ（サイドバーと完全統一） */}
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-panel-bg border border-border-main rounded-xs text-[10.5px] font-mono">
              <button
                type="button"
                onClick={() => handleSwitchSection('stock')}
                disabled={!stockRoot}
                className={`h-7 px-2 flex items-center justify-center gap-1.5 border transition-all cursor-pointer rounded-2xs disabled:opacity-40 ${
                  targetSection === 'stock'
                    ? 'bg-accent-bg border-accent-bg text-white font-bold shadow-xs'
                    : 'bg-transparent border-transparent text-text-dim hover:text-text-bright hover:bg-base-bg'
                }`}
              >
                <Star size={11} className={targetSection === 'stock' ? 'fill-current text-white' : 'text-amber-500'} />
                <span>{language === 'JP' ? 'ストックリスト' : 'STOCK LIST'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleSwitchSection('bookmarks')}
                className={`h-7 px-2 flex items-center justify-center gap-1.5 border transition-all cursor-pointer rounded-2xs ${
                  targetSection === 'bookmarks'
                    ? 'bg-accent-bg border-accent-bg text-white font-bold shadow-xs'
                    : 'bg-transparent border-transparent text-text-dim hover:text-text-bright hover:bg-base-bg'
                }`}
              >
                <Bookmark size={11} className={targetSection === 'bookmarks' ? 'text-white' : 'text-text-dim'} />
                <span>{language === 'JP' ? 'ブックマーク' : 'BOOKMARKS'}</span>
              </button>
            </div>

            {/* プルダウンラベル & インライン新規作成ボタン */}
            <div className="flex items-center justify-between gap-2">
              <label className="font-bold text-text-bright flex items-center gap-1.5 text-[11px]">
                <Folder size={13} className="text-text-dim shrink-0" />
                <span>
                  {targetSection === 'stock'
                    ? (language === 'JP' ? 'ストックリストのカテゴリー:' : 'Stock List Category:')
                    : (language === 'JP' ? 'ブックマークの保存先フォルダ:' : 'Bookmark Folder:')}
                </span>
              </label>

              {onAddCategory && (
                <button
                  type="button"
                  onClick={() => setIsCreatingFolder(prev => !prev)}
                  className="px-2 py-0.5 text-[10px] bg-panel-bg border border-border-main text-text-bright hover:bg-accent-bg hover:border-accent-bg hover:text-white flex items-center gap-1 font-bold cursor-pointer rounded-2xs transition-colors shrink-0"
                  title={targetSection === 'stock'
                    ? (language === 'JP' ? 'ストックリスト内に新規カテゴリーを作成' : 'Create new Stock category')
                    : (language === 'JP' ? 'ブックマーク側に新規フォルダを作成' : 'Create new Bookmark folder')}
                >
                  {isCreatingFolder ? <X size={11} /> : <FolderPlus size={11} />}
                  <span>
                    {isCreatingFolder
                      ? (language === 'JP' ? '閉じる' : 'Close')
                      : targetSection === 'stock'
                        ? (language === 'JP' ? '+ カテゴリ追加' : '+ New Category')
                        : (language === 'JP' ? '+ 新規フォルダ' : '+ New Folder')}
                  </span>
                </button>
              )}
            </div>

            {/* 区分別プルダウン */}
            {targetSection === 'stock' ? (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-8 px-2 bg-input-bg border border-border-main text-text-bright text-xs focus:border-border-light outline-none rounded-xs cursor-pointer font-sans"
              >
                {stockCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {getStockCategoryOptionLabel(cat, stockRoot, categories, language)}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full h-8 px-2 bg-input-bg border border-border-main text-text-bright text-xs focus:border-border-light outline-none rounded-xs cursor-pointer font-sans"
              >
                <option value="">{language === 'JP' ? '未割り当て (Unassigned)' : 'Unassigned'}</option>
                {bookmarkCategories.map(cat => (
                  <option key={cat.id} value={cat.id}>
                    {getCategoryIndentedLabel(cat, categories)}
                  </option>
                ))}
              </select>
            )}

            {/* 新規カテゴリ・フォルダ作成 インライン入力フォーム */}
            {isCreatingFolder && onAddCategory && (
              <div className="flex flex-col gap-2 p-2.5 bg-panel-bg border border-border-light rounded-xs mt-0.5 animate-in fade-in duration-150">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] text-text-bright font-bold">
                    {targetSection === 'stock'
                      ? (language === 'JP' ? 'ストックリストに追加するカテゴリー名:' : 'New Stock Category Name:')
                      : (language === 'JP' ? '新規フォルダ名:' : 'New Folder Name:')}
                  </label>
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation();
                        setIsCreatingFolder(false);
                        setNewFolderName('');
                      } else if (e.key === 'Enter') {
                        e.preventDefault();
                        handleCreateFolder(e);
                      }
                    }}
                    placeholder={targetSection === 'stock'
                      ? (language === 'JP' ? '例: AIツール / ニュース / メモ' : 'Category name')
                      : (language === 'JP' ? '例: 資料 / アーカイブ' : 'Folder name')}
                    className="w-full h-7 px-2 bg-input-bg border border-border-main text-text-bright text-xs outline-none focus:border-border-light"
                    autoFocus
                  />
                </div>

                {/* ブックマーク側の場合のみ親フォルダを選択可能（ストックリスト側は自動でストックリスト直下へ作成） */}
                {targetSection === 'bookmarks' && (
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] text-text-dim font-bold">
                      {language === 'JP' ? '親フォルダ (任意):' : 'Parent Folder:'}
                    </label>
                    <select
                      value={newFolderParentId}
                      onChange={(e) => setNewFolderParentId(e.target.value)}
                      className="w-full h-7 px-1.5 bg-input-bg border border-border-main text-text-bright text-[11px] outline-none cursor-pointer"
                    >
                      <option value="">{language === 'JP' ? '-- 最上位（ルート） --' : '-- Root --'}</option>
                      {bookmarkCategories.map(cat => (
                        <option key={cat.id} value={cat.id}>{getCategoryIndentedLabel(cat, categories)}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingFolder(false);
                      setNewFolderName('');
                    }}
                    className="px-2.5 py-1 bg-base-bg border border-border-main text-text-dim hover:text-text-bright text-[10px] cursor-pointer rounded-2xs"
                  >
                    {t.cancel || 'キャンセル'}
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateFolder}
                    disabled={!newFolderName.trim()}
                    className="px-3 py-1 bg-accent-bg text-white font-bold border border-accent-bg text-[10px] cursor-pointer disabled:opacity-40 hover:brightness-110 rounded-2xs"
                  >
                    {language === 'JP' ? '作成して選択' : 'Create & Select'}
                  </button>
                </div>
              </div>
            )}

            <p className="text-[10px] text-text-dim">
              {targetSection === 'stock'
                ? (language === 'JP'
                    ? '※ 通常はストックリストのカテゴリーへ保存します。既存アーカイブ側へ入れる場合は上の「ブックマーク」タブへ切り替えてください。'
                    : '* Saves to Stock List by default. Switch to Bookmarks tab for archive folders.')
                : (language === 'JP'
                    ? '※ ブックマーク階層（または未割り当て）へ保存します。'
                    : '* Saves into the Bookmark archive hierarchy or Unassigned.')}
            </p>
          </div>

          {/* ボタンエリア */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-main/50">
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 bg-base-bg border border-border-main hover:border-border-light text-text-dim hover:text-text-bright font-bold text-xs transition-colors cursor-pointer rounded-xs"
            >
              {t.cancel || 'キャンセル'}
            </button>
            
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 bg-accent-bg text-white font-bold text-xs border border-accent-bg shadow-md hover:brightness-110 cursor-pointer rounded-xs transition-transform active:scale-95"
            >
              <Check size={14} />
              <span>
                {targetSection === 'stock'
                  ? (language === 'JP' ? 'ストックリストに保存' : 'Save to Stock List')
                  : (language === 'JP' ? 'ブックマークに保存' : 'Save to Bookmarks')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
