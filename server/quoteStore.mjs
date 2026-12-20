import { promises as fs } from 'node:fs';
import path from 'node:path';

export const QUOTE_NUMBER_REGEX = /^(\d{4})-(\d+)$/;

export class DuplicateQuoteNumberError extends Error {
  constructor(number) {
    super(`O número de orçamento #${number} já está em uso em outro registro.`);
    this.name = 'DuplicateQuoteNumberError';
    this.statusCode = 409;
    this.code = 'DUPLICATE_QUOTE_NUMBER';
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

function getMaxSequenceForYear(quotes, year, currentCounter = 0) {
  let maxSeq = Number.isFinite(currentCounter) ? currentCounter : 0;
  for (const quote of quotes) {
    const parsed = parseQuoteNumber(quote?.number);
    if (parsed && parsed.year === year && parsed.sequence > maxSeq) {
      maxSeq = parsed.sequence;
    }
  }
  return maxSeq;
}

function normalizeYear(requestedYear) {
  const num = Number(requestedYear);
  if (Number.isInteger(num) && num >= 2000 && num <= 9999) {
    return num;
  }
  return new Date().getFullYear();
}

function sortQuotesDesc(quotes) {
  return [...quotes].sort((a, b) =>
    String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
  );
}

/**
 * Atomic file-backed quote store with serialized write queue and temp-file rename.
 * Preserves the exact YYYY-NNN numbering format and never reuses deleted numbers.
 */
export class FileQuoteStore {
  constructor(filePath) {
    this.filePath = path.resolve(filePath);
    this.backend = 'file';
    this._queue = Promise.resolve();
  }

  _enqueue(task) {
    const next = this._queue.then(task, task);
    // Keep queue alive even when a caller task throws
    this._queue = next.catch(() => {});
    return next;
  }

  async _readState() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return {
        counters:
          parsed && typeof parsed.counters === 'object' && parsed.counters !== null
            ? { ...parsed.counters }
            : {},
        quotes: Array.isArray(parsed?.quotes) ? parsed.quotes : [],
      };
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return { counters: {}, quotes: [] };
      }
      throw err;
    }
  }

  async _writeState(state) {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmpName = `${path.basename(this.filePath)}.${process.pid}.${Date.now()}.${Math.random()
      .toString(36)
      .slice(2, 8)}.tmp`;
    const tmpPath = path.join(dir, tmpName);
    await fs.writeFile(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    await fs.rename(tmpPath, this.filePath);
  }

  async listQuotes() {
    return this._enqueue(async () => {
      const state = await this._readState();
      return {
        quotes: sortQuotesDesc(state.quotes),
        counters: state.counters,
        backend: this.backend,
      };
    });
  }

  async reserveNumber(requestedYear) {
    return this._enqueue(async () => {
      const year = normalizeYear(requestedYear);
      const state = await this._readState();
      const current = getMaxSequenceForYear(
        state.quotes,
        year,
        Number(state.counters[String(year)] || 0),
      );
      const sequence = current + 1;
      state.counters[String(year)] = sequence;
      await this._writeState(state);
      return {
        number: formatQuoteNumber(year, sequence),
        year,
        sequence,
        backend: this.backend,
      };
    });
  }

  async upsertQuote(incoming) {
    return this._enqueue(async () => {
      if (!incoming || typeof incoming !== 'object' || typeof incoming.id !== 'string' || !incoming.id.trim()) {
        const err = new Error('Orçamento inválido: campo id obrigatório.');
        err.statusCode = 400;
        throw err;
      }
      const trimmedNumber = typeof incoming.number === 'string' ? incoming.number.trim() : '';
      if (!trimmedNumber) {
        const err = new Error('Orçamento inválido: campo number obrigatório.');
        err.statusCode = 400;
        throw err;
      }

      const state = await this._readState();
      const normalizedNumber = trimmedNumber.toLowerCase();
      const conflict = state.quotes.find(
        (q) =>
          q.id !== incoming.id &&
          String(q.number || '').trim().toLowerCase() === normalizedNumber,
      );
      if (conflict) {
        throw new DuplicateQuoteNumberError(trimmedNumber);
      }

      const saved = {
        ...incoming,
        number: trimmedNumber,
        updatedAt: incoming.updatedAt || new Date().toISOString(),
      };

      const existingIdx = state.quotes.findIndex((q) => q.id === saved.id);
      if (existingIdx >= 0) {
        state.quotes[existingIdx] = saved;
      } else {
        state.quotes.push(saved);
      }

      const parsedNum = parseQuoteNumber(trimmedNumber);
      if (parsedNum) {
        const key = String(parsedNum.year);
        const currentCounter = Number(state.counters[key] || 0);
        if (parsedNum.sequence > currentCounter) {
          state.counters[key] = parsedNum.sequence;
        }
      }

      await this._writeState(state);
      return {
        quote: saved,
        quotes: sortQuotesDesc(state.quotes),
        counters: state.counters,
        backend: this.backend,
      };
    });
  }

  async deleteQuote(id) {
    return this._enqueue(async () => {
      const state = await this._readState();
      const before = state.quotes.length;
      state.quotes = state.quotes.filter((q) => q.id !== id);
      if (state.quotes.length !== before) {
        await this._writeState(state);
      }
      return {
        deleted: state.quotes.length !== before,
        quotes: sortQuotesDesc(state.quotes),
        counters: state.counters,
        backend: this.backend,
      };
    });
  }

  async syncQuotes(incomingQuotes) {
    return this._enqueue(async () => {
      const list = Array.isArray(incomingQuotes) ? incomingQuotes : [];
      const state = await this._readState();
      const existingIds = new Set(state.quotes.map((q) => q.id));
      const usedNumbers = new Set(
        state.quotes.map((q) => String(q.number || '').trim().toLowerCase()),
      );
      const reassigned = [];
      let changed = false;

      for (const rawQuote of list) {
        if (!rawQuote || typeof rawQuote !== 'object' || typeof rawQuote.id !== 'string') {
          continue;
        }
        if (existingIds.has(rawQuote.id)) {
          continue;
        }

        let number = String(rawQuote.number || '').trim();
        const parsed = parseQuoteNumber(number);
        const year = parsed ? parsed.year : new Date().getFullYear();
        const key = String(year);

        if (!number || usedNumbers.has(number.toLowerCase())) {
          const nextSeq =
            getMaxSequenceForYear(state.quotes, year, Number(state.counters[key] || 0)) + 1;
          state.counters[key] = nextSeq;
          const oldNumber = number;
          number = formatQuoteNumber(year, nextSeq);
          reassigned.push({ id: rawQuote.id, oldNumber, newNumber: number });
        } else if (parsed) {
          const currentCounter = Number(state.counters[key] || 0);
          if (parsed.sequence > currentCounter) {
            state.counters[key] = parsed.sequence;
          }
        }

        const saved = {
          ...rawQuote,
          number,
          updatedAt: rawQuote.updatedAt || new Date().toISOString(),
        };
        state.quotes.push(saved);
        existingIds.add(saved.id);
        usedNumbers.add(number.toLowerCase());
        changed = true;
      }

      if (changed) {
        await this._writeState(state);
      }

      return {
        quotes: sortQuotesDesc(state.quotes),
        counters: state.counters,
        reassigned,
        backend: this.backend,
      };
    });
  }
}

