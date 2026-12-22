import { afterEach, describe, expect, test } from 'bun:test';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
// @ts-expect-error ESM server module without separate .d.ts
import { createDatabase } from '../../../server/db.mjs';
// @ts-expect-error ESM server module without separate .d.ts
import { createAppServer } from '../../../server/index.mjs';

const tempDirs: string[] = [];

async function makeTempDbPath(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fluirestore-sql-'));
  tempDirs.push(dir);
  return path.join(dir, 'fluirestore.db');
}

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

function dispatchRequest<T>(
  server: { emit: (event: string, ...args: unknown[]) => boolean },
  method: string,
  reqPath: string,
  options?: { body?: unknown; token?: string },
): Promise<{ status: number; data: T }> {
  return new Promise((resolve, reject) => {
    const payload =
      options?.body !== undefined
        ? Buffer.from(JSON.stringify(options.body), 'utf8')
        : null;
    const req = new Readable({ read() {} }) as Readable & {
      method: string;
      url: string;
      headers: Record<string, string>;
    };
    req.method = method;
    req.url = reqPath;
    req.headers = {};
    if (payload) req.headers['content-type'] = 'application/json';
    if (options?.token) req.headers.authorization = `Bearer ${options.token}`;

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

describe('Banco de dados relacional FluireStore (SQLite + API autenticada)', () => {
  test('faz seed do admin fluire/240424 com hash scrypt, protege rotas e controla perfis', async () => {
    const dbPath = await makeTempDbPath();
    const db = await createDatabase({}, { sqlitePath: dbPath, legacyQuotesFile: null });
    const server = createAppServer(db);

    try {
      // Sem token -> 401
      const unauthQuotes = await dispatchRequest(server, 'GET', '/api/quotes');
      expect(unauthQuotes.status).toBe(401);

      // Senha antiga rejeitada -> 401
      const badLogin = await dispatchRequest(server, 'POST', '/api/auth/login', {
        body: { username: 'fluire', password: '2404' },
      });
      expect(badLogin.status).toBe(401);

      // Login admin válido -> 200 com token
      const adminLogin = await dispatchRequest<{
        token: string;
        session: { role: string; username: string };
        backend: string;
      }>(server, 'POST', '/api/auth/login', {
        body: { username: 'fluire', password: '240424' },
      });
      expect(adminLogin.status).toBe(200);
      expect(adminLogin.data.backend).toBe('sqlite');
      expect(adminLogin.data.session.role).toBe('admin');
      const adminToken = adminLogin.data.token;

      // Criar operador
      const createOp = await dispatchRequest<{ user: { id: string } }>(
        server,
        'POST',
        '/api/users',
        {
          token: adminToken,
          body: {
            name: 'Clara Operadora',
            username: 'clara',
            password: '9876',
            email: 'clara@fluire.com',
            role: 'operador',
            active: true,
          },
        },
      );
      expect(createOp.status).toBe(201);

      // Login operador
      const opLogin = await dispatchRequest<{ token: string }>(
        server,
        'POST',
        '/api/auth/login',
        { body: { username: 'clara', password: '9876' } },
      );
      expect(opLogin.status).toBe(200);

      // Operador não pode acessar /api/users (403)
      const forbidden = await dispatchRequest(server, 'GET', '/api/users', {
        token: opLogin.data.token,
      });
      expect(forbidden.status).toBe(403);

      // Senha nunca é exposta na lista de usuários
      const listUsers = await dispatchRequest<{ users: Array<Record<string, unknown>> }>(
        server,
        'GET',
        '/api/users',
        { token: adminToken },
      );
      expect(listUsers.status).toBe(200);
      expect(listUsers.data.users).toHaveLength(2);
      expect('password' in listUsers.data.users[0]).toBe(false);
      expect('password_hash' in listUsers.data.users[0]).toBe(false);

      // Desativar operador bloqueia login
      await dispatchRequest(server, 'PUT', `/api/users/${createOp.data.user.id}`, {
        token: adminToken,
        body: { active: false },
      });
      const blockedLogin = await dispatchRequest(server, 'POST', '/api/auth/login', {
        body: { username: 'clara', password: '9876' },
      });
      expect(blockedLogin.status).toBe(401);

      // Protege admin principal contra exclusão
      const delPrimary = await dispatchRequest(
        server,
        'DELETE',
        '/api/users/user-admin-fluire',
        { token: adminToken },
      );
      expect(delPrimary.status).toBe(400);

      // Solicitação de recuperação de senha (rota pública) e leitura pelo admin
      const resetCreate = await dispatchRequest<{ request: { id: string; status: string } }>(
        server,
        'POST',
        '/api/auth/reset-requests',
        {
          body: { username: 'clara', contact: 'clara@fluire.com', note: 'Esqueci' },
        },
      );
      expect(resetCreate.status).toBe(201);
      expect(resetCreate.data.request.status).toBe('pendente');

      const resetList = await dispatchRequest<{ requests: Array<{ id: string }> }>(
        server,
        'GET',
        '/api/auth/reset-requests',
        { token: adminToken },
      );
      expect(resetList.data.requests).toHaveLength(1);

      // Logo personalizado salvo e recuperado publicamente
      const logoUrl = 'data:image/png;base64,iVBORw0KGgo=';
      const saveLogo = await dispatchRequest(server, 'PUT', '/api/settings/logo', {
        token: adminToken,
        body: { logoDataUrl: logoUrl },
      });
      expect(saveLogo.status).toBe(200);

      const readLogo = await dispatchRequest<{ logoDataUrl: string }>(
        server,
        'GET',
        '/api/settings/logo',
      );
      expect(readLogo.data.logoDataUrl).toBe(logoUrl);
    } finally {
      await db.close();
    }
  });

  test('20 reservas simultâneas geram YYYY-001..YYYY-020 sem repetição, persistem após reabrir e bloqueiam duplicidade', async () => {
    const dbPath = await makeTempDbPath();
    const db = await createDatabase({}, { sqlitePath: dbPath, legacyQuotesFile: null });
    const server = createAppServer(db);

    try {
      const login = await dispatchRequest<{ token: string }>(
        server,
        'POST',
        '/api/auth/login',
        { body: { username: 'fluire', password: '240424' } },
      );
      const token = login.data.token;

      const reserves = await Promise.all(
        Array.from({ length: 20 }, () =>
          dispatchRequest<{ number: string }>(
            server,
            'POST',
            '/api/quotes/reserve-number',
            { token, body: { year: 2026 } },
          ),
        ),
      );
      const numbers = reserves.map((r) => r.data.number);
      expect(new Set(numbers).size).toBe(20);
      expect(numbers.sort()[0]).toBe('2026-001');
      expect(numbers.sort()[19]).toBe('2026-020');

      // Criar orçamento 2026-001
      const createRes = await dispatchRequest(server, 'POST', '/api/quotes', {
        token,
        body: {
          id: 'sql-q1',
          number: '2026-001',
          clientName: 'Cliente SQLite',
          status: 'pendente',
          items: [],
          discount: 0,
          shipping: 0,
        },
      });
      expect(createRes.status).toBe(201);

      // Duplicar 2026-001 -> 409
      const dupRes = await dispatchRequest(server, 'POST', '/api/quotes', {
        token,
        body: {
          id: 'sql-q2',
          number: '2026-001',
          clientName: 'Outro Cliente',
          status: 'pendente',
          items: [],
        },
      });
      expect(dupRes.status).toBe(409);

      // Excluir não decrementa o contador
      await dispatchRequest(server, 'DELETE', '/api/quotes/sql-q1', { token });
    } finally {
      await db.close();
    }

    // Reabrir banco do disco confirma persistência do contador (próximo = 2026-021)
    const reopened = await createDatabase({}, { sqlitePath: dbPath, legacyQuotesFile: null });
    try {
      const next = await reopened.reserveNumber(2026);
      expect(next.number).toBe('2026-021');
    } finally {
      await reopened.close();
    }
  });

  test('fluxo completo: aceite de orçamento -> pedido -> recebidos/a receber -> finalização -> contas a pagar', async () => {
    const dbPath = await makeTempDbPath();
    const db = await createDatabase({}, { sqlitePath: dbPath, legacyQuotesFile: null });
    const server = createAppServer(db);

    try {
      const loginRes = await dispatchRequest<{ token: string }>(
        server,
        'POST',
        '/api/auth/login',
        { body: { username: 'fluire', password: '240424' } },
      );
      const token = loginRes.data.token;

      // 1. Criar orçamento de R$ 200,00
      const quoteRes = await dispatchRequest<{ quote: { id: string } }>(
        server,
        'POST',
        '/api/quotes',
        {
          token,
          body: {
            id: 'q-flow-1',
            number: '2026-101',
            clientName: 'Carla Dias',
            clientPhone: '(92) 99888-7777',
            status: 'pendente',
            items: [{ id: 'it1', description: 'Kit Foto-Ímã', quantity: 2, unitPrice: 100 }],
            discount: 0,
            shipping: 0,
          },
        },
      );
      expect(quoteRes.status).toBe(201);

      // 2. Aceitar orçamento com entrada de R$ 80,00
      const acceptRes = await dispatchRequest<{
        order: { id: string; orderNumber: string; status: string; paidAmount: number; remainingAmount: number };
        quote: { status: string };
        entries: Array<{ kind: string; status: string; amount: number }>;
      }>(server, 'POST', '/api/quotes/q-flow-1/accept', {
        token,
        body: {
          downPaymentAmount: 80,
          paymentMethod: 'Pix',
          paymentDate: '2026-12-20',
          dueDate: '2026-12-27',
        },
      });
      expect(acceptRes.status).toBe(201);
      expect(acceptRes.data.quote.status).toBe('aprovado');
      expect(acceptRes.data.order.orderNumber).toBe('PED-2026-001');
      expect(acceptRes.data.order.status).toBe('em_producao');
      expect(acceptRes.data.order.paidAmount).toBe(80);
      expect(acceptRes.data.order.remainingAmount).toBe(120);

      const receivedAfterAccept = acceptRes.data.entries.filter((e) => e.kind === 'recebido');
      const receivableAfterAccept = acceptRes.data.entries.filter(
        (e) => e.kind === 'a_receber' && e.status === 'pendente',
      );
      expect(receivedAfterAccept).toHaveLength(1);
      expect(receivedAfterAccept[0].amount).toBe(80);
      expect(receivableAfterAccept).toHaveLength(1);
      expect(receivableAfterAccept[0].amount).toBe(120);

      // Aceite duplicado -> 409
      const dupAccept = await dispatchRequest(
        server,
        'POST',
        '/api/quotes/q-flow-1/accept',
        { token, body: { downPaymentAmount: 50 } },
      );
      expect(dupAccept.status).toBe(409);

      // 3. Finalizar pedido quitando os R$ 120,00 restantes
      const finishRes = await dispatchRequest<{
        order: { status: string; paidAmount: number; remainingAmount: number };
        quotes: Array<{ id: string; status: string }>;
        entries: Array<{ kind: string; status: string; amount: number }>;
      }>(server, 'POST', `/api/orders/${acceptRes.data.order.id}/finish`, {
        token,
        body: {
          finalPaymentAmount: 120,
          paymentMethod: 'Cartão de crédito',
          paymentDate: '2026-12-24',
        },
      });
      expect(finishRes.status).toBe(200);
      expect(finishRes.data.order.status).toBe('finalizado');
      expect(finishRes.data.order.paidAmount).toBe(200);
      expect(finishRes.data.order.remainingAmount).toBe(0);
      expect(finishRes.data.quotes.find((q) => q.id === 'q-flow-1')?.status).toBe('concluido');

      const openReceivables = finishRes.data.entries.filter(
        (e) => e.kind === 'a_receber' && e.status === 'pendente',
      );
      expect(openReceivables).toHaveLength(0);
      const totalReceived = finishRes.data.entries
        .filter((e) => e.kind === 'recebido')
        .reduce((acc, e) => acc + e.amount, 0);
      expect(totalReceived).toBe(200);

      // 4. Criar e liquidar conta a pagar de R$ 50,00
      const payCreate = await dispatchRequest<{ entry: { id: string; status: string } }>(
        server,
        'POST',
        '/api/finance/entries',
        {
          token,
          body: {
            kind: 'a_pagar',
            category: 'Insumos e papéis',
            description: 'Manta magnética',
            counterparty: 'Fornecedor ABC',
            amount: 50,
            dueDate: '2026-12-30',
            paymentMethod: 'Pix',
          },
        },
      );
      expect(payCreate.status).toBe(201);
      expect(payCreate.data.entry.status).toBe('pendente');

      const paySettle = await dispatchRequest<{ entry: { status: string; paidAt: string | null } }>(
        server,
        'POST',
        `/api/finance/entries/${payCreate.data.entry.id}/settle`,
        {
          token,
          body: { paymentDate: '2026-12-29', paymentMethod: 'Pix' },
        },
      );
      expect(paySettle.status).toBe(200);
      expect(paySettle.data.entry.status).toBe('pago');
      expect(paySettle.data.entry.paidAt).toBe('2026-12-29');
    } finally {
      await db.close();
    }
  });

  test('CRUD autenticado de produtos/serviços e clientes', async () => {
    const dbPath = await makeTempDbPath();
    const db = await createDatabase({}, { sqlitePath: dbPath, legacyQuotesFile: null });
    const server = createAppServer(db);

    try {
      const loginRes = await dispatchRequest<{ token: string }>(
        server,
        'POST',
        '/api/auth/login',
        { body: { username: 'fluire', password: '240424' } },
      );
      const token = loginRes.data.token;

      // Validação: nome obrigatório -> 400
      const badProd = await dispatchRequest(server, 'POST', '/api/products', {
        token,
        body: { name: '   ', unitPrice: 10 },
      });
      expect(badProd.status).toBe(400);

      // Criar produto
      const createProd = await dispatchRequest<{
        product: { id: string; kind: string; name: string; unitPrice: number; active: boolean };
      }>(server, 'POST', '/api/products', {
        token,
        body: {
          kind: 'produto',
          name: 'Kit Foto-Ímã 12 un.',
          category: 'Foto-Ímã',
          unit: 'kit',
          unitPrice: 49.9,
          costPrice: 18,
          description: 'Manta magnética 0.3mm',
          active: true,
        },
      });
      expect(createProd.status).toBe(201);
      expect(createProd.data.product.unitPrice).toBe(49.9);
      expect(createProd.data.product.active).toBe(true);

      // Atualizar e desativar produto
      const updProd = await dispatchRequest<{
        product: { unitPrice: number; active: boolean };
      }>(server, 'PUT', `/api/products/${createProd.data.product.id}`, {
        token,
        body: { unitPrice: 55, active: false },
      });
      expect(updProd.status).toBe(200);
      expect(updProd.data.product.unitPrice).toBe(55);
      expect(updProd.data.product.active).toBe(false);

      // Excluir produto
      const delProd = await dispatchRequest<{ deleted: boolean; products: unknown[] }>(
        server,
        'DELETE',
        `/api/products/${createProd.data.product.id}`,
        { token },
      );
      expect(delProd.status).toBe(200);
      expect(delProd.data.deleted).toBe(true);
      expect(delProd.data.products).toHaveLength(0);

      // Validação cliente: nome obrigatório -> 400
      const badClient = await dispatchRequest(server, 'POST', '/api/clients', {
        token,
        body: { name: '' },
      });
      expect(badClient.status).toBe(400);

      // Criar, editar e excluir cliente
      const createClient = await dispatchRequest<{
        client: { id: string; name: string; phone: string; active: boolean };
      }>(server, 'POST', '/api/clients', {
        token,
        body: {
          name: 'Helena Martins',
          phone: '(92) 99123-4567',
          email: 'helena@exemplo.com',
          instagram: '@helena',
          city: 'Manaus/AM',
          active: true,
        },
      });
      expect(createClient.status).toBe(201);
      expect(createClient.data.client.name).toBe('Helena Martins');

      const updClient = await dispatchRequest<{
        client: { phone: string; active: boolean };
      }>(server, 'PUT', `/api/clients/${createClient.data.client.id}`, {
        token,
        body: { phone: '(92) 98888-0000', active: false },
      });
      expect(updClient.status).toBe(200);
      expect(updClient.data.client.phone).toBe('(92) 98888-0000');
      expect(updClient.data.client.active).toBe(false);

      const delClient = await dispatchRequest<{ deleted: boolean; clients: unknown[] }>(
        server,
        'DELETE',
        `/api/clients/${createClient.data.client.id}`,
        { token },
      );
      expect(delClient.status).toBe(200);
      expect(delClient.data.deleted).toBe(true);
      expect(delClient.data.clients).toHaveLength(0);
    } finally {
      await db.close();
    }
  });
});
