import { h, short, ago, formatUnits, parseMilestones, stars, Api } from './lib.js';

const $ = (s) => document.querySelector(s);
const main = $('#main'), dlg = $('#dlg');
const cfg = {
  get base() { return localStorage.getItem('vouch.base') ?? location.origin; },
  get token() { return sessionStorage.getItem('vouch.token') ?? ''; },
  get dev() { return sessionStorage.getItem('vouch.dev') ?? ''; },
  save(base, token, dev) { localStorage.setItem('vouch.base', base); sessionStorage.setItem('vouch.token', token); sessionStorage.setItem('vouch.dev', dev); },
};
let api = null, meta = null;

/** Who am I? Token subject, or the dev address. (Display only; the server is the authority.) */
function me() {
  if (cfg.dev && !cfg.token) return cfg.dev;
  try { return JSON.parse(atob(cfg.token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).sub ?? ''; } catch { return ''; }
}
const toast = (m, bad = false) => { const t = h('div', { class: `toast${bad ? ' crit' : ''}` }, m); $('#toasts').append(t); setTimeout(() => t.remove(), 6000); };
const fail = (e) => toast(e.message, true);

function connectDialog() {
  const base = h('input', { id: 'c-base', value: cfg.base }), dev = h('input', { id: 'c-dev', value: cfg.dev, placeholder: 'G… (only when the API runs with VOUCH_DEV_AUTH=1)' }), tok = h('input', { id: 'c-tok', type: 'password', value: cfg.token, placeholder: 'Bearer token from wallet login' });
  dlg.replaceChildren(h('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); cfg.save(base.value.trim(), tok.value.trim(), dev.value.trim()); dlg.close(); boot(); } },
    h('h2', {}, 'Connect to vouch-api'),
    h('label', { for: 'c-base' }, 'API URL'), base,
    h('label', { for: 'c-tok' }, 'Access token (from a signed wallet login)'), tok,
    h('label', { for: 'c-dev' }, 'Or: act as address (development mode)'), dev,
    h('p', { class: 'muted' }, 'Credentials stay in this tab only. Browse-only mode works with neither.'),
    h('div', { class: 'row' }, h('div', { class: 'grow' }), h('button', { class: 'ghost', type: 'button', onclick: () => dlg.close() }, 'Cancel'), h('button', {}, 'Connect'))));
  dlg.showModal();
}
$('#settings').addEventListener('click', connectDialog);

const badge = (s) => h('span', { class: `pill badge-${s}` }, s);
const money = (raw) => formatUnits(raw);

// ---- list ---------------------------------------------------------------
async function list() {
  const who = me();
  const { data } = await api.get(`/v1/escrows${who ? `?party=${who}` : ''}`);
  main.replaceChildren(h('div', { class: 'row' }, h('h1', { class: 'grow' }, who ? 'Your escrows' : 'Recent escrows'), who && h('a', { href: '#/new' }, h('button', {}, 'New escrow'))),
    data.length ? data.map((e) => h('a', { href: `#/e/${e.id}`, class: 'card' },
      h('div', { class: 'row' }, h('strong', { class: 'grow' }, `Escrow #${e.id}`), badge(e.status), h('strong', {}, money(e.total))),
      h('div', { class: 'muted' }, `client ${short(e.client)} → freelancer ${short(e.freelancer)} · ${e.milestones.filter((m) => m.status === 'released').length}/${e.milestones.length} milestones paid`))) :
      h('div', { class: 'empty' }, who ? 'No escrows yet. Create your first one.' : 'Nothing here yet. Connect to create escrows.'));
}

// ---- create -------------------------------------------------------------
function create() {
  if (!me()) { main.replaceChildren(h('div', { class: 'empty' }, 'Connect with a token or development address first. ', h('button', { onclick: connectDialog }, 'Connection'))); return; }
  const f = { fr: h('input', { id: 'fr', required: true, placeholder: 'G…' }), tok: h('input', { id: 'tk', required: true, placeholder: 'C… (Soroban token contract)' }), ms: h('textarea', { id: 'ms', rows: 5 }, 'Design mockups, 150\nBuild MVP, 400'), rv: h('select', { id: 'rv' }, [['3 days', 259200], ['7 days', 604800], ['14 days', 1209600]].map(([l, v]) => h('option', { value: v, selected: v === 604800 }, l))) };
  main.replaceChildren(h('h1', {}, 'New escrow'), h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault();
    const ms = parseMilestones(f.ms.value); if (ms.error) return toast(ms.error, true);
    try { const r = await api.post('/v1/escrows', { freelancer: f.fr.value.trim(), token: f.tok.value.trim(), milestones: ms, review_secs: Number(f.rv.value) }); location.hash = `#/e/${r.escrow.id}`; } catch (err) { fail(err); }
  } },
    h('label', { for: 'fr' }, 'Freelancer address'), f.fr, h('label', { for: 'tk' }, 'Payment token'), f.tok,
    h('label', { for: 'ms' }, 'Milestones — one per line: "title, amount"'), f.ms,
    h('label', { for: 'rv' }, 'Review window — if you stay silent after a submission, the freelancer can claim after this long'), f.rv,
    h('p', {}, h('button', {}, 'Create escrow'))));
}

