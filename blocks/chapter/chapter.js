/*
 * Chapter (Design C). Authored rows (all optional):
 *   title    | Dining at its finest
 *   text     | intro paragraph
 *   source   | experiences, restaurants, offers or properties: a list field of the record
 *   record   | the record to read the list from (default: the page record)
 *   category | only experiences of this category (wellness, dining, adventure…)
 *   items    | record links, instead of source
 *   limit    | show at most this many (e.g. 6 rooms on a property page)
 *   link     | a link after the cards (e.g. "View all rooms" to the accommodations page)
 * A list renders as a heading, the intro and photo cards. With source "properties", each property
 * is a split chapter (photo beside its name, place and summary), alternating sides, linked to its
 * page. The last chapter on a page is "dawn": the night page ends on a Bone ground.
 */
import {
  pageRecordPath, getRecord, getRecords, watch, markRecord, markField, labels, normalizePath, pageOf,
} from '../../scripts/records.js';
import {
  h, recordPicture, readRows, text, safeHref,
} from '../../scripts/ui.js';
import cardList from '../../scripts/cards.js';

const SPLIT_IMG = [{ media: '(min-width: 900px)', width: '1200' }, { width: '750' }];

async function split(p, rec) {
  const d = rec.data;
  const id = p.split('/').pop();
  const href = safeHref(await pageOf(p, rec));
  const name = markField(h('span', {}, d.name || ''), 'name');
  const picture = recordPicture(d.image, { breakpoints: SPLIT_IMG });
  if (picture) markField(picture.querySelector('img'), 'image', { type: 'media' });
  const place = [d.city, d.country].filter(Boolean).join(' · ');
  return markRecord(h('section', { class: 'chapter-split', id, 'aria-labelledby': `${id}-h`, 'data-anim': true },
    h('figure', { class: 'split-media' }, picture),
    h('div', { class: 'split-body' },
      place ? h('p', { class: 'label' }, place) : null,
      h('h2', { class: 'chapter-title', id: `${id}-h` }, href ? h('a', { class: 'chapter-link', href }, name) : name),
      d.summary ? markField(h('p', { class: 'chapter-text' }, d.summary), 'summary', { type: 'richtext' }) : null)), p);
}

export default async function decorate(block) {
  const cfg = readRows(block);
  const source = text(cfg.source).toLowerCase();
  const category = text(cfg.category).toLowerCase();
  const recordPath = normalizePath(cfg.record?.querySelector('a')?.getAttribute('href') || text(cfg.record)) || pageRecordPath();
  const authored = [...(cfg.items?.querySelectorAll('a') || [])].map((a) => normalizePath(new URL(a.href).pathname)).filter(Boolean);
  const title = text(cfg.title);
  const limit = Number.parseInt(text(cfg.limit), 10) || 0;
  const intro = text(cfg.text);
  const more = cfg.link?.querySelector('a');
  const moreHref = safeHref(more?.getAttribute('href'));
  const chapters = [...document.querySelectorAll('main .chapter')];
  if (chapters.length > 1 && chapters.at(-1) === block) block.classList.add('dawn');
  block.replaceChildren();

  let paths = authored;
  await watch(() => [recordPath, ...paths], async () => {
    const l = await labels();
    if (!authored.length && source && recordPath) {
      const rec = await getRecord(recordPath);
      paths = (rec?.data?.[source] || []).map(normalizePath).filter(Boolean);
    }
    let recs = await getRecords(paths);
    if (category) {
      const keep = recs.map((r) => r?.data?.category === category);
      paths = paths.filter((p, i) => keep[i]);
      recs = recs.filter((r, i) => keep[i]);
    }
    if (limit) {
      paths = paths.slice(0, limit);
      recs = recs.slice(0, limit);
    }
    if (!paths.length) { block.replaceChildren(); return; }

    if (source === 'properties') {
      const items = await Promise.all(paths.map((p, i) => (recs[i]?.data ? split(p, recs[i]) : null)));
      block.replaceChildren(...items.filter(Boolean));
      return;
    }
    const id = (title || source || 'chapter').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    block.replaceChildren(h('section', { class: 'chapter-list', id, 'aria-labelledby': `${id}-h` },
      h('div', { class: 'chapter-head', 'data-anim': true },
        h('h2', { class: 'chapter-title', id: `${id}-h` }, title || l[source] || source),
        intro ? h('p', { class: 'chapter-text' }, intro) : null),
      await cardList(paths, l),
      moreHref ? h('p', { class: 'chapter-more' }, h('a', { class: 'text-action', href: moreHref }, more.textContent.trim())) : null));
  });
}
