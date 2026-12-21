import { describe, expect, test } from 'bun:test';
import {
  acceptQuoteLocally,
  calculateFinanceSummary,
  finishOrderLocally,
  settleFinancialEntryLocally,
  type FinancialEntry,
} from '../finance';
import { createEmptyQuote, type Quote } from '../quotes';

function makeQuote(totalUnit = 200): Quote {
  return {
    ...createEmptyQuote([]),
    id: 'q-fin-1',
    number: '2026-010',
    clientName: 'Beatriz Alves',
    clientPhone: '(92) 99111-2222',
    items: [
      {
        id: 'i1',
        description: 'Kit Foto-Ímã (12 un.)',
        quantity: 2,
        unitPrice: totalUnit / 2,
      },
    ],
    discount: 0,
    shipping: 0,
  };
}

describe('Financeiro e Pedidos FluireStore (lógica)', () => {
  test('aceitar orçamento divide entrada em Recebidos, restante em Contas a Receber e cria pedido', () => {
    const quote = makeQuote(200);
    const res = acceptQuoteLocally(
      quote,
      {
        downPaymentAmount: 80,
        paymentMethod: 'Pix',
        paymentDate: '2026-12-20',
        dueDate: '2026-12-27',
        notes: 'Entrada paga via Pix',
      },
      [],
      [],
      [quote],
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.quote.status).toBe('aprovado');
    expect(res.order.orderNumber).toMatch(/^PED-\d{4}-001$/);
    expect(res.order.status).toBe('em_producao');
    expect(res.order.totalAmount).toBe(200);
    expect(res.order.paidAmount).toBe(80);
    expect(res.order.remainingAmount).toBe(120);

    const summary = calculateFinanceSummary(res.entries);
    expect(summary.totalRecebidos).toBe(80);
    expect(summary.totalAReceber).toBe(120);
    expect(summary.saldoCaixa).toBe(80);
    expect(summary.saldoProjetado).toBe(200);

    // Aceite duplicado é bloqueado
    const dup = acceptQuoteLocally(
      res.quote,
      {
        downPaymentAmount: 50,
        paymentMethod: 'Pix',
        paymentDate: '2026-12-20',
        dueDate: '2026-12-27',
      },
      res.orders,
      res.entries,
      res.quotes,
    );
    expect(dup.ok).toBe(false);
  });

  test('entrada de 100% não gera conta a receber em aberto', () => {
    const quote = makeQuote(150);
    const res = acceptQuoteLocally(
      quote,
      {
        downPaymentAmount: 150,
        paymentMethod: 'Cartão de crédito',
        paymentDate: '2026-12-20',
        dueDate: '2026-12-20',
      },
      [],
      [],
      [quote],
    );

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.order.remainingAmount).toBe(0);
    expect(res.entries).toHaveLength(1);
    expect(res.entries[0].kind).toBe('recebido');
  });

  test('finalizar pedido quita saldo restante, move para Recebidos e conclui orçamento', () => {
    const quote = makeQuote(200);
    const accepted = acceptQuoteLocally(
      quote,
      {
        downPaymentAmount: 80,
        paymentMethod: 'Pix',
        paymentDate: '2026-12-20',
        dueDate: '2026-12-27',
      },
      [],
      [],
      [quote],
    );
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;

    const finished = finishOrderLocally(
      accepted.order,
      {
        finalPaymentAmount: 120,
        paymentMethod: 'Dinheiro',
        paymentDate: '2026-12-23',
        notes: 'Retirado',
      },
      accepted.orders,
      accepted.entries,
      accepted.quotes,
    );

    expect(finished.ok).toBe(true);
    if (!finished.ok) return;
    expect(finished.order.status).toBe('finalizado');
    expect(finished.order.paidAmount).toBe(200);
    expect(finished.order.remainingAmount).toBe(0);
    expect(finished.quotes[0].status).toBe('concluido');

    const summary = calculateFinanceSummary(finished.entries);
    expect(summary.totalRecebidos).toBe(200);
    expect(summary.totalAReceber).toBe(0);
    expect(summary.saldoCaixa).toBe(200);
  });

  test('liquidação manual de conta a receber e conta a pagar calcula saldo corretamente', () => {
    const payable: FinancialEntry = {
      id: 'exp-1',
      kind: 'a_pagar',
      status: 'pendente',
      category: 'Insumos e papéis',
      description: 'Papel fotográfico A4',
      counterparty: 'Fornecedor X',
      amount: 55.5,
      dueDate: '2026-12-25',
      paidAt: null,
      paymentMethod: 'Pix',
      orderId: null,
      quoteId: null,
      quoteNumber: '',
      notes: '',
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
    };
    const receivable: FinancialEntry = {
      ...payable,
      id: 'rec-1',
      kind: 'a_receber',
      category: 'Venda avulsa',
      description: 'Venda Fotinhas Retrô',
      amount: 120,
    };

    const initialSummary = calculateFinanceSummary([payable, receivable]);
    expect(initialSummary.totalAReceber).toBe(120);
    expect(initialSummary.totalAPagarAberto).toBe(55.5);
    expect(initialSummary.saldoCaixa).toBe(0);
    expect(initialSummary.saldoProjetado).toBeCloseTo(64.5, 2);

    const paidRec = settleFinancialEntryLocally(
      'rec-1',
      { paymentDate: '2026-12-20', paymentMethod: 'Pix' },
      [payable, receivable],
      [],
    );
    const paidExp = settleFinancialEntryLocally(
      'exp-1',
      { paymentDate: '2026-12-20', paymentMethod: 'Pix' },
      paidRec.entries,
      paidRec.orders,
    );

    const finalSummary = calculateFinanceSummary(paidExp.entries);
    expect(finalSummary.totalRecebidos).toBe(120);
    expect(finalSummary.totalAReceber).toBe(0);
    expect(finalSummary.totalAPagarAberto).toBe(0);
    expect(finalSummary.totalPagoSaidas).toBe(55.5);
    expect(finalSummary.saldoCaixa).toBeCloseTo(64.5, 2);

    const reopened = settleFinancialEntryLocally(
      'exp-1',
      { reopen: true },
      paidExp.entries,
      paidExp.orders,
    );
    expect(reopened.entry?.status).toBe('pendente');
    expect(reopened.entry?.paidAt).toBeNull();
  });
});
