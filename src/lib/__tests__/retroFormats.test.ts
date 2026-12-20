import { describe, expect, test } from 'bun:test';
import { DEFAULT_CROP_TRANSFORM } from '../cropMath';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from '../layout';
import {
  buildMonthCalendarGrid,
  calculateRetroSummary,
  getRetroFormatSlotRects,
  getRetroPhotoWindowMm,
  paginateRetroPhotos,
  RETRO_BORDER_COLORS,
  RETRO_FILTERS,
  RETRO_FORMATS,
  RETRO_MODAL_EMOJIS,
  RETRO_QUICK_EMOJIS,
  type RetroPhotoItem,
} from '../retroFormats';
import { generateRetroSheetsPdf } from '../retroPdfExport';

const PT_PER_MM = 72 / 25.4;
const TINY_JPEG_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

function makeRetroPhoto(
  id: string,
  formatId: RetroPhotoItem['formatId'],
  copies = 1,
): RetroPhotoItem {
  return {
    id,
    file: new Blob([], { type: 'image/jpeg' }),
    fileName: `${id}.jpg`,
    objectUrl: `blob:mock/${id}`,
    naturalWidth: 1200,
    naturalHeight: 1200,
    transform: { ...DEFAULT_CROP_TRANSFORM },
    formatId,
    templateMode: 'caption',
    caption: 'Momento especial',
    emoji: '🌸',
    calendarMonth: 0,
    calendarYear: 2027,
    borderColor: 'rose',
    filter: 'original',
    copies,
  };
}

describe('Fotinhas Retrô FluireStore', () => {
  test('contém os 9 formatos, 7 bordas, 4 filtros e 24 opções de emoji no modal', () => {
    expect(RETRO_FORMATS).toHaveLength(9);
    expect(RETRO_BORDER_COLORS).toHaveLength(7);
    expect(RETRO_FILTERS).toHaveLength(4);
    expect(RETRO_QUICK_EMOJIS).toHaveLength(6);
    expect(RETRO_MODAL_EMOJIS).toHaveLength(24);
  });

  test('todos os 9 formatos cabem integralmente em uma folha A4 (210 × 297 mm) com margens positivas', () => {
    for (const fmt of RETRO_FORMATS) {
      const rects = getRetroFormatSlotRects(fmt);
      expect(rects).toHaveLength(fmt.perSheet);

      const win = getRetroPhotoWindowMm(fmt);
      expect(win.widthMm).toBeGreaterThan(20);
      expect(win.heightMm).toBeGreaterThan(20);

      for (const r of rects) {
        expect(r.xMm).toBeGreaterThanOrEqual(0);
        expect(r.yMm).toBeGreaterThanOrEqual(0);
        expect(r.xMm + r.widthMm).toBeLessThanOrEqual(PAGE_WIDTH_MM + 1e-6);
        expect(r.yMm + r.heightMm).toBeLessThanOrEqual(PAGE_HEIGHT_MM + 1e-6);
      }
    }
  });

  test('grade de calendário respeita quantidade de dias e ano bissexto (2028)', () => {
    const jan2027 = buildMonthCalendarGrid(2027, 0);
    const janDays = jan2027.flat().filter((d): d is number => d !== null);
    expect(janDays).toHaveLength(31);
    expect(jan2027[0][5]).toBe(1); // 01/01/2027 is Friday (index 5)

    const feb2028 = buildMonthCalendarGrid(2028, 1);
    const febDays = feb2028.flat().filter((d): d is number => d !== null);
    expect(febDays).toHaveLength(29);
  });

  test('pagina cópias e formatos mistos corretamente e gera PDF A4 multipágina exato', async () => {
    const photos: RetroPhotoItem[] = [
      makeRetroPhoto('a', 'quadrado-retro', 8), // 2 folhas (6 + 2)
      makeRetroPhoto('b', 'mini-retro', 3), // 1 folha (3 de 9)
    ];

    const summary = calculateRetroSummary(photos);
    expect(summary.totalCopies).toBe(11);
    expect(summary.totalSheets).toBe(3);

    const pages = paginateRetroPhotos(photos);
    expect(pages).toHaveLength(3);
    expect(pages[0].entries).toHaveLength(6);
    expect(pages[1].entries).toHaveLength(2);
    expect(pages[2].entries).toHaveLength(3);

    const doc = await generateRetroSheetsPdf(photos, {
      compress: false,
      showCutGuide: true,
      renderCard: async () => TINY_JPEG_DATA_URL,
    });
    expect(doc.getNumberOfPages()).toBe(3);

    const rawPdf = doc.output();
    expect(rawPdf).toContain('/Count 3');
    const mediaBoxMatch = rawPdf.match(/\/MediaBox \[0 0 (\d+\.\d+) (\d+\.\d+)\]/);
    expect(mediaBoxMatch).not.toBeNull();
    expect(parseFloat(mediaBoxMatch![1])).toBeCloseTo(PAGE_WIDTH_MM * PT_PER_MM, 2);
    expect(parseFloat(mediaBoxMatch![2])).toBeCloseTo(PAGE_HEIGHT_MM * PT_PER_MM, 2);
  });
});
