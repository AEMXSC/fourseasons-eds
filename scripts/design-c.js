/*
 * Design C page runtime, loaded after the lazy sections (non-critical):
 *  - arrival motion: below-the-fold [data-anim] elements rise in; on-screen content is never
 *    hidden, and reduced motion / Save-Data get none. The film image drifts (parallax).
 *  - JSON-LD for the page record (Hotel, HotelRoom, TouristTrip, Restaurant, Offer).
 *  - EW Live Preview, when the page is framed by it (SC Studio's bridge is in head.html).
 */
import {
  pageRecordPath, getRecord, imageUrl, connectLivePreview,
} from './records.js';

function arrival() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) return;
  const pending = new Set([...document.querySelectorAll('main [data-anim]')].filter((el) => el.getBoundingClientRect().top > window.innerHeight));
  const reveal = (el) => { el.classList.add('in'); pending.delete(el); };
  pending.forEach((el) => el.classList.add('pre'));
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (e.isIntersecting) { reveal(e.target); io.unobserve(e.target); }
  }), { rootMargin: '0px 0px -10% 0px' });
  pending.forEach((el) => io.observe(el));
  const film = document.querySelector('main .film');
  let ticking = false;
  const update = () => {
    // a jump (hotel menu, anchor link) passes elements the observer never saw: reveal all above the fold line
    pending.forEach((el) => {
      if (el.getBoundingClientRect().top < window.innerHeight) { reveal(el); io.unobserve(el); }
    });
    if (film) {
      const p = Math.min(1, Math.max(0, window.scrollY / film.offsetHeight));
      film.style.setProperty('--parallax-progress', p.toFixed(3));
      film.style.setProperty('--scrim', p.toFixed(3));
    }
    ticking = false;
  };
  window.addEventListener('scroll', () => {
    if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
  }, { passive: true });
}

const abs = (u) => (u ? new URL(u, window.location.origin).href : undefined);
const clean = (o) => JSON.parse(JSON.stringify(o));

async function jsonLd() {
  const path = pageRecordPath();
  const rec = path && await getRecord(path);
  if (!rec?.data) return;
  const d = rec.data;
  const url = window.location.href.split(/[?#]/)[0];
  const image = abs(imageUrl(d.image));
  const property = d.property ? (await getRecord(d.property))?.data : null;
  const place = (p) => p && { '@type': 'Hotel', name: p.name, address: p.address, telephone: p.phone };
  const graph = {
    property: () => ({
      '@type': 'Hotel', name: d.name, description: d.summary, address: d.address, telephone: d.phone, image, url,
    }),
    experience: () => ({
      '@type': 'TouristTrip', name: d.title, description: d.summary, image, url, provider: place(property),
      offers: d.price?.amount ? { '@type': 'Offer', price: d.price.amount, priceCurrency: d.price.currency, url: d.bookingUrl } : undefined,
    }),
    restaurant: () => ({
      '@type': 'Restaurant', name: d.name, description: d.summary, servesCuisine: d.cuisine, menu: d.menuUrl, image, url, containedInPlace: place(property),
    }),
    offer: () => ({
      '@type': 'Offer', name: d.headline, description: d.body, validThrough: d.ends, url: d.cta?.url || url, image, offeredBy: place(property),
    }),
    room: () => ({
      '@type': 'HotelRoom', name: d.name, description: d.summary, image, url, bed: d.beds?.join('; '), containedInPlace: place(property),
      floorSize: d.sizeSquareMetres ? { '@type': 'QuantitativeValue', value: d.sizeSquareMetres, unitCode: 'MTK' } : undefined,
    }),
    campaign: () => ({ '@type': 'ItemList', name: d.name, description: d.messaging, url }),
  }[rec.metadata?.schemaName];
  if (!graph) return;
  // FAQPage for the questions the page shows: a restaurant's FAQ, a hotel page's weddings FAQ.
  const shown = rec.metadata?.schemaName === 'restaurant' ? d.faq : document.querySelector('main .faq') && d.weddingFaq;
  const questions = (shown || []).filter((q) => q?.question && q?.answer);
  const faq = questions.length ? {
    '@type': 'FAQPage',
    url,
    mainEntity: questions.map((q) => ({ '@type': 'Question', name: q.question, acceptedAnswer: { '@type': 'Answer', text: q.answer } })),
  } : null;
  const script = document.createElement('script');
  script.type = 'application/ld+json';
  script.textContent = JSON.stringify(clean(faq
    ? { '@context': 'https://schema.org', '@graph': [graph(), faq] }
    : { '@context': 'https://schema.org', ...graph() }));
  document.head.append(script);
}

export default function start() {
  arrival();
  jsonLd();
  connectLivePreview();
}
