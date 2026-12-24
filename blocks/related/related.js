/*
 * Related (Design C): "You may also like" photo cards for the page record.
 *   experience  up to three more at the same property, then the same category at other properties
 *   restaurant  the property's other restaurants
 *   offer       the property's other offers
 *   room        the property's other rooms and suites
 * Authored rows (optional): title | heading text; limit | number of rows (default 6).
 */
import {
  pageRecordPath, getRecord, watch, labels, recordIndex,
} from '../../scripts/records.js';
import { h, readRows, text } from '../../scripts/ui.js';
import cardList from '../../scripts/cards.js';

async function relatedPaths(path, rec) {
  const d = rec.data;
  const schema = rec.metadata?.schemaName;
  if (schema === 'experience') {
    const index = await recordIndex();
    const others = index.filter((r) => r.schema === 'experience' && r.path !== path);
    // Closest first: the same resort, then the same passion across the portfolio.
    const atProperty = others.filter((r) => r.property === d.property);
    const here = [...atProperty.filter((r) => r.category === d.category), ...atProperty.filter((r) => r.category !== d.category)].slice(0, 3);
    const elsewhere = others.filter((r) => r.property !== d.property && r.category === d.category);
    return [...here, ...elsewhere].map((r) => r.path);
  }
  const field = { restaurant: 'restaurants', offer: 'offers', room: 'rooms' }[schema];
  if (!field || !d.property) return [];
  const property = await getRecord(d.property);
  return (property?.data?.[field] || []).filter((p) => p !== path);
}

export default async function decorate(block) {
  const cfg = readRows(block);
  const title = text(cfg.title);
  const limit = Number(text(cfg.limit)) || 6;
  block.replaceChildren();
  const path = pageRecordPath();
  if (!path) return;
  let paths = [];
  await watch(() => [path, ...paths], async () => {
    const rec = await getRecord(path);
    if (!rec?.data) return;
    const l = await labels();
    paths = (await relatedPaths(path, rec)).slice(0, limit);
    if (!paths.length) { block.replaceChildren(); return; }
    block.replaceChildren(h('h2', { class: 'title-lg' }, title || l.related), await cardList(paths, l));
  });
}