// ---- detail -------------------------------------------------------------
async function detail(id) {
  const who = me();
  const [e, ev, acts] = await Promise.all([api.get(`/v1/escrows/${id}`), api.get(`/v1/escrows/${id}/events`), who ? api.get(`/v1/escrows/${id}/actions?as=${who}`) : { actions: [] }]);
  const can = (action, index) => acts.actions.find((a) => a.action === action && (index === undefined || a.index === index));
  const run = (action, args = {}) => async () => { try { await api.post(`/v1/escrows/${id}/${action.replace('_', '-')}`, args, e.version); toast(`${action.replace('_', ' ')} done`); route(); } catch (err) { fail(err); route(); } };
  const role = who === e.client ? 'client' : who === e.freelancer ? 'freelancer' : null;
  const rateRow = can('rate') && h('div', { class: 'card' }, h('h2', {}, 'Rate your counterparty'), h('div', { class: 'row' }, [1, 2, 3, 4, 5].map((n) => h('button', { class: 'ghost', onclick: run('rate', { score: n }), 'aria-label': `${n} stars` }, '★'.repeat(n)))));
  main.replaceChildren(
    h('div', { class: 'row' }, h('h1', { class: 'grow' }, `Escrow #${e.id}`), badge(e.status), role && h('span', { class: 'pill' }, `you are the ${role}`)),
    h('div', { class: 'card' },
      h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'label' }, 'Total'), h('div', { class: 'stat' }, money(e.total))), h('div', {}, h('div', { class: 'label' }, 'Paid out'), h('strong', {}, money(e.released)))),
      h('div', { class: 'mono muted' }, `client ${e.client}`), h('div', { class: 'mono muted' }, `freelancer ${e.freelancer}`), h('div', { class: 'mono muted' }, `token ${e.token}`),
      e.fee_bps ? h('div', { class: 'muted' }, `Platform fee ${e.fee_bps / 100}% on payouts`) : null,
      e.status === 'disputed' && h('p', { class: 'sev-critical' }, `Disputed by the ${e.disputed_by}. An arbiter decides, or anyone can settle 50/50 after 30 days.`)),
    h('div', { class: 'card' }, h('h2', {}, 'Milestones'), e.milestones.map((m, i) => h('div', { class: 'ms' },
      h('div', {}, h('strong', {}, m.title || `Milestone ${i + 1}`), h('div', { class: 'muted' }, m.submitted_at && m.status === 'submitted' ? `submitted ${ago(m.submitted_at)} · claimable after ${Math.round(e.review_secs / 3600)}h review` : '')),
      h('div', {}, money(m.amount), ' ', badge(m.status)),
      h('div', { class: 'row' }, can('submit', i) && h('button', { onclick: run('submit', { index: i }) }, 'Submit work'), can('approve', i) && h('button', { onclick: run('approve', { index: i }) }, 'Approve & pay'), can('claim', i) && h('button', { onclick: run('claim', { index: i }) }, 'Claim payment'))))),
    h('div', { class: 'row' }, can('dispute') && h('button', { class: 'danger', onclick: run('dispute') }, 'Open dispute'), can('cancel') && h('button', { class: 'ghost', onclick: run('cancel') }, 'Cancel & refund'), can('resolve_timeout') && h('button', { onclick: run('resolve_timeout') }, 'Settle expired dispute 50/50')),
    rateRow || null,
    (e.ratings.client || e.ratings.freelancer) ? h('div', { class: 'card' }, h('h2', {}, 'Ratings'), h('div', {}, 'Client rated freelancer: ', h('span', { class: 'stars' }, stars(e.ratings.client))), h('div', {}, 'Freelancer rated client: ', h('span', { class: 'stars' }, stars(e.ratings.freelancer)))) : null,
    h('div', { class: 'card' }, h('h2', {}, 'History'), h('ul', { class: 'feed' }, ev.map((x) => h('li', {}, h('strong', {}, x.type.replace('_', ' ')), ` by ${x.actor === 'arbiter' ? 'arbiter' : short(x.actor)}`, h('div', { class: 'muted' }, ago(x.at)))))));
}

