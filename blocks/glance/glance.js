/*
 * Glance (Design C): the hotel at a glance, after the film. What it holds (rooms, restaurants,
 * experiences and offers, counted from the record's references, so the counts follow the content
 * and each links to its chapter), its highlights (amenities) and how to reach it (address, phone,
 * directions). Everything comes from the page record; a part with no data is left out.
 */
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels,
} from '../../scripts/records.js';
import { h } from '../../scripts/ui.js';

const COUNTS = ['rooms', 'restaurants', 'experiences', 'offers'];
const KEY = {
  rooms: 'countRooms', restaurants: 'countRestaurants', experiences: 'countExperiences', offers: 'countOffers',
};

const directions = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
const telHref = (phone) => {
  const digits = String(phone).replace(/[^\d+]/g, '');
  return digits.length >= 6 ? `tel:${digits}` : null;
};

function counts(d, l) {
  const items = COUNTS.filter((f) => d[f]?.length).map((f) => {
    const n = d[f].length;
    const noun = (n === 1 && l[`${KEY[f]}One`]) || l[KEY[f]] || '';
    return h('li', {}, h('a', { href: `#${f}` }, h('span', { class: 'glance-num' }, String(n)), ` ${noun}`));
  });
  return items.length ? h('ul', { class: 'glance-counts' }, items) : null;
}

function highlights(d, l) {
  const list = (d.amenities || []).filter((a) => typeof a === 'string' && a.trim());
  if (!list.length) return null;
  return h('div', { class: 'glance-col' },
    h('h3', { class: 'label' }, l.amenities),
    markField(h('ul', { class: 'glance-list' }, list.map((a) => h('li', {}, a))), 'amenities', { label: l.amenities, edit: false }));
}

function gettingHere(d, l) {
  if (!d.address && !d.phone) return null;
  const tel = d.phone && telHref(d.phone);
  return h('div', { class: 'glance-col' },
    h('h3', { class: 'label' }, l.gettingHere),
    d.address ? markField(h('address', { class: 'glance-address' }, d.address), 'address', { label: l.address }) : null,
    tel ? h('p', { class: 'glance-phone' }, markField(h('a', { href: tel }, d.phone), 'phone', { label: l.phone, edit: false })) : null,
    d.address ? h('a', {
      class: 'text-action', href: directions(d.address), target: '_blank', rel: 'noopener',
    }, l.directions) : null);
}

export default async function decorate(block) {
  const path = pageRecordPath();
  if (!path) { block.replaceChildren(); return; }
  markRecord(block, path);
  await watch(() => [path], async () => {
    const d = (await getRecord(path))?.data;
    if (!d) return;
    const l = await labels();
    const parts = [counts(d, l), highlights(d, l), gettingHere(d, l)].filter(Boolean);
    if (!parts.length) { block.replaceChildren(); return; }
    block.replaceChildren(h('section', { class: 'glance-plate', id: 'overview', 'aria-labelledby': 'overview-h' },
      h('h2', { class: 'glance-title', id: 'overview-h' }, l.overview),
      h('div', { class: 'glance-grid' }, parts)));
  });
}
