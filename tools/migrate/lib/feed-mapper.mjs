// Product feed JSON -> experience record fields. The source page renders from this same feed.
import { propertyRecordPath } from './property-path.mjs';
import { imageRendition } from './html-mappers.mjs';

const stripHtml = (s) => (s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const listItems = (html) => [...(html || '').matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => stripHtml(m[1])).filter(Boolean);

// Source subcategory (URL folder) -> the schema's category enum. Unknown folders go to the report.
export const CATEGORY = [
  [/spa|wellness|yoga|fitness|mindful|healing/, 'wellness'],
  [/culinary|dining|food|wine|cocktail|chef/, 'dining'],
  [/family|kids|keiki/, 'family'],
  [/culture|cultural|local|heritage|art|histor|neighbo|city|tour/, 'culture'],
  [/aquatic|ocean|sea|water|marine|airborne|land|adventure|outdoor|nature|island|hike|golf|sport|excursion|activit/, 'adventure'],
  [/facilit|service|cabana|leisure|pool|beach|celebrat|romance|signature/, 'leisure'],
];
export const categoryOf = (sub) => CATEGORY.find(([re]) => re.test(sub))?.[1];

export function minutesOf(text) {
  const t = (text || '').toLowerCase();
  const h = t.match(/(\d+(?:\.\d+)?)\s*(?:-|–|to)?\s*(?:\d+(?:\.\d+)?)?\s*(?:hours?|hrs?)/);
  const m = t.match(/(\d+)\s*(?:minutes?|mins?)/);
  const total = (h ? Math.round(Number(h[1]) * 60) : 0) + (m && !(h && t.indexOf(m[0]) < t.indexOf(h[0])) ? Number(m[1]) : 0);
  return total >= 15 ? total : undefined;
}

const UNIT = { PER_PERSON: 'per person', PER_GROUP: 'per group', PER_ITEM: 'per item' };

export function mapExperience(json, row, { migratedOn }) {
  const p = (json.categories || []).flatMap((c) => c.products || [])[0];
  const s = p.summaries || {};
  const know = Object.fromEntries((p.thingsToKnow?.items || []).map((i) => [i.title?.toLowerCase(), i.text]));
  const from = s.price?.from;
  const review = new Date(`${migratedOn}T00:00:00Z`);
  review.setUTCDate(review.getUTCDate() + 90);
  const data = {
    title: p.name,
    category: categoryOf(row.subcategory),
    subcategory: p.subCategory?.name || p.taxonomy?.category,
    durationMinutes: minutesOf(s.duration?.text || s.durationTag || p.prices?.[0]?.subtitle),
    schedule: [s.timeOfDay?.text, s.timeOfYear?.text].filter(Boolean).join(' · ') || undefined,
    summary: stripHtml(p.description),
    price: from && !s.price.complimentary
      ? { amount: Math.round(from.amount), currency: from.currencyCode, unit: UNIT[from.type] || 'per person' }
      : undefined,
    whatToBring: listItems(know['what to bring']),
    included: listItems(know["what's included"]),
    cancellationPolicy: p.cancellationPolicy?.text || stripHtml(p.terms) || undefined,
    property: propertyRecordPath(row.property),
    image: p.landscapeImage?.url ? { src: imageRendition(p.landscapeImage.url) } : undefined,
    bookingUrl: p.detailPageUrl || row.url,
    owner: 'Unassigned (migrated)',
    reviewDate: review.toISOString().slice(0, 10),
  };
  const meta = { seoTitle: p.name, seoDescription: data.summary, ld: [] };
  return { data, meta, imageSource: data.image?.src, sku: p.sku };
}