// ---- reputation ---------------------------------------------------------
async function reputation(addr) {
  const input = h('input', { value: addr ?? '', placeholder: 'G… address', 'aria-label': 'Address' });
  const out = h('div', {});
  const lookup = async () => { try { const r = await api.get(`/v1/reputation/${input.value.trim()}`); out.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'stat stars' }, stars(r.average)), h('div', {}, r.average ? `${r.average} average from ${r.ratings} rating${r.ratings === 1 ? '' : 's'}` : 'No ratings yet'), h('div', { class: 'muted' }, `${r.completed} completed · ${r.disputed} disputed · ${money(r.volume)} volume`))); } catch (e) { fail(e); } };
  main.replaceChildren(h('h1', {}, 'Reputation'), h('div', { class: 'row' }, h('div', { class: 'grow' }, input), h('button', { onclick: lookup }, 'Look up')), out);
  if (addr) lookup();
}

async function route() {
  if (!api) return;
  const [, a, b] = location.hash.slice(1).split('/');
  const sec = a || 'escrows';
  $('#nav').replaceChildren(...[['escrows', 'Escrows'], ['new', 'New'], ['rep', 'Reputation']].map(([k, l]) => h('a', { href: `#/${k}`, 'aria-current': sec === k || (sec === 'e' && k === 'escrows') ? 'page' : null }, l)));
  $('#who').textContent = me() ? short(me()) : 'browse-only';
  try {
    if (sec === 'new') create(); else if (sec === 'e' && b) await detail(b); else if (sec === 'rep') await reputation(b); else await list();
  } catch (e) { main.replaceChildren(h('div', { class: 'empty' }, e.status === 401 ? 'Your token was rejected or expired. ' : `Could not load: ${e.message}. `, h('button', { onclick: connectDialog }, 'Connection'))); }
}

async function boot() {
  api = new Api(cfg.base, { token: cfg.token, devAddress: cfg.dev });
  try { meta = await api.get('/v1/meta'); } catch (e) { main.replaceChildren(h('div', { class: 'empty' }, `Cannot reach vouch-api at ${cfg.base}: ${e.message}`, h('p', {}, h('button', { onclick: connectDialog }, 'Connection')))); return; }
  route();
}
window.addEventListener('hashchange', route);
boot();
