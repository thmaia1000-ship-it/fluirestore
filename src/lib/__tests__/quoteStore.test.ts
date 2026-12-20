import { afterEach, describe, expect, test } from 'bun:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
// @ts-expect-error ESM server module without separate .d.ts
import { createAppServer } from '../../../server/index.mjs';
// @ts-expect-error ESM server module without separate .d.ts
import { DuplicateQuoteNumberError, FileQuoteStore } from '../../../server/quoteStore.mjs';

function dispatchServerRequest<T>(
  server: { emit: (event: string, ...args: unknown[]) => boolean },
  method: string,
  reqPath: string,
  body?: unknown,
): Promise<{ status: number; data: T }> {
  return new Promise((resolve, reject) => {
    const payload = body !== undefined ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const req = new Readable({ read() {} }) as Readable & {
      method: string;
      url: string;
      headers: Record<string, string>;
    };
    req.method = method;
    req.url = reqPath;
    req.headers = payload ? { 'content-type': 'application/json' } : {};

    let statusCode = 200;
    const chunks: Buffer[] = [];
    const res = {
      writeHead(code: number) {
        statusCode = code;
        return this;
      },
      end(chunk?: string | Buffer) {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8'));
        }
        try {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({
            status: statusCode,
            data: (text ? JSON.parse(text) : {}) as T,
          });
        } catch (err) {
          reject(err);
        }
      },
    };

    server.emit('request', req, res);
    if (payload) req.push(payload);
    req.push(null);
  });
}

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

  test('servidor HTTP compartilhado atende múltiplos dispositivos simultaneamente sem colisões', async () => {
    const filePath = await makeTempStorePath();
    const store = new FileQuoteStore(filePath);
    const server = createAppServer(store);

    const reserveResponses = await Promise.all(
      Array.from({ length: 10 }, () =>
        dispatchServerRequest<{ number: string }>(
          server,
          'POST',
          '/api/quotes/reserve-number',
          { year: 2026 },
        ),
      ),
    );

    const numbers = reserveResponses.map((r) => r.data.number);
    expect(new Set(numbers).size).toBe(10);
    expect(numbers.sort()[0]).toBe('2026-001');
    expect(numbers.sort()[9]).toBe('2026-010');

    // Salvar primeiro orçamento via POST
    const postRes = await dispatchServerRequest(server, 'POST', '/api/quotes', {
      id: 'http-q1',
      number: '2026-001',
      clientName: 'Maria HTTP',
      status: 'pendente',
      items: [],
      discount: 0,
      shipping: 0,
    });
    expect(postRes.status).toBe(201);

    // Tentar duplicar 2026-001 com outro id deve retornar HTTP 409
    const dupRes = await dispatchServerRequest(server, 'POST', '/api/quotes', {
      id: 'http-q2',
      number: '2026-001',
      clientName: 'Outro',
      status: 'pendente',
      items: [],
      discount: 0,
      shipping: 0,
    });
    expect(dupRes.status).toBe(409);

    const listRes = await dispatchServerRequest<{ quotes: Array<{ id: string }> }>(
      server,
      'GET',
      '/api/quotes',
    );
    expect(listRes.data.quotes).toHaveLength(1);
    expect(listRes.data.quotes[0].id).toBe('http-q1');
  });
});
