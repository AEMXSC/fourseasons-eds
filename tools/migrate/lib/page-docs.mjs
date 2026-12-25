// Experience Workspace documents for the migrated site: one thin page per record (the record holds
// the content; blocks read it), plus nav, footer, placeholders and the record index.
// Page copy is only what the record holds, captured fourseasons.com strings, or approved copy
// (stardust/direction.md § Authorised copy).

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;',
}[c]));

const doc = (sections) => `<body><header></header><main>${sections.map((s) => `<div>${s}</div>`).join('')}</main><footer></footer></body>`;

/** A block table: rows of cells (HTML strings). A block with no rows gets one empty cell. */
const block = (name, rows = []) => `<div class="${name}">${(rows.length ? rows : [['']])
  .map((r) => `<div>${r.map((c) => `<div>${c}</div>`).join('')}</div>`).join('')}</div>`;

const link = (href, label) => `<a href="${esc(href)}">${esc(label ?? href)}</a>`;
const para = (t) => (t ? `<p>${esc(t)}</p>` : '');

/** Film cell: the LCP picture, the h1 and an optional lede, so they are in the served HTML. */
function film({ image, alt, title, lede }) {
  const pic = image ? `<p><picture><img src="${esc(image)}" alt="${esc(alt)}"></picture></p>` : '';
  return block('film', [[`${pic}<h1>${esc(title)}</h1>${para(lede)}`]]);
}

const metadata = (rows) => block('metadata', rows.filter(([, v]) => v).map(([k, v]) => [esc(k), esc(v)]));

/**
 * Sections after the film, per page template (record model). Booking is a full-bleed band, so it
 * is always its own section: its section style (Lava rock, Sunrise keyline) must not reach the
 * blocks before it.
 */
/** The link from a hotel's six rooms to all of them (its accommodations page). */
export const ROOMS_LINK = 'View all rooms';
export const accommodationsPath = (slug) => `/${slug}/accommodations/`;

const BODY = {
  property: (d = {}) => [
    block('page-nav'),
    block('glance'),
    block('chapter', [['source', 'rooms'], ['limit', '6'],
      ...(d.slug ? [['link', link(accommodationsPath(d.slug), ROOMS_LINK)]] : [])]),
    ['experiences', 'restaurants', 'offers'].map((source) => block('chapter', [['source', source]])).join(''),
    block('faq', [['source', 'weddingFaq']]),
    block('booking'),
  ],
  experience: () => [block('facts') + block('related'), block('booking')],
  restaurant: () => [block('facts') + block('related')],
  offer: () => [block('facts') + block('related')],
  room: () => [block('facts') + block('related'), block('booking')],
  campaign: () => [block('chapter', [['source', 'properties']]), block('booking')],
};

const TITLE = {
  property: 'name', restaurant: 'name', offer: 'headline', campaign: 'name', room: 'name',
};
const LEDE = { property: 'summary', campaign: 'messaging' };

/** A record's page: film from the record, the template's blocks, and page metadata. */
export function recordPage({ schema, recordPath, record, image }) {
  const d = record.data;
  const m = record.metadata || {};
  const title = d[TITLE[schema] || 'title'];
  return doc([
    film({ image, alt: d.image?.alt, title, lede: d[LEDE[schema]] }),
    ...BODY[schema](d),
    metadata([
      ['Title', m.seoTitle || title],
      ['Description', m.seoDescription || d.summary || d.body || d.messaging],
      ['Template', schema],
      ['Record', recordPath],
    ]),
  ]);
}

/**
 * The record-addressed page for a model (/preview/<schema>?record=<path>): the same blocks with no
 * authored content, for EW Live Preview and SC Studio channels, which address records not pages.
 */
export function previewPage(schema) {
  return doc([
    block('film'),
    ...BODY[schema](),
    metadata([['Template', schema], ['Robots', 'noindex, nofollow']]),
  ]);
}

/**
 * The home page: the campaign's film with the approved home copy, an editorial chapter of the
 * campaign's experiences, the campaign's properties, all hotels, and the featured offer.
 */
export function homePage({ campaignPath, campaign, image, home, properties }) {
  const c = campaign.data;
  return doc([
    film({ image, alt: c.image?.alt, title: home.title, lede: home.lede }),
    [
      block('chapter', [['title', esc(c.name)], ['text', esc(c.messaging)],
        ['items', home.experiences.map((p) => `<p>${link(p)}</p>`).join('')]]),
      block('chapter', [['source', 'properties'], ['record', link(campaignPath)]]),
      block('chapter', [['title', esc(home.allHotels)], ['items', properties.map((p) => `<p>${link(p)}</p>`).join('')]]),
    ].join(''),
    block('booking'),
    metadata([
      ['Title', home.seoTitle], ['Description', home.seoDescription], ['Template', 'home'], ['Record', campaignPath],
    ]),
  ]);
}

/**
 * /nav: the home link (its text is the logo's alt), the links, the action. A link whose target is
 * { hotels: true } becomes its label over a nested list of hotels ([name, page] pairs).
 */
export const navDoc = ({ brand, links, action }, hotels = []) => doc([
  `<p>${link('/', brand)}</p>`,
  `<ul>${links.map(([t, u]) => (u?.hotels
    ? `<li>${esc(t)}<ul>${hotels.map(([n, pg]) => `<li>${link(pg, n)}</li>`).join('')}</ul></li>`
    : `<li>${link(u, t)}</li>`)).join('')}</ul>`,
  `<p>${link(action[1], action[0])}</p>`,
]);

/**
 * A listing page (/dining/, /offers/): a film with the page title, then one chapter per group,
 * each { title, record, source } (a hotel's list) or { title, items } (record links).
 */
export function listingPage({
  title, image, alt, seoTitle, chapters,
}) {
  return doc([
    film({ image, alt, title }),
    chapters.map((c) => block('chapter', [
      c.title && ['title', esc(c.title)],
      c.record && ['record', link(c.record)],
      c.source && ['source', esc(c.source)],
      c.items && ['items', c.items.map((x) => `<p>${link(x)}</p>`).join('')],
    ].filter(Boolean))).join(''),
    metadata([['Title', seoTitle], ['Template', 'listing']]),
  ]);
}

/** /footer: one section per column (heading + list), then the legal list and copyright line. */
export const footerDoc = ({ columns, legal, copyright }) => doc([
  ...columns.map(([h, items]) => `<h2>${esc(h)}</h2><ul>${items.map(([t, u]) => `<li>${link(u, t)}</li>`).join('')}</ul>`),
  `<ul>${legal.map(([t, u]) => `<li>${link(u, t)}</li>`).join('')}</ul>${para(copyright)}`,
]);

/** A sheet in EW's JSON shape, so it stays editable as a sheet. */
export const sheet = (rows) => JSON.stringify({
  total: rows.length, limit: rows.length, offset: 0, data: rows, ':type': 'sheet',
});
