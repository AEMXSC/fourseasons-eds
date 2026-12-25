/*
 * Page nav (Design C): the hotel's own sections, sticky under the header, so a guest can reach
 * rooms, experiences, dining or offers from anywhere on a long hotel page. The links come from the
 * page record: a section is listed only when the record has entries for it, and each points at its
 * chapter's id (the FAQ block's is faq). Labels are the placeholders the chapters use. The section
 * in view is marked.
 */
import {
  pageRecordPath, getRecord, watch, labels,
} from '../../scripts/records.js';
import { h } from '../../scripts/ui.js';

const SECTIONS = ['rooms', 'experiences', 'restaurants', 'offers'];

// Marks the last section whose top has passed the reading line (40% down the viewport, never above
// the bar), and keeps its link in view. At the foot of the page the last section in view is marked:
// a short last section (the FAQ) never scrolls up to the line.
function track(nav, list) {
  let ticking = false;
  let current = null;
  const update = () => {
    ticking = false;
    const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
    const line = atEnd ? window.innerHeight
      : Math.max(nav.getBoundingClientRect().bottom + 32, window.innerHeight * 0.4);
    const links = [...list.querySelectorAll('a')];
    const next = links.filter((a) => {
      const target = document.getElementById(a.hash.slice(1));
      return target && target.getBoundingClientRect().top <= line;
    }).pop() || null;
    if (next === current) return;
    current = next;
    links.forEach((a) => (a === current ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')));
    if (current) list.scrollTo({ left: current.offsetLeft - list.offsetLeft - 20 });
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
  update();
}

export default async function decorate(block) {
  const path = pageRecordPath();
  const list = h('ul', { class: 'page-nav-list' });
  const nav = h('nav', { class: 'page-nav-bar' }, list);
  block.replaceChildren(nav);
  if (!path) return;
  await watch(() => [path], async () => {
    const d = (await getRecord(path))?.data;
    if (!d) return;
    const l = await labels();
    nav.setAttribute('aria-label', l.inThisHotel || d.name || '');
    const overview = document.querySelector('main .glance') ? [['overview', l.overview]] : [];
    const faq = document.querySelector('main .faq') && d.weddingFaq?.length ? [['faq', l.weddingFaq]] : [];
    const items = [...overview, ...SECTIONS.filter((s) => d[s]?.length).map((s) => [s, l[s]]), ...faq];
    list.replaceChildren(...items.filter(([, label]) => label)
      .map(([id, label]) => h('li', {}, h('a', { href: `#${id}` }, label))));
  });
  track(nav, list);
}
