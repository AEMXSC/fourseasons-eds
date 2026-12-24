/*
 * Keyline rows (Design C): one row per record, the whole row is the link (the title's ::after
 * covers it). Each row is marked as its record, so SC Studio and Live Preview select and update it.
 */
import { h, safeHref } from './ui.js';
import {
  getRecords, pageOf, markRecord, markField, duration, schedule, recordIndex,
} from './records.js';

const titleField = (schema) => ({ property: 'name', restaurant: 'name', offer: 'headline' }[schema] || 'title');

async function metaOf(rec, l) {
  const d = rec.data || {};
  switch (rec.metadata?.schemaName) {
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
    default: return '';
  }
}

/** A <ul class="rows"> for record paths; records that fail to load are left out. */
export default async function rowsList(paths, l) {
  const recs = await getRecords(paths);
  const items = await Promise.all(paths.map(async (path, i) => {
    const rec = recs[i];
    if (!rec?.data) return null;
    const field = titleField(rec.metadata?.schemaName);
    const href = safeHref(await pageOf(path, rec));
    const title = markField(h('span', {}, rec.data[field] || ''), field);
    const meta = await metaOf(rec, l);
    return markRecord(h('li', { class: 'row', 'data-anim': true, style: { '--i': String(i) } },
      h('h3', { class: 'row-title' }, href ? h('a', { href }, title) : title),
      meta ? h('p', { class: 'row-meta' }, meta) : null), path);
  }));
  return h('ul', { class: 'rows' }, items.filter(Boolean));
}
