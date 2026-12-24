/*
 * Header (Design C): night bar, Bone logo, the site's links, one Sunrise action. Content from the
 * /nav document (or the page's "nav" metadata), in three sections:
 *   1. a link to the home page; its text is the logo's alt text
 *   2. a list of links; an item with a nested list (e.g. "Destinations" over the hotels) opens as
 *      a menu
 *   3. a link for the action (e.g. Check rates)
 * Under 900px the links sit behind a menu button, so the bar stays one row.
 */
import { getMetadata } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';
import { h, safeHref } from '../../scripts/ui.js';
import { labels } from '../../scripts/records.js';

const linkOf = (a) => {
  const href = safeHref(a?.getAttribute('href'));
  const label = a?.textContent.trim();
  return href && label ? h('a', { href }, label) : null;
};

function setOpen(button, panel, open) {
  button.setAttribute('aria-expanded', String(open));
  panel.hidden = !open;
}

// "Destinations" + its nested list -> a disclosure button and the list it opens.
function submenu(li, i) {
  const sub = li.querySelector(':scope > ul');
  const own = li.cloneNode(true);
  own.querySelector(':scope > ul')?.remove();
  const label = own.textContent.trim();
  if (!sub) {
    const link = linkOf(own.querySelector('a'));
    return link ? h('li', {}, link) : null;
  }
  const id = `nav-menu-${i}`;
  const panel = h('ul', { class: 'nav-menu', id, hidden: true },
    [...sub.querySelectorAll('a')].map(linkOf).filter(Boolean).map((a) => h('li', {}, a)));
  const button = h('button', {
    type: 'button', class: 'nav-disclosure', 'aria-expanded': 'false', 'aria-controls': id,
  }, label);
  button.addEventListener('click', () => setOpen(button, panel, button.getAttribute('aria-expanded') !== 'true'));
  return h('li', { class: 'has-menu' }, button, panel);
}

// Escape or a click outside closes whatever is open; Escape returns focus to its button.
function closeOnLeave(block) {
  const close = (focus) => {
    block.querySelectorAll('[aria-expanded="true"]').forEach((b) => {
      setOpen(b, block.querySelector(`#${b.getAttribute('aria-controls')}`), false);
      if (focus) b.focus();
    });
  };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(block.contains(document.activeElement)); });
  document.addEventListener('click', (e) => { if (!block.contains(e.target)) close(false); });
  return close;
}

export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const [fragment, l] = await Promise.all([loadFragment(navPath), labels()]);
  const sections = [...(fragment?.querySelectorAll(':scope > .section') || [])];
  const [brandSec, linksSec, actionSec] = sections;

  const home = brandSec?.querySelector('a');
  const brand = h('a', { class: 'brand', href: safeHref(home?.getAttribute('href')) || '/' },
    h('img', { src: `${window.hlx.codeBasePath}/icons/logo-bone.svg`, width: 220, height: 102, alt: home?.textContent.trim() || '' }));
  const items = [...(linksSec?.querySelector('ul')?.children || [])].map(submenu).filter(Boolean);
  const nav = h('nav', { class: 'nav', id: 'nav-links', 'aria-label': l.menu || '' }, h('ul', { class: 'nav-list' }, items));
  const action = linkOf(actionSec?.querySelector('a'));
  action?.classList.add('btn', 'btn-primary');
  const toggle = h('button', {
    type: 'button', class: 'nav-toggle', 'aria-expanded': 'false', 'aria-controls': 'nav-links', 'aria-label': l.menu || '',
  }, h('span', { class: 'nav-toggle-icon' }));
  toggle.addEventListener('click', () => setOpen(toggle, nav, toggle.getAttribute('aria-expanded') !== 'true'));

  block.replaceChildren(h('div', { class: 'header-row' },
    brand,
    nav,
    action ? h('div', { class: 'header-actions' }, action) : null,
    items.length ? toggle : null));

  // Wide: the links are always shown. Narrow: behind the menu button, closed.
  const close = closeOnLeave(block);
  const wide = window.matchMedia('(width >= 900px)');
  const fit = () => {
    close(false);
    nav.hidden = !wide.matches;
  };
  fit();
  wide.addEventListener('change', fit);
}
