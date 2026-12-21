import { jsPDF } from 'jspdf';
import {
  BACKGROUND_BLUR_MM,
  getBackgroundRenderMetrics,
  getContainRenderMetrics,
} from './cropMath';
import type { SlotPhoto } from './imageLoader';
import {
  ALL_SLOT_RECTS,
  BOTTOM_STRIP_HEIGHT_MM,
  BOTTOM_STRIP_TEXT_WIDTH_MM,
  BOTTOM_STRIP_Y_MM,
  CORNER_RADIUS_MM,
  CUT_OUTLINE_INSET_MM,
  CUT_OUTLINE_MM,
  getBottomStripFontSizeMm,
  getVisibleBottomStripText,
  GUIDE_INSET_X_MM,
  GUIDE_INSET_Y_MM,
  GUIDE_SIZE_MM,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  SLOT_HEIGHT_MM,
  SLOT_WIDTH_MM,
} from './layout';

const MM_PER_INCH = 25.4;
const MIN_PRINT_DPI = 300;
const MAX_PRINT_DPI = 400;

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao decodificar imagem para exportação PDF.'));
    img.src = src;
  });
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
  } else {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }
}

/**
 * Renders a single slot to an offscreen high-resolution Canvas using the exact
 * same crop geometry as the preview and print views.
 */
