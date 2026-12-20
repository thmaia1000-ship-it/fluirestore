import { jsPDF } from 'jspdf';
import { getImageRenderMetrics } from './cropMath';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from './layout';
import {
  buildMonthCalendarGrid,
  getRetroCalendarMonthFontSizeMm,
  getRetroCaptionFontSizeMm,
  getRetroPhotoWindowMm,
  paginateRetroPhotos,
  RETRO_BORDER_MAP,
  RETRO_BORDER_THICKNESS_MM,
  RETRO_FILTER_MAP,
  RETRO_FORMAT_MAP,
  RETRO_MONTH_SHORT,
  RETRO_WEEKDAYS_SHORT,
  type RetroPhotoItem,
} from './retroFormats';

const MM_PER_INCH = 25.4;
const PRINT_DPI = 300;

function wrapCanvasTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidthPx: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let currentLine = '';

  const pushLongToken = (token: string) => {
    let chunk = '';
    for (const char of Array.from(token)) {
      const candidate = chunk + char;
      if (chunk && ctx.measureText(candidate).width > maxWidthPx) {
        lines.push(chunk);
        chunk = char;
      } else {
        chunk = candidate;
      }
    }
    if (chunk) {
      currentLine = chunk;
    }
  };

  for (const word of words) {
    if (!currentLine) {
      if (ctx.measureText(word).width > maxWidthPx) {
        pushLongToken(word);
      } else {
        currentLine = word;
      }
      continue;
    }

    const candidate = `${currentLine} ${word}`;
    if (ctx.measureText(candidate).width <= maxWidthPx) {
      currentLine = candidate;
    } else {
      lines.push(currentLine);
      currentLine = '';
      if (ctx.measureText(word).width > maxWidthPx) {
        pushLongToken(word);
      } else {
        currentLine = word;
      }
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Falha ao carregar imagem para exportação PDF.'));
    img.src = src;
  });
}

export interface RetroCardRenderOptions {
  showCutGuide?: boolean;
}

/**
 * Renders a single polaroid retro card (white frame, thin color border, cropped & filtered
 * photo, handwritten caption + emoji OR monthly calendar grid) at 300 DPI.
 */
