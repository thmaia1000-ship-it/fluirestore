import crypto from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPassword } from './password.mjs';
import { generateSessionSecret } from './session.mjs';

export const DEFAULT_ADMIN_USERNAME = 'fluire';
export const DEFAULT_ADMIN_PASSWORD = '240424';
export const DEFAULT_ADMIN_EMAIL = 'br3tech.am@gmail.com';
export const QUOTE_NUMBER_REGEX = /^(\d{4})-(\d+)$/;

export class HttpError extends Error {
  constructor(statusCode, message, code) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    if (code) this.code = code;
  }
}

export class DuplicateQuoteNumberError extends HttpError {
  constructor(number) {
    super(
      409,
      `O número de orçamento #${number} já está em uso em outro registro.`,
      'DUPLICATE_QUOTE_NUMBER',
    );
    this.name = 'DuplicateQuoteNumberError';
  }
}

export function formatQuoteNumber(year, sequence) {
  return `${year}-${String(sequence).padStart(3, '0')}`;
}

export function parseQuoteNumber(numberStr) {
  if (typeof numberStr !== 'string') return null;
  const match = QUOTE_NUMBER_REGEX.exec(numberStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const sequence = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(sequence) || sequence < 1) {
    return null;
  }
  return { year, sequence };
}

function normalizeYear(requestedYear) {
  const num = Number(requestedYear);
  if (Number.isInteger(num) && num >= 2000 && num <= 9999) return num;
  return new Date().getFullYear();
}

function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase();
}

