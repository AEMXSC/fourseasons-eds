/*
 * Header (Design C): night bar, Bone logo, a few links, one Sunrise action. Content from the /nav
 * document (or the page's "nav" metadata), in three sections:
 *   1. a link to the home page; its text is the logo's alt text
 *   2. a list of links
 *   3. a link for the action (e.g. Check rates)
 */
import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { h, safeHref } from '../../scripts/ui.js';

export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const fragment = await loadFragment(navPath);
  const sections = [...(fragment?.querySelectorAll(':scope > .section') || [])];
  const [brandSec, linksSec, actionSec] = sections;

  const home = brandSec?.querySelector('a');
  const brand = h('a', { class: 'brand', href: safeHref(home?.getAttribute('href')) || '/' },
    h('img', { src: `${window.hlx.codeBasePath}/icons/logo-bone.svg`, width: 220, height: 102, alt: home?.textContent.trim() || '' }));
  const links = [...(linksSec?.querySelectorAll('a') || [])]
    .map((a) => ({ href: safeHref(a.getAttribute('href')), label: a.textContent.trim() }))
    .filter((a) => a.href && a.label);
  const action = actionSec?.querySelector('a');
  const actionHref = safeHref(action?.getAttribute('href'));

  block.replaceChildren(h('div', { class: 'header-row' },
    brand,
    h('nav', { class: 'nav', 'aria-label': linksSec?.querySelector('h2, p')?.textContent.trim() || 'Main' },
      links.map((a) => h('a', { href: a.href }, a.label))),
    actionHref ? h('div', { class: 'header-actions' }, h('a', { class: 'btn btn-primary', href: actionHref }, action.textContent.trim())) : null));
}
