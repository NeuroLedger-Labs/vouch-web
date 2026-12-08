import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatUnits, parseUnits, parseMilestones, stars, short, ago, Api } from '../lib.js';

test('formatUnits / parseUnits are exact and round-trip', () => {
  assert.equal(formatUnits('12345678'), '1.2345678');
  assert.equal(formatUnits('10000000'), '1');
  assert.equal(formatUnits('1'), '0.0000001');
  assert.equal(formatUnits('1000000000000000000'), '100000000000');
  for (const t of ['1', '0.5', '150', '12.3456789', '99999999999.9999999']) assert.equal(formatUnits(parseUnits(t)), t);
  assert.equal(parseUnits('0.1') , '1000000');
});
test('parseUnits rejects junk, zero, negatives, exponents, too many decimals', () => {
  for (const t of ['', 'abc', '-1', '0', '0.0', '1e5', '1.12345678', '1,5', ' ', '١٢', '0x10', '1234567890123456789']) assert.equal(parseUnits(t), null, t);
});
test('parseMilestones', () => {
  assert.deepEqual(parseMilestones('Design, 150\nBuild, 2.5\n\n10'), [{ title: 'Design', amount: '1500000000' }, { title: 'Build', amount: '25000000' }, { title: '', amount: '100000000' }]);
  assert.match(parseMilestones('Design, lots').error, /Line 1/);
  assert.match(parseMilestones('  \n').error, /at least one/);
  assert.deepEqual(parseMilestones('Hello, world, 5'), [{ title: 'Hello, world', amount: '50000000' }]);
});
test('misc helpers', () => {
  assert.equal(stars(4.4), '★★★★☆'); assert.equal(stars(null), '—');
  assert.equal(short('ABCDEFGHIJKLMNOP', 3), 'ABC…NOP'); assert.equal(ago(0, 90), '1m ago');
});
test('Api: bearer wins over dev address; errors carry status and code; idempotency + if-match headers', async () => {
  const seen = [];
  const f = async (u, o) => { seen.push(o); return u.endsWith('/bad') ? { ok: false, status: 409, json: async () => ({ error: 'nope', code: 'X' }) } : { ok: true, status: 200, json: async () => ({ ok: 1 }) }; };
  const a = new Api('http://x/', { token: 'T', devAddress: 'G' }, f);
  await a.get('/v1/a'); assert.equal(seen[0].headers.authorization, 'Bearer T'); assert.equal(seen[0].headers['x-dev-address'], undefined);
  const b = new Api('http://x', { devAddress: 'GABC' }, f);
  await b.post('/v1/e', {}, 3); assert.equal(seen[1].headers['x-dev-address'], 'GABC'); assert.equal(seen[1].headers['if-match'], '"3"'); assert.ok(seen[1].headers['idempotency-key']);
  await assert.rejects(b.get('/bad'), (e) => e.status === 409 && e.code === 'X' && /nope/.test(e.message));
});
