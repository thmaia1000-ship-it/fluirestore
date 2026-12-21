export const PAGE_WIDTH_MM = 210;
export const PAGE_HEIGHT_MM = 297;

export const SLOT_WIDTH_MM = 60.1;
export const SLOT_HEIGHT_MM = 60.1;
export const CORNER_RADIUS_MM = 7.5;

export const COLS = 3;
export const ROWS = 4;
export const TOTAL_SLOTS = COLS * ROWS;

export const GAP_X_MM = 5;
export const GAP_Y_MM = 5;

export const GRID_WIDTH_MM = COLS * SLOT_WIDTH_MM + (COLS - 1) * GAP_X_MM; // 190.3 mm
export const GRID_HEIGHT_MM = ROWS * SLOT_HEIGHT_MM + (ROWS - 1) * GAP_Y_MM; // 255.4 mm

export const MARGIN_X_MM = (PAGE_WIDTH_MM - GRID_WIDTH_MM) / 2; // 9.85 mm
export const MARGIN_Y_MM = (PAGE_HEIGHT_MM - GRID_HEIGHT_MM) / 2; // 20.8 mm

export const GUIDE_SIZE_MM = 50; // 5 x 5 cm
export const GUIDE_INSET_X_MM = (SLOT_WIDTH_MM - GUIDE_SIZE_MM) / 2; // 5.05 mm
export const GUIDE_INSET_Y_MM = (SLOT_HEIGHT_MM - GUIDE_SIZE_MM) / 2; // 5.05 mm

export const BOTTOM_STRIP_Y_MM = GUIDE_INSET_Y_MM + GUIDE_SIZE_MM; // 55.05 mm
export const BOTTOM_STRIP_HEIGHT_MM = Number((SLOT_HEIGHT_MM - BOTTOM_STRIP_Y_MM).toFixed(4)); // 5.05 mm
export const BOTTOM_STRIP_TEXT_X_MM = GUIDE_INSET_X_MM; // 5.05 mm (clears 7.5 mm corner radius)
export const BOTTOM_STRIP_TEXT_WIDTH_MM = GUIDE_SIZE_MM; // 50 mm
export const BOTTOM_STRIP_MAX_LENGTH = 50;

export function getBottomStripFontSizeMm(text: string): number {
  const charCount = Math.max(1, text.trim().length);
  const usableWidthMm = BOTTOM_STRIP_TEXT_WIDTH_MM * 0.92; // 46 mm
  const base = 2.5;
  const scaled = usableWidthMm / (charCount * 0.56);
  const clamped = Math.max(1.55, Math.min(base, scaled));
  return Number(clamped.toFixed(2));
}

export function getVisibleBottomStripText(photo: {
  stripEnabled?: boolean;
  stripText?: string;
}): string | null {
  if (!photo.stripEnabled) return null;
  const trimmed = (photo.stripText ?? '').trim();
  return trimmed.length > 0 ? trimmed : null;
}

export const CUT_OUTLINE_MM = 0.2;
export const CUT_OUTLINE_INSET_MM = CUT_OUTLINE_MM / 2; // 0.1 mm inset keeps outer bounds 60.1 x 60.1 mm

export interface SlotRect {
  index: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  cornerRadius: number;
}

/** Returns exact physical coordinates (in mm) for slot index 0..11 (left-to-right, top-to-bottom). */
export function getSlotRect(index: number): SlotRect {
  if (index < 0 || index >= TOTAL_SLOTS || !Number.isInteger(index)) {
    throw new RangeError(`Slot index out of range: ${index}`);
  }
  const row = Math.floor(index / COLS);
  const col = index % COLS;
  return {
    index,
    row,
    col,
    x: Number((MARGIN_X_MM + col * (SLOT_WIDTH_MM + GAP_X_MM)).toFixed(4)),
    y: Number((MARGIN_Y_MM + row * (SLOT_HEIGHT_MM + GAP_Y_MM)).toFixed(4)),
    width: SLOT_WIDTH_MM,
    height: SLOT_HEIGHT_MM,
    cornerRadius: CORNER_RADIUS_MM,
  };
}

export const ALL_SLOT_RECTS: readonly SlotRect[] = Array.from(
  { length: TOTAL_SLOTS },
  (_, i) => getSlotRect(i),
);
