/*
 * Presenter dock for /new?demo (homepage cohorts on records). One control, bottom centre: the
 * visitor this page is for. It opens a sheet with the visitors to switch to (cohort-rules.js
 * `scenarios`: each sets real signals and the engine does the rest), the audience record the page
 * is showing, with a link to edit it in Experience Workspace, and how the visitor was detected.
 * Ported from the TSC dock (AEMXSC/tsc scripts/cohort-panel.js) without the Optel numbers: these
 * cohorts are chosen, not measured. Built with createElement only (no HTML strings).
 */
import {
  forgetVisitor, readMemory, matchRule, signalsFor, memoryAllowed,
} from './cohorts.js';
import { rules, recordFor } from './audience.js';
import { getRecord } from './records.js';
import { h } from './ui.js';

const PICK_KEY = 'cohort-scenario';
const PARAMS = ['cohort', 'ref', 'agent', 'consent', 'lang', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'];
const EW_FORM = 'https://da.live/form#/aemxsc/fourseasons';
const T = rules.dock || {};

const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* storage blocked: no memory of the pick */ } },
};

/** On-device memory for a scenario; false when storage is blocked (the visitor arrives without). */
function saveMemory(value) {
  try {
    localStorage.setItem(rules.memory?.storeKey || 'cohorts-v1', value);
    return true;
  } catch {
    return false;
  }
}

const signature = (params) => PARAMS.filter((k) => params[k] != null).map((k) => `${k}=${params[k]}`).join('&');
const currentSignature = () => {
  const q = new URLSearchParams(window.location.search);
  return signature(Object.fromEntries(PARAMS.filter((k) => q.has(k)).map((k) => [k, q.get(k)])));
};

function go(params) {
  const u = new URL(rules.pocPath || '/new', window.location.origin);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  u.searchParams.set('demo', '');
  window.location.href = `${u.pathname}${u.search.replace(/=(&|$)/g, '$1')}`;
}

/** The audience record a scenario lands on, resolved here without the reload. */
function scenarioRecord(i) {
  const [, params, memory] = rules.scenarios[i];
  const u = new URL(rules.pocPath || '/new', window.location.origin);
  Object.entries(params).forEach(([k, v]) => u.searchParams.set(k, v));
  const mem = memory && memoryAllowed(rules) ? memory : {};
  return recordFor(matchRule(rules, { ...signalsFor(rules, u.href, '', mem), bot: false }));
}

/**
 * The scenario on screen: the one picked last while the URL still carries its signals, else one
 * whose signals are this URL's and that leads to the record shown (memory can change the record).
 */
function currentScenario(ctx) {
  let last;
  try { last = JSON.parse(store.get(PICK_KEY) || 'null'); } catch (e) { last = null; }
  const list = rules.scenarios || [];
  const sig = currentSignature();
  if (last && last.sig === sig && list[last.i]?.[0] === last.name) return last.i;
  const i = list.findIndex(([, params, memory], n) => !memory && signature(params) === sig
    && scenarioRecord(n) === ctx.record);
  return i >= 0 && sig ? i : -1;
}

function visitorName(ctx, i) {
  if (i >= 0) return rules.scenarios[i][0];
  return rules.experiences?.[ctx.experience]?.label || rules.experiences?.default?.label || '';
}

function pick(i) {
  const [name, params, memory] = rules.scenarios[i];
  forgetVisitor(rules);
  if (memory) {
    // the last visit ended a session ago, so this view counts as a new visit
    const last = Date.now() - (rules.memory?.sessionGapMs || 30 * 60 * 1000) - 1;
    saveMemory(JSON.stringify({ ...memory, last }));
  }
  store.set(PICK_KEY, JSON.stringify({ i, name, sig: signature(params) }));
  go(params);
}


