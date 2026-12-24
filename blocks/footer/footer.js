/*
 * Footer (Design C): link columns, legal links and the copyright line, from the /footer document
 * (or the page's "footer" metadata). In the document: one section per column (a heading and a
 * list), then a section with the legal list and the copyright paragraph.
 */
import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { h, safeHref } from '../../scripts/ui.js';

const linksOf = (el) => [...el.querySelectorAll('a')]
  .map((a) => ({ href: safeHref(a.getAttribute('href')), label: a.textContent.trim() }))
  .filter((a) => a.href && a.label);

export default async function decorate(block) {
  const footerMeta = getMetadata('footer');
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : '/footer';
  const fragment = await loadFragment(footerPath);
  const sections = [...(fragment?.querySelectorAll(':scope > .section') || [])];
  const base = sections.at(-1);
  const columns = sections.slice(0, -1);

  const cols = columns.map((sec, i) => {
    const title = sec.querySelector('h2, h3')?.textContent.trim() || '';
    const id = `footer-col-${i}`;
    return h('nav', { class: 'footer-col', 'aria-labelledby': id },
      h('h2', { id }, title),
      h('ul', {}, linksOf(sec).map((a) => h('li', {}, h('a', { href: a.href }, a.label)))));
  });
  const legal = base ? linksOf(base) : [];
  const copy = base ? [...base.querySelectorAll('p')].find((p) => !p.querySelector('a'))?.textContent.trim() : '';

  block.replaceChildren(h('div', { class: 'footer-inner' },
    h('div', { class: 'footer-top' },
      h('div', { class: 'footer-brand' }, h('img', {
        src: `${window.hlx.codeBasePath}/icons/logo-bone.svg`, width: 220, height: 102, alt: '', loading: 'lazy',
      })),
      cols),
    h('div', { class: 'footer-base' },
      h('ul', { class: 'legal' }, legal.map((a) => h('li', {}, h('a', { href: a.href }, a.label)))),
      copy ? h('p', { class: 'copy' }, copy) : null)));
}
