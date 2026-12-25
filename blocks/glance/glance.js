/*
 * Glance (Design C): the hotel at a glance, after the film. What it holds (rooms, restaurants,
 * experiences and offers, counted from the record's references, so the counts follow the content
 * and each links to its chapter), its highlights (amenities) and how to reach it (address, phone,
 * local time from its time zone, the airports and stations fourseasons.com lists with travel time and
 * distance, directions). Everything comes from the page record; a part with no data is left out.
 */
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels,
} from '../../scripts/records.js';
import { h, safeHref } from '../../scripts/ui.js';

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

// The hotel's local time, from its IANA time zone; kept current to the minute. Null for a bad zone.
function localTime(timezone, l) {
  if (!timezone || !l.localTime) return null;
  let format;
  try {
    format = new Intl.DateTimeFormat(document.documentElement.lang || 'en', { hour: 'numeric', minute: '2-digit', timeZone: timezone });
  } catch {
    return null;
  }
  const time = h('time');
  const tick = () => {
    const now = new Date();
    time.textContent = format.format(now);
    time.dateTime = now.toISOString();
    setTimeout(tick, 60000 - (now.getTime() % 60000) + 50);
  };
  tick();
  return markField(h('p', { class: 'glance-time' }, h('span', { class: 'label' }, l.localTime), ' ', time), 'timezone', { label: l.timezone, edit: false });
}

// Airports and stations, as fourseasons.com lists them: name (its directions link), travel time, distance.
function hubs(d, l) {
  const list = (d.transportHubs || []).filter((x) => x?.name);
  if (!list.length) return null;
  return markField(h('ul', { class: 'glance-hubs' }, list.map((x) => {
    const href = safeHref(x.directionsUrl);
    const meta = [x.travelTime, x.distance].filter(Boolean).join(' · ');
    return h('li', {},
      href ? h('a', { href, target: '_blank', rel: 'noopener' }, x.name) : x.name,
      meta ? h('span', { class: 'glance-hub-meta' }, meta) : null);
  })), 'transportHubs', { label: l.transportHubs, edit: false });
}

function gettingHere(d, l) {
  if (!d.address && !d.phone && !d.transportHubs?.length) return null;
  const tel = d.phone && telHref(d.phone);
  return h('div', { class: 'glance-col' },
    h('h3', { class: 'label' }, l.gettingHere),
    d.address ? markField(h('address', { class: 'glance-address' }, d.address), 'address', { label: l.address }) : null,
    tel ? h('p', { class: 'glance-phone' }, markField(h('a', { href: tel }, d.phone), 'phone', { label: l.phone, edit: false })) : null,
    localTime(d.timezone, l),
    hubs(d, l),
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
