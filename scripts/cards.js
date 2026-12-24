/*
 * Photo cards (Design C): one card per record with its image, title, a meta line and, for an
 * experience, its price. The whole card is the link (the title's ::after covers it). Each card is
 * marked as its record, so SC Studio and Live Preview select and update it.
 */
import { h, recordPicture, safeHref } from './ui.js';
import {
  getRecords, pageOf, markRecord, markField, duration, schedule, money, recordIndex,
} from './records.js';

const TITLE = {
  property: 'name', restaurant: 'name', offer: 'headline', room: 'name',
};
const CARD_IMG = [{ media: '(min-width: 600px)', width: '750' }, { width: '750' }];

async function metaOf(schema, d, l) {
  switch (schema) {
    case 'experience': {
      const city = (await recordIndex()).find((r) => r.path === d.property)?.city;
      return [city, duration(d.durationMinutes, l), schedule(d.schedule)].filter(Boolean).join(' · ');
    }
    case 'restaurant': {
      const hours = d.hours?.[0] && [d.hours[0].label, d.hours[0].value].filter(Boolean).join(' ');
      return [d.cuisine, hours].filter(Boolean).join(' · ');
    }
    case 'offer': return d.validity || '';
    case 'property': return [d.city, d.country].filter(Boolean).join(' · ');
    case 'room': return [d.sizeSquareMetres ? `${d.sizeSquareMetres} ${l.unitSquareMetres}` : '', d.views].filter(Boolean).join(' · ');
    default: return '';
  }
}

async function card(path, rec, l, i) {
  const d = rec.data;
  const schema = rec.metadata?.schemaName;
  const field = TITLE[schema] || 'title';
  const href = safeHref(await pageOf(path, rec));
  const title = markField(h('span', {}, d[field] || ''), field);
  const picture = recordPicture(d.image, { breakpoints: CARD_IMG });
  if (picture) markField(picture.querySelector('img'), 'image', { type: 'media' });
  const meta = await metaOf(schema, d, l);
  const price = schema === 'experience' ? money(d.price, l) : '';
  return markRecord(h('li', { class: 'card', 'data-anim': true, style: { '--i': String(i % 3) } },
    h('figure', { class: 'card-media' }, picture),
    h('div', { class: 'card-body' },
      h('h3', { class: 'card-title' }, href ? h('a', { href }, title) : title),
      meta ? h('p', { class: 'card-meta' }, meta) : null,
      price ? markField(h('p', { class: 'card-price' }, price), 'price', { edit: false }) : null)), path);
}

/** A <ul class="cards"> for record paths; records that fail to load are left out. */
export default async function cardList(paths, l) {
  const recs = await getRecords(paths);
  const items = await Promise.all(paths.map((path, i) => (recs[i]?.data ? card(path, recs[i], l, i) : null)));
  return h('ul', { class: 'cards' }, items.filter(Boolean));
}
