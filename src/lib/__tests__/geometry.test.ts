import { describe, expect, test } from 'bun:test';
import {
  clampContainTransform,
  clampTransform,
  DEFAULT_CROP_TRANSFORM,
  getBackgroundRenderMetrics,
  getContainRenderMetrics,
  getImageRenderMetrics,
  getRequiredExtents,
} from '../cropMath';
import { cloneSlotPhoto, type SlotPhoto } from '../imageLoader';
import {
  ALL_SLOT_RECTS,
  BOTTOM_STRIP_HEIGHT_MM,
  BOTTOM_STRIP_TEXT_WIDTH_MM,
  BOTTOM_STRIP_Y_MM,
  COLS,
  GAP_X_MM,
  GAP_Y_MM,
  getBottomStripFontSizeMm,
  getSlotRect,
  getVisibleBottomStripText,
  GRID_HEIGHT_MM,
  GRID_WIDTH_MM,
  GUIDE_INSET_X_MM,
  GUIDE_INSET_Y_MM,
  GUIDE_SIZE_MM,
  MARGIN_X_MM,
  MARGIN_Y_MM,
  PAGE_HEIGHT_MM,
  PAGE_WIDTH_MM,
  ROWS,
  SLOT_HEIGHT_MM,
  SLOT_WIDTH_MM,
  TOTAL_SLOTS,
} from '../layout';
import { generateSheetPdf } from '../pdfExport';

const PT_PER_MM = 72 / 25.4;

// Minimal valid 1x1 JPEG data URL for headless jsPDF structural tests
const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeMockPhoto(id: string, w = 1200, h = 900): SlotPhoto {
  return {
    id,
    file: new Blob([], { type: 'image/jpeg' }),
    fileName: `${id}.jpg`,
    objectUrl: `blob:mock/${id}`,
    naturalWidth: w,
    naturalHeight: h,
    transform: { ...DEFAULT_CROP_TRANSFORM },
  };
}