export async function renderRetroCardToCanvas(
  photo: RetroPhotoItem,
  options: RetroCardRenderOptions = {},
): Promise<HTMLCanvasElement> {
  const format = RETRO_FORMAT_MAP[photo.formatId];
  const win = getRetroPhotoWindowMm(format);
  const pxPerMm = PRINT_DPI / MM_PER_INCH;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(format.widthMm * pxPerMm);
  canvas.height = Math.round(format.heightMm * pxPerMm);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexto 2D indisponível no navegador.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // White Polaroid paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Inner photo clipped with filter + exact shared crop math
  const img = await loadImageElement(photo.objectUrl);
  const metrics = getImageRenderMetrics(
    photo.naturalWidth,
    photo.naturalHeight,
    win.widthMm,
    win.heightMm,
    photo.transform,
  );

  ctx.save();
  ctx.beginPath();
  ctx.rect(
    win.xMm * pxPerMm,
    win.yMm * pxPerMm,
    win.widthMm * pxPerMm,
    win.heightMm * pxPerMm,
  );
  ctx.clip();

  const filterCss = RETRO_FILTER_MAP[photo.filter]?.cssFilter || 'none';
  if ('filter' in ctx) {
    ctx.filter = filterCss;
  }

  ctx.translate(
    (win.xMm + metrics.centerXMm) * pxPerMm,
    (win.yMm + metrics.centerYMm) * pxPerMm,
  );
  ctx.rotate((metrics.rotationDeg * Math.PI) / 180);
  const drawW = metrics.drawWidthMm * pxPerMm;
  const drawH = metrics.drawHeightMm * pxPerMm;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Bottom border content (Caption + Emoji OR Monthly Calendar)
  const bottomTopPx = (win.yMm + win.heightMm) * pxPerMm;
  const bottomHeightPx = format.padBottomMm * pxPerMm;
  const bottomCenterY = bottomTopPx + bottomHeightPx / 2;

  if (photo.templateMode === 'calendar') {
    const weeks = buildMonthCalendarGrid(photo.calendarYear, photo.calendarMonth);
    const padX = win.xMm * pxPerMm;
    const innerW = win.widthMm * pxPerMm;

    // Month & year label on the left
    const monthFontPx = Math.max(
      12,
      Math.round(getRetroCalendarMonthFontSizeMm(format) * pxPerMm),
    );
    ctx.fillStyle = '#3a2e2b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${monthFontPx}px "Caveat", Georgia, serif`;
    ctx.fillText(
      `${RETRO_MONTH_SHORT[photo.calendarMonth]} ${photo.calendarYear}`,
      padX,
      bottomCenterY,
    );

    // Calendar mini grid on the right
    const gridW = innerW * 0.62;
    const gridX = padX + innerW - gridW;
    const colW = gridW / 7;
    const totalRows = weeks.length + 1;
    const gridH = bottomHeightPx * 0.78;
    const rowH = gridH / totalRows;
    const gridTopY = bottomCenterY - gridH / 2;

    const headerFontPx = Math.max(8, Math.round(rowH * 0.62));
    ctx.font = `700 ${headerFontPx}px "Plus Jakarta Sans", Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    RETRO_WEEKDAYS_SHORT.forEach((dayLabel, colIdx) => {
      ctx.fillStyle = colIdx === 0 || colIdx === 6 ? '#c45b63' : '#7c6660';
      ctx.fillText(
        dayLabel,
        gridX + colIdx * colW + colW / 2,
        gridTopY + rowH / 2,
      );
    });

    const numFontPx = Math.max(8, Math.round(rowH * 0.58));
    ctx.font = `500 ${numFontPx}px "Plus Jakarta Sans", Arial, sans-serif`;
    weeks.forEach((week, rowIdx) => {
      week.forEach((day, colIdx) => {
        if (day === null) return;
        ctx.fillStyle = colIdx === 0 || colIdx === 6 ? '#c45b63' : '#3a2e2b';
        ctx.fillText(
          String(day),
          gridX + colIdx * colW + colW / 2,
          gridTopY + (rowIdx + 1) * rowH + rowH / 2,
        );
      });
    });
  } else {
    const captionText = [photo.caption.trim(), photo.emoji]
      .filter(Boolean)
      .join(' ');
    if (captionText) {
      const maxWidthPx = win.widthMm * 0.94 * pxPerMm;
      let fontSizePx = Math.max(
        12,
        Math.round(getRetroCaptionFontSizeMm(format, captionText) * pxPerMm),
      );
      const minFontPx = Math.max(10, Math.round(1.8 * pxPerMm));

      ctx.fillStyle = '#3a2e2b';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `600 ${fontSizePx}px "Caveat", "Segoe Script", Georgia, serif`;

      let lines = wrapCanvasTextLines(ctx, captionText, maxWidthPx);
      while (
        (lines.length > 2 || lines.length * fontSizePx * 1.15 > bottomHeightPx * 0.86) &&
        fontSizePx > minFontPx
      ) {
        fontSizePx = Math.max(minFontPx, Math.floor(fontSizePx * 0.92));
        ctx.font = `600 ${fontSizePx}px "Caveat", "Segoe Script", Georgia, serif`;
        lines = wrapCanvasTextLines(ctx, captionText, maxWidthPx);
      }

      const lineHeightPx = fontSizePx * 1.15;
      const startY = bottomCenterY - ((lines.length - 1) * lineHeightPx) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, canvas.width / 2, startY + idx * lineHeightPx);
      });
    }
  }

  // Optional subtle outer cut line OR ultrafine colored border (0.15 mm)
  const borderHex = RETRO_BORDER_MAP[photo.borderColor]?.hex;
  if (borderHex) {
    const strokePx = Math.max(2, RETRO_BORDER_THICKNESS_MM * pxPerMm * 2.5);
    ctx.strokeStyle = borderHex;
    ctx.lineWidth = strokePx;
    ctx.strokeRect(
      strokePx / 2,
      strokePx / 2,
      canvas.width - strokePx,
      canvas.height - strokePx,
    );
  } else if (options.showCutGuide) {
    const strokePx = Math.max(1, 0.15 * pxPerMm);
    ctx.strokeStyle = '#c9bdb5';
    ctx.lineWidth = strokePx;
    ctx.strokeRect(
      strokePx / 2,
      strokePx / 2,
      canvas.width - strokePx,
      canvas.height - strokePx,
    );
  }

  return canvas;
}

export async function renderRetroCardToDataUrl(
  photo: RetroPhotoItem,
  options?: RetroCardRenderOptions,
): Promise<string> {
  const canvas = await renderRetroCardToCanvas(photo, options);
  return canvas.toDataURL('image/jpeg', 0.95);
}

export interface RetroPdfExportOptions {
  showCutGuide?: boolean;
  compress?: boolean;
  renderCard?: (photo: RetroPhotoItem) => Promise<string>;
}

/**
 * Generates a multi-page A4 (210 x 297 mm) PDF containing all paginated retro photos
 * placed at exact physical millimeter coordinates.
 */
export async function generateRetroSheetsPdf(
  photos: readonly RetroPhotoItem[],
  options: RetroPdfExportOptions = {},
): Promise<jsPDF> {
  const pages = paginateRetroPhotos(photos);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [PAGE_WIDTH_MM, PAGE_HEIGHT_MM],
    compress: options.compress ?? true,
  });

  const renderCard =
    options.renderCard ??
    ((photo: RetroPhotoItem) =>
      renderRetroCardToDataUrl(photo, { showCutGuide: options.showCutGuide }));

  const renderedCache = new Map<string, string>();

  for (let p = 0; p < pages.length; p += 1) {
    if (p > 0) {
      doc.addPage([PAGE_WIDTH_MM, PAGE_HEIGHT_MM], 'portrait');
    }

    const page = pages[p];
    for (const entry of page.entries) {
      let dataUrl = renderedCache.get(entry.photo.id);
      if (!dataUrl) {
        dataUrl = await renderCard(entry.photo);
        renderedCache.set(entry.photo.id, dataUrl);
      }
      doc.addImage(
        dataUrl,
        'JPEG',
        entry.rect.xMm,
        entry.rect.yMm,
        entry.rect.widthMm,
        entry.rect.heightMm,
        `retro-${entry.photo.id}`,
        'FAST',
      );
    }
  }

  return doc;
}

export async function downloadRetroSheetsPdf(
  photos: readonly RetroPhotoItem[],
  options?: Omit<RetroPdfExportOptions, 'renderCard'>,
): Promise<void> {
  const doc = await generateRetroSheetsPdf(photos, options);
  doc.save('fluirestore-fotinhas-retro-a4.pdf');
}
