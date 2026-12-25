/*
 * DOM helpers for Design C blocks. Elements are built with createElement (no HTML strings), so
 * record text can never become markup and the Trusted Types CSP needs no exception.
 */
import { createOptimizedPicture } from './aem.js';
import { imageUrl } from './records.js';

/** h('a', { class: 'btn', href }, 'Text', child) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === false) return;
    if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.entries(v).forEach(([p, x]) => el.style.setProperty(p, x));
    else el.setAttribute(k, v === true ? '' : String(v));
  });
  children.flat(Infinity).forEach((c) => {
    if (c === undefined || c === null || c === false || c === '') return;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  });
  return el;
}

/** An http(s) or site link, else null: record values are never used as other URL schemes. */
export function safeHref(url) {
  if (typeof url !== 'string' || !url) return null;
  if (url.startsWith('/')) return url;
  return /^https?:\/\//.test(url) ? url : null;
}

// Phones get a 750/1200 rendition, wider screens 2000: matches the prototypes' measured sizes.
const FULL_BLEED = [{ media: '(min-width: 900px)', width: '2000' }, { media: '(min-width: 600px)', width: '1200' }, { width: '750' }];

/** A picture for a record image, or null when it has no usable source. */
export function recordPicture(image, { eager = false, breakpoints = FULL_BLEED } = {}) {
  const src = imageUrl(image);
  if (!src) return null;
  const alt = typeof image === 'object' ? image.alt || '' : '';
  if (src.startsWith('/')) {
    const pic = createOptimizedPicture(src, alt, eager, breakpoints);
    pic.querySelector('img')?.setAttribute('data-src', src);
    return pic;
  }
  return h('picture', {}, h('img', { src, alt, loading: eager ? 'eager' : 'lazy', 'data-src': src }));
}

/** Reads a block's rows as { key: cell } (first cell lowercased as key, second as the value cell). */
export function readRows(block) {
  return Object.fromEntries([...block.children].map((row) => {
    const [k, v] = row.children;
    return [k?.textContent.trim().toLowerCase().replace(/\s+/g, '-'), v];
  }).filter(([k]) => k));
}

// Short facts on one line, as a person would write them: comma-separated, no glyph separators.
export const facts = (parts) => parts.filter(Boolean).join(', ');

export const text = (cell) => cell?.textContent.trim() || '';
