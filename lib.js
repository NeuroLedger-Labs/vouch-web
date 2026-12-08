// Pure helpers (no DOM at import) so they can be unit-tested in Node.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  return el;
}

export const DECIMALS = 7; // Stellar assets use 7 decimals
export const short = (s, n = 5) => (s && s.length > 2 * n + 1 ? `${s.slice(0, n)}…${s.slice(-n)}` : s ?? '');

/** "12345678" -> "1.2345678"  (trailing zeros trimmed). Exact: uses BigInt, never floats. */
export function formatUnits(raw, decimals = DECIMALS) {
  const s = BigInt(raw).toString().padStart(decimals + 1, '0');
  const int = s.slice(0, -decimals), frac = s.slice(-decimals).replace(/0+$/, '');
  return frac ? `${int}.${frac}` : int;
}

/** "12.5" -> "125000000". Returns null for anything that is not a plain positive decimal with <= 7 places. */
export function parseUnits(text, decimals = DECIMALS) {
  const m = /^(\d{1,18})(?:\.(\d{1,7}))?$/.exec(String(text).trim());
  if (!m) return null;
  const raw = BigInt(m[1] + (m[2] ?? '').padEnd(decimals, '0'));
  return raw > 0n ? raw.toString() : null;
}

/** Lines like "Design mockups, 150" -> [{title, amount(raw)}]; returns {error} with the line number on bad input. */
export function parseMilestones(text) {
  const out = [];
  const lines = String(text).split('\n').map((l) => l.trim()).filter(Boolean);
  for (const [i, line] of lines.entries()) {
    const k = line.lastIndexOf(',');
    const [title, amt] = k < 0 ? ['', line] : [line.slice(0, k).trim(), line.slice(k + 1)];
    const amount = parseUnits(amt);
    if (!amount) return { error: `Line ${i + 1}: "${line}" needs an amount like "Design, 150" or "12.5"` };
    out.push({ title, amount });
  }
  return out.length ? out : { error: 'Add at least one milestone' };
}

export const stars = (n) => (n == null ? '—' : '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)));
export function ago(sec, now = Date.now() / 1000) {
  const s = Math.max(0, Math.round(now - sec));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`;
}

export class Api {
  constructor(base, { token = '', devAddress = '' } = {}, fetchImpl = (...a) => fetch(...a)) { this.base = base.replace(/\/$/, ''); this.token = token; this.dev = devAddress; this.fetch = fetchImpl; }
  async req(method, path, body, extra = {}) {
    const headers = { 'content-type': 'application/json', ...extra };
    if (this.token) headers.authorization = `Bearer ${this.token}`; else if (this.dev) headers['x-dev-address'] = this.dev;
    const res = await this.fetch(`${this.base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = res.status === 204 ? null : await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data?.error ?? `HTTP ${res.status}`), { status: res.status, code: data?.code });
    return data;
  }
  get(p) { return this.req('GET', p); }
  post(p, b = {}, version) { return this.req('POST', p, b, version ? { 'if-match': `"${version}"`, 'idempotency-key': crypto.randomUUID() } : { 'idempotency-key': crypto.randomUUID() }); }
}
