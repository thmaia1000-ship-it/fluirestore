import { readFileSync, promises as fs } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDatabase, HttpError } from './db.mjs';
import { signSessionToken, verifySessionToken } from './session.mjs';

const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5 MB (supports custom logo upload)

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function loadDotEnvIfPresent() {
  try {
    const envPath = path.join(process.cwd(), '.env');
    const content = readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  } catch {
    // No .env file — use environment variables directly
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Payload excede o limite permitido.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text.trim() ? JSON.parse(text) : {});
      } catch {
        reject(new HttpError(400, 'JSON inválido.'));
      }
    });

    req.on('error', reject);
  });
}

function extractBearerToken(req) {
  const header = req.headers?.authorization || req.headers?.Authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

async function resolveSession(req, db) {
  const token = extractBearerToken(req);
  if (!token) return null;
  const decoded = verifySessionToken(token, db.getSessionSecret());
  if (!decoded) return null;

  // Verify user still exists and is active in DB
  const user = await db.getUserById(decoded.userId);
  if (!user || !user.active) return null;

  return {
    userId: user.id,
    username: user.username,
    name: user.name,
    role: user.role,
  };
}

async function requireAuth(req, db) {
  const session = await resolveSession(req, db);
  if (!session) {
    throw new HttpError(401, 'Sessão expirada ou não autenticada. Faça login novamente.');
  }
  return session;
}

async function requireAdmin(req, db) {
  const session = await requireAuth(req, db);
  if (session.role !== 'admin') {
    throw new HttpError(403, 'Acesso restrito a administradores.');
  }
  return session;
}

async function tryServeStatic(req, res, distDir) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return false;
  }

  const parsedUrl = new URL(req.url || '/', 'http://localhost');
  const pathname = decodeURIComponent(parsedUrl.pathname);

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let targetFile = path.join(distDir, safePath === '/' ? 'index.html' : safePath);

  if (!targetFile.startsWith(distDir)) {
    return false;
  }

  try {
    const stat = await fs.stat(targetFile);
    if (stat.isDirectory()) {
      targetFile = path.join(targetFile, 'index.html');
    }
    const content = await fs.readFile(targetFile);
    const ext = path.extname(targetFile).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    res.end(req.method === 'HEAD' ? undefined : content);
    return true;
  } catch {
    if (!path.extname(pathname)) {
      try {
        const indexPath = path.join(distDir, 'index.html');
        const content = await fs.readFile(indexPath);
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
        });
        res.end(req.method === 'HEAD' ? undefined : content);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

export function createAppServer(db, options = {}) {
  const distDir = path.resolve(options.distDir || path.join(process.cwd(), 'dist'));

  return http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;

    if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      res.end();
      return;
    }

    try {
      // ---------- Public routes ----------
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          backend: db.backend,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/settings/logo' && method === 'GET') {
        const logoDataUrl = await db.getLogo();
        sendJson(res, 200, { logoDataUrl, backend: db.backend });
        return;
      }

      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await db.authenticate(body?.username, body?.password);
        if (!result.ok || !result.user) {
          sendJson(res, 401, { error: result.error });
          return;
        }
        const session = {
          userId: result.user.id,
          username: result.user.username,
          name: result.user.name,
          role: result.user.role,
        };
        const token = signSessionToken(session, db.getSessionSecret());
        sendJson(res, 200, { session, token, backend: db.backend });
        return;
      }

      if (pathname === '/api/auth/reset-requests' && method === 'POST') {
        const body = await readJsonBody(req);
        const request = await db.createResetRequest(body);
        sendJson(res, 201, { request, backend: db.backend });
        return;
      }

      // ---------- Authenticated routes ----------
      if (pathname === '/api/auth/me' && method === 'GET') {
        const session = await requireAuth(req, db);
        sendJson(res, 200, { session, backend: db.backend });
        return;
      }

      if (pathname === '/api/settings/logo' && method === 'PUT') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const logoDataUrl = await db.setLogo(body?.logoDataUrl ?? null);
        sendJson(res, 200, { logoDataUrl, backend: db.backend });
        return;
      }

      if (pathname === '/api/quotes' && method === 'GET') {
        await requireAuth(req, db);
        const result = await db.listQuotes();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes/reserve-number' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.reserveNumber(body?.year);
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes/sync' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.syncQuotes(body?.quotes);
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.upsertQuote(body);
        sendJson(res, 201, result);
        return;
      }

      const quoteAcceptMatch = /^\/api\/quotes\/([^/]+)\/accept$/.exec(pathname);
      if (quoteAcceptMatch && method === 'POST') {
        await requireAuth(req, db);
        const quoteId = decodeURIComponent(quoteAcceptMatch[1]);
        const body = await readJsonBody(req);
        const result = await db.acceptQuote(quoteId, body);
        sendJson(res, 201, result);
        return;
      }

      const quoteMatch = /^\/api\/quotes\/([^/]+)$/.exec(pathname);
      if (quoteMatch) {
        await requireAuth(req, db);
        const quoteId = decodeURIComponent(quoteMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await db.upsertQuote({ ...body, id: quoteId });
          sendJson(res, 200, result);
          return;
        }
        if (method === 'DELETE') {
          const result = await db.deleteQuote(quoteId);
          sendJson(res, 200, result);
          return;
        }
      }

      // ---------- Orders & Finance routes ----------
      if (pathname === '/api/orders' && method === 'GET') {
        await requireAuth(req, db);
        const result = await db.listOrders();
        sendJson(res, 200, result);
        return;
      }

      const orderStatusMatch = /^\/api\/orders\/([^/]+)\/status$/.exec(pathname);
      if (orderStatusMatch && method === 'PUT') {
        await requireAuth(req, db);
        const orderId = decodeURIComponent(orderStatusMatch[1]);
        const body = await readJsonBody(req);
        const result = await db.updateOrderStatus(orderId, body?.status);
        sendJson(res, 200, result);
        return;
      }

      const orderFinishMatch = /^\/api\/orders\/([^/]+)\/finish$/.exec(pathname);
      if (orderFinishMatch && method === 'POST') {
        await requireAuth(req, db);
        const orderId = decodeURIComponent(orderFinishMatch[1]);
        const body = await readJsonBody(req);
        const result = await db.finishOrder(orderId, body);
        sendJson(res, 200, result);
        return;
      }

      const orderMatch = /^\/api\/orders\/([^/]+)$/.exec(pathname);
      if (orderMatch && method === 'DELETE') {
        await requireAuth(req, db);
        const orderId = decodeURIComponent(orderMatch[1]);
        const result = await db.deleteOrder(orderId);
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/finance/entries' && method === 'GET') {
        await requireAuth(req, db);
        const result = await db.listFinancialEntries();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/finance/entries' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.createFinancialEntry(body);
        sendJson(res, 201, result);
        return;
      }

      const financeSettleMatch = /^\/api\/finance\/entries\/([^/]+)\/settle$/.exec(pathname);
      if (financeSettleMatch && method === 'POST') {
        await requireAuth(req, db);
        const entryId = decodeURIComponent(financeSettleMatch[1]);
        const body = await readJsonBody(req);
        const result = await db.settleFinancialEntry(entryId, body);
        sendJson(res, 200, result);
        return;
      }

      const financeEntryMatch = /^\/api\/finance\/entries\/([^/]+)$/.exec(pathname);
      if (financeEntryMatch) {
        await requireAuth(req, db);
        const entryId = decodeURIComponent(financeEntryMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await db.updateFinancialEntry(entryId, body);
          sendJson(res, 200, result);
          return;
        }
        if (method === 'DELETE') {
          const result = await db.deleteFinancialEntry(entryId);
          sendJson(res, 200, result);
          return;
        }
      }

      // ---------- Products & Clients routes ----------
      if (pathname === '/api/products' && method === 'GET') {
        await requireAuth(req, db);
        const result = await db.listProducts();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/products' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.createProduct(body);
        sendJson(res, 201, result);
        return;
      }

      const productMatch = /^\/api\/products\/([^/]+)$/.exec(pathname);
      if (productMatch) {
        await requireAuth(req, db);
        const productId = decodeURIComponent(productMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await db.updateProduct(productId, body);
          sendJson(res, 200, result);
          return;
        }
        if (method === 'DELETE') {
          const result = await db.deleteProduct(productId);
          sendJson(res, 200, result);
          return;
        }
      }

      if (pathname === '/api/clients' && method === 'GET') {
        await requireAuth(req, db);
        const result = await db.listClients();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/clients' && method === 'POST') {
        await requireAuth(req, db);
        const body = await readJsonBody(req);
        const result = await db.createClient(body);
        sendJson(res, 201, result);
        return;
      }

      const clientMatch = /^\/api\/clients\/([^/]+)$/.exec(pathname);
      if (clientMatch) {
        await requireAuth(req, db);
        const clientId = decodeURIComponent(clientMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await db.updateClient(clientId, body);
          sendJson(res, 200, result);
          return;
        }
        if (method === 'DELETE') {
          const result = await db.deleteClient(clientId);
          sendJson(res, 200, result);
          return;
        }
      }

      // ---------- Admin-only routes ----------
      if (pathname === '/api/users' && method === 'GET') {
        await requireAdmin(req, db);
        const users = await db.listUsers();
        sendJson(res, 200, { users, backend: db.backend });
        return;
      }

      if (pathname === '/api/users' && method === 'POST') {
        await requireAdmin(req, db);
        const body = await readJsonBody(req);
        const result = await db.createUser(body);
        sendJson(res, 201, { ...result, backend: db.backend });
        return;
      }

      const userMatch = /^\/api\/users\/([^/]+)$/.exec(pathname);
      if (userMatch) {
        const session = await requireAdmin(req, db);
        const userId = decodeURIComponent(userMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await db.updateUser(userId, body);
          sendJson(res, 200, { ...result, backend: db.backend });
          return;
        }
        if (method === 'DELETE') {
          const result = await db.deleteUser(userId, session.userId);
          sendJson(res, 200, { ...result, backend: db.backend });
          return;
        }
      }

      if (pathname === '/api/auth/reset-requests' && method === 'GET') {
        await requireAdmin(req, db);
        const requests = await db.listResetRequests();
        sendJson(res, 200, { requests, backend: db.backend });
        return;
      }

      const resetMatch = /^\/api\/auth\/reset-requests\/([^/]+)$/.exec(pathname);
      if (resetMatch) {
        await requireAdmin(req, db);
        const reqId = decodeURIComponent(resetMatch[1]);
        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const requests = await db.updateResetRequestStatus(reqId, body?.status);
          sendJson(res, 200, { requests, backend: db.backend });
          return;
        }
        if (method === 'DELETE') {
          const requests = await db.deleteResetRequest(reqId);
          sendJson(res, 200, { requests, backend: db.backend });
          return;
        }
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { error: 'Rota não encontrada.' });
        return;
      }

      const served = await tryServeStatic(req, res, distDir);
      if (!served) {
        sendJson(res, 404, { error: 'Recurso não encontrado.' });
      }
    } catch (err) {
      const statusCode =
        err && typeof err.statusCode === 'number' ? err.statusCode : 500;
      const payload = {
        error: err instanceof Error ? err.message : 'Erro interno do servidor.',
      };
      if (err && err.code) payload.code = err.code;
      sendJson(res, statusCode, payload);
    }
  });
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  loadDotEnvIfPresent();
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const db = await createDatabase(process.env);
  const server = createAppServer(db);

  server.listen(port, host, () => {
    console.log(
      `[FluireStore API] Escutando em http://${host}:${port} (banco: ${db.backend} | ${db.location})`,
    );
  });
}
