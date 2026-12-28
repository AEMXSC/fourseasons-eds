// The seven Four Seasons models (six migrated, plus Audience: what a homepage cohort sees on /new), in the Structured Content standard (document schemas), with the
// shared metadata fields every model adds through "x-metadata" (sc-studio core/model/metadata-schema.js).
// Writes tools/migrate/schemas/<name>.json and validates each with @adobe/da-sc-sdk.
// Usage: node tools/migrate/schemas.mjs
import fs from 'node:fs';
import { validateSchema } from '@adobe/da-sc-sdk';

const SHARED = 'https://headless.adobe.net/schemas/shared';
const image = (title = 'Image') => ({ $ref: `${SHARED}/image/versions/1.1.0`, title });
const text = (title, extra = {}) => ({ type: 'string', title, ...extra });
const longText = (title) => text(title, { 'x-semantic-type': 'long-text', 'x-translatable': true });
const list = (title, itemTitle, extra = {}) => ({ type: 'array', title, items: { type: 'string', title: itemTitle }, ...extra });
const refs = (title, itemTitle, schema) => ({
  type: 'array', title, items: { type: 'string', title: itemTitle, 'x-reference': { schemas: [schema] } },
});
const ref = (title, schema) => text(title, { 'x-reference': { schemas: [schema] } });
const url = (title) => text(title, { format: 'uri' });

// Delivered fields live in the record's metadata; internal ones at /.metadata/<path>, never delivered.
const metadataFields = ({ governance = true, video = false } = {}) => ({
  type: 'object',
  title: 'Metadata',
  properties: {
    locale: text('Locale', { enum: ['en', 'fr'] }),
    seoTitle: text('SEO title', { 'x-translatable': true }),
    seoDescription: text('SEO description', { 'x-translatable': true }),
    tags: list('Tags', 'Tag'),
    ...(governance && {
      owner: text('Owner', { 'x-internal': true }),
      reviewDate: text('Review date', { format: 'date', 'x-internal': true }),
    }),
    sourceUrl: text('Source page', { format: 'uri', 'x-internal': true }),
    imageSourceUrl: text('Image source', { format: 'uri', 'x-internal': true }),
    ...(video && { videoSourceUrl: text('Film source', { format: 'uri', 'x-internal': true }) }),
    migratedAt: text('Migrated at', { format: 'date-time', 'x-internal': true }),
  },
});

const doc = (title, data, meta = {}) => ({
  title,
  type: 'object',
  required: ['metadata', 'data'],
  additionalProperties: false,
  properties: {
    metadata: { title: 'Metadata', $ref: `${SHARED}/metadata/versions/1.0.0` },
    data: { title: 'Data', type: 'object', ...data },
  },
  $defs: { recordMetadata: metadataFields(meta) },
  'x-metadata': 'recordMetadata',
});

const labelled = (title) => ({
  type: 'array',
  title,
  items: { type: 'object', title: 'Row', properties: { label: text('Label', { 'x-translatable': true }), value: text('Value', { 'x-translatable': true }) } },
});

/** Questions and answers, as fourseasons.com shows them (an accordion headed FAQ). */
const faq = (title) => ({
  type: 'array',
  title,
  items: { type: 'object', title: 'Question', properties: { question: text('Question', { 'x-translatable': true }), answer: longText('Answer') } },
});

