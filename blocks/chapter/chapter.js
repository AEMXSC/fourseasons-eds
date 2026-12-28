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
 * All of a hotel's rooms (source rooms, no limit) can be filtered by kind (rooms, suites, villas…)
 * when there is more than one kind.
 * A list renders as a heading, the intro and photo cards. With source "properties", each property
 * is a split chapter (photo beside its name, place and summary), alternating sides, linked to its
 * page. The last chapter on a page is "dawn": the night page ends on a Bone ground.
 * Without an authored title or intro, a list read from a record takes the record's own listTitle and
 * listIntro (an audience on /new: source items, no title).
 */
import {
  pageRecordPath, getRecord, getRecords, watch, markRecord, markField, labels, normalizePath, pageOf,
} from '../../scripts/records.js';
import {
  h, recordPicture, readRows, text, safeHref, facts,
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
  const place = facts([d.city, d.country]);
  return markRecord(h('section', { class: 'chapter-split', id, 'aria-labelledby': `${id}-h`, 'data-anim': true },
    h('figure', { class: 'split-media' }, picture),
    h('div', { class: 'split-body' },
      place ? h('p', { class: 'label' }, place) : null,
      h('h2', { class: 'chapter-title', id: `${id}-h` }, href ? h('a', { class: 'chapter-link', href }, name) : name),
      d.summary ? markField(h('p', { class: 'chapter-text' }, d.summary), 'summary', { type: 'richtext' }) : null)), p);
}

const KINDS = ['room', 'suite', 'villa', 'bungalow'];
const KIND_LABEL = {
  room: 'kindRoom', suite: 'kindSuite', villa: 'kindVilla', bungalow: 'kindBungalow',
};

// Filter chips over a room list: one per kind present, plus All. Cards carry data-kind.
function kindFilter(list, recs, l) {
  const kinds = KINDS.filter((k) => recs.some((r) => r?.data?.kind === k));
  if (kinds.length < 2) return null;
  const group = h('div', { class: 'chapter-filters', role: 'group', 'aria-label': l.filterRooms || '' });
  const show = (kind) => {
    group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.value === kind)));
    list.querySelectorAll('.card').forEach((c) => { c.hidden = kind !== 'all' && c.dataset.kind !== kind; });
  };
  [['all', l.filterAll], ...kinds.map((k) => [k, l[KIND_LABEL[k]] || k])].forEach(([value, label]) => {
    const b = h('button', {
      type: 'button', class: 'chapter-filter', value, 'aria-pressed': String(value === 'all'),
    }, label);
    b.addEventListener('click', () => show(value));
    group.append(b);
  });
  return group;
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
    let own = {};
    if (!authored.length && source && recordPath) {
      const rec = await getRecord(recordPath);
      paths = (rec?.data?.[source] || []).map(normalizePath).filter(Boolean);
      own = rec?.data || {};
    }
    const heading = title || own.listTitle || l[source] || source;
    const lede = intro || own.listIntro || '';
    // the record's own words are marked as its fields, so editors select and type over them
    const fromRecord = (el, field, mine) => (mine ? markField(el, field) : el);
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
    const list = await cardList(paths, l, { lead: source === 'experiences' });
    const head = h('div', { class: 'chapter-head', 'data-anim': true },
      fromRecord(h('h2', { class: 'chapter-title', id: `${id}-h` }, heading), 'listTitle', !title && own.listTitle),
      lede ? fromRecord(h('p', { class: 'chapter-text' }, lede), 'listIntro', !intro && own.listIntro) : null);
    if (own.listTitle && !title) markRecord(head, recordPath);
    block.replaceChildren(h('section', {
      class: 'chapter-list', id, 'aria-labelledby': `${id}-h`, 'data-source': source || null,
    },
    head,
    source === 'rooms' && !limit ? kindFilter(list, recs, l) : null,
    list,
    moreHref ? h('p', { class: 'chapter-more' }, h('a', { class: 'text-action', href: moreHref }, more.textContent.trim())) : null));
  });
}
