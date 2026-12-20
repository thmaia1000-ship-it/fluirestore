import { afterEach, describe, expect, test } from 'bun:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
// @ts-expect-error ESM server module without separate .d.ts
import { DuplicateQuoteNumberError, FileQuoteStore } from '../../../server/quoteStore.mjs';

const tempDirs: string[] = [];

async function makeTempStorePath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fluirestore-qstore-'));
  tempDirs.push(dir);
  return path.join(dir, 'quotes.json');
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe('Armazenamento compartilhado de numeração (FileQuoteStore)', () => {
  test('20 reservas simultâneas geram YYYY-001..YYYY-020 sem repetição', async () => {
    const filePath = await makeTempStorePath();
    const store = new FileQuoteStore(filePath);
    const year = 2026;

    const results = await Promise.all(
      Array.from({ length: 20 }, () => store.reserveNumber(year)),
    );
    const numbers = results.map((r: { number: string }) => r.number);

    expect(new Set(numbers).size).toBe(20);
    for (const num of numbers) {
      expect(num).toMatch(/^2026-\d{3}$/);
    }
    const sorted = [...numbers].sort();
    expect(sorted[0]).toBe('2026-001');
    expect(sorted[19]).toBe('2026-020');

    // Novo store apontando para o mesmo arquivo mantém a sequência após reinício
    const restartedStore = new FileQuoteStore(filePath);
    const next = await restartedStore.reserveNumber(year);
    expect(next.number).toBe('2026-021');
  });

  test('impede duplicidade de número (409) e não reutiliza número após exclusão', async () => {
    const filePath = await makeTempStorePath();
    const store = new FileQuoteStore(filePath);

    const reserved1 = await store.reserveNumber(2026);
    expect(reserved1.number).toBe('2026-001');

    await store.upsertQuote({
      id: 'q-1',
      number: reserved1.number,
      clientName: 'Cliente Um',
      status: 'pendente',
      items: [],
      discount: 0,
      shipping: 0,
    });

    // Outro ID tentando salvar o mesmo número deve falhar com DuplicateQuoteNumberError (409)
    let caught: unknown = null;
    try {
      await store.upsertQuote({
        id: 'q-2',
        number: '2026-001',
        clientName: 'Cliente Dois',
        status: 'pendente',
        items: [],
        discount: 0,
        shipping: 0,
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(DuplicateQuoteNumberError);
    expect((caught as { statusCode?: number }).statusCode).toBe(409);

    // Excluir q-1 não volta o contador
    await store.deleteQuote('q-1');
    const reserved2 = await store.reserveNumber(2026);
    expect(reserved2.number).toBe('2026-002');
  });

  test('syncQuotes reatribui números colidentes vindos de outro navegador', async () => {
    const filePath = await makeTempStorePath();
    const store = new FileQuoteStore(filePath);

    await store.upsertQuote({
      id: 'server-q1',
      number: '2026-001',
      clientName: 'Servidor',
      status: 'aprovado',
      items: [],
    });

    const synced = await store.syncQuotes([
      {
        id: 'device-b-q1',
        number: '2026-001', // colisão com server-q1
        clientName: 'Dispositivo B',
        status: 'pendente',
        items: [],
      },
    ]);

    expect(synced.quotes).toHaveLength(2);
    expect(synced.reassigned).toHaveLength(1);
    expect(synced.reassigned[0].oldNumber).toBe('2026-001');
    expect(synced.reassigned[0].newNumber).toBe('2026-002');
  });
});
