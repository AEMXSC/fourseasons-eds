/*
 * Related (Design C): "You may also like" keyline rows for the page record.
 *   experience  other experiences of the same category, across properties (from the record index)
 *   restaurant  the property's other restaurants
 *   offer       the property's other offers
 * Authored rows (optional): title | heading text; limit | number of rows (default 6).
 */
import {
  pageRecordPath, getRecord, watch, labels, recordIndex,
} from '../../scripts/records.js';
import { h, readRows, text } from '../../scripts/ui.js';
import rowsList from '../../scripts/rows.js';

async function relatedPaths(path, rec) {
  const d = rec.data;
  const schema = rec.metadata?.schemaName;
  if (schema === 'experience') {
    const index = await recordIndex();
    const same = index.filter((r) => r.schema === 'experience' && r.path !== path && r.category === d.category);
    // Other properties first: the related list crosses the portfolio.
    return [...same.filter((r) => r.property !== d.property), ...same.filter((r) => r.property === d.property)].map((r) => r.path);
  }
  const field = { restaurant: 'restaurants', offer: 'offers' }[schema];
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
    block.replaceChildren(h('h2', { class: 'title-lg' }, title || l.related), await rowsList(paths, l));
  });
}