/**
 * Optional cloud-persistent store backed by Upstash Redis REST API (zero extra npm deps).
 * Uses atomic Redis INCR per year so numbers never repeat across devices or restarts.
 */
export class UpstashQuoteStore {
  constructor(url, token) {
    this.url = url.replace(/\/+$/, '');
    this.token = token;
    this.backend = 'upstash';
    this.quotesKey = 'fluirestore:quotes:v1';
    this.counterPrefix = 'fluirestore:quote_counter:';
  }

  async _cmd(...args) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(args),
    });
    if (!res.ok) {
      throw new Error(`Upstash Redis error (${res.status})`);
    }
    const payload = await res.json();
    if (payload && payload.error) {
      throw new Error(String(payload.error));
    }
    return payload.result;
  }

  async _fetchAllQuotes() {
    const raw = await this._cmd('HGETALL', this.quotesKey);
    const quotes = [];
    if (Array.isArray(raw)) {
      for (let i = 0; i < raw.length; i += 2) {
        try {
          quotes.push(JSON.parse(raw[i + 1]));
        } catch {
          // Skip malformed record
        }
      }
    }
    return quotes;
  }

  async listQuotes() {
    const quotes = await this._fetchAllQuotes();
    const counters = {};
    for (const q of quotes) {
      const parsed = parseQuoteNumber(q?.number);
      if (parsed) {
        const key = String(parsed.year);
        if (!counters[key] || parsed.sequence > counters[key]) {
          counters[key] = parsed.sequence;
        }
      }
    }
    return {
      quotes: sortQuotesDesc(quotes),
      counters,
      backend: this.backend,
    };
  }

  async reserveNumber(requestedYear) {
    const year = normalizeYear(requestedYear);
    const counterKey = `${this.counterPrefix}${year}`;
    const quotes = await this._fetchAllQuotes();
    const maxFromQuotes = getMaxSequenceForYear(quotes, year, 0);

    let sequence = Number(await this._cmd('INCR', counterKey));
    if (sequence <= maxFromQuotes) {
      await this._cmd('SET', counterKey, String(maxFromQuotes));
      sequence = Number(await this._cmd('INCR', counterKey));
    }

    return {
      number: formatQuoteNumber(year, sequence),
      year,
      sequence,
      backend: this.backend,
    };
  }

  async upsertQuote(incoming) {
    if (!incoming || typeof incoming !== 'object' || typeof incoming.id !== 'string' || !incoming.id.trim()) {
      const err = new Error('Orçamento inválido: campo id obrigatório.');
      err.statusCode = 400;
      throw err;
    }
    const trimmedNumber = typeof incoming.number === 'string' ? incoming.number.trim() : '';
    if (!trimmedNumber) {
      const err = new Error('Orçamento inválido: campo number obrigatório.');
      err.statusCode = 400;
      throw err;
    }

    const existingQuotes = await this._fetchAllQuotes();
    const normalizedNumber = trimmedNumber.toLowerCase();
    const conflict = existingQuotes.find(
      (q) =>
        q.id !== incoming.id &&
        String(q.number || '').trim().toLowerCase() === normalizedNumber,
    );
    if (conflict) {
      throw new DuplicateQuoteNumberError(trimmedNumber);
    }

    const saved = {
      ...incoming,
      number: trimmedNumber,
      updatedAt: incoming.updatedAt || new Date().toISOString(),
    };

    await this._cmd('HSET', this.quotesKey, saved.id, JSON.stringify(saved));

    const parsed = parseQuoteNumber(trimmedNumber);
    if (parsed) {
      const counterKey = `${this.counterPrefix}${parsed.year}`;
      const currentRaw = await this._cmd('GET', counterKey);
      const currentVal = Number(currentRaw || 0);
      if (parsed.sequence > currentVal) {
        await this._cmd('SET', counterKey, String(parsed.sequence));
      }
    }

    const refreshed = await this.listQuotes();
    return {
      quote: saved,
      ...refreshed,
    };
  }

  async deleteQuote(id) {
    const deletedCount = Number(await this._cmd('HDEL', this.quotesKey, id));
    const refreshed = await this.listQuotes();
    return {
      deleted: deletedCount > 0,
      ...refreshed,
    };
  }

  async syncQuotes(incomingQuotes) {
    const list = Array.isArray(incomingQuotes) ? incomingQuotes : [];
    const existingQuotes = await this._fetchAllQuotes();
    const existingIds = new Set(existingQuotes.map((q) => q.id));
    const usedNumbers = new Set(
      existingQuotes.map((q) => String(q.number || '').trim().toLowerCase()),
    );
    const reassigned = [];

    for (const rawQuote of list) {
      if (!rawQuote || typeof rawQuote !== 'object' || typeof rawQuote.id !== 'string') {
        continue;
      }
      if (existingIds.has(rawQuote.id)) {
        continue;
      }

      let number = String(rawQuote.number || '').trim();
      const parsed = parseQuoteNumber(number);
      const year = parsed ? parsed.year : new Date().getFullYear();

      if (!number || usedNumbers.has(number.toLowerCase())) {
        const reserved = await this.reserveNumber(year);
        reassigned.push({
          id: rawQuote.id,
          oldNumber: number,
          newNumber: reserved.number,
        });
        number = reserved.number;
      }

      const saved = {
        ...rawQuote,
        number,
        updatedAt: rawQuote.updatedAt || new Date().toISOString(),
      };
      await this._cmd('HSET', this.quotesKey, saved.id, JSON.stringify(saved));
      existingIds.add(saved.id);
      usedNumbers.add(number.toLowerCase());
    }

    const refreshed = await this.listQuotes();
    return {
      ...refreshed,
      reassigned,
    };
  }
}

export function createQuoteStore(env = process.env) {
  const upstashUrl = env.UPSTASH_REDIS_REST_URL?.trim();
  const upstashToken = env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (upstashUrl && upstashToken) {
    return new UpstashQuoteStore(upstashUrl, upstashToken);
  }

  const dataDir = env.DATA_DIR?.trim() || path.join(process.cwd(), 'data');
  const filePath = path.join(dataDir, 'fluirestore-quotes.json');
  return new FileQuoteStore(filePath);
}
