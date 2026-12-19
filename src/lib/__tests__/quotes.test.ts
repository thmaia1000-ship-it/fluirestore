import { describe, expect, test } from 'bun:test';
import { PAGE_HEIGHT_MM, PAGE_WIDTH_MM } from '../layout';
import {
  calculateItemSubtotal,
  calculateQuoteTotals,
  createEmptyQuote,
  formatCurrencyBRL,
  formatDateBR,
  generateNextQuoteNumber,
  type Quote,
} from '../quotes';
import { generateQuotePdf } from '../quotePdfExport';

const PT_PER_MM = 72 / 25.4;

describe('Orçamentos FluireStore (lógica e cálculos)', () => {
  test('calcula subtotal por item e totais com desconto e frete', () => {
    expect(calculateItemSubtotal({ quantity: 3, unitPrice: 29.9 })).toBeCloseTo(89.7, 2);
    expect(calculateItemSubtotal({ quantity: -2, unitPrice: 50 })).toBe(0);

    const totals = calculateQuoteTotals({
      items: [
        { id: '1', description: 'Kit Foto-Ímã 12 un.', quantity: 2, unitPrice: 45 },
        { id: '2', description: 'Caixa presenteável', quantity: 1, unitPrice: 18.5 },
      ],
      discount: 10,
      shipping: 15,
    });

    expect(totals.subtotal).toBeCloseTo(108.5, 2);
    expect(totals.discount).toBeCloseTo(10, 2);
    expect(totals.shipping).toBeCloseTo(15, 2);
    expect(totals.total).toBeCloseTo(113.5, 2);
  });

  test('desconto não ultrapassa o subtotal (total mínimo >= frete)', () => {
    const totals = calculateQuoteTotals({
      items: [{ id: '1', description: 'Item', quantity: 1, unitPrice: 20 }],
      discount: 100,
      shipping: 12,
    });
    expect(totals.discount).toBe(20);
    expect(totals.total).toBe(12);
  });

  test('gera numeração sequencial por ano e formata moeda e data em pt-BR', () => {
    const year = new Date().getFullYear();
    expect(generateNextQuoteNumber([])).toBe(`${year}-001`);
    expect(
      generateNextQuoteNumber([{ number: `${year}-001` }, { number: `${year}-007` }]),
    ).toBe(`${year}-008`);

    expect(formatDateBR('2026-12-19')).toBe('19/12/2026');
    expect(formatCurrencyBRL(125.5)).toContain('125,50');
  });

  test('gera PDF A4 personalizado da FluireStore contendo marca, cliente e itens', async () => {
    const quote: Quote = {
      ...createEmptyQuote([]),
      number: '2026-042',
      status: 'pendente',
      createdAt: '2026-12-19',
      validUntil: '2026-12-26',
      clientName: 'Ana Paula Souza',
      clientPhone: '(11) 99999-0000',
      clientEmail: 'ana@exemplo.com',
      items: [
        {
          id: 'i1',
          description: 'Kit Foto-Ímã Personalizado (12 unidades)',
          quantity: 2,
          unitPrice: 49.9,
        },
        {
          id: 'i2',
          description: 'Embalagem kraft com fita',
          quantity: 2,
          unitPrice: 8,
        },
      ],
      discount: 5.8,
      shipping: 14,
    };

    const doc = await generateQuotePdf(quote, { compress: false });
    expect(doc.getNumberOfPages()).toBe(1);

    const rawPdf = doc.output();
    expect(rawPdf).toContain('/Count 1');

    const mediaBoxMatch = rawPdf.match(/\/MediaBox \[0 0 (\d+\.\d+) (\d+\.\d+)\]/);
    expect(mediaBoxMatch).not.toBeNull();
    expect(parseFloat(mediaBoxMatch![1])).toBeCloseTo(PAGE_WIDTH_MM * PT_PER_MM, 2);
    expect(parseFloat(mediaBoxMatch![2])).toBeCloseTo(PAGE_HEIGHT_MM * PT_PER_MM, 2);

    expect(rawPdf).toContain('Fluire');
    expect(rawPdf).toContain('2026-042');
    expect(rawPdf).toContain('Ana Paula Souza');
    expect(rawPdf).toContain('Kit Foto-');
  });
});