function slotCornersCoveredByImage(
  imgW: number,
  imgH: number,
  slotW: number,
  slotH: number,
  rotationDeg: number,
  zoom: number,
  offsetX: number,
  offsetY: number,
): boolean {
  const metrics = getImageRenderMetrics(imgW, imgH, slotW, slotH, {
    zoom,
    rotation: rotationDeg,
    offsetX,
    offsetY,
  });

  const rad = (metrics.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const halfDrawW = metrics.drawWidthMm / 2 + 1e-6;
  const halfDrawH = metrics.drawHeightMm / 2 + 1e-6;

  const corners: [number, number][] = [
    [0, 0],
    [slotW, 0],
    [0, slotH],
    [slotW, slotH],
  ];

  return corners.every(([cx, cy]) => {
    const dx = cx - metrics.centerXMm;
    const dy = cy - metrics.centerYMm;
    const u = dx * cos + dy * sin;
    const v = -dx * sin + dy * cos;
    return Math.abs(u) <= halfDrawW && Math.abs(v) <= halfDrawH;
  });
}

describe('Geometria física A4 e grade 3×4', () => {
  test('dimensões exatas do papel, moldes, espaçamentos e margens', () => {
    expect(PAGE_WIDTH_MM).toBe(210);
    expect(PAGE_HEIGHT_MM).toBe(297);
    expect(SLOT_WIDTH_MM).toBe(60.1);
    expect(SLOT_HEIGHT_MM).toBe(60.1);
    expect(GAP_X_MM).toBe(5);
    expect(GAP_Y_MM).toBe(5);
    expect(COLS).toBe(3);
    expect(ROWS).toBe(4);
    expect(TOTAL_SLOTS).toBe(12);

    expect(GRID_WIDTH_MM).toBeCloseTo(190.3, 4);
    expect(GRID_HEIGHT_MM).toBeCloseTo(255.4, 4);
    expect(MARGIN_X_MM).toBeCloseTo(9.85, 4);
    expect(MARGIN_Y_MM).toBeCloseTo(20.8, 4);

    expect(GUIDE_SIZE_MM).toBe(50);
    expect(GUIDE_INSET_X_MM).toBeCloseTo(5.05, 4);
    expect(GUIDE_INSET_Y_MM).toBeCloseTo(5.05, 4);

    expect(BOTTOM_STRIP_Y_MM).toBeCloseTo(55.05, 4);
    expect(BOTTOM_STRIP_HEIGHT_MM).toBeCloseTo(5.05, 4);
    expect(BOTTOM_STRIP_TEXT_WIDTH_MM).toBe(50);
  });

  test('tarja preta inferior calcula fonte adaptativa, respeita ativação e preserva texto ao duplicar', () => {
    const shortSize = getBottomStripFontSizeMm('FluireStore');
    const longSize = getBottomStripFontSizeMm(
      'Colecionando momentos inesquecíveis juntos 2026!!',
    );
    expect(shortSize).toBeGreaterThanOrEqual(1.55);
    expect(shortSize).toBeLessThanOrEqual(2.5);
    expect(longSize).toBeGreaterThanOrEqual(1.55);
    expect(longSize).toBeLessThanOrEqual(shortSize);

    expect(getVisibleBottomStripText({ stripEnabled: false, stripText: 'Oi' })).toBeNull();
    expect(getVisibleBottomStripText({ stripEnabled: true, stripText: '   ' })).toBeNull();
    expect(
      getVisibleBottomStripText({ stripEnabled: true, stripText: '  @fluirestore  ' }),
    ).toBe('@fluirestore');

    const original = makeMockPhoto('strip-test');
    original.stripEnabled = true;
    original.stripText = '@fluirestore';
    const cloned = cloneSlotPhoto(original);
    expect(cloned.stripEnabled).toBe(true);
    expect(cloned.stripText).toBe('@fluirestore');
    expect(cloned.id).not.toBe(original.id);
  });

  test('coordenadas dos 12 moldes mantêm margens simétricas e espaçamento de 5 mm', () => {
    expect(ALL_SLOT_RECTS).toHaveLength(12);

    const first = getSlotRect(0);
    expect(first.x).toBeCloseTo(9.85, 4);
    expect(first.y).toBeCloseTo(20.8, 4);
    expect(first.width).toBe(60.1);
    expect(first.height).toBe(60.1);

    const second = getSlotRect(1);
    expect(second.x - (first.x + first.width)).toBeCloseTo(5, 4);
    expect(second.y).toBeCloseTo(first.y, 4);

    const row2 = getSlotRect(3);
    expect(row2.x).toBeCloseTo(first.x, 4);
    expect(row2.y - (first.y + first.height)).toBeCloseTo(5, 4);

    const last = getSlotRect(11);
    expect(PAGE_WIDTH_MM - (last.x + last.width)).toBeCloseTo(9.85, 4);
    expect(PAGE_HEIGHT_MM - (last.y + last.height)).toBeCloseTo(20.8, 4);
  });
});

describe('Matemática de recorte (cropMath)', () => {
  const aspectRatios: [string, number, number][] = [
    ['paisagem larga', 2400, 800],
    ['retrato alto', 900, 2400],
    ['quadrada', 1000, 1000],
    ['4:3', 1600, 1200],
    ['3:2', 1800, 1200],
  ];

  const angles = [0, 90, -90, 45, -35, 180];

  test('preenche 100% do molde sem distorção nem bordas vazias em todas as proporções e ângulos', () => {
    for (const [, w, h] of aspectRatios) {
      for (const angle of angles) {
        for (const zoom of [1, 1.6, 4]) {
          const metrics = getImageRenderMetrics(
            w,
            h,
            SLOT_WIDTH_MM,
            SLOT_HEIGHT_MM,
            { zoom, rotation: angle, offsetX: 500, offsetY: -500 },
          );

          // Zero aspect distortion
          expect(metrics.drawWidthMm / metrics.drawHeightMm).toBeCloseTo(w / h, 6);

          // All 4 corners of 60.1 x 60.1 mm slot stay covered even under extreme pan request
          expect(
            slotCornersCoveredByImage(
              w,
              h,
              SLOT_WIDTH_MM,
              SLOT_HEIGHT_MM,
              angle,
              zoom,
              500,
              -500,
            ),
          ).toBe(true);
        }
      }
    }
  });

  test('inicia centralizado e respeita limites de zoom [1, 4]', () => {
    const centered = getImageRenderMetrics(
      1600,
      1200,
      SLOT_WIDTH_MM,
      SLOT_HEIGHT_MM,
      DEFAULT_CROP_TRANSFORM,
    );
    expect(centered.centerXMm).toBeCloseTo(SLOT_WIDTH_MM / 2, 6);
    expect(centered.centerYMm).toBeCloseTo(SLOT_HEIGHT_MM / 2, 6);

    const clampedLow = clampTransform(1600, 1200, SLOT_WIDTH_MM, SLOT_HEIGHT_MM, {
      zoom: 0.2,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
    });
    expect(clampedLow.zoom).toBe(1);

    const clampedHigh = clampTransform(1600, 1200, SLOT_WIDTH_MM, SLOT_HEIGHT_MM, {
      zoom: 10,
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
    });
    expect(clampedHigh.zoom).toBe(4);
  });

  test('contain 5×5 cm encaixa a foto inteira no zoom 1 sem distorção e fundo duplicado cobre 100% do molde', () => {
    for (const [, w, h] of aspectRatios) {
      for (const angle of angles) {
        const fg = getContainRenderMetrics(w, h, GUIDE_SIZE_MM, GUIDE_SIZE_MM, {
          zoom: 1,
          rotation: angle,
          offsetX: 0,
          offsetY: 0,
        });

        expect(fg.drawWidthMm / fg.drawHeightMm).toBeCloseTo(w / h, 6);
        const { reqW: rotW, reqH: rotH } = getRequiredExtents(
          fg.drawWidthMm,
          fg.drawHeightMm,
          angle,
        );
        expect(rotW).toBeLessThanOrEqual(GUIDE_SIZE_MM + 1e-6);
        expect(rotH).toBeLessThanOrEqual(GUIDE_SIZE_MM + 1e-6);

        const clampedContain = clampContainTransform(
          w,
          h,
          GUIDE_SIZE_MM,
          GUIDE_SIZE_MM,
          { zoom: 1.5, rotation: angle, offsetX: 500, offsetY: -500 },
        );
        expect(clampedContain.zoom).toBe(1.5);

        const clampedContainLow = clampContainTransform(
          w,
          h,
          GUIDE_SIZE_MM,
          GUIDE_SIZE_MM,
          { zoom: 0.2, rotation: angle, offsetX: 0, offsetY: 0 },
        );
        expect(clampedContainLow.zoom).toBe(0.5);

        const clampedContainHigh = clampContainTransform(
          w,
          h,
          GUIDE_SIZE_MM,
          GUIDE_SIZE_MM,
          { zoom: 8, rotation: angle, offsetX: 0, offsetY: 0 },
        );
        expect(clampedContainHigh.zoom).toBe(4);

        const bg = getBackgroundRenderMetrics(
          w,
          h,
          SLOT_WIDTH_MM,
          SLOT_HEIGHT_MM,
          angle,
        );
        expect(bg.drawWidthMm / bg.drawHeightMm).toBeCloseTo(w / h, 6);
        expect(bg.centerXMm).toBeCloseTo(SLOT_WIDTH_MM / 2, 6);
        expect(bg.centerYMm).toBeCloseTo(SLOT_HEIGHT_MM / 2, 6);

        // Background corners must cover all 4 corners of 60.1 x 60.1 mm
        const rad = (bg.rotationDeg * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const halfW = bg.drawWidthMm / 2 + 1e-6;
        const halfH = bg.drawHeightMm / 2 + 1e-6;
        const corners: [number, number][] = [
          [0, 0],
          [SLOT_WIDTH_MM, 0],
          [0, SLOT_HEIGHT_MM],
          [SLOT_WIDTH_MM, SLOT_HEIGHT_MM],
        ];
        for (const [cx, cy] of corners) {
          const dx = cx - bg.centerXMm;
          const dy = cy - bg.centerYMm;
          const u = dx * cos + dy * sin;
          const v = -dx * sin + dy * cos;
          expect(Math.abs(u)).toBeLessThanOrEqual(halfW);
          expect(Math.abs(v)).toBeLessThanOrEqual(halfH);
        }
      }
    }
  });
});

describe('Exportação PDF A4 (generateSheetPdf)', () => {
  test('folha parcialmente preenchida gera exatamente 1 página A4 com moldes em 60,1 × 60,1 mm e espaços vazios em branco', async () => {
    const partialSlots: (SlotPhoto | null)[] = Array.from({ length: 12 }, () => null);
    partialSlots[0] = makeMockPhoto('p0', 2400, 1600);
    partialSlots[4] = makeMockPhoto('p4', 1000, 2000);
    partialSlots[11] = makeMockPhoto('p11', 1500, 1500);

    const doc = await generateSheetPdf(partialSlots, {
      showCutOutline: true,
      compress: false,
      renderSlot: async () => TINY_JPEG_DATA_URL,
    });

    expect(doc.getNumberOfPages()).toBe(1);
    const pdfText = doc.output('datauristring');
    expect(pdfText.startsWith('data:application/pdf')).toBe(true);

    const rawPdf = doc.output();
    // 1 page in PDF catalog
    expect(rawPdf).toContain('/Count 1');
    // A4 portrait MediaBox in points (210 x 297 mm -> 595.2756 x 841.8898 pt)
    const mediaBoxMatch = rawPdf.match(/\/MediaBox \[0 0 (\d+\.\d+) (\d+\.\d+)\]/);
    expect(mediaBoxMatch).not.toBeNull();
    expect(parseFloat(mediaBoxMatch![1])).toBeCloseTo(PAGE_WIDTH_MM * PT_PER_MM, 2);
    expect(parseFloat(mediaBoxMatch![2])).toBeCloseTo(PAGE_HEIGHT_MM * PT_PER_MM, 2);

    // Verify exact number of placed images: 3 (not 12!)
    const cmMatches = [...rawPdf.matchAll(/(\d+\.\d+) 0 0 (\d+\.\d+) (\d+\.\d+) (\d+\.\d+) cm/g)];
    expect(cmMatches).toHaveLength(3);

    const expectedW = SLOT_WIDTH_MM * PT_PER_MM; // 170.9291 pt
    const expectedH = SLOT_HEIGHT_MM * PT_PER_MM; // 170.3622 pt

    const expectedIndices = [0, 4, 11];
    cmMatches.forEach((match, idx) => {
      const rect = getSlotRect(expectedIndices[idx]);
      const wPt = parseFloat(match[1]);
      const hPt = parseFloat(match[2]);
      const xPt = parseFloat(match[3]);
      const yPt = parseFloat(match[4]);

      expect(wPt).toBeCloseTo(expectedW, 1);
      expect(hPt).toBeCloseTo(expectedH, 1);
      expect(xPt).toBeCloseTo(rect.x * PT_PER_MM, 1);
      // PDF y origin is bottom-left: pageHeightPt - (rect.y + rect.height) * PT_PER_MM
      expect(yPt).toBeCloseTo((PAGE_HEIGHT_MM - (rect.y + rect.height)) * PT_PER_MM, 1);
    });
  });

  test('folha completa com 12 moldes gera exatamente 1 página A4 com todas as 12 coordenadas', async () => {
    const fullSlots: SlotPhoto[] = Array.from({ length: 12 }, (_, i) =>
      makeMockPhoto(`slot-${i}`, 1200 + i * 50, 900 + i * 40),
    );

    const doc = await generateSheetPdf(fullSlots, {
      showCutOutline: false,
      compress: false,
      renderSlot: async () => TINY_JPEG_DATA_URL,
    });

    expect(doc.getNumberOfPages()).toBe(1);
    const rawPdf = doc.output();
    expect(rawPdf).toContain('/Count 1');

    const cmMatches = [...rawPdf.matchAll(/(\d+\.\d+) 0 0 (\d+\.\d+) (\d+\.\d+) (\d+\.\d+) cm/g)];
    expect(cmMatches).toHaveLength(12);

    const expectedW = SLOT_WIDTH_MM * PT_PER_MM;
    const expectedH = SLOT_HEIGHT_MM * PT_PER_MM;
    cmMatches.forEach((match, idx) => {
      const rect = getSlotRect(idx);
      expect(parseFloat(match[1])).toBeCloseTo(expectedW, 1);
      expect(parseFloat(match[2])).toBeCloseTo(expectedH, 1);
      expect(parseFloat(match[3])).toBeCloseTo(rect.x * PT_PER_MM, 1);
      expect(parseFloat(match[4])).toBeCloseTo(
        (PAGE_HEIGHT_MM - (rect.y + rect.height)) * PT_PER_MM,
        1,
      );
    });
  });
});
