/*
 * Facts (Design C detail plate): the record's summary beside a keyline fact list and its actions.
 * Reads the page record; the facts depend on its model (experience, restaurant, offer, room).
 * The block needs no authored content.
 */
import {
  pageRecordPath, getRecord, watch, markRecord, markField, labels, duration, schedule, money, pageOf,
  ratesUrl,
} from '../../scripts/records.js';
import { h, safeHref } from '../../scripts/ui.js';

// A long value (a room's bathroom, its views) is set as text, not in the display size.
const LONG = 40;
const fact = (term, value, field, opts) => (value
  ? h('div', { class: 'fact' }, h('dt', {}, term), markField(h('dd', { class: typeof value === 'string' && value.length > LONG ? 'long' : null }, value), field, opts))
  : null);

const list = (items, field, label) => (items?.length
  ? markField(h('ul', { class: 'fact-list' }, items.map((x) => h('li', {}, x))), field, { label, edit: false })
  : null);

// The hotel, linked to its page on this site when it has one.
const where = (name, href) => (href ? h('a', { href }, name) : name);

function experienceFacts(d, property, l, propertyHref) {
  return [
    fact(l.duration, duration(d.durationMinutes, l), 'durationMinutes', { edit: false, label: l.duration }),
    fact(l.when, schedule(d.schedule), 'schedule', { label: l.when, edit: schedule(d.schedule) === d.schedule }),
    fact(l.price, money(d.price, l), 'price', { edit: false, label: l.price }),
    fact(l.where, property?.name && where(property.name, propertyHref), null),
  ];
}

function restaurantFacts(d, l) {
  return [
    fact(l.cuisine, d.cuisine, 'cuisine', { label: l.cuisine }),
    ...(d.hours || []).map((row, i) => fact(row.label || l.hours, row.value, `hours/${i}/value`, { label: row.label })),
    fact(l.dressCode, d.dressCode, 'dressCode', { label: l.dressCode }),
  ];
}

function offerFacts(d, l) {
  return [
    fact(l.valid, d.validity, 'validity', { label: l.valid }),
    fact(l.minimumStay, d.minimumStay ? `${d.minimumStay} ${l.unitNights}` : '', 'minimumStay', { edit: false, label: l.minimumStay }),
  ];
}

function roomFacts(d, property, l, propertyHref) {
  return [
    fact(l.size, d.size, 'size', { label: l.size }),
    fact(l.views, d.views, 'views', { label: l.views }),
    fact(l.bathroom, d.bathroom, 'bathroom', { label: l.bathroom }),
    fact(l.where, property?.name && where(property.name, propertyHref), null),
  ];
}

// A labelled list (h2 + ul) when the record has items for it; h2, as the page's h1 is the film's.
const titled = (d, field, l) => (d[field]?.length
  ? [h('h2', { class: 'label' }, l[field]), list(d[field], field, l[field])]
  : []);

function extras(schema, d, l) {
  if (schema === 'experience') {
    return [
      ...titled(d, 'whatToBring', l), ...titled(d, 'included', l),
      d.cancellationPolicy ? markField(h('p', { class: 'caption' }, d.cancellationPolicy), 'cancellationPolicy', { type: 'richtext', label: l.cancellationPolicy }) : null,
    ];
  }
  if (schema === 'restaurant') {
    return [
      ...titled(d, 'awards', l),
      d.faq?.length ? h('h2', { class: 'label' }, l.faq) : null,
      d.faq?.length ? h('dl', { class: 'faq' }, d.faq.map((q, i) => [
        markField(h('dt', {}, q.question), `faq/${i}/question`), markField(h('dd', {}, q.answer), `faq/${i}/answer`)])) : null,
    ];
  }
  const fields = { room: ['beds', 'occupancy', 'features'], offer: ['included'] }[schema] || [];
  return fields.flatMap((f) => titled(d, f, l));
}

function actions(schema, d, l, property) {
  // Four Seasons Chat is per property (/<property>/chat/); the placeholders give a global fallback.
  const chat = property?.slug ? `https://www.fourseasons.com/${property.slug}/chat/` : safeHref(l.chatUrl);
  const book = !['offer', 'room'].includes(schema) && safeHref(d.bookingUrl) && d.bookingUrl !== window.location.href ? safeHref(d.bookingUrl) : null;
  const links = [];
  // Booking leads; Chat with the team is the second way in.
  if (schema === 'offer' && safeHref(d.cta?.url)) links.push(h('a', { class: 'btn btn-primary', href: safeHref(d.cta.url) }, d.cta.label || l.checkRates));
  if (book) links.push(h('a', { class: 'btn btn-primary', href: book }, l.book));
  // A room books on its own rate page when it has one, else on its hotel's.
  const rates = schema === 'room' && safeHref(d.bookingUrl || ratesUrl(property));
  if (rates) links.push(h('a', { class: 'btn btn-primary', href: rates }, l.checkRates));
  if (chat) links.push(h('a', { class: links.length ? 'text-action' : 'btn btn-primary', href: chat }, l.chat));
  if (schema === 'restaurant' && safeHref(d.menuUrl)) links.push(h('a', { class: 'text-action', href: safeHref(d.menuUrl) }, l.menus));
  return h('div', { class: 'actions' }, links);
}

export default async function decorate(block) {
  const path = pageRecordPath();
  if (!path) { block.replaceChildren(); return; }
  markRecord(block, path);
  const first = await getRecord(path);
  await watch(() => [path, first?.data?.property].filter(Boolean), async () => {
    const rec = await getRecord(path);
    if (!rec?.data) return;
    const l = await labels();
    const schema = rec.metadata?.schemaName;
    const d = rec.data;
    const property = d.property ? (await getRecord(d.property))?.data : null;
    const propertyHref = d.property ? safeHref(await pageOf(d.property)) : null;
    const summaryField = schema === 'offer' ? 'body' : 'summary';
    const rows = {
      experience: () => experienceFacts(d, property, l, propertyHref),
      restaurant: () => restaurantFacts(d, l),
      offer: () => offerFacts(d, l),
      room: () => roomFacts(d, property, l, propertyHref),
    }[schema]?.() || [];
    block.replaceChildren(h('div', { class: 'plate', 'data-anim': true }, h('div', { class: 'detail-grid' },
      markField(h('p', { class: 'summary' }, d[summaryField]), summaryField, { type: 'richtext', label: l[summaryField] }),
      h('div', {}, h('dl', { class: 'facts' }, rows.filter(Boolean)), extras(schema, d, l), actions(schema, d, l, property)))));
  });
}
