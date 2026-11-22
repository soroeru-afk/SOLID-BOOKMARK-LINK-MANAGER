import React, { useState, useEffect, useMemo } from 'react';
import { Link2, Folder, X, Check, Globe, Star, Bookmark } from 'lucide-react';
import { Category, Notebook } from '../types';
import { Language, i18n } from '../i18n';
import {
  getCategoryIndentedLabel,
  partitionCategories,
  getStockCategoryOptionLabel,
} from '../utils/categoryUtils';

interface Props {
  isOpen: boolean;
  targetNotebook: Notebook | null;
  categories: Category[];
  language: Language;
  onCreateShortcut: (targetNotebook: Notebook, destinationCategoryId: string) => void;
  onClose: () => void;
}

export function CreateShortcutModal({
  isOpen,
  targetNotebook,
  categories,
  language,
  onCreateShortcut,
  onClose
}: Props) {
  const {
    stockRoot,
    stockCategories,
    stockCategoryIds,
    bookmarkCategories,
  } = useMemo(() => partitionCategories(categories), [categories]);

  const [targetSection, setTargetSection] = useState<'stock' | 'bookmarks'>('stock');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');

  useEffect(() => {
    if (!isOpen || !targetNotebook) return;
    // 通常はストックリストへのショートカット配置をデフォルトに
    if (stockRoot) {
      setTargetSection('stock');
      if (targetNotebook.categoryId && stockCategoryIds.has(targetNotebook.categoryId)) {
        setSelectedCategoryId(targetNotebook.categoryId);
      } else {
        setSelectedCategoryId(stockRoot.id);
      }
    } else {
      setTargetSection('bookmarks');
      setSelectedCategoryId(targetNotebook.categoryId || '');
    }
  }, [isOpen, targetNotebook, stockRoot, stockCategoryIds]);

  if (!isOpen || !targetNotebook) return null;

  const handleSwitchSection = (section: 'stock' | 'bookmarks') => {
    setTargetSection(section);
    if (section === 'stock') {
      if (!stockCategoryIds.has(selectedCategoryId)) {
        setSelectedCategoryId(stockRoot?.id || '');
      }
    } else {
      if (stockCategoryIds.has(selectedCategoryId)) {
        setSelectedCategoryId('');
      }
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateShortcut(targetNotebook, selectedCategoryId);
    onClose();
  };

  const t = i18n[language];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-panel-bg border-2 border-border-light max-w-md w-full p-5 shadow-2xl relative animate-in zoom-in-95 duration-150 flex flex-col gap-4 text-[11px] font-sans">
        
        {/* モーダルヘッダー */}
        <div className="flex items-center justify-between border-b border-border-main pb-2.5">
          <div className="flex items-center gap-2 text-text-bright font-bold">
            <Link2 size={16} />
            <span className="text-xs tracking-wider">
              {language === 'JP' ? 'ショートカットの作成' : 'CREATE SHORTCUT'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-text-dim hover:text-text-bright p-1 cursor-pointer transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        <p className="text-[10.5px] text-text-normal leading-relaxed">
          {language === 'JP' 
            ? '本体のブックマークを参照するショートカットを作成します。本体のタイトルやURL・カラーが編集された場合、ショートカット側にも自動的に連動します。'
            : 'Create a shortcut pointing to the target bookmark. Updates to title, URL, or color sync automatically.'}
        </p>

        {/* 参照元ブックマーク概要ボックス */}
        <div className="bg-base-bg border border-border-main p-3 rounded-xs flex flex-col gap-1.5 font-mono">
          <div className="text-[9px] text-text-dim font-bold tracking-wider">
            {language === 'JP' ? '【参照元本体ブックマーク】' : '[TARGET BOOKMARK]'}
          </div>
          <div className="text-[11px] font-bold text-text-bright truncate flex items-center gap-1.5">
            <Globe size={12} className="text-text-dim shrink-0" />
            <span className="truncate">{targetNotebook.title}</span>
          </div>
          <div className="text-[9.5px] text-text-dim truncate">
            {targetNotebook.url}
          </div>
        </div>

        {/* 配置先フォルダ選択フォーム（ストックリスト / ブックマーク 分離） */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 pt-1">
          <div className="flex flex-col gap-2 bg-base-bg border border-border-main p-3 rounded-xs">
            <div className="grid grid-cols-2 gap-1 p-0.5 bg-panel-bg border border-border-main rounded-xs text-[10px] font-mono">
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

            <label className="text-[10px] font-bold text-text-bright flex items-center gap-1.5">
              <Folder size={12} className="text-text-dim" />
              <span>
                {targetSection === 'stock'
                  ? (language === 'JP' ? 'ストックリストの配置先カテゴリー:' : 'Stock List Destination:')
                  : (language === 'JP' ? 'ブックマークの配置先フォルダ:' : 'Bookmark Destination:')}
              </span>
            </label>

            {targetSection === 'stock' ? (
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full bg-input-bg border border-border-main focus:border-border-light text-text-bright text-[11px] px-2.5 py-1.5 outline-none font-sans cursor-pointer rounded-xs"
              >
                {stockCategories.map(c => (
                  <option key={c.id} value={c.id}>
                    {getStockCategoryOptionLabel(c, stockRoot, categories, language)}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="w-full bg-input-bg border border-border-main focus:border-border-light text-text-bright text-[11px] px-2.5 py-1.5 outline-none font-sans cursor-pointer rounded-xs"
              >
                <option value="">{t.unassigned}</option>
                {bookmarkCategories.map(c => (
                  <option key={c.id} value={c.id}>{getCategoryIndentedLabel(c, categories)}</option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border-main">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 border border-border-main text-text-dim hover:text-text-bright hover:border-border-light transition-colors text-[10px] font-mono cursor-pointer rounded-xs"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-accent-bg border border-accent-bg text-white font-bold hover:brightness-110 transition-all text-[10px] font-mono flex items-center gap-1.5 cursor-pointer shadow-sm rounded-xs"
            >
              <Check size={12} />
              <span>{language === 'JP' ? 'ショートカットを作成' : 'Create Shortcut'}</span>
            </button>
          </div>
        </form>

      </div>
    </div>
  );
}
