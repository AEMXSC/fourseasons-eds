/*
 * Audiences: a page with `Cohorts: on` in its metadata (/new) shows one audience record, chosen per
 * visitor by the homepage-cohorts rules (cohort-rules.js). The choice becomes the page's "record"
 * metadata before its blocks decorate, so the film and chapter blocks render that record as they
 * render any other: an author edits a cohort's hero and cards in Experience Workspace, and SC
 * Studio and Live Preview drafts update the page as for every record.
 */
import { resolve, runsCohorts, rememberVisit } from './cohorts.js';
import rules from './cohort-rules.js';

/** The audience record for a matched context: most specific key first, else everyone's. */
export function recordFor(ctx) {
  const exps = rules.experiences || {};
  const key = (ctx.keys || []).find((k) => rules.records?.[k] || exps[k]?.record) || 'default';
  return rules.records?.[key] || exps[key]?.record || exps.default.record;
}

function setRecordMetadata(path) {
  let meta = document.head.querySelector('meta[name="record"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'record';
    document.head.append(meta);
  }
  meta.content = path;
}

/**
 * For scripts.js loadEager, before decorateMain: picks this view's audience record.
 * @returns the cohort context (also on window.cohorts), or null when the page runs no cohorts
 */
export function chooseAudience(getMetadata, sampleRUM) {
  if (!runsCohorts(rules, getMetadata)) return null;
  let ctx;
  try {
    ctx = resolve(rules);
  } catch (e) {
    ctx = { rule: null, experience: 'default', keys: ['default'], error: String(e) };
  }
  ctx.arm = 'poc';
  ctx.record = recordFor(ctx);
  setRecordMetadata(ctx.record);
  document.body.dataset.cohort = ctx.rule || 'none';
  document.body.dataset.experience = ctx.experience;
  if (sampleRUM) sampleRUM('audience', { source: ctx.rule || 'none', target: ctx.arm });
  window.cohorts = ctx;
  return ctx;
}

/** Every page: remembers the visit on this device, so a later /new knows a returning guest. */
export const rememberThisVisit = () => rememberVisit(rules);

export { rules };
