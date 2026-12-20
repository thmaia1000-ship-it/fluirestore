import crypto from 'node:crypto';

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input) {
  const padded = String(input)
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signSessionToken(session, secret) {
  const payload = {
    userId: session.userId,
    username: session.username,
    name: session.name,
    role: session.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${base64UrlEncode(signature)}`;
}

export function verifySessionToken(token, secret) {
  if (typeof token !== 'string' || !token.includes('.') || !secret) {
    return null;
  }
  const [encodedPayload, encodedSignature] = token.split('.');
  if (!encodedPayload || !encodedSignature) return null;

  try {
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(encodedPayload).digest(),
    );
    const sigBuf = Buffer.from(encodedSignature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(encodedPayload));
    if (!payload || typeof payload !== 'object') return null;
    if (typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
    if (typeof payload.userId !== 'string' || typeof payload.username !== 'string') {
      return null;
    }

    return {
      userId: payload.userId,
      username: payload.username,
      name: typeof payload.name === 'string' ? payload.name : payload.username,
      role: payload.role === 'admin' ? 'admin' : 'operador',
    };
  } catch {
    return null;
  }
}

export function generateSessionSecret() {
  return crypto.randomBytes(32).toString('hex');
}
