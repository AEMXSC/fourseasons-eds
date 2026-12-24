// HTML -> record fields for the server-rendered page types (property, restaurant, offer).
// Every field cites its source selector in tools/migrate/mapping.md. Missing data stays empty.
import { propertyRecordPath } from './property-path.mjs';
import * as cheerio from 'cheerio';

const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const ORIGIN = 'https://www.fourseasons.com';
const abs = (href) => (href ? new URL(href, ORIGIN).href : undefined);

/** The 1800w rendition of a source image path, keeping the editor's crop. */
export function imageRendition(src) {
  if (!src) return undefined;
  const u = src.replace(/^https?:\/\/www\.fourseasons\.com/, '');
  const m = u.match(/^\/alt\/img-opt\/~[\d]*\.[\d]*\.([^/]*)\/(?:publish|author)(\/content\/dam\/.+)$/);
  if (m) return `${ORIGIN}/alt/img-opt/~75.1800.${m[1]}/publish${m[2]}`;
  if (u.startsWith('/content/dam/')) return `${ORIGIN}${u}`;
  return undefined;
}

export function pageMeta($) {
  const ld = $('script[type="application/ld+json"]').map((i, e) => $(e).html()).get()
    .map((s) => { try { return JSON.parse(s); } catch { return null; } }).filter(Boolean);
  return {
    seoTitle: clean($('title').first().text()) || undefined,
    seoDescription: $('meta[name="description"]').attr('content')?.trim() || undefined,
    canonical: $('link[rel="canonical"]').attr('href'),
    ld,
  };
}

// srcset entries are "url width" pairs; the crop inside a url has commas, so split on spaces only.
const srcOf = (el) => el.attr('srcset')?.trim().split(/\s+/)[0] || el.attr('src') || el.attr('data-src');
const heroImage = ($) => imageRendition(srcOf($('.StandardHero source, .StandardHero img, .FullscreenHero source, .FullscreenHero img').first()));
/** The page's first content image (property homes open on a full-screen slideshow). */
const firstImage = ($) => imageRendition(srcOf($('main source[srcset*="/alt/img-opt/"], main img[src*="/alt/img-opt/"], source[srcset*="/alt/img-opt/"]').first()));

/** The section whose heading text matches, as a cheerio selection of the component after it. */
function sectionAfter($, pattern) {
  const h = $('h2, h3').filter((i, e) => pattern.test(clean($(e).text()))).first();
  if (!h.length) return $();
  let node = h.closest('[class*="Heading"]').length ? h.closest('[class*="Heading"]') : h;
  for (let i = 0; i < 6 && node.length; i += 1) {
    const next = node.nextAll().first();
    if (next.length) return next;
    node = node.parent();
  }
  return $();
}

const COUNTRY = { US: 'United States', PF: 'French Polynesia', FR: 'France', JP: 'Japan' };
const REGION = { 'United States': 'Americas', 'French Polynesia': 'Asia Pacific', France: 'Europe', Japan: 'Asia Pacific' };
const phone = (t) => t?.replace(/^\+1 1 /, '+1 ').trim();

export function mapProperty(html, row) {
  const $ = cheerio.load(html);
  const meta = pageMeta($);
  const hotel = meta.ld.find((x) => /Hotel|Resort|LodgingBusiness/.test(x['@type']));
  // Some properties give a structured PostalAddress, others one flattened string: then the
  // visible address line under the H1 ("1-2-1 Otemachi, Chiyoda-ku, 100-0004 Tokyo, Japan") is used.
  const a = typeof hotel?.address === 'object' ? hotel.address : {};
  const line = clean($('.Heading-subtitle').first().text());
  const parts = line.split(',').map((x) => x.trim()).filter(Boolean);
  const country = COUNTRY[a.addressCountry] || a.addressCountry || parts.at(-1);
  const ldImage = hotel?.image && !/\/logos\//.test(hotel.image) ? imageRendition(hotel.image) : undefined;
  const image = ldImage || firstImage($);
  // A malformed Hotel JSON-LD block (Kyoto, Marunouchi) fails to parse; its name is still in the text.
  const rawLdName = $('script[type="application/ld+json"]').toArray()
    .map((el) => $(el).text().match(/"name"\s*:\s*"(Four Seasons [^"|]+)"/)?.[1]).find(Boolean);
  const data = {
    name: clean(hotel?.name) || clean(rawLdName) || clean($('h1').first().text()),
    slug: row.property,
    region: REGION[country],
    city: a.addressLocality || parts.at(-2)?.replace(/^[\d-]+\s*/, ''),
    country,
    address: [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode].filter(Boolean).join(', ') || line || undefined,
    phone: phone(hotel?.telephone),
    summary: hotel?.description || meta.seoDescription,
    image: image ? { src: image } : undefined,
    bookingUrl: `${ORIGIN}/${row.property}/`,
  };
  return { data, meta, imageSource: data.image?.src };
}

