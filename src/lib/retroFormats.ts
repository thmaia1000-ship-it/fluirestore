import type { CropTransform } from './cropMath';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from './layout';

export type RetroTemplateMode = 'caption' | 'calendar';

export type RetroBorderColorId =
  | 'none'
  | 'rose'
  | 'sky'
  | 'mint'
  | 'lilac'
  | 'sun'
  | 'graphite';

export type RetroFilterId = 'original' | 'retro' | 'vivid' | 'bw';

export type RetroFormatId =
  | 'quadrado-retro'
  | 'mini-retro'
  | 'maxi-retro'
  | 'classico-grande'
  | 'pocket-retro'
  | 'quadrado-grande-10x12'
  | 'classico-instantaneo'
  | 'paisagem-retro'
  | 'panoramico-retro';

export interface RetroFormatSpec {
  id: RetroFormatId;
  name: string;
  sizeLabel: string;
  widthMm: number;
  heightMm: number;
  cols: number;
  rows: number;
  perSheet: number;
  gapXMm: number;
  gapYMm: number;
  padTopMm: number;
  padSideMm: number;
  padBottomMm: number;
}

export interface RetroSlotRect {
  index: number;
  row: number;
  col: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface RetroPhotoItem {
  id: string;
  file: Blob;
  fileName: string;
  objectUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  transform: CropTransform;
  formatId: RetroFormatId;
  templateMode: RetroTemplateMode;
  caption: string;
  emoji: string;
  calendarMonth: number; // 0..11
  calendarYear: number;
  borderColor: RetroBorderColorId;
  filter: RetroFilterId;
  copies: number;
}

export interface RetroPrintEntry {
  key: string;
  photo: RetroPhotoItem;
  rect: RetroSlotRect;
}

export interface RetroSheetPage {
  pageIndex: number;
  format: RetroFormatSpec;
  entries: RetroPrintEntry[];
}

export const RETRO_CAPTION_MAX_LENGTH = 40;
export const DEFAULT_RETRO_CAPTION = 'Colecionando momentos';
export const DEFAULT_RETRO_EMOJI = '🌸';
export const RETRO_BORDER_THICKNESS_MM = 0.15;

export const RETRO_FORMATS: readonly RetroFormatSpec[] = [
  {
    id: 'quadrado-retro',
    name: 'Quadrado Retrô',
    sizeLabel: '7,2 × 8,6 cm',
    widthMm: 72,
    heightMm: 86,
    cols: 2,
    rows: 3,
    perSheet: 6,
    gapXMm: 6,
    gapYMm: 6,
    padTopMm: 5,
    padSideMm: 5,
    padBottomMm: 19,
  },
  {
    id: 'mini-retro',
    name: 'Mini Retrô',
    sizeLabel: '5,4 × 8,6 cm',
    widthMm: 54,
    heightMm: 86,
    cols: 3,
    rows: 3,
    perSheet: 9,
    gapXMm: 6,
    gapYMm: 6,
    padTopMm: 4,
    padSideMm: 4,
    padBottomMm: 19,
  },
  {
    id: 'maxi-retro',
    name: 'Maxi Retrô',
    sizeLabel: '10,8 × 13 cm',
    widthMm: 108,
    heightMm: 130,
    cols: 1,
    rows: 2,
    perSheet: 2,
    gapXMm: 0,
    gapYMm: 10,
    padTopMm: 7,
    padSideMm: 7,
    padBottomMm: 24,
  },
  {
    id: 'classico-grande',
    name: 'Clássico Grande',
    sizeLabel: '8,8 × 10,7 cm',
    widthMm: 88,
    heightMm: 107,
    cols: 2,
    rows: 2,
    perSheet: 4,
    gapXMm: 8,
    gapYMm: 10,
    padTopMm: 5.5,
    padSideMm: 5.5,
    padBottomMm: 22,
  },
  {
    id: 'pocket-retro',
    name: 'Pocket Retrô',
    sizeLabel: '5,4 × 6,7 cm',
    widthMm: 54,
    heightMm: 67,
    cols: 3,
    rows: 4,
    perSheet: 12,
    gapXMm: 6,
    gapYMm: 5,
    padTopMm: 3.5,
    padSideMm: 3.5,
    padBottomMm: 16,
  },
  {
    id: 'quadrado-grande-10x12',
    name: 'Quadrado grande 10x12',
    sizeLabel: '10 × 12 cm',
    widthMm: 100,
    heightMm: 120,
    cols: 1,
    rows: 2,
    perSheet: 2,
    gapXMm: 0,
    gapYMm: 12,
    padTopMm: 6,
    padSideMm: 6,
    padBottomMm: 23,
  },
  {
    id: 'classico-instantaneo',
    name: 'Clássico Instantâneo',
    sizeLabel: '8,8 × 10,7 cm',
    widthMm: 88,
    heightMm: 107,
    cols: 2,
    rows: 2,
    perSheet: 4,
    gapXMm: 8,
    gapYMm: 10,
    padTopMm: 6,
    padSideMm: 6,
    padBottomMm: 23,
  },
  {
    id: 'paisagem-retro',
    name: 'Paisagem Retrô',
    sizeLabel: '10,8 × 8,6 cm',
    widthMm: 108,
    heightMm: 86,
    cols: 1,
    rows: 3,
    perSheet: 3,
    gapXMm: 0,
    gapYMm: 8,
    padTopMm: 5,
    padSideMm: 5,
    padBottomMm: 18,
  },
  {
    id: 'panoramico-retro',
    name: 'Panorâmico Retrô',
    sizeLabel: '10,2 × 10,1 cm',
    widthMm: 102,
    heightMm: 101,
    cols: 1,
    rows: 2,
    perSheet: 2,
    gapXMm: 0,
    gapYMm: 14,
    padTopMm: 6,
    padSideMm: 6,
    padBottomMm: 21,
  },
];

export const RETRO_FORMAT_MAP: Record<RetroFormatId, RetroFormatSpec> = Object.fromEntries(
  RETRO_FORMATS.map((f) => [f.id, f]),
) as Record<RetroFormatId, RetroFormatSpec>;

export const RETRO_QUICK_EMOJIS: readonly string[] = [
  '',
  '🌸',
  '❤️',
  '✨',
  '🦋',
  '☀️',
];

export const RETRO_MODAL_EMOJIS: readonly string[] = [
  '',
  '❤️',
  '✨',
  '🌸',
  '☀️',
  '🌈',
  '⭐',
  '🎉',
  '😍',
  '🥰',
  '😎',
  '🐶',
  '🐱',
  '🌻',
  '🍓',
  '🎂',
  '📸',
  '💕',
  '🦋',
  '🌙',
  '🍀',
  '🎈',
  '👶',
  '💍',
];

export const RETRO_MONTH_NAMES: readonly string[] = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export const RETRO_MONTH_SHORT: readonly string[] = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const RETRO_YEARS: readonly number[] = [2026, 2027, 2028, 2029, 2030, 2031];

export const RETRO_WEEKDAYS_SHORT: readonly string[] = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export interface RetroBorderColorOption {
  id: RetroBorderColorId;
  label: string;
  hex: string | null;
}

export const RETRO_BORDER_COLORS: readonly RetroBorderColorOption[] = [
  { id: 'none', label: 'Sem borda', hex: null },
  { id: 'rose', label: 'Rosa', hex: '#d98a9a' },
  { id: 'sky', label: 'Azul', hex: '#7eb2d6' },
  { id: 'mint', label: 'Verde', hex: '#7e9a8b' },
  { id: 'lilac', label: 'Lilás', hex: '#b399cf' },
  { id: 'sun', label: 'Amarela', hex: '#e8c266' },
  { id: 'graphite', label: 'Grafite', hex: '#4f4a48' },
];

export const RETRO_BORDER_MAP: Record<RetroBorderColorId, RetroBorderColorOption> =
  Object.fromEntries(RETRO_BORDER_COLORS.map((b) => [b.id, b])) as Record<
    RetroBorderColorId,
    RetroBorderColorOption
  >;

export interface RetroFilterOption {
  id: RetroFilterId;
  label: string;
  cssFilter: string;
}

export const RETRO_FILTERS: readonly RetroFilterOption[] = [
  { id: 'original', label: 'Original', cssFilter: 'none' },
  {
    id: 'retro',
    label: 'Retrô',
    cssFilter: 'sepia(0.28) contrast(0.95) brightness(1.03) saturate(0.92)',
  },
  {
    id: 'vivid',
    label: 'Vivid',
    cssFilter: 'saturate(1.28) contrast(1.08) brightness(1.02)',
  },
  { id: 'bw', label: 'P&B', cssFilter: 'grayscale(1) contrast(1.08)' },
];

export const RETRO_FILTER_MAP: Record<RetroFilterId, RetroFilterOption> =
  Object.fromEntries(RETRO_FILTERS.map((f) => [f.id, f])) as Record<
    RetroFilterId,
    RetroFilterOption
  >;

/** Returns inner photo window size (in mm) for a given retro format. */
export function getRetroPhotoWindowMm(format: RetroFormatSpec): {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
} {
  return {
    xMm: format.padSideMm,
    yMm: format.padTopMm,
    widthMm: format.widthMm - format.padSideMm * 2,
    heightMm: format.heightMm - format.padTopMm - format.padBottomMm,
  };
}

/**
 * Returns an adaptive caption font size (in mm) sized for both inner width
 * and bottom border height so phrases up to 40 chars + emoji fit cleanly
 * across 1–2 wrapped lines without truncation or squishing.
 */
export function getRetroCaptionFontSizeMm(
  format: RetroFormatSpec,
  captionText: string,
): number {
  const win = getRetroPhotoWindowMm(format);
  const charCount = Math.max(1, captionText.trim().length);
  const base = Math.min(format.padBottomMm * 0.27, win.widthMm * 0.072);
  const usableWidthMm = win.widthMm * 0.94;

  const widthLimited =
    charCount <= 26
      ? usableWidthMm / (charCount * 0.48)
      : (usableWidthMm * 1.55) / (charCount * 0.5);

  const minFontMm = Math.max(2.0, Math.min(2.4, format.padBottomMm * 0.13));
  const maxByTwoLinesHeight = (format.padBottomMm * 0.78) / 2.3;
  const clamped = Math.max(
    minFontMm,
    Math.min(base, widthLimited, maxByTwoLinesHeight),
  );
  return Number(clamped.toFixed(2));
}

/**
 * Returns a width- and height-aware month label font size (in mm) for the
 * calendar template so narrow formats do not crowd the 7-column grid.
 */
export function getRetroCalendarMonthFontSizeMm(format: RetroFormatSpec): number {
  const win = getRetroPhotoWindowMm(format);
  return Number(Math.min(format.padBottomMm * 0.25, win.widthMm * 0.08).toFixed(2));
}

/** Returns exact physical A4 slot coordinates (in mm), centered horizontally and vertically. */
export function getRetroFormatSlotRects(format: RetroFormatSpec): RetroSlotRect[] {
  const gridW = format.cols * format.widthMm + (format.cols - 1) * format.gapXMm;
  const gridH = format.rows * format.heightMm + (format.rows - 1) * format.gapYMm;
  const marginX = (PAGE_WIDTH_MM - gridW) / 2;
  const marginY = (PAGE_HEIGHT_MM - gridH) / 2;

  const rects: RetroSlotRect[] = [];
  for (let i = 0; i < format.perSheet; i += 1) {
    const row = Math.floor(i / format.cols);
    const col = i % format.cols;
    rects.push({
      index: i,
      row,
      col,
      xMm: Number((marginX + col * (format.widthMm + format.gapXMm)).toFixed(4)),
      yMm: Number((marginY + row * (format.heightMm + format.gapYMm)).toFixed(4)),
      widthMm: format.widthMm,
      heightMm: format.heightMm,
    });
  }
  return rects;
}

/** Builds a 2D array of calendar weeks (Sunday=0..Saturday=6) with day numbers or null. */
export function buildMonthCalendarGrid(
  year: number,
  monthIndex: number,
): (number | null)[][] {
  const firstDayOfWeek = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const weeks: (number | null)[][] = [];
  let currentWeek: (number | null)[] = Array.from({ length: firstDayOfWeek }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    currentWeek.push(day);
    if (currentWeek.length === 7) {
      weeks.push(currentWeek);
      currentWeek = [];
    }
  }

  if (currentWeek.length > 0) {
    while (currentWeek.length < 7) {
      currentWeek.push(null);
    }
    weeks.push(currentWeek);
  }

  return weeks;
}

/** Groups photos by format (preserving format order) and paginates them onto A4 sheets. */
export function paginateRetroPhotos(
  photos: readonly RetroPhotoItem[],
): RetroSheetPage[] {
  const expandedByFormat = new Map<RetroFormatId, Array<{ key: string; photo: RetroPhotoItem }>>();

  for (const photo of photos) {
    const copies = Math.max(1, Math.floor(photo.copies || 1));
    let list = expandedByFormat.get(photo.formatId);
    if (!list) {
      list = [];
      expandedByFormat.set(photo.formatId, list);
    }
    for (let c = 0; c < copies; c += 1) {
      list.push({ key: `${photo.id}-c${c}`, photo });
    }
  }

  const pages: RetroSheetPage[] = [];
  for (const [formatId, items] of expandedByFormat.entries()) {
    const format = RETRO_FORMAT_MAP[formatId];
    const slotRects = getRetroFormatSlotRects(format);

    for (let i = 0; i < items.length; i += format.perSheet) {
      const slice = items.slice(i, i + format.perSheet);
      const entries: RetroPrintEntry[] = slice.map((entry, slotIdx) => ({
        key: entry.key,
        photo: entry.photo,
        rect: slotRects[slotIdx],
      }));
      pages.push({
        pageIndex: pages.length,
        format,
        entries,
      });
    }
  }

  return pages;
}

export function calculateRetroSummary(photos: readonly RetroPhotoItem[]): {
  totalCopies: number;
  totalSheets: number;
} {
  const totalCopies = photos.reduce(
    (sum, item) => sum + Math.max(1, Math.floor(item.copies || 1)),
    0,
  );
  const totalSheets = paginateRetroPhotos(photos).length;
  return { totalCopies, totalSheets };
}