export async function renderSlotToCanvas(photo: SlotPhoto): Promise<HTMLCanvasElement> {
  const img = await loadImageElement(photo.objectUrl);
  const bgMetrics = getBackgroundRenderMetrics(
    photo.naturalWidth,
    photo.naturalHeight,
    SLOT_WIDTH_MM,
    SLOT_HEIGHT_MM,
    photo.transform.rotation,
  );
  const fgMetrics = getContainRenderMetrics(
    photo.naturalWidth,
    photo.naturalHeight,
    GUIDE_SIZE_MM,
    GUIDE_SIZE_MM,
    photo.transform,
  );

  const sourceDpi = (photo.naturalWidth / fgMetrics.drawWidthMm) * MM_PER_INCH;
  const targetDpi = Math.min(MAX_PRINT_DPI, Math.max(MIN_PRINT_DPI, Math.round(sourceDpi)));
  const pxPerMm = targetDpi / MM_PER_INCH;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(SLOT_WIDTH_MM * pxPerMm);
  canvas.height = Math.round(SLOT_HEIGHT_MM * pxPerMm);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D do Canvas indisponível no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // White paper background outside rounded corners
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  traceRoundedRect(
    ctx,
    0,
    0,
    canvas.width,
    canvas.height,
    CORNER_RADIUS_MM * pxPerMm,
  );
  ctx.clip();

  // Camada 1: mesma foto duplicada como fundo desfocado preenchendo o molde
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = `blur(${(BACKGROUND_BLUR_MM * pxPerMm).toFixed(1)}px)`;
  }
  ctx.translate(bgMetrics.centerXMm * pxPerMm, bgMetrics.centerYMm * pxPerMm);
  ctx.rotate((bgMetrics.rotationDeg * Math.PI) / 180);
  const bgW = bgMetrics.drawWidthMm * pxPerMm;
  const bgH = bgMetrics.drawHeightMm * pxPerMm;
  ctx.drawImage(img, -bgW / 2, -bgH / 2, bgW, bgH);
  ctx.restore();

  // Camada 2: foto principal completa centralizada na área 5 × 5 cm
  ctx.save();
  if ('filter' in ctx) {
    ctx.filter = 'none';
  }
  ctx.beginPath();
  ctx.rect(
    GUIDE_INSET_X_MM * pxPerMm,
    GUIDE_INSET_Y_MM * pxPerMm,
    GUIDE_SIZE_MM * pxPerMm,
    GUIDE_SIZE_MM * pxPerMm,
  );
  ctx.clip();
  ctx.translate(
    (GUIDE_INSET_X_MM + fgMetrics.centerXMm) * pxPerMm,
    (GUIDE_INSET_Y_MM + fgMetrics.centerYMm) * pxPerMm,
  );
  ctx.rotate((fgMetrics.rotationDeg * Math.PI) / 180);
  const fgW = fgMetrics.drawWidthMm * pxPerMm;
  const fgH = fgMetrics.drawHeightMm * pxPerMm;
  ctx.drawImage(img, -fgW / 2, -fgH / 2, fgW, fgH);
  ctx.restore();

  // Camada 3: tarja preta inferior fora da zona 5 × 5 cm com texto branco
  const stripText = getVisibleBottomStripText(photo);
  if (stripText) {
    ctx.save();
    if ('filter' in ctx) {
      ctx.filter = 'none';
    }
    const stripY = BOTTOM_STRIP_Y_MM * pxPerMm;
    const stripH = canvas.height - stripY;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, stripY, canvas.width, stripH);

    const maxWidthPx = BOTTOM_STRIP_TEXT_WIDTH_MM * 0.94 * pxPerMm;
    const minFontPx = Math.max(6, Math.round(1.3 * pxPerMm));
    let fontSizePx = Math.max(8, Math.round(getBottomStripFontSizeMm(stripText) * pxPerMm));
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSizePx}px "Plus Jakarta Sans", Arial, sans-serif`;

    const measuredWidth = ctx.measureText(stripText).width;
    if (measuredWidth > maxWidthPx && measuredWidth > 0) {
      fontSizePx = Math.max(
        minFontPx,
        Math.floor(fontSizePx * (maxWidthPx / measuredWidth)),
      );
      ctx.font = `600 ${fontSizePx}px "Plus Jakarta Sans", Arial, sans-serif`;
    }

    const textCenterY = (BOTTOM_STRIP_Y_MM + BOTTOM_STRIP_HEIGHT_MM / 2) * pxPerMm;
    ctx.fillText(stripText, canvas.width / 2, textCenterY);
    ctx.restore();
  }

  ctx.restore();

  return canvas;
}

export async function renderSlotToDataUrl(photo: SlotPhoto): Promise<string> {
  const canvas = await renderSlotToCanvas(photo);
  return canvas.toDataURL('image/jpeg', 0.95);
}

export interface PdfExportOptions {
  showCutOutline: boolean;
  compress?: boolean;
  renderSlot?: (photo: SlotPhoto) => Promise<string>;
}

/**
 * Generates a single-page A4 (210 x 297 mm) PDF with filled slots positioned
 * at exact physical coordinates. Empty slots stay blank white.
 */
export async function generateSheetPdf(
  slots: readonly (SlotPhoto | null)[],
  options: PdfExportOptions,
): Promise<jsPDF> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [PAGE_WIDTH_MM, PAGE_HEIGHT_MM],
    compress: options.compress ?? true,
  });

  const renderSlot = options.renderSlot ?? renderSlotToDataUrl;

  for (let i = 0; i < ALL_SLOT_RECTS.length; i += 1) {
    const photo = slots[i];
    if (!photo) continue;

    const rect = ALL_SLOT_RECTS[i];
    const dataUrl = await renderSlot(photo);

    doc.addImage(
      dataUrl,
      'JPEG',
      rect.x,
      rect.y,
      rect.width,
      rect.height,
      `slot-${i}`,
      'FAST',
    );

    if (options.showCutOutline) {
      doc.setDrawColor(122, 122, 122);
      doc.setLineWidth(CUT_OUTLINE_MM);
      const innerR = Math.max(0.5, rect.cornerRadius - CUT_OUTLINE_INSET_MM);
      doc.roundedRect(
        rect.x + CUT_OUTLINE_INSET_MM,
        rect.y + CUT_OUTLINE_INSET_MM,
        rect.width - CUT_OUTLINE_MM,
        rect.height - CUT_OUTLINE_MM,
        innerR,
        innerR,
        'S',
      );
    }
  }

  return doc;
}

export async function downloadSheetPdf(
  slots: readonly (SlotPhoto | null)[],
  options: Omit<PdfExportOptions, 'renderSlot'>,
): Promise<void> {
  const doc = await generateSheetPdf(slots, options);
  doc.save('fluirestore-moldes-foto-ima.pdf');
}
