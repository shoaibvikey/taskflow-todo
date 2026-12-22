export const DEFAULT_ORIGINS = ['https://shoaibvikey.github.io'];
export function allowedOrigins(config = '') {
  return [...new Set([...DEFAULT_ORIGINS, ...config.split(',').map(s => s.trim()).filter(s => {
    try {
      const u = new URL(s);
      return u.origin === s && (u.protocol === 'https:' ||
        (u.protocol === 'http:' && ['localhost','127.0.0.1'].includes(u.hostname)));
    } catch { return false; }
  })])];
}
export function corsHeaders(origin, config = '') {
  const allowed = !origin || allowedOrigins(config).includes(origin);
  return { allowed, headers: {
    ...(origin && allowed ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  }};
}
export function bearerToken(header) {
  const match = typeof header === 'string' && header.length <= 8192 &&
    /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(header);
  return match ? match[1] : null;
}
export class RequestError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
export async function readTextLimited(stream, max) {
  if (!stream) return '';
  const reader = stream.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel(); throw new RequestError('Payload too large.', 413); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
  catch { throw new RequestError('Invalid text encoding.'); }
}
export async function readJson(req, max = 4096) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type') || ''))
    throw new RequestError('Expected JSON.', 415);
  const length = req.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > max)) throw new RequestError('Payload too large.', 413);
  const text = await readTextLimited(req.body, max);
  let data;
  try { data = JSON.parse(text); } catch { throw new RequestError('Invalid JSON.'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new RequestError('Expected a JSON object.');
  return data;
}
// Only call after the auth server has verified this exact token.
export function verifiedTokenLevel(token) {
  try {
    const part = token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    return JSON.parse(atob(part)).aal || null;
  } catch { return null; }
}
export function needsMfa(user, verifiedToken) {
  return (user?.factors || []).some(f => f.status === 'verified') && verifiedTokenLevel(verifiedToken) !== 'aal2';
}
export function allowedPushEndpoint(value) {
  try {
    const u = new URL(value), h = u.hostname;
    return u.protocol === 'https:' && !u.username && !u.password && (!u.port || u.port === '443') &&
      (['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(h) ||
       (h.endsWith('.notify.windows.com') && h !== 'notify.windows.com'));
  } catch { return false; }
}
export async function equalSecret(a, b) {
  if (!a || !b || a.length > 1024 || b.length > 1024) return false;
  const encode = s => new TextEncoder().encode(s);
  const [x,y] = await Promise.all([a,b].map(s => crypto.subtle.digest('SHA-256', encode(s))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let diff = 0;
  for (let i=0; i<u.length; i++) diff |= u[i] ^ v[i];
  return diff === 0;
}
