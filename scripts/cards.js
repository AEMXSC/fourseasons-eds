/*
 * Photo cards (Design C): one card per record with its image, title, a meta line and, for an
 * experience, its price. The whole card is the link (the title's ::after covers it). Rooms and
 * restaurants add direct actions (check rates, menus) that sit above that link. Each card
 * is marked as its record, so SC Studio and Live Preview select and update it.
 */
import {
  h, recordPicture, safeHref, facts,
} from './ui.js';
import {
  getRecords, pageOf, markRecord, markField, duration, schedule, money, recordIndex,
} from './records.js';

const TITLE = {
  property: 'name', restaurant: 'name', offer: 'headline', room: 'name',
};
const CARD_IMG = [{ media: '(min-width: 600px)', width: '750' }, { width: '750' }];
// a lead card spans two columns on wide screens: a larger rendition there
const LEAD_IMG = [{ media: '(min-width: 900px)', width: '1500' }, ...CARD_IMG];

// A card's facts, each its own item: spaced apart, no separator glyph.
async function metaOf(schema, d, l) {
  switch (schema) {
    case 'experience': {
      const city = (await recordIndex()).find((r) => r.path === d.property)?.city;
      return [city, duration(d.durationMinutes, l), schedule(d.schedule)];
    }
    case 'restaurant': {
      const hours = d.hours?.[0] && [d.hours[0].label, d.hours[0].value].filter(Boolean).join(' ');
      return [d.cuisine, hours];
    }
    case 'offer': return [d.validity];
    case 'property': return [facts([d.city, d.country])];
    case 'room': return [d.sizeSquareMetres ? `${d.sizeSquareMetres} ${l.unitSquareMetres}` : '', d.views];
    default: return [];
  }
}

// Direct actions from the record's own links: a room's rates, a restaurant's menus.
function actionsOf(schema, d, l) {
  const links = {
    room: [[d.bookingUrl, l.checkRates, 'bookingUrl']],
    // a restaurant's bookingUrl is its fourseasons.com page, not a table booking: menus only
    restaurant: [[d.menuUrl, l.menus, 'menuUrl']],
  }[schema] || [];
  const items = links
    .map(([url, label, field]) => [safeHref(url), label, field])
    .filter(([href, label]) => href && label)
    .map(([href, label, field]) => markField(h('a', {
      class: 'text-action', href, target: '_blank', rel: 'noopener', 'aria-label': `${label}: ${d.name || ''}`,
    }, label), field, { edit: false }));
  return items.length ? h('div', { class: 'card-actions' }, items) : null;
}

async function card(path, rec, l, i, lead) {
  const d = rec.data;
  const schema = rec.metadata?.schemaName;
  const field = TITLE[schema] || 'title';
  const href = safeHref(await pageOf(path, rec));
  const title = markField(h('span', {}, d[field] || ''), field);
  const picture = recordPicture(d.image, { breakpoints: lead ? LEAD_IMG : CARD_IMG });
  if (picture) markField(picture.querySelector('img'), 'image', { type: 'media' });
  const meta = (await metaOf(schema, d, l)).filter(Boolean);
  const price = schema === 'experience' ? money(d.price, l) : '';
  const kind = schema === 'room' ? d.kind : null;
  return markRecord(h('li', {
    class: 'card', 'data-anim': true, 'data-kind': kind, style: { '--i': String(i % 3) },
  },
    h('figure', { class: 'card-media' }, picture),
    h('div', { class: 'card-body' },
      h('h3', { class: 'card-title' }, href ? h('a', { href }, title) : title),
      meta.length ? h('p', { class: 'card-meta' }, ...meta.map((m) => h('span', {}, m))) : null,
      price ? markField(h('p', { class: 'card-price' }, price), 'price', { edit: false }) : null,
      actionsOf(schema, d, l))), path);
}

/**
 * A <ul class="cards"> for record paths; records that fail to load are left out.
 * lead: the first card is shown large (experiences on a hotel page), so it gets a larger image.
 */
export default async function cardList(paths, l, { lead = false } = {}) {
  const recs = await getRecords(paths);
  const items = await Promise.all(paths.map((path, i) => (recs[i]?.data ? card(path, recs[i], l, i, lead && i === 0) : null)));
  return h('ul', { class: 'cards' }, items.filter(Boolean));
}
