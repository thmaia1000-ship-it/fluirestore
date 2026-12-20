import { promises as fs } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createQuoteStore, DuplicateQuoteNumberError } from './quoteStore.mjs';

const MAX_BODY_BYTES = 2 * 1024 * 1024; // 2 MB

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

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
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
        const err = new Error('Payload excede o limite permitido.');
        err.statusCode = 413;
        reject(err);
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
        const err = new Error('JSON inválido.');
        err.statusCode = 400;
        reject(err);
      }
    });

    req.on('error', reject);
  });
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
    // SPA fallback for client routes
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

export function createAppServer(store, options = {}) {
  const distDir = path.resolve(options.distDir || path.join(process.cwd(), 'dist'));

  return http.createServer(async (req, res) => {
    const method = req.method || 'GET';
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const pathname = urlObj.pathname;

    if (method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    try {
      if (pathname === '/api/health' && method === 'GET') {
        sendJson(res, 200, {
          ok: true,
          backend: store.backend || 'file',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (pathname === '/api/quotes' && method === 'GET') {
        const result = await store.listQuotes();
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes/reserve-number' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await store.reserveNumber(body?.year);
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes/sync' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await store.syncQuotes(body?.quotes);
        sendJson(res, 200, result);
        return;
      }

      if (pathname === '/api/quotes' && method === 'POST') {
        const body = await readJsonBody(req);
        const result = await store.upsertQuote(body);
        sendJson(res, 201, result);
        return;
      }

      const itemMatch = /^\/api\/quotes\/([^/]+)$/.exec(pathname);
      if (itemMatch) {
        const quoteId = decodeURIComponent(itemMatch[1]);

        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const result = await store.upsertQuote({ ...body, id: quoteId });
          sendJson(res, 200, result);
          return;
        }

        if (method === 'DELETE') {
          const result = await store.deleteQuote(quoteId);
          sendJson(res, 200, result);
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
      if (err instanceof DuplicateQuoteNumberError) {
        sendJson(res, 409, {
          error: err.message,
          code: err.code,
        });
        return;
      }
      const statusCode =
        err && typeof err.statusCode === 'number' ? err.statusCode : 500;
      sendJson(res, statusCode, {
        error: err instanceof Error ? err.message : 'Erro interno do servidor.',
      });
    }
  });
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const store = createQuoteStore(process.env);
  const server = createAppServer(store);

  server.listen(port, host, () => {
    console.log(
      `[FluireStore API] Escutando em http://${host}:${port} (armazenamento: ${store.backend})`,
    );
  });
}