export function mapRestaurant(html, row) {
  const $ = cheerio.load(html);
  const meta = pageMeta($);
  const hoursList = sectionAfter($, /^hours$/i);
  const hours = [];
  let dressCode;
  hoursList.find('dt, dd').each((i, e) => {
    const t = clean($(e).text());
    if (e.tagName === 'dt') hours.push({ label: t });
    else if (/^dress code:/i.test(t)) dressCode = t.replace(/^dress code:\s*/i, '');
    else if (hours.length && !hours[hours.length - 1].value) hours[hours.length - 1].value = t;
    else hours.push({ label: '', value: t });
  });
  const faq = $('.ComponentAccordion dt, .Accordion dt').map((i, e) => {
    const q = clean($(e).text());
    const a = clean($(e).next('dd').text());
    return q && a ? { question: q, answer: a } : null;
  }).get();
  const menus = sectionAfter($, /^menus?$/i).find('a[href]').first().attr('href');
  const book = $('a').filter((i, e) => /^(book now|reserve|make a reservation)/i.test(clean($(e).text()))).first().attr('href');
  const cuisine = meta.seoTitle?.match(/:\s*([A-Z][A-Za-z\s-]+?)\s+(?:Restaurant|Cuisine|Dining|Bar)\b/)?.[1];
  const data = {
    name: clean($('h1').first().text()),
    kind: row.kind,
    cuisine,
    summary: clean($('.Introduction-text').first().text()) || meta.seoDescription,
    hours: hours.filter((h) => h.label || h.value),
    dressCode,
    awards: sectionAfter($, /^awards?$/i).find('li').map((i, e) => clean($(e).text())).get(),
    highlights: $('.ImageCtaCollage .CtaBlock-title, .ImageCtaCollage-item h3').map((i, e) => clean($(e).text())).get(),
    faq,
    menuUrl: abs(menus),
    property: propertyRecordPath(row.property),
    image: heroImage($) ? { src: heroImage($) } : undefined,
    bookingUrl: abs(book) || row.url,
  };
  return { data, meta, imageSource: data.image?.src };
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function lastDate(text) {
  const all = [...(text || '').matchAll(/([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{4})/g)];
  const m = all.at(-1);
  if (!m || !MONTHS.includes(m[1])) return undefined;
  return `${m[3]}-${String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}

export function mapOffer(html, row) {
  const $ = cheerio.load(html);
  const meta = pageMeta($);
  const validity = $('.TableList-item-title').filter((i, e) => /valid/i.test($(e).text())).first().next('dd').text();
  const body = clean($('.Introduction-text').first().text()) || meta.seoDescription;
  const nights = clean($('main').text()).match(/minimum (?:of )?(\d+)[- ]nights?/i)?.[1];
  const cta = $('a').filter((i, e) => /^(check rates|book now|book)$/i.test(clean($(e).text()))).first();
  const data = {
    headline: clean($('h1').first().text()),
    body,
    layout: 'card',
    validity: clean(validity) || undefined,
    ends: lastDate(validity),
    minimumStay: nights ? Number(nights) : undefined,
    included: sectionAfter($, /^included$/i).find('li').map((i, e) => clean($(e).text())).get(),
    property: propertyRecordPath(row.property),
    image: heroImage($) ? { src: heroImage($) } : undefined,
    cta: { label: clean(cta.text()) || 'Check Rates', url: abs(cta.attr('href')) || row.url },
  };
  return { data, meta, imageSource: data.image?.src };
}
