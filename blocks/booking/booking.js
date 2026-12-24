/*
 * Booking (Design C): an offer on a Lava rock panel with a Sunrise keyline, its inclusions and
 * its action. Authored row (optional): offer | a link to the offer record. Without it: the
 * campaign's featured offer, or the property's first offer (for a property page or a page whose
 * record belongs to a property). Not shown on an offer's own page.
 */
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels, normalizePath,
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
    block.replaceChildren(h('div', { class: 'booking-grid' },
      h('div', {},
        markField(h('h2', { class: 'title-lg' }, d.headline || ''), 'headline', { label: l.headline }),
        d.validity ? markField(h('p', { class: 'caption' }, d.validity), 'validity') : null,
        d.body ? markField(h('p', { class: 'book-text' }, d.body), 'body', { type: 'richtext' }) : null),
      h('div', { class: 'book-side' },
        d.included?.length ? markField(h('ul', { class: 'booking-list' }, d.included.map((x) => h('li', {}, x))), 'included', { edit: false }) : null,
        cta ? h('a', { class: 'btn btn-primary', href: cta }, d.cta.label || l.checkRates) : null)));
  });
}
