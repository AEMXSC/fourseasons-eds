/*
 * Booking (Design C): an offer on a Lava rock panel with a Sunrise keyline, its inclusions and
 * its action. Authored row (optional): offer | a link to the offer record. Without it: the
 * campaign's featured offer, or the property's first offer (for a property page or a page whose
 * record belongs to a property). Not shown on an offer's own page.
 */
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels, normalizePath, pageOf,
} from '../../scripts/records.js';
import { h, safeHref } from '../../scripts/ui.js';

async function offerPath(cfg) {
  const authored = cfg.offer?.querySelector('a')?.getAttribute('href') || cfg.offer?.textContent;
  if (normalizePath(authored)) return normalizePath(authored);
  const page = await getRecord(pageRecordPath());
  const d = page?.data || {};
  switch (page?.metadata?.schemaName) {
    case 'campaign': return d.featuredOffers?.[0];
    case 'property': return d.offers?.[0];
    case 'offer': return null;
    default: return d.property ? (await getRecord(d.property))?.data?.offers?.[0] : null;
  }
}

// The first sentences of a long body, ending on a full stop rather than mid-sentence.
function excerpt(body, max = 320) {
  const t = String(body || '').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return end > 60 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}

export default async function decorate(block) {
  const cfg = Object.fromEntries([...block.children].map((r) => [r.children[0]?.textContent.trim().toLowerCase(), r.children[1]]));
  block.replaceChildren();
  const path = await offerPath(cfg);
  if (!path) return;
  markRecord(block, path);
  await watch(() => [path], async () => {
    const rec = await getRecord(path);
    const d = rec?.data;
    if (!d) { block.replaceChildren(); return; }
    const l = await labels();
    const cta = safeHref(d.cta?.url);
    const page = path === pageRecordPath() ? null : safeHref(await pageOf(path, rec));
    const short = excerpt(d.body);
    const headline = markField(h('span', {}, d.headline || ''), 'headline', { label: l.headline });
    block.replaceChildren(h('div', { class: 'booking-grid' },
      h('div', {},
        h('h2', { class: 'title-lg' }, page ? h('a', { href: page }, headline) : headline),
        d.validity ? markField(h('p', { class: 'caption' }, d.validity), 'validity') : null,
        short ? markField(h('p', { class: 'book-text' }, short), 'body', { type: 'richtext', edit: short === d.body }) : null),
      h('div', { class: 'book-side' },
        d.included?.length ? markField(h('ul', { class: 'booking-list' }, d.included.map((x) => h('li', {}, x))), 'included', { edit: false }) : null,
        cta ? h('a', { class: 'btn btn-primary', href: cta }, d.cta.label || l.checkRates) : null)));
  });
}