function signalRows(ctx) {
  const s = ctx.signals || {};
  const mem = readMemory(rules);
  const rule = (rules.rules || []).find((r) => r.id === ctx.rule);
  const R = T.rows || {};
  const utm = Object.entries(s.utm || {}).filter(([, v]) => v).map(([k, v]) => `utm_${k}=${v}`).join(' ') || R.none;
  const interests = Object.entries(mem.interests || {}).map(([k, v]) => `${k} ${v}`).join(', ') || R.none;
  const rel = ctx.relationship;
  const groups = rules.relationship?.groups || {};
  const rows = [
    [R.rule, ctx.forced ? `${rule?.label || ctx.rule} (?cohort)` : (rule?.label || R.noRule)],
    rel ? [R.relationship, [groups[rel.group]?.label || rel.group, rel.evidence.map((e) => e.label).join(', ')].filter(Boolean).join(': ')] : null,
    [R.referrer, s.refHost || R.none],
    [R.campaign, utm],
    [R.language, s.language || R.none],
    [R.visits, String(mem.visits || 0)],
    [R.browsed, interests],
  ].filter(Boolean);
  return h('dl', { class: 'cohort-signals' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
}

/** The right column: the audience record a visitor sees, and where to edit it. */
async function fillRecord(box, path) {
  const rec = await getRecord(path);
  const d = rec?.data || {};
  box.replaceChildren(
    h('p', { class: 'cohort-k' }, T.showing),
    h('p', { class: 'cohort-name' }, d.name || path),
    d.who ? h('p', { class: 'cohort-who' }, d.who) : null,
    h('p', { class: 'cohort-path' }, h('code', {}, `${path}.json`)),
    h('a', {
      class: 'text-action', href: `${EW_FORM}${path}.json`, target: '_blank', rel: 'noopener',
    }, T.edit),
  );
}

function sheetOf(ctx, current, close) {
  const box = h('section', { class: 'cohort-record', 'aria-live': 'polite' });
  const list = h('ul', {}, (rules.scenarios || []).map(([name], i) => h('li', {},
    h('button', { type: 'button', 'data-s': String(i), 'aria-current': i === current ? 'true' : null }, name))));
  const sheet = h('div', {
    class: 'cohort-sheet', id: 'cohort-sheet', role: 'dialog', 'aria-labelledby': 'cohort-sheet-title', hidden: true,
  },
  h('div', { class: 'cohort-sheet-head' },
    h('h2', { id: 'cohort-sheet-title' }, visitorName(ctx, current)), close),
  h('div', { class: 'cohort-cols' },
    h('section', { class: 'cohort-pick' }, h('h3', {}, T.switchVisitor), list),
    h('div', { class: 'cohort-side' },
      box,
      h('details', { class: 'cohort-more' }, h('summary', {}, T.detected), signalRows(ctx), h('p', { class: 'cohort-muted' }, T.privacy)),
      h('p', { class: 'cohort-muted' }, T.chosen),
      h('a', { class: 'text-action', href: '/' }, T.original))));

  list.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.s))));
  // hover or focus a visitor: the right column shows the record they would see
  let shown = '';
  const show = (path) => { if (path !== shown) { shown = path; fillRecord(box, path); } };
  const preview = (e) => { const b = e.target.closest('[data-s]'); if (b) show(scenarioRecord(Number(b.dataset.s))); };
  list.addEventListener('pointerover', preview);
  list.addEventListener('focusin', preview);
  list.addEventListener('pointerleave', () => show(ctx.record));
  list.addEventListener('focusout', (e) => { if (!list.contains(e.relatedTarget)) show(ctx.record); });
  show(ctx.record);
  return sheet;
}

export default function initPanel() {
  const ctx = window.cohorts;
  if (!ctx || new URLSearchParams(window.location.search).get('dock') === 'off') return;
  const current = currentScenario(ctx);
  const close = h('button', { type: 'button', class: 'cohort-close', 'aria-label': T.close });
  const sheet = sheetOf(ctx, current, close);
  const visitor = h('button', {
    type: 'button', class: 'cohort-visitor', 'aria-expanded': 'false', 'aria-controls': 'cohort-sheet',
  },
  h('span', { class: 'cohort-k' }, T.visitor),
  h('span', { class: 'cohort-visitor-name' }, visitorName(ctx, current)));
  const panel = h('aside', { class: 'cohort-panel', 'aria-label': T.visitor }, sheet, h('div', { class: 'cohort-dock' }, visitor));

  const open = (on) => {
    sheet.hidden = !on;
    visitor.setAttribute('aria-expanded', String(on));
    if (on) (sheet.querySelector('[aria-current]') || sheet.querySelector('[data-s]'))?.focus({ preventScroll: true });
  };
  visitor.addEventListener('click', () => open(sheet.hidden));
  close.addEventListener('click', () => { open(false); visitor.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.hidden) { open(false); visitor.focus(); }
  });
  document.addEventListener('click', (e) => { if (!sheet.hidden && !panel.contains(e.target)) open(false); });
  document.body.classList.add('cohort-demo');
  document.body.append(panel);
}
