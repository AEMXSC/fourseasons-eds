/*
 * Chapter (Design C): a full-bleed image under a scrim, a keyline-framed title, intro text and
 * keyline rows of records. Authored rows (all optional):
 *   title    | Dining at its finest
 *   text     | intro paragraph
 *   source   | experiences, restaurants, offers or properties: a list field of the record
 *   record   | the record to read the list from (default: the page record)
 *   category | only experiences of this category (wellness, dining, adventure…)
 *   items    | record links, instead of source
 * With source "properties", each property gets its own chapter, linked to its page.
 */
import {
  pageRecordPath, getRecord, getRecords, watch, markRecord, markField, labels, normalizePath, pageOf,
} from '../../scripts/records.js';
import { h, recordPicture, readRows, text, safeHref } from '../../scripts/ui.js';
import rowsList from '../../scripts/rows.js';

const CHAPTER_IMG = [{ media: '(min-width: 900px)', width: '2000' }, { width: '750' }];

function frame({ id, image, title, titleHref, sub, intro, body, path }) {
  const heading = h('h2', { class: 'chapter-title', id: `${id}-h` }, titleHref ? h('a', { class: 'chapter-link', href: titleHref }, title) : title);
  const section = h('section', { class: 'chapter-item', id, 'aria-labelledby': `${id}-h`, 'data-anim': true },
    h('figure', { class: 'film-media' }, image ? recordPicture(image, { breakpoints: CHAPTER_IMG }) : null),
    h('div', { class: 'chapter-body' },
      h('div', { class: 'keyline' }, heading, sub ? h('p', { class: 'label' }, sub) : null),
      intro ? h('p', { class: 'chapter-text' }, intro) : null, body));
  if (path) {
    markRecord(section, path);
    const img = section.querySelector('img');
    if (img) markField(img, 'image', { type: 'media' });
  }
  return section;
}

export default async function decorate(block) {
  const cfg = readRows(block);
  const source = text(cfg.source).toLowerCase();
  const category = text(cfg.category).toLowerCase();
  const recordPath = normalizePath(cfg.record?.querySelector('a')?.getAttribute('href') || text(cfg.record)) || pageRecordPath();
  const authored = [...(cfg.items?.querySelectorAll('a') || [])].map((a) => normalizePath(new URL(a.href).pathname)).filter(Boolean);
  const title = text(cfg.title);
  const intro = text(cfg.text);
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
    if (!paths.length) { block.replaceChildren(); return; }

    if (source === 'properties') {
      const chapters = await Promise.all(paths.map(async (p, i) => {
        const d = recs[i]?.data;
        if (!d) return null;
        const sec = frame({
          id: p.split('/').pop(), image: d.image, title: d.name, titleHref: safeHref(await pageOf(p, recs[i])),
          sub: [d.city, d.country].filter(Boolean).join(' · '), intro: d.summary, path: p,
        });
        markField(sec.querySelector('.chapter-title a, .chapter-title'), 'name');
        markField(sec.querySelector('.chapter-text'), 'summary', { type: 'richtext' });
        return sec;
      }));
      block.replaceChildren(...chapters.filter(Boolean));
      return;
    }
    const id = (title || source || 'chapter').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    block.replaceChildren(frame({
      id, image: recs.find((r) => r?.data?.image)?.data.image, title: title || l[source] || source, intro, body: await rowsList(paths, l),
    }));
  });
}