export const schemas = {
  property: doc('Hotel property', {
    required: ['name', 'region'],
    properties: {
      name: text('Name', { 'x-translatable': true }),
      slug: text('Slug'),
      region: text('Region', { enum: ['Americas', 'Europe', 'Asia Pacific', 'Middle East and Africa'] }),
      city: text('City'),
      country: text('Country'),
      address: text('Address'),
      phone: text('Phone'),
      summary: longText('Summary'),
      amenities: list('Amenities', 'Amenity', { 'x-translatable': true }),
      image: image(),
      heroVideo: url('Hero film (ambient video, MP4)'),
      experiences: refs('Experiences', 'Experience', 'experience'),
      restaurants: refs('Restaurants', 'Restaurant', 'restaurant'),
      offers: refs('Offers', 'Offer', 'offer'),
      spa: { type: 'object', title: 'Spa', properties: { summary: longText('Summary'), url: url('URL') } },
      weddingFaq: faq('Wedding FAQ'),
      timezone: text('Time zone (IANA, e.g. Pacific/Honolulu)'),
      transportHubs: {
        type: 'array',
        title: 'Transport hubs and directions',
        items: {
          type: 'object',
          title: 'Airport or station',
          properties: {
            name: text('Name', { 'x-translatable': true }),
            travelTime: text('Travel time', { 'x-translatable': true }),
            distance: text('Distance', { 'x-translatable': true }),
            directionsUrl: url('Directions URL'),
          },
        },
      },
      rooms: refs('Rooms and suites', 'Room', 'room'),
      hotelCode: text('Hotel code (reservations)'),
      bookingUrl: url('Booking URL'),
    },
  }, { video: true }),
  experience: doc('Guest experience', {
    required: ['title', 'category', 'property', 'owner', 'reviewDate'],
    properties: {
      title: text('Title', { 'x-translatable': true }),
      category: text('Category', { enum: ['wellness', 'dining', 'adventure', 'family', 'culture', 'leisure'] }),
      subcategory: text('Subcategory', { 'x-translatable': true }),
      durationMinutes: { type: 'integer', title: 'Duration (minutes)', minimum: 15 },
      schedule: text('Schedule', { 'x-translatable': true }),
      summary: longText('Summary'),
      price: {
        type: 'object',
        title: 'Price from',
        properties: {
          amount: { type: 'number', title: 'Amount', minimum: 0 },
          currency: text('Currency'),
          unit: text('Unit', { enum: ['per person', 'per group', 'per item'] }),
        },
      },
      whatToBring: list('What to bring', 'Item', { 'x-translatable': true }),
      included: list("What's included", 'Item', { 'x-translatable': true }),
      cancellationPolicy: longText('Cancellation policy'),
      property: ref('Property', 'property'),
      image: image(),
      bookingUrl: url('Booking URL'),
      owner: text('Owner'),
      reviewDate: text('Review date', { format: 'date' }),
    },
  }, { governance: false }),
  restaurant: doc('Restaurant', {
    required: ['name', 'property'],
    properties: {
      name: text('Name', { 'x-translatable': true }),
      kind: text('Kind', { enum: ['restaurant', 'lounge', 'bar'] }),
      cuisine: text('Cuisine', { 'x-translatable': true }),
      summary: longText('Summary'),
      hours: labelled('Hours'),
      dressCode: text('Dress code', { 'x-translatable': true }),
      awards: list('Awards', 'Award', { 'x-translatable': true }),
      highlights: list('Highlights', 'Highlight', { 'x-translatable': true }),
      faq: faq('FAQ'),
      menuUrl: url('Menu URL'),
      property: ref('Property', 'property'),
      image: image(),
      bookingUrl: url('Booking URL'),
    },
  }),
  offer: doc('Hotel offer', {
    required: ['headline'],
    properties: {
      headline: text('Headline', { 'x-translatable': true }),
      body: longText('Body'),
      layout: text('Layout', { enum: ['featured', 'card'] }),
      validity: text('Valid', { 'x-translatable': true }),
      ends: text('Offer ends', { format: 'date' }),
      minimumStay: { type: 'integer', title: 'Minimum stay (nights)', minimum: 1 },
      included: list('Included', 'Inclusion', { 'x-translatable': true }),
      property: ref('Property', 'property'),
      image: image(),
      cta: { type: 'object', title: 'Button', properties: { label: text('Label', { 'x-translatable': true }), url: url('URL') } },
      experiences: refs('Experiences', 'Experience', 'experience'),
    },
  }),
  room: doc('Room or suite', {
    required: ['name', 'property'],
    properties: {
      name: text('Name', { 'x-translatable': true }),
      kind: text('Kind', { enum: ['room', 'suite', 'villa', 'bungalow'] }),
      summary: longText('Summary'),
      size: text('Size', { 'x-translatable': true }),
      sizeSquareMetres: { type: 'integer', title: 'Size (m²)', minimum: 1 },
      beds: list('Beds', 'Bed', { 'x-translatable': true }),
      occupancy: list('Occupancy', 'Option', { 'x-translatable': true }),
      views: text('Views', { 'x-translatable': true }),
      bathroom: text('Bathroom', { 'x-translatable': true }),
      features: list('Unique features', 'Feature', { 'x-translatable': true }),
      property: ref('Property', 'property'),
      image: image(),
      bookingUrl: url('Booking URL'),
    },
  }),
  campaign: doc('Campaign', {
    required: ['name'],
    properties: {
      name: text('Name', { 'x-translatable': true }),
      messaging: longText('Messaging'),
      properties: refs('Participating properties', 'Property', 'property'),
      featuredOffers: refs('Featured offers', 'Offer', 'offer'),
      starts: text('Starts', { format: 'date' }),
      ends: text('Ends', { format: 'date' }),
      image: image(),
    },
  }),
  // One homepage cohort's view of /new (scripts/cohort-rules.js picks the record per visitor):
  // the hero (headline, intro, image, one action) and the cards under it.
  audience: doc('Audience', {
    required: ['name', 'headline'],
    properties: {
      name: text('Audience name'),
      who: text('Who it is for', { 'x-semantic-type': 'long-text' }),
      headline: text('Headline', { 'x-translatable': true }),
      intro: longText('Introduction'),
      image: image(),
      ctaLabel: text('Action label', { 'x-translatable': true }),
      ctaLink: text('Action opens', { 'x-reference': { schemas: ['property', 'experience', 'offer', 'campaign', 'restaurant'] } }),
      listTitle: text('Cards title', { 'x-translatable': true }),
      listIntro: longText('Cards introduction'),
      items: {
        type: 'array',
        title: 'Cards',
        items: { type: 'string', title: 'Record', 'x-reference': { schemas: ['property', 'experience', 'offer', 'restaurant'] } },
      },
    },
  }, { governance: false }),
};

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('schemas.mjs')) {
  fs.mkdirSync('tools/migrate/schemas', { recursive: true });
  let failed = 0;
  for (const [name, schema] of Object.entries(schemas)) {
    const { valid, schemaIssues } = validateSchema({ schema });
    const errors = schemaIssues.filter((i) => i.severity === 'error');
    const warnings = schemaIssues.filter((i) => i.severity !== 'error');
    fs.writeFileSync(`tools/migrate/schemas/${name}.json`, `${JSON.stringify(schema, null, 2)}\n`);
    console.log(`${valid && !errors.length ? 'ok  ' : 'FAIL'} ${name}  errors=${errors.length} warnings=${warnings.length}`);
    for (const i of schemaIssues) console.log(`     ${i.severity} ${i.reason} ${i.pointer ?? ''} ${i.message}`);
    if (!valid || errors.length) failed += 1;
  }
  process.exit(failed ? 1 : 0);
}
