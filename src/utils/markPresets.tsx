import React from 'react';
import {
  Pin,
  Star,
  Check,
  Sparkles,
  Lightbulb,
  AlertTriangle,
  Flag,
  Bookmark,
  Flame,
  Zap,
  Clock,
  Lock,
} from 'lucide-react';

export type MarkColorMode = 'preset' | 'theme';

export interface MarkPreset {
  id: string;
  labelJa: string;
  labelEn: string;
  color: string;
  fillMode: 'solid' | 'tint' | 'none';
}

export const MARK_PRESETS: MarkPreset[] = [
  // Row 1
  { id: 'pin', labelJa: 'ピン留め', labelEn: 'Pin', color: '#ef4444', fillMode: 'solid' },
  { id: 'star', labelJa: 'スター', labelEn: 'Star', color: '#f59e0b', fillMode: 'solid' },
  { id: 'check', labelJa: 'チェック', labelEn: 'Done', color: '#10b981', fillMode: 'none' },
  { id: 'sparkles', labelJa: '注目', labelEn: 'Featured', color: '#eab308', fillMode: 'solid' },
  // Row 2
  { id: 'lightbulb', labelJa: 'アイデア', labelEn: 'Idea', color: '#eab308', fillMode: 'solid' },
  { id: 'alert', labelJa: '要注意', labelEn: 'Alert', color: '#f97316', fillMode: 'none' },
  { id: 'flag', labelJa: 'フラグ', labelEn: 'Flag', color: '#ec4899', fillMode: 'solid' },
  { id: 'bookmark', labelJa: 'ブックマーク', labelEn: 'Bookmark', color: '#3b82f6', fillMode: 'solid' },
  // Row 3
  { id: 'flame', labelJa: 'ホット', labelEn: 'Hot', color: '#ea580c', fillMode: 'solid' },
  { id: 'zap', labelJa: 'クイック', labelEn: 'Quick', color: '#a855f7', fillMode: 'solid' },
  { id: 'clock', labelJa: '保留・あとで', labelEn: 'Later', color: '#14b8a6', fillMode: 'none' },
  { id: 'lock', labelJa: 'ロック', labelEn: 'Locked', color: '#94a3b8', fillMode: 'tint' },
];

export const MARK_COLOR_SWATCHES: string[] = [
  '#ef4444', // Red
  '#f97316', // Orange
  '#f59e0b', // Amber
  '#eab308', // Yellow
  '#10b981', // Emerald
  '#14b8a6', // Teal
  '#3b82f6', // Blue
  '#6366f1', // Indigo
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#000000', // Black
  '#ffffff', // White
  '#64748b', // Slate
  '#94a3b8', // Gray
];

const CUSTOM_MARK_COLORS_KEY = 'custom_mark_colors';
const CUSTOM_MONO_COLORS_BY_THEME_KEY = 'custom_mark_mono_colors_by_theme';
const MARK_COLOR_MODE_KEY = 'mark_color_mode';

export function getCustomMarkColors(): Record<string, string> {
  try {
    const saved = localStorage.getItem(CUSTOM_MARK_COLORS_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveCustomMarkColors(colors: Record<string, string>) {
  try {
    localStorage.setItem(CUSTOM_MARK_COLORS_KEY, JSON.stringify(colors));
  } catch {
    // ignore
  }
}

export function getCustomMonoColorsByTheme(): Record<string, string> {
  try {
    const saved = localStorage.getItem(CUSTOM_MONO_COLORS_BY_THEME_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return {};
}

export function saveCustomMonoColorsByTheme(colors: Record<string, string>) {
  try {
    localStorage.setItem(CUSTOM_MONO_COLORS_BY_THEME_KEY, JSON.stringify(colors));
  } catch {
    // ignore
  }
}

export function getMarkColorMode(): MarkColorMode {
  try {
    const saved = localStorage.getItem(MARK_COLOR_MODE_KEY);
    return saved === 'theme' ? 'theme' : 'preset';
  } catch {
    return 'preset';
  }
}

export function saveMarkColorMode(mode: MarkColorMode) {
  try {
    localStorage.setItem(MARK_COLOR_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function getMarkPresetById(id?: string): MarkPreset | undefined {
  if (!id) return undefined;
  return MARK_PRESETS.find((m) => m.id === id);
}

export function resolveMarkColor(
  markId: string,
  colorMode: MarkColorMode = 'preset',
  customColors?: Record<string, string>,
  monoColor?: string | null
): string {
  if (colorMode === 'theme') {
    return monoColor || 'var(--theme-text-bright)';
  }
  const custom = customColors?.[markId];
  if (custom) return custom;
  return getMarkPresetById(markId)?.color || 'var(--theme-text-bright)';
}

interface MarkIconProps {
  markId: string;
  size?: number;
  className?: string;
  colorMode?: MarkColorMode;
  customColors?: Record<string, string>;
  monoColor?: string | null;
  colorOverride?: string;
}

export const MarkIcon: React.FC<MarkIconProps> = ({
  markId,
  size = 16,
  className = '',
  colorMode = 'preset' as MarkColorMode,
  customColors,
  monoColor,
  colorOverride,
}) => {
  const preset = getMarkPresetById(markId);
  if (!preset) return null;

  const resolvedColor = colorOverride || resolveMarkColor(markId, colorMode, customColors, monoColor);

  const fill =
    preset.fillMode === 'solid' || preset.fillMode === 'tint'
      ? resolvedColor
      : 'none';

  const commonProps = {
    size,
    color: resolvedColor,
    fill,
    fillOpacity: preset.fillMode === 'tint' ? 0.22 : undefined,
    strokeWidth: preset.fillMode === 'none' ? 2.6 : 1.9,
    className: `shrink-0 ${className}`,
  };

  switch (preset.id) {
    case 'pin':
      return <Pin {...commonProps} />;
    case 'star':
      return <Star {...commonProps} />;
    case 'check':
      return <Check {...commonProps} />;
    case 'sparkles':
      return <Sparkles {...commonProps} />;
    case 'lightbulb':
      return <Lightbulb {...commonProps} />;
    case 'alert':
      return <AlertTriangle {...commonProps} />;
    case 'flag':
      return <Flag {...commonProps} />;
    case 'bookmark':
      return <Bookmark {...commonProps} />;
    case 'flame':
      return <Flame {...commonProps} />;
    case 'zap':
      return <Zap {...commonProps} />;
    case 'clock':
      return <Clock {...commonProps} />;
    case 'lock':
      return <Lock {...commonProps} />;
    default:
      return null;
  }
};