function createId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function toSafeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email || '',
    role: row.role === 'admin' ? 'admin' : 'operador',
    active: row.active === true || Number(row.active) === 1,
    isPrimaryAdmin: row.is_primary_admin === true || Number(row.is_primary_admin) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToQuote(row) {
  let items = [];
  try {
    const parsed = JSON.parse(row.items_json || '[]');
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  return {
    id: row.id,
    number: row.number,
    status: row.status,
    createdAt: row.created_at,
    validUntil: row.valid_until,
    clientName: row.client_name || '',
    clientPhone: row.client_phone || '',
    clientEmail: row.client_email || '',
    items,
    discount: Number(row.discount || 0),
    shipping: Number(row.shipping || 0),
    deliveryTime: row.delivery_time || '',
    paymentTerms: row.payment_terms || '',
    notes: row.notes || '',
    updatedAt: row.updated_at,
  };
}

function rowToResetRequest(row) {
  return {
    id: row.id,
    username: row.username,
    contact: row.contact || '',
    note: row.note || '',
    status: row.status === 'atendida' ? 'atendida' : 'pendente',
    createdAt: row.created_at,
  };
}

const ORDER_NUMBER_REGEX = /^PED-(\d{4})-(\d+)$/i;
const VALID_ORDER_STATUSES = ['em_producao', 'pronto', 'finalizado', 'cancelado'];
const VALID_FINANCE_KINDS = ['recebido', 'a_receber', 'a_pagar'];

function roundMoney(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Number(num.toFixed(2));
}

function computeQuoteTotal(items, discount, shipping) {
  const subtotal = (Array.isArray(items) ? items : []).reduce((acc, item) => {
    const qty = Number.isFinite(Number(item?.quantity)) ? Math.max(0, Number(item.quantity)) : 0;
    const price = Number.isFinite(Number(item?.unitPrice)) ? Math.max(0, Number(item.unitPrice)) : 0;
    return acc + Number((qty * price).toFixed(2));
  }, 0);
  const safeDiscount = Math.min(subtotal, roundMoney(discount));
  const safeShipping = roundMoney(shipping);
  return roundMoney(Math.max(0, subtotal - safeDiscount + safeShipping));
}

function formatOrderNumber(year, sequence) {
  return `PED-${year}-${String(sequence).padStart(3, '0')}`;
}

function parseOrderNumber(numberStr) {
  if (typeof numberStr !== 'string') return null;
  const match = ORDER_NUMBER_REGEX.exec(numberStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const sequence = Number(match[2]);
  if (!Number.isInteger(year) || !Number.isInteger(sequence) || sequence < 1) {
    return null;
  }
  return { year, sequence };
}

function rowToOrder(row) {
  let items = [];
  try {
    const parsed = JSON.parse(row.items_json || '[]');
    if (Array.isArray(parsed)) items = parsed;
  } catch {
    items = [];
  }
  return {
    id: row.id,
    orderNumber: row.order_number,
    quoteId: row.quote_id,
    quoteNumber: row.quote_number,
    clientName: row.client_name || '',
    clientPhone: row.client_phone || '',
    clientEmail: row.client_email || '',
    items,
    totalAmount: Number(row.total_amount || 0),
    downPaymentAmount: Number(row.down_payment_amount || 0),
    paidAmount: Number(row.paid_amount || 0),
    remainingAmount: Number(row.remaining_amount || 0),
    status: VALID_ORDER_STATUSES.includes(row.status) ? row.status : 'em_producao',
    paymentMethod: row.payment_method || '',
    deliveryTime: row.delivery_time || '',
    notes: row.notes || '',
    acceptedAt: row.accepted_at || '',
    dueDate: row.due_date || '',
    finishedAt: row.finished_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToFinancialEntry(row) {
  return {
    id: row.id,
    kind: VALID_FINANCE_KINDS.includes(row.kind) ? row.kind : 'recebido',
    status: row.status === 'pago' ? 'pago' : 'pendente',
    category: row.category || '',
    description: row.description || '',
    counterparty: row.counterparty || '',
    amount: Number(row.amount || 0),
    dueDate: row.due_date || '',
    paidAt: row.paid_at || null,
    paymentMethod: row.payment_method || '',
    orderId: row.order_id || null,
    quoteId: row.quote_id || null,
    quoteNumber: row.quote_number || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToProduct(row) {
  return {
    id: row.id,
    kind: row.kind === 'servico' ? 'servico' : 'produto',
    name: row.name || '',
    category: row.category || '',
    unit: row.unit || 'un',
    unitPrice: Number(row.unit_price || 0),
    costPrice: Number(row.cost_price || 0),
    description: row.description || '',
    active: row.active === true || Number(row.active) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToClient(row) {
  return {
    id: row.id,
    name: row.name || '',
    phone: row.phone || '',
    email: row.email || '',
    document: row.document || '',
    instagram: row.instagram || '',
    address: row.address || '',
    city: row.city || '',
    notes: row.notes || '',
    active: row.active === true || Number(row.active) === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function translatePgPlaceholdersToSqlite(sql, params = []) {
  const expanded = [];
  const translated = sql.replace(/\$(\d+)/g, (_, idxStr) => {
    const idx = Number(idxStr) - 1;
    expanded.push(params[idx]);
    return '?';
  });
  return { sql: translated, params: expanded };
}

async function openSqliteDriver(dbPath) {
  const resolvedPath = path.resolve(dbPath);
  if (resolvedPath !== ':memory:') {
    await fs.mkdir(path.dirname(resolvedPath), { recursive: true });
  }

  let rawDb;
  let isBun = false;
  if (typeof Bun !== 'undefined') {
    const mod = await import('bun:sqlite');
    rawDb = new mod.Database(resolvedPath, { create: true });
    isBun = true;
  } else {
    const mod = await import('node:sqlite');
    rawDb = new mod.DatabaseSync(resolvedPath);
  }

  if (resolvedPath !== ':memory:') {
    rawDb.exec('PRAGMA journal_mode = WAL;');
  }
  rawDb.exec('PRAGMA foreign_keys = ON;');
  rawDb.exec('PRAGMA busy_timeout = 5000;');

  let txQueue = Promise.resolve();
  const enqueue = (fn) => {
    const next = txQueue.then(fn, fn);
    txQueue = next.catch(() => {});
    return next;
  };

  const execQuery = (method, sql, params = []) => {
    const t = translatePgPlaceholdersToSqlite(sql, params);
    const stmt = rawDb.prepare(t.sql);
    if (isBun) {
      if (method === 'all') return stmt.all(...t.params);
      if (method === 'get') return stmt.get(...t.params) ?? null;
      return stmt.run(...t.params);
    }
    if (method === 'all') return stmt.all(...t.params);
    if (method === 'get') return stmt.get(...t.params) ?? null;
    return stmt.run(...t.params);
  };

  const makeTxClient = () => ({
    all: async (sql, params) => execQuery('all', sql, params),
    get: async (sql, params) => execQuery('get', sql, params),
    run: async (sql, params) => {
      const res = execQuery('run', sql, params);
      return { changes: Number(res?.changes ?? 0) };
    },
    exec: async (sql) => {
      rawDb.exec(sql);
    },
  });

  const baseClient = makeTxClient();

  return {
    backend: 'sqlite',
    location: resolvedPath,
    all: (sql, params) => enqueue(() => baseClient.all(sql, params)),
    get: (sql, params) => enqueue(() => baseClient.get(sql, params)),
    run: (sql, params) => enqueue(() => baseClient.run(sql, params)),
    exec: (sql) => enqueue(() => baseClient.exec(sql)),
    transaction: (fn) =>
      enqueue(async () => {
        rawDb.exec('BEGIN IMMEDIATE;');
        try {
          const result = await fn(makeTxClient());
          rawDb.exec('COMMIT;');
          return result;
        } catch (err) {
          try {
            rawDb.exec('ROLLBACK;');
          } catch {
            // Ignore rollback errors
          }
          throw err;
        }
      }),
    close: async () => {
      rawDb.close();
    },
  };
}

async function openPostgresDriver(connectionString) {
  const pgMod = await import('pg');
  const Pool = pgMod.Pool || pgMod.default?.Pool;
  const isLocal =
    /localhost|127\.0\.0\.1/.test(connectionString) &&
    !/sslmode=require/i.test(connectionString);

  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
  });

  const makeClient = (client) => ({
    all: async (sql, params = []) => {
      const res = await client.query(sql, params);
      return res.rows;
    },
    get: async (sql, params = []) => {
      const res = await client.query(sql, params);
      return res.rows[0] ?? null;
    },
    run: async (sql, params = []) => {
      const res = await client.query(sql, params);
      return { changes: Number(res.rowCount ?? 0) };
    },
    exec: async (sql) => {
      await client.query(sql);
    },
  });

  const poolClient = makeClient(pool);

  return {
    backend: 'postgres',
    location: 'DATABASE_URL',
    ...poolClient,
    transaction: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(makeClient(client));
        await client.query('COMMIT');
        return result;
      } catch (err) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Ignore rollback error
        }
        throw err;
      } finally {
        client.release();
      }
    },
    close: async () => {
      await pool.end();
    },
  };
}

export class FluireDatabase {
  constructor(driver, options = {}) {
    this.driver = driver;
    this.backend = driver.backend;
    this.location = driver.location;
    this.legacyQuotesFile = options.legacyQuotesFile || null;
    this.configuredSecret = options.sessionSecret || null;
    this._sessionSecret = null;
    this._initialized = false;
  }

  async init() {
    if (this._initialized) return;

    await this.driver.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        email TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL DEFAULT 'operador',
        active INTEGER NOT NULL DEFAULT 1,
        is_primary_admin INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_users_username_lower
        ON users (LOWER(username));

      CREATE TABLE IF NOT EXISTS quote_counters (
        year INTEGER PRIMARY KEY,
        last_sequence INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS quotes (
        id TEXT PRIMARY KEY,
        number TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pendente',
        created_at TEXT NOT NULL,
        valid_until TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT '',
        client_phone TEXT NOT NULL DEFAULT '',
        client_email TEXT NOT NULL DEFAULT '',
        items_json TEXT NOT NULL DEFAULT '[]',
        discount DOUBLE PRECISION NOT NULL DEFAULT 0,
        shipping DOUBLE PRECISION NOT NULL DEFAULT 0,
        delivery_time TEXT NOT NULL DEFAULT '',
        payment_terms TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_quotes_number_lower
        ON quotes (LOWER(number));

      CREATE TABLE IF NOT EXISTS password_reset_requests (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        contact TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pendente',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS order_counters (
        year INTEGER PRIMARY KEY,
        last_sequence INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_number TEXT NOT NULL,
        quote_id TEXT NOT NULL,
        quote_number TEXT NOT NULL,
        client_name TEXT NOT NULL DEFAULT '',
        client_phone TEXT NOT NULL DEFAULT '',
        client_email TEXT NOT NULL DEFAULT '',
        items_json TEXT NOT NULL DEFAULT '[]',
        total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
        down_payment_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
        paid_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
        remaining_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'em_producao',
        payment_method TEXT NOT NULL DEFAULT '',
        delivery_time TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        accepted_at TEXT NOT NULL,
        due_date TEXT NOT NULL DEFAULT '',
        finished_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_number_lower
        ON orders (LOWER(order_number));

      CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_quote_id
        ON orders (quote_id);

      CREATE TABLE IF NOT EXISTS financial_entries (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pendente',
        category TEXT NOT NULL DEFAULT '',
        description TEXT NOT NULL,
        counterparty TEXT NOT NULL DEFAULT '',
        amount DOUBLE PRECISION NOT NULL DEFAULT 0,
        due_date TEXT NOT NULL,
        paid_at TEXT,
        payment_method TEXT NOT NULL DEFAULT '',
        order_id TEXT,
        quote_id TEXT,
        quote_number TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_financial_entries_order_id
        ON financial_entries (order_id);

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'produto',
        name TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT '',
        unit TEXT NOT NULL DEFAULT 'un',
        unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
        cost_price DOUBLE PRECISION NOT NULL DEFAULT 0,
        description TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        document TEXT NOT NULL DEFAULT '',
        instagram TEXT NOT NULL DEFAULT '',
        address TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Seed default admin account if users table is empty
    const countRow = await this.driver.get('SELECT COUNT(*) AS cnt FROM users');
    const userCount = Number(countRow?.cnt ?? 0);
    if (userCount === 0) {
      const now = new Date().toISOString();
      await this.driver.run(
        `INSERT INTO users (
          id, name, username, password_hash, email, role, active, is_primary_admin, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          'user-admin-fluire',
          'Administrador FluireStore',
          DEFAULT_ADMIN_USERNAME,
          hashPassword(DEFAULT_ADMIN_PASSWORD),
          DEFAULT_ADMIN_EMAIL,
          'admin',
          1,
          1,
          now,
          now,
        ],
      );
    }

    // Load or persist session signing secret
    if (this.configuredSecret) {
      this._sessionSecret = this.configuredSecret;
    } else {
      const row = await this.driver.get(
        'SELECT value FROM app_settings WHERE key = $1',
        ['session_secret'],
      );
      if (row?.value) {
        this._sessionSecret = row.value;
      } else {
        const generated = generateSessionSecret();
        await this.driver.run(
          'INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, $3)',
          ['session_secret', generated, new Date().toISOString()],
        );
        this._sessionSecret = generated;
      }
    }

    // One-time migration from legacy JSON file if quotes table is still empty
    if (this.legacyQuotesFile) {
      await this._migrateLegacyJsonIfNeeded(this.legacyQuotesFile);
    }

    this._initialized = true;
  }

  async _migrateLegacyJsonIfNeeded(filePath) {
    try {
      const existing = await this.driver.get('SELECT COUNT(*) AS cnt FROM quotes');
      if (Number(existing?.cnt ?? 0) > 0) return;

      const raw = await fs.readFile(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        const counters =
          parsed.counters && typeof parsed.counters === 'object'
            ? parsed.counters
            : {};
        for (const [yearKey, seqVal] of Object.entries(counters)) {
          const year = Number(yearKey);
          const seq = Number(seqVal);
          if (Number.isInteger(year) && Number.isInteger(seq) && seq > 0) {
            await this.driver.run(
              `INSERT INTO quote_counters (year, last_sequence) VALUES ($1, $2)
               ON CONFLICT (year) DO UPDATE SET last_sequence =
                 CASE WHEN quote_counters.last_sequence < $2 THEN $2 ELSE quote_counters.last_sequence END`,
              [year, seq],
            );
          }
        }
        if (Array.isArray(parsed.quotes) && parsed.quotes.length > 0) {
          await this.syncQuotes(parsed.quotes);
        }
      }
    } catch {
      // No legacy file or unreadable — skip silently
    }
  }

  getSessionSecret() {
    return this._sessionSecret;
  }

  async close() {
    await this.driver.close();
  }

  // ==================== AUTH & USERS ====================

  async authenticate(username, password) {
    const normalized = normalizeUsername(username);
    if (!normalized || !password) {
      return { ok: false, error: 'Informe o usuário e a senha.' };
    }
    const row = await this.driver.get(
      'SELECT * FROM users WHERE LOWER(username) = $1',
      [normalized],
    );
    if (!row || !verifyPassword(password, row.password_hash)) {
      return {
        ok: false,
        error: 'Usuário ou senha inválidos. Verifique os dados e tente novamente.',
      };
    }
    const user = toSafeUser(row);
    if (!user.active) {
      return {
        ok: false,
        error: 'Este acesso está desativado. Procure o administrador.',
      };
    }
    return { ok: true, user };
  }

  async listUsers() {
    const rows = await this.driver.all(
      'SELECT * FROM users ORDER BY is_primary_admin DESC, created_at ASC',
    );
    return rows.map(toSafeUser);
  }

  async getUserById(id) {
    const row = await this.driver.get('SELECT * FROM users WHERE id = $1', [id]);
    return toSafeUser(row);
  }

  async createUser(input) {
    const name = String(input?.name || '').trim();
    const username = String(input?.username || '').trim();
    const password = String(input?.password || '');
    const email = String(input?.email || '').trim();
    const role = input?.role === 'admin' ? 'admin' : 'operador';
    const active = input?.active !== false;

    if (!name) throw new HttpError(400, 'Informe o nome completo.');
    if (!username) throw new HttpError(400, 'Informe o nome de usuário.');
    if (/\s/.test(username)) {
      throw new HttpError(400, 'O nome de usuário não pode conter espaços.');
    }
    if (password.length < 4) {
      throw new HttpError(400, 'A senha deve ter pelo menos 4 caracteres.');
    }

    const exists = await this.driver.get(
      'SELECT id FROM users WHERE LOWER(username) = $1',
      [normalizeUsername(username)],
    );
    if (exists) {
      throw new HttpError(409, `Já existe um acesso com o usuário "${username}".`);
    }

    const now = new Date().toISOString();
    const id = createId('user');
    await this.driver.run(
      `INSERT INTO users (
        id, name, username, password_hash, email, role, active, is_primary_admin, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [id, name, username, hashPassword(password), email, role, active ? 1 : 0, 0, now, now],
    );

    const user = await this.getUserById(id);
    const users = await this.listUsers();
    return { user, users };
  }

  async updateUser(id, patch) {
    return this.driver.transaction(async (tx) => {
      const target = await tx.get('SELECT * FROM users WHERE id = $1', [id]);
      if (!target) {
        throw new HttpError(404, 'Usuário não encontrado.');
      }

      const nextName =
        patch?.name !== undefined ? String(patch.name).trim() : target.name;
      const nextUsername =
        patch?.username !== undefined
          ? String(patch.username).trim()
          : target.username;
      const nextEmail =
        patch?.email !== undefined ? String(patch.email).trim() : target.email;
      const nextRole =
        patch?.role !== undefined
          ? patch.role === 'admin'
            ? 'admin'
            : 'operador'
          : target.role;
      const nextActive =
        patch?.active !== undefined
          ? Boolean(patch.active)
          : Number(target.active) === 1 || target.active === true;

      let nextPasswordHash = target.password_hash;
      if (typeof patch?.password === 'string' && patch.password.length > 0) {
        if (patch.password.length < 4) {
          throw new HttpError(400, 'A senha deve ter pelo menos 4 caracteres.');
        }
        nextPasswordHash = hashPassword(patch.password);
      }

      if (!nextName) throw new HttpError(400, 'Informe o nome completo.');
      if (!nextUsername) throw new HttpError(400, 'Informe o nome de usuário.');
      if (/\s/.test(nextUsername)) {
        throw new HttpError(400, 'O nome de usuário não pode conter espaços.');
      }

      const dup = await tx.get(
        'SELECT id FROM users WHERE LOWER(username) = $1 AND id <> $2',
        [normalizeUsername(nextUsername), id],
      );
      if (dup) {
        throw new HttpError(
          409,
          `Já existe outro acesso com o usuário "${nextUsername}".`,
        );
      }

      // Check active admin invariant
      const otherAdminsRow = await tx.get(
        "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND active = 1 AND id <> $1",
        [id],
      );
      const otherActiveAdmins = Number(otherAdminsRow?.cnt ?? 0);
      if (otherActiveAdmins === 0 && !(nextRole === 'admin' && nextActive)) {
        throw new HttpError(
          400,
          'É necessário manter pelo menos um administrador ativo.',
        );
      }

      const now = new Date().toISOString();
      await tx.run(
        `UPDATE users
         SET name = $1, username = $2, password_hash = $3, email = $4, role = $5, active = $6, updated_at = $7
         WHERE id = $8`,
        [
          nextName,
          nextUsername,
          nextPasswordHash,
          nextEmail,
          nextRole,
          nextActive ? 1 : 0,
          now,
          id,
        ],
      );

      const updatedRow = await tx.get('SELECT * FROM users WHERE id = $1', [id]);
      const allRows = await tx.all(
        'SELECT * FROM users ORDER BY is_primary_admin DESC, created_at ASC',
      );
      return { user: toSafeUser(updatedRow), users: allRows.map(toSafeUser) };
    });
  }

  async deleteUser(id, currentUserId) {
    return this.driver.transaction(async (tx) => {
      const target = await tx.get('SELECT * FROM users WHERE id = $1', [id]);
      if (!target) {
        throw new HttpError(404, 'Usuário não encontrado.');
      }
      if (Number(target.is_primary_admin) === 1 || target.is_primary_admin === true) {
        throw new HttpError(400, 'O administrador principal não pode ser excluído.');
      }
      if (currentUserId && target.id === currentUserId) {
        throw new HttpError(400, 'Você não pode excluir o próprio acesso em uso.');
      }

      const otherAdminsRow = await tx.get(
        "SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND active = 1 AND id <> $1",
        [id],
      );
      if (Number(otherAdminsRow?.cnt ?? 0) === 0) {
        throw new HttpError(
          400,
          'É necessário manter pelo menos um administrador ativo.',
        );
      }

      await tx.run('DELETE FROM users WHERE id = $1', [id]);
      const allRows = await tx.all(
        'SELECT * FROM users ORDER BY is_primary_admin DESC, created_at ASC',
      );
      return { deleted: true, users: allRows.map(toSafeUser) };
    });
  }

  // ==================== PASSWORD RESET REQUESTS ====================

  async listResetRequests() {
    const rows = await this.driver.all(
      'SELECT * FROM password_reset_requests ORDER BY created_at DESC',
    );
    return rows.map(rowToResetRequest);
  }

  async createResetRequest(input) {
    const username = String(input?.username || '').trim();
    if (!username) {
      throw new HttpError(400, 'Informe o usuário cadastrado.');
    }
    const id = createId('reset');
    const now = new Date().toISOString();
    await this.driver.run(
      `INSERT INTO password_reset_requests (id, username, contact, note, status, created_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        id,
        username,
        String(input?.contact || '').trim(),
        String(input?.note || '').trim(),
        'pendente',
        now,
      ],
    );
    const row = await this.driver.get(
      'SELECT * FROM password_reset_requests WHERE id = $1',
      [id],
    );
    return rowToResetRequest(row);
  }

  async updateResetRequestStatus(id, status) {
    const safeStatus = status === 'atendida' ? 'atendida' : 'pendente';
    await this.driver.run(
      'UPDATE password_reset_requests SET status = $1 WHERE id = $2',
      [safeStatus, id],
    );
    return this.listResetRequests();
  }

  async deleteResetRequest(id) {
    await this.driver.run('DELETE FROM password_reset_requests WHERE id = $1', [id]);
    return this.listResetRequests();
  }

  // ==================== QUOTES & ATOMIC COUNTERS ====================

  async _getCounters(tx) {
    const rows = await tx.all('SELECT year, last_sequence FROM quote_counters');
    const counters = {};
    for (const r of rows) {
      counters[String(r.year)] = Number(r.last_sequence || 0);
    }
    return counters;
  }

  async _reserveNumberInTx(tx, requestedYear) {
    const year = normalizeYear(requestedYear);
    const counterRow = await tx.get(
      'SELECT last_sequence FROM quote_counters WHERE year = $1',
      [year],
    );
    let maxSeq = Number(counterRow?.last_sequence ?? 0);

    const existingRows = await tx.all('SELECT number FROM quotes');
    for (const r of existingRows) {
      const parsed = parseQuoteNumber(r.number);
      if (parsed && parsed.year === year && parsed.sequence > maxSeq) {
        maxSeq = parsed.sequence;
      }
    }

    const nextSeq = maxSeq + 1;
    await tx.run(
      `INSERT INTO quote_counters (year, last_sequence) VALUES ($1, $2)
       ON CONFLICT (year) DO UPDATE SET last_sequence = $2`,
      [year, nextSeq],
    );

    return {
      number: formatQuoteNumber(year, nextSeq),
      year,
      sequence: nextSeq,
    };
  }

  async listQuotes() {
    const [rows, counters] = await Promise.all([
      this.driver.all('SELECT * FROM quotes ORDER BY updated_at DESC'),
      this._getCounters(this.driver),
    ]);
    return {
      quotes: rows.map(rowToQuote),
      counters,
      backend: this.backend,
    };
  }

  async reserveNumber(requestedYear) {
    return this.driver.transaction(async (tx) => {
      const reserved = await this._reserveNumberInTx(tx, requestedYear);
      return { ...reserved, backend: this.backend };
    });
  }

  async upsertQuote(incoming) {
    if (!incoming || typeof incoming !== 'object' || typeof incoming.id !== 'string' || !incoming.id.trim()) {
      throw new HttpError(400, 'Orçamento inválido: campo id obrigatório.');
    }
    const trimmedNumber =
      typeof incoming.number === 'string' ? incoming.number.trim() : '';
    if (!trimmedNumber) {
      throw new HttpError(400, 'Orçamento inválido: campo number obrigatório.');
    }

    return this.driver.transaction(async (tx) => {
      const conflict = await tx.get(
        'SELECT id FROM quotes WHERE LOWER(number) = $1 AND id <> $2',
        [trimmedNumber.toLowerCase(), incoming.id],
      );
      if (conflict) {
        throw new DuplicateQuoteNumberError(trimmedNumber);
      }

      const now = incoming.updatedAt || new Date().toISOString();
      const today = now.slice(0, 10);
      const itemsJson = JSON.stringify(
        Array.isArray(incoming.items) ? incoming.items : [],
      );

      await tx.run(
        `INSERT INTO quotes (
          id, number, status, created_at, valid_until, client_name, client_phone, client_email,
          items_json, discount, shipping, delivery_time, payment_terms, notes, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        ON CONFLICT (id) DO UPDATE SET
          number = $2,
          status = $3,
          created_at = $4,
          valid_until = $5,
          client_name = $6,
          client_phone = $7,
          client_email = $8,
          items_json = $9,
          discount = $10,
          shipping = $11,
          delivery_time = $12,
          payment_terms = $13,
          notes = $14,
          updated_at = $15`,
        [
          incoming.id,
          trimmedNumber,
          incoming.status || 'pendente',
          incoming.createdAt || today,
          incoming.validUntil || today,
          String(incoming.clientName || ''),
          String(incoming.clientPhone || ''),
          String(incoming.clientEmail || ''),
          itemsJson,
          Number(incoming.discount || 0),
          Number(incoming.shipping || 0),
          String(incoming.deliveryTime || ''),
          String(incoming.paymentTerms || ''),
          String(incoming.notes || ''),
          now,
        ],
      );

      const parsed = parseQuoteNumber(trimmedNumber);
      if (parsed) {
        await tx.run(
          `INSERT INTO quote_counters (year, last_sequence) VALUES ($1, $2)
           ON CONFLICT (year) DO UPDATE SET last_sequence =
             CASE WHEN quote_counters.last_sequence < $2 THEN $2 ELSE quote_counters.last_sequence END`,
          [parsed.year, parsed.sequence],
        );
      }

      const savedRow = await tx.get('SELECT * FROM quotes WHERE id = $1', [
        incoming.id,
      ]);
      const allRows = await tx.all('SELECT * FROM quotes ORDER BY updated_at DESC');
      const counters = await this._getCounters(tx);

      return {
        quote: rowToQuote(savedRow),
        quotes: allRows.map(rowToQuote),
        counters,
        backend: this.backend,
      };
    });
  }

  async deleteQuote(id) {
    return this.driver.transaction(async (tx) => {
      const res = await tx.run('DELETE FROM quotes WHERE id = $1', [id]);
      const allRows = await tx.all('SELECT * FROM quotes ORDER BY updated_at DESC');
      const counters = await this._getCounters(tx);
      return {
        deleted: res.changes > 0,
        quotes: allRows.map(rowToQuote),
        counters,
        backend: this.backend,
      };
    });
  }

  async syncQuotes(incomingQuotes) {
    const list = Array.isArray(incomingQuotes) ? incomingQuotes : [];
    return this.driver.transaction(async (tx) => {
      const reassigned = [];

      for (const raw of list) {
        if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') continue;

        const existingById = await tx.get('SELECT id FROM quotes WHERE id = $1', [
          raw.id,
        ]);
        if (existingById) continue;

        let number = String(raw.number || '').trim();
        const parsed = parseQuoteNumber(number);
        const year = parsed ? parsed.year : new Date().getFullYear();

        const conflict = number
          ? await tx.get('SELECT id FROM quotes WHERE LOWER(number) = $1', [
              number.toLowerCase(),
            ])
          : null;

        if (!number || conflict) {
          const reserved = await this._reserveNumberInTx(tx, year);
          reassigned.push({
            id: raw.id,
            oldNumber: number,
            newNumber: reserved.number,
          });
          number = reserved.number;
        } else if (parsed) {
          await tx.run(
            `INSERT INTO quote_counters (year, last_sequence) VALUES ($1, $2)
             ON CONFLICT (year) DO UPDATE SET last_sequence =
               CASE WHEN quote_counters.last_sequence < $2 THEN $2 ELSE quote_counters.last_sequence END`,
            [parsed.year, parsed.sequence],
          );
        }

        const now = raw.updatedAt || new Date().toISOString();
        const today = now.slice(0, 10);
        await tx.run(
          `INSERT INTO quotes (
            id, number, status, created_at, valid_until, client_name, client_phone, client_email,
            items_json, discount, shipping, delivery_time, payment_terms, notes, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
          [
            raw.id,
            number,
            raw.status || 'pendente',
            raw.createdAt || today,
            raw.validUntil || today,
            String(raw.clientName || ''),
            String(raw.clientPhone || ''),
            String(raw.clientEmail || ''),
            JSON.stringify(Array.isArray(raw.items) ? raw.items : []),
            Number(raw.discount || 0),
            Number(raw.shipping || 0),
            String(raw.deliveryTime || ''),
            String(raw.paymentTerms || ''),
            String(raw.notes || ''),
            now,
          ],
        );
      }

      const allRows = await tx.all('SELECT * FROM quotes ORDER BY updated_at DESC');
      const counters = await this._getCounters(tx);
      return {
        quotes: allRows.map(rowToQuote),
        counters,
        reassigned,
        backend: this.backend,
      };
    });
  }

  // ==================== ORDERS & FINANCE ====================

  async _reserveOrderNumberInTx(tx, requestedYear) {
    const year = normalizeYear(requestedYear);
    const counterRow = await tx.get(
      'SELECT last_sequence FROM order_counters WHERE year = $1',
      [year],
    );
    let maxSeq = Number(counterRow?.last_sequence ?? 0);

    const existingRows = await tx.all('SELECT order_number FROM orders');
    for (const r of existingRows) {
      const parsed = parseOrderNumber(r.order_number);
      if (parsed && parsed.year === year && parsed.sequence > maxSeq) {
        maxSeq = parsed.sequence;
      }
    }

    const nextSeq = maxSeq + 1;
    await tx.run(
      `INSERT INTO order_counters (year, last_sequence) VALUES ($1, $2)
       ON CONFLICT (year) DO UPDATE SET last_sequence = $2`,
      [year, nextSeq],
    );

    return {
      orderNumber: formatOrderNumber(year, nextSeq),
      year,
      sequence: nextSeq,
    };
  }

  async listOrders() {
    const rows = await this.driver.all(
      'SELECT * FROM orders ORDER BY created_at DESC',
    );
    return {
      orders: rows.map(rowToOrder),
      backend: this.backend,
    };
  }

  async listFinancialEntries() {
    const rows = await this.driver.all(
      'SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC',
    );
    return {
      entries: rows.map(rowToFinancialEntry),
      backend: this.backend,
    };
  }

  async acceptQuote(quoteId, payload = {}) {
    return this.driver.transaction(async (tx) => {
      const quoteRow = await tx.get('SELECT * FROM quotes WHERE id = $1', [quoteId]);
      if (!quoteRow) {
        throw new HttpError(404, 'Orçamento não encontrado.');
      }

      const existingOrder = await tx.get(
        'SELECT id, order_number FROM orders WHERE quote_id = $1',
        [quoteId],
      );
      if (existingOrder) {
        throw new HttpError(
          409,
          `O orçamento #${quoteRow.number} já foi aceito (Pedido #${existingOrder.order_number}).`,
        );
      }

      let items = [];
      try {
        const parsed = JSON.parse(quoteRow.items_json || '[]');
        if (Array.isArray(parsed)) items = parsed;
      } catch {
        items = [];
      }

      const totalAmount = computeQuoteTotal(
        items,
        quoteRow.discount,
        quoteRow.shipping,
      );
      const paidAmount = roundMoney(payload?.downPaymentAmount);

      if (paidAmount <= 0) {
        throw new HttpError(
          400,
          'Informe um valor de entrada maior que zero para iniciar a produção.',
        );
      }
      if (totalAmount > 0 && paidAmount > totalAmount + 0.005) {
        throw new HttpError(
          400,
          'O valor de entrada não pode ultrapassar o total do orçamento.',
        );
      }

      const remainingAmount = roundMoney(Math.max(0, totalAmount - paidAmount));
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const paymentDate = String(payload?.paymentDate || today).trim() || today;
      const dueDate = String(payload?.dueDate || paymentDate).trim() || paymentDate;
      const paymentMethod = String(payload?.paymentMethod || 'Pix').trim() || 'Pix';
      const notes =
        payload?.notes !== undefined
          ? String(payload.notes)
          : String(quoteRow.notes || '');

      const { orderNumber } = await this._reserveOrderNumberInTx(
        tx,
        Number(paymentDate.slice(0, 4)) || new Date().getFullYear(),
      );
      const orderId = createId('ped');

      await tx.run(
        'UPDATE quotes SET status = $1, updated_at = $2 WHERE id = $3',
        ['aprovado', now, quoteId],
      );

      await tx.run(
        `INSERT INTO orders (
          id, order_number, quote_id, quote_number, client_name, client_phone, client_email,
          items_json, total_amount, down_payment_amount, paid_amount, remaining_amount,
          status, payment_method, delivery_time, notes, accepted_at, due_date, finished_at,
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)`,
        [
          orderId,
          orderNumber,
          quoteRow.id,
          quoteRow.number,
          String(quoteRow.client_name || ''),
          String(quoteRow.client_phone || ''),
          String(quoteRow.client_email || ''),
          JSON.stringify(items),
          totalAmount,
          paidAmount,
          paidAmount,
          remainingAmount,
          'em_producao',
          paymentMethod,
          String(quoteRow.delivery_time || ''),
          notes,
          paymentDate,
          dueDate,
          null,
          now,
          now,
        ],
      );

      await tx.run(
        `INSERT INTO financial_entries (
          id, kind, status, category, description, counterparty, amount,
          due_date, paid_at, payment_method, order_id, quote_id, quote_number,
          notes, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [
          createId('fin'),
          'recebido',
          'pago',
          'Entrada de pedido',
          `Entrada pedido #${orderNumber} (Orç. #${quoteRow.number})`,
          String(quoteRow.client_name || ''),
          paidAmount,
          paymentDate,
          paymentDate,
          paymentMethod,
          orderId,
          quoteRow.id,
          quoteRow.number,
          String(payload?.notes || ''),
          now,
          now,
        ],
      );

      if (remainingAmount > 0) {
        await tx.run(
          `INSERT INTO financial_entries (
            id, kind, status, category, description, counterparty, amount,
            due_date, paid_at, payment_method, order_id, quote_id, quote_number,
            notes, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [
            createId('fin'),
            'a_receber',
            'pendente',
            'Saldo de pedido',
            `Saldo restante pedido #${orderNumber} (Orç. #${quoteRow.number})`,
            String(quoteRow.client_name || ''),
            remainingAmount,
            dueDate,
            null,
            '',
            orderId,
            quoteRow.id,
            quoteRow.number,
            '',
            now,
            now,
          ],
        );
      }

      const [savedOrderRow, savedQuoteRow, allQuoteRows, allOrderRows, allEntryRows] =
        await Promise.all([
          tx.get('SELECT * FROM orders WHERE id = $1', [orderId]),
          tx.get('SELECT * FROM quotes WHERE id = $1', [quoteId]),
          tx.all('SELECT * FROM quotes ORDER BY updated_at DESC'),
          tx.all('SELECT * FROM orders ORDER BY created_at DESC'),
          tx.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
        ]);

      return {
        order: rowToOrder(savedOrderRow),
        quote: rowToQuote(savedQuoteRow),
        quotes: allQuoteRows.map(rowToQuote),
        orders: allOrderRows.map(rowToOrder),
        entries: allEntryRows.map(rowToFinancialEntry),
        backend: this.backend,
      };
    });
  }

  async updateOrderStatus(orderId, status) {
    if (!VALID_ORDER_STATUSES.includes(status)) {
      throw new HttpError(400, 'Status de pedido inválido.');
    }
    return this.driver.transaction(async (tx) => {
      const existing = await tx.get('SELECT * FROM orders WHERE id = $1', [orderId]);
      if (!existing) {
        throw new HttpError(404, 'Pedido não encontrado.');
      }
      const now = new Date().toISOString();
      const finishedAt = status === 'finalizado' ? existing.finished_at || now : null;
      await tx.run(
        'UPDATE orders SET status = $1, finished_at = $2, updated_at = $3 WHERE id = $4',
        [status, finishedAt, now, orderId],
      );

      const [savedRow, allRows] = await Promise.all([
        tx.get('SELECT * FROM orders WHERE id = $1', [orderId]),
        tx.all('SELECT * FROM orders ORDER BY created_at DESC'),
      ]);

      return {
        order: rowToOrder(savedRow),
        orders: allRows.map(rowToOrder),
        backend: this.backend,
      };
    });
  }

  async finishOrder(orderId, payload = {}) {
    return this.driver.transaction(async (tx) => {
      const orderRow = await tx.get('SELECT * FROM orders WHERE id = $1', [orderId]);
      if (!orderRow) {
        throw new HttpError(404, 'Pedido não encontrado.');
      }
      if (orderRow.status === 'finalizado') {
        throw new HttpError(409, 'Este pedido já está finalizado.');
      }
      if (orderRow.status === 'cancelado') {
        throw new HttpError(409, 'Não é possível finalizar um pedido cancelado.');
      }

      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const paymentDate = String(payload?.paymentDate || today).trim() || today;
      const paymentMethod = String(payload?.paymentMethod || 'Pix').trim() || 'Pix';
      const finalPaymentAmount =
        payload?.finalPaymentAmount !== undefined
          ? roundMoney(payload.finalPaymentAmount)
          : roundMoney(orderRow.remaining_amount);
      const newPaidAmount = roundMoney(
        Number(orderRow.paid_amount || 0) + finalPaymentAmount,
      );
      const newRemainingAmount = roundMoney(
        Math.max(0, Number(orderRow.total_amount || 0) - newPaidAmount),
      );
      const nextNotes =
        payload?.notes !== undefined
          ? String(payload.notes)
          : String(orderRow.notes || '');

      await tx.run(
        `UPDATE orders
         SET status = $1, paid_amount = $2, remaining_amount = $3,
             notes = $4, finished_at = $5, updated_at = $6
         WHERE id = $7`,
        ['finalizado', newPaidAmount, newRemainingAmount, nextNotes, now, now, orderId],
      );

      await tx.run(
        'UPDATE quotes SET status = $1, updated_at = $2 WHERE id = $3',
        ['concluido', now, orderRow.quote_id],
      );

      if (finalPaymentAmount > 0) {
        const openEntry = await tx.get(
          `SELECT * FROM financial_entries
           WHERE order_id = $1 AND kind = 'a_receber' AND status = 'pendente'
           ORDER BY created_at ASC`,
          [orderId],
        );

        if (openEntry) {
          const openAmount = roundMoney(openEntry.amount);
          if (finalPaymentAmount >= openAmount - 0.005) {
            await tx.run(
              `UPDATE financial_entries
               SET kind = 'recebido', status = 'pago', category = $1,
                   description = $2, amount = $3, due_date = $4, paid_at = $5,
                   payment_method = $6, updated_at = $7
               WHERE id = $8`,
              [
                'Quitação de pedido',
                `Quitação pedido #${orderRow.order_number} (Orç. #${orderRow.quote_number})`,
                finalPaymentAmount,
                paymentDate,
                paymentDate,
                paymentMethod,
                now,
                openEntry.id,
              ],
            );
          } else {
            const leftAmount = roundMoney(openAmount - finalPaymentAmount);
            await tx.run(
              'UPDATE financial_entries SET amount = $1, updated_at = $2 WHERE id = $3',
              [leftAmount, now, openEntry.id],
            );
            await tx.run(
              `INSERT INTO financial_entries (
                id, kind, status, category, description, counterparty, amount,
                due_date, paid_at, payment_method, order_id, quote_id, quote_number,
                notes, created_at, updated_at
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
              [
                createId('fin'),
                'recebido',
                'pago',
                'Quitação de pedido',
                `Pagamento pedido #${orderRow.order_number} (Orç. #${orderRow.quote_number})`,
                String(orderRow.client_name || ''),
                finalPaymentAmount,
                paymentDate,
                paymentDate,
                paymentMethod,
                orderId,
                orderRow.quote_id,
                orderRow.quote_number,
                String(payload?.notes || ''),
                now,
                now,
              ],
            );
          }
        } else {
          await tx.run(
            `INSERT INTO financial_entries (
              id, kind, status, category, description, counterparty, amount,
              due_date, paid_at, payment_method, order_id, quote_id, quote_number,
              notes, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
            [
              createId('fin'),
              'recebido',
              'pago',
              'Quitação de pedido',
              `Quitação pedido #${orderRow.order_number} (Orç. #${orderRow.quote_number})`,
              String(orderRow.client_name || ''),
              finalPaymentAmount,
              paymentDate,
              paymentDate,
              paymentMethod,
              orderId,
              orderRow.quote_id,
              orderRow.quote_number,
              String(payload?.notes || ''),
              now,
              now,
            ],
          );
        }
      }

      const [savedOrderRow, allQuoteRows, allOrderRows, allEntryRows] =
        await Promise.all([
          tx.get('SELECT * FROM orders WHERE id = $1', [orderId]),
          tx.all('SELECT * FROM quotes ORDER BY updated_at DESC'),
          tx.all('SELECT * FROM orders ORDER BY created_at DESC'),
          tx.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
        ]);

      return {
        order: rowToOrder(savedOrderRow),
        quotes: allQuoteRows.map(rowToQuote),
        orders: allOrderRows.map(rowToOrder),
        entries: allEntryRows.map(rowToFinancialEntry),
        backend: this.backend,
      };
    });
  }

  async deleteOrder(orderId) {
    return this.driver.transaction(async (tx) => {
      await tx.run(
        `DELETE FROM financial_entries
         WHERE order_id = $1 AND kind = 'a_receber' AND status = 'pendente'`,
        [orderId],
      );
      const res = await tx.run('DELETE FROM orders WHERE id = $1', [orderId]);
      const [allOrderRows, allEntryRows] = await Promise.all([
        tx.all('SELECT * FROM orders ORDER BY created_at DESC'),
        tx.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
      ]);
      return {
        deleted: res.changes > 0,
        orders: allOrderRows.map(rowToOrder),
        entries: allEntryRows.map(rowToFinancialEntry),
        backend: this.backend,
      };
    });
  }

  async createFinancialEntry(payload = {}) {
    const kind = String(payload?.kind || '').trim();
    if (!VALID_FINANCE_KINDS.includes(kind)) {
      throw new HttpError(400, 'Tipo de lançamento inválido.');
    }
    const description = String(payload?.description || '').trim();
    if (!description) {
      throw new HttpError(400, 'Informe uma descrição para o lançamento.');
    }
    const amount = roundMoney(payload?.amount);
    if (amount <= 0) {
      throw new HttpError(400, 'O valor do lançamento deve ser maior que zero.');
    }

    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const dueDate = String(payload?.dueDate || today).trim() || today;
    const status =
      kind === 'recebido'
        ? 'pago'
        : kind === 'a_receber'
          ? 'pendente'
          : payload?.status === 'pago'
            ? 'pago'
            : 'pendente';
    const paidAt = status === 'pago' ? String(payload?.paidAt || dueDate) : null;
    const id = createId('fin');

    await this.driver.run(
      `INSERT INTO financial_entries (
        id, kind, status, category, description, counterparty, amount,
        due_date, paid_at, payment_method, order_id, quote_id, quote_number,
        notes, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
      [
        id,
        kind,
        status,
        String(payload?.category || '').trim(),
        description,
        String(payload?.counterparty || '').trim(),
        amount,
        dueDate,
        paidAt,
        String(payload?.paymentMethod || '').trim(),
        payload?.orderId ? String(payload.orderId) : null,
        payload?.quoteId ? String(payload.quoteId) : null,
        String(payload?.quoteNumber || '').trim(),
        String(payload?.notes || '').trim(),
        now,
        now,
      ],
    );

    const [savedRow, allRows] = await Promise.all([
      this.driver.get('SELECT * FROM financial_entries WHERE id = $1', [id]),
      this.driver.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
    ]);

    return {
      entry: rowToFinancialEntry(savedRow),
      entries: allRows.map(rowToFinancialEntry),
      backend: this.backend,
    };
  }

  async updateFinancialEntry(entryId, payload = {}) {
    return this.driver.transaction(async (tx) => {
      const existing = await tx.get(
        'SELECT * FROM financial_entries WHERE id = $1',
        [entryId],
      );
      if (!existing) {
        throw new HttpError(404, 'Lançamento financeiro não encontrado.');
      }

      const kind =
        payload?.kind !== undefined ? String(payload.kind).trim() : existing.kind;
      if (!VALID_FINANCE_KINDS.includes(kind)) {
        throw new HttpError(400, 'Tipo de lançamento inválido.');
      }
      const description =
        payload?.description !== undefined
          ? String(payload.description).trim()
          : existing.description;
      if (!description) {
        throw new HttpError(400, 'Informe uma descrição para o lançamento.');
      }
      const amount =
        payload?.amount !== undefined ? roundMoney(payload.amount) : roundMoney(existing.amount);
      if (amount <= 0) {
        throw new HttpError(400, 'O valor do lançamento deve ser maior que zero.');
      }

      const now = new Date().toISOString();
      const dueDate =
        payload?.dueDate !== undefined
          ? String(payload.dueDate || existing.due_date).trim()
          : existing.due_date;
      const status =
        kind === 'recebido'
          ? 'pago'
          : kind === 'a_receber'
            ? 'pendente'
            : payload?.status !== undefined
              ? payload.status === 'pago'
                ? 'pago'
                : 'pendente'
              : existing.status;
      const paidAt =
        status === 'pago'
          ? String(payload?.paidAt || existing.paid_at || dueDate)
          : null;

      await tx.run(
        `UPDATE financial_entries
         SET kind = $1, status = $2, category = $3, description = $4,
             counterparty = $5, amount = $6, due_date = $7, paid_at = $8,
             payment_method = $9, notes = $10, updated_at = $11
         WHERE id = $12`,
        [
          kind,
          status,
          payload?.category !== undefined ? String(payload.category).trim() : existing.category,
          description,
          payload?.counterparty !== undefined
            ? String(payload.counterparty).trim()
            : existing.counterparty,
          amount,
          dueDate,
          paidAt,
          payload?.paymentMethod !== undefined
            ? String(payload.paymentMethod).trim()
            : existing.payment_method,
          payload?.notes !== undefined ? String(payload.notes).trim() : existing.notes,
          now,
          entryId,
        ],
      );

      const [savedRow, allRows] = await Promise.all([
        tx.get('SELECT * FROM financial_entries WHERE id = $1', [entryId]),
        tx.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
      ]);

      return {
        entry: rowToFinancialEntry(savedRow),
        entries: allRows.map(rowToFinancialEntry),
        backend: this.backend,
      };
    });
  }

  async settleFinancialEntry(entryId, payload = {}) {
    return this.driver.transaction(async (tx) => {
      const existing = await tx.get(
        'SELECT * FROM financial_entries WHERE id = $1',
        [entryId],
      );
      if (!existing) {
        throw new HttpError(404, 'Lançamento financeiro não encontrado.');
      }

      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const paymentDate = String(payload?.paymentDate || today).trim() || today;
      const paymentMethod =
        String(payload?.paymentMethod || existing.payment_method || 'Pix').trim() || 'Pix';

      if (existing.kind === 'a_receber') {
        await tx.run(
          `UPDATE financial_entries
           SET kind = 'recebido', status = 'pago', paid_at = $1,
               payment_method = $2, updated_at = $3
           WHERE id = $4`,
          [paymentDate, paymentMethod, now, entryId],
        );

        if (existing.order_id) {
          const orderRow = await tx.get('SELECT * FROM orders WHERE id = $1', [
            existing.order_id,
          ]);
          if (orderRow) {
            const newPaid = roundMoney(
              Number(orderRow.paid_amount || 0) + roundMoney(existing.amount),
            );
            const newRemaining = roundMoney(
              Math.max(0, Number(orderRow.total_amount || 0) - newPaid),
            );
            await tx.run(
              `UPDATE orders
               SET paid_amount = $1, remaining_amount = $2, updated_at = $3
               WHERE id = $4`,
              [newPaid, newRemaining, now, orderRow.id],
            );
          }
        }
      } else if (existing.kind === 'a_pagar') {
        if (payload?.reopen) {
          await tx.run(
            `UPDATE financial_entries
             SET status = 'pendente', paid_at = NULL, updated_at = $1
             WHERE id = $2`,
            [now, entryId],
          );
        } else {
          await tx.run(
            `UPDATE financial_entries
             SET status = 'pago', paid_at = $1, payment_method = $2, updated_at = $3
             WHERE id = $4`,
            [paymentDate, paymentMethod, now, entryId],
          );
        }
      }

      const [savedRow, allEntryRows, allOrderRows] = await Promise.all([
        tx.get('SELECT * FROM financial_entries WHERE id = $1', [entryId]),
        tx.all('SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC'),
        tx.all('SELECT * FROM orders ORDER BY created_at DESC'),
      ]);

      return {
        entry: rowToFinancialEntry(savedRow),
        entries: allEntryRows.map(rowToFinancialEntry),
        orders: allOrderRows.map(rowToOrder),
        backend: this.backend,
      };
    });
  }

  async deleteFinancialEntry(entryId) {
    return this.driver.transaction(async (tx) => {
      const res = await tx.run('DELETE FROM financial_entries WHERE id = $1', [
        entryId,
      ]);
      const allRows = await tx.all(
        'SELECT * FROM financial_entries ORDER BY due_date DESC, created_at DESC',
      );
      return {
        deleted: res.changes > 0,
        entries: allRows.map(rowToFinancialEntry),
        backend: this.backend,
      };
    });
  }

  // ==================== PRODUCTS & CLIENTS ====================

  async listProducts() {
    const rows = await this.driver.all(
      'SELECT * FROM products ORDER BY LOWER(name) ASC',
    );
    return {
      products: rows.map(rowToProduct),
      backend: this.backend,
    };
  }

  async createProduct(payload = {}) {
    const name = String(payload?.name || '').trim();
    if (!name) {
      throw new HttpError(400, 'Informe o nome do produto ou serviço.');
    }
    const kind = payload?.kind === 'servico' ? 'servico' : 'produto';
    const unitPrice = roundMoney(payload?.unitPrice);
    const costPrice = roundMoney(payload?.costPrice);
    const active = payload?.active === false || payload?.active === 0 ? 0 : 1;
    const now = new Date().toISOString();
    const id = createId('prod');

    await this.driver.run(
      `INSERT INTO products (
        id, kind, name, category, unit, unit_price, cost_price, description, active, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        id,
        kind,
        name,
        String(payload?.category || '').trim(),
        String(payload?.unit || 'un').trim() || 'un',
        unitPrice,
        costPrice,
        String(payload?.description || '').trim(),
        active,
        now,
        now,
      ],
    );

    const [savedRow, allRows] = await Promise.all([
      this.driver.get('SELECT * FROM products WHERE id = $1', [id]),
      this.driver.all('SELECT * FROM products ORDER BY LOWER(name) ASC'),
    ]);

    return {
      product: rowToProduct(savedRow),
      products: allRows.map(rowToProduct),
      backend: this.backend,
    };
  }

  async updateProduct(productId, payload = {}) {
    const existing = await this.driver.get('SELECT * FROM products WHERE id = $1', [
      productId,
    ]);
    if (!existing) {
      throw new HttpError(404, 'Produto ou serviço não encontrado.');
    }
    const name =
      payload?.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!name) {
      throw new HttpError(400, 'Informe o nome do produto ou serviço.');
    }
    const kind =
      payload?.kind !== undefined
        ? payload.kind === 'servico'
          ? 'servico'
          : 'produto'
        : existing.kind;
    const unitPrice =
      payload?.unitPrice !== undefined
        ? roundMoney(payload.unitPrice)
        : roundMoney(existing.unit_price);
    const costPrice =
      payload?.costPrice !== undefined
        ? roundMoney(payload.costPrice)
        : roundMoney(existing.cost_price);
    const active =
      payload?.active !== undefined
        ? payload.active === false || payload.active === 0
          ? 0
          : 1
        : Number(existing.active) === 1
          ? 1
          : 0;
    const now = new Date().toISOString();

    await this.driver.run(
      `UPDATE products
       SET kind = $1, name = $2, category = $3, unit = $4, unit_price = $5,
           cost_price = $6, description = $7, active = $8, updated_at = $9
       WHERE id = $10`,
      [
        kind,
        name,
        payload?.category !== undefined
          ? String(payload.category).trim()
          : existing.category,
        payload?.unit !== undefined
          ? String(payload.unit).trim() || 'un'
          : existing.unit,
        unitPrice,
        costPrice,
        payload?.description !== undefined
          ? String(payload.description).trim()
          : existing.description,
        active,
        now,
        productId,
      ],
    );

    const [savedRow, allRows] = await Promise.all([
      this.driver.get('SELECT * FROM products WHERE id = $1', [productId]),
      this.driver.all('SELECT * FROM products ORDER BY LOWER(name) ASC'),
    ]);

    return {
      product: rowToProduct(savedRow),
      products: allRows.map(rowToProduct),
      backend: this.backend,
    };
  }

  async deleteProduct(productId) {
    const res = await this.driver.run('DELETE FROM products WHERE id = $1', [
      productId,
    ]);
    const allRows = await this.driver.all(
      'SELECT * FROM products ORDER BY LOWER(name) ASC',
    );
    return {
      deleted: res.changes > 0,
      products: allRows.map(rowToProduct),
      backend: this.backend,
    };
  }

  async listClients() {
    const rows = await this.driver.all(
      'SELECT * FROM clients ORDER BY LOWER(name) ASC',
    );
    return {
      clients: rows.map(rowToClient),
      backend: this.backend,
    };
  }

  async createClient(payload = {}) {
    const name = String(payload?.name || '').trim();
    if (!name) {
      throw new HttpError(400, 'Informe o nome do cliente.');
    }
    const active = payload?.active === false || payload?.active === 0 ? 0 : 1;
    const now = new Date().toISOString();
    const id = createId('cli');

    await this.driver.run(
      `INSERT INTO clients (
        id, name, phone, email, document, instagram, address, city, notes, active, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        id,
        name,
        String(payload?.phone || '').trim(),
        String(payload?.email || '').trim(),
        String(payload?.document || '').trim(),
        String(payload?.instagram || '').trim(),
        String(payload?.address || '').trim(),
        String(payload?.city || '').trim(),
        String(payload?.notes || '').trim(),
        active,
        now,
        now,
      ],
    );

    const [savedRow, allRows] = await Promise.all([
      this.driver.get('SELECT * FROM clients WHERE id = $1', [id]),
      this.driver.all('SELECT * FROM clients ORDER BY LOWER(name) ASC'),
    ]);

    return {
      client: rowToClient(savedRow),
      clients: allRows.map(rowToClient),
      backend: this.backend,
    };
  }

  async updateClient(clientId, payload = {}) {
    const existing = await this.driver.get('SELECT * FROM clients WHERE id = $1', [
      clientId,
    ]);
    if (!existing) {
      throw new HttpError(404, 'Cliente não encontrado.');
    }
    const name =
      payload?.name !== undefined ? String(payload.name).trim() : existing.name;
    if (!name) {
      throw new HttpError(400, 'Informe o nome do cliente.');
    }
    const active =
      payload?.active !== undefined
        ? payload.active === false || payload.active === 0
          ? 0
          : 1
        : Number(existing.active) === 1
          ? 1
          : 0;
    const now = new Date().toISOString();

    await this.driver.run(
      `UPDATE clients
       SET name = $1, phone = $2, email = $3, document = $4, instagram = $5,
           address = $6, city = $7, notes = $8, active = $9, updated_at = $10
       WHERE id = $11`,
      [
        name,
        payload?.phone !== undefined ? String(payload.phone).trim() : existing.phone,
        payload?.email !== undefined ? String(payload.email).trim() : existing.email,
        payload?.document !== undefined
          ? String(payload.document).trim()
          : existing.document,
        payload?.instagram !== undefined
          ? String(payload.instagram).trim()
          : existing.instagram,
        payload?.address !== undefined
          ? String(payload.address).trim()
          : existing.address,
        payload?.city !== undefined ? String(payload.city).trim() : existing.city,
        payload?.notes !== undefined ? String(payload.notes).trim() : existing.notes,
        active,
        now,
        clientId,
      ],
    );

    const [savedRow, allRows] = await Promise.all([
      this.driver.get('SELECT * FROM clients WHERE id = $1', [clientId]),
      this.driver.all('SELECT * FROM clients ORDER BY LOWER(name) ASC'),
    ]);

    return {
      client: rowToClient(savedRow),
      clients: allRows.map(rowToClient),
      backend: this.backend,
    };
  }

  async deleteClient(clientId) {
    const res = await this.driver.run('DELETE FROM clients WHERE id = $1', [
      clientId,
    ]);
    const allRows = await this.driver.all(
      'SELECT * FROM clients ORDER BY LOWER(name) ASC',
    );
    return {
      deleted: res.changes > 0,
      clients: allRows.map(rowToClient),
      backend: this.backend,
    };
  }

  // ==================== APP SETTINGS (LOGO) ====================

  async getLogo() {
    const row = await this.driver.get(
      'SELECT value FROM app_settings WHERE key = $1',
      ['custom_logo_data_url'],
    );
    return row?.value && row.value.startsWith('data:image/') ? row.value : null;
  }

  async setLogo(dataUrl) {
    if (!dataUrl) {
      await this.driver.run('DELETE FROM app_settings WHERE key = $1', [
        'custom_logo_data_url',
      ]);
      return null;
    }
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      throw new HttpError(400, 'Formato de imagem inválido para o logo.');
    }
    const now = new Date().toISOString();
    await this.driver.run(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = $3`,
      ['custom_logo_data_url', dataUrl, now],
    );
    return dataUrl;
  }
}

export async function createDatabase(env = process.env, options = {}) {
  const databaseUrl = env.DATABASE_URL?.trim();
  const dataDir = env.DATA_DIR?.trim() || path.join(process.cwd(), 'data');
  const legacyQuotesFile =
    options.legacyQuotesFile !== undefined
      ? options.legacyQuotesFile
      : path.join(dataDir, 'fluirestore-quotes.json');

  const driver = databaseUrl
    ? await openPostgresDriver(databaseUrl)
    : await openSqliteDriver(
        options.sqlitePath || path.join(dataDir, 'fluirestore.db'),
      );

  const db = new FluireDatabase(driver, {
    legacyQuotesFile,
    sessionSecret: env.SESSION_SECRET?.trim() || null,
  });
  await db.init();
  return db;
}
