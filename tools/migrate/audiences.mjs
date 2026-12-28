// Homepage cohorts on records: the audience records (/audiences/<id>.json, the Audience model) and
// the /new page that shows one of them per visitor (scripts/cohort-rules.js decides which).
// Copy is drawn from the records it shows (campaign messaging, property summaries, offer names);
// images are the records' own. Existing records and the page are left alone unless --force.
// Usage: node tools/migrate/audiences.mjs [--dry] [--force] [--preview-only]
import {
  readSource, writeSource, activate, pool,
} from './lib/aem.mjs';

const args = new Set(process.argv.slice(2));
const DRY = args.has('--dry');
const FORCE = args.has('--force');
const PREVIEW_ONLY = args.has('--preview-only');

const img = (src, alt) => ({ src, alt });

export const AUDIENCES = {
  everyone: {
    name: 'Everyone else',
    who: 'Nothing says who they are or why they came, so they see the brand’s own welcome.',
    headline: 'A world that knows you by heart',
    intro: 'Whether staying for business or leisure, discover our most inspiring properties all around the world.',
    image: img('./media/fs/wellness-journey.jpg', 'Two yoga mats on a resort lawn facing a calm ocean at sunrise'),
    ctaLabel: 'Discover Maui',
    ctaLink: '/properties/maui',
    listTitle: 'Hotels & Resorts',
    items: ['borabora', 'hualalai', 'kyoto', 'lanai', 'marunouchi', 'maui', 'newyork', 'oahu', 'paris', 'tokyo'].map((p) => `/properties/${p}`),
  },
  'ai-assistant': {
    name: 'Sent by an AI assistant',
    who: 'Came from ChatGPT, Perplexity, Claude, Gemini or Copilot. They asked a question, so the page answers with facts: where, how long, when and how much.',
    headline: 'Plain answers, from the hotel itself',
    intro: 'Where each experience takes place, how long it lasts, when it runs and what it costs, as Four Seasons publishes it.',
    image: img('./media/fs/maui-property.jpg', 'Terraced pools and palms at an oceanfront resort on Maui at golden hour'),
    ctaLabel: 'Oceanfront Sunrise Yoga',
    ctaLink: '/experiences/maui-sunrise-yoga',
    listTitle: 'Experiences, with the facts',
    items: ['maui-sunrise-yoga', 'paris-morning-pilates', 'tokyo-garden-walk', 'kyoto-calligraphy-experience', 'lanai-aerial-or-aerial-restorative-yoga', 'paris-private-river-cruise'].map((p) => `/experiences/${p}`),
  },
  wellness: {
    name: 'Wellness campaign',
    who: 'Clicked a Global Wellness Journey email or ad: the campaign tags name wellness. The page carries on with the campaign they chose.',
    headline: 'Global Wellness Journey',
    intro: 'Three destinations, one way to restore: sunrise yoga in Maui, morning Pilates in Paris and a mindful garden walk in Tokyo.',
    image: img('./media/fs/maui-sunrise-yoga.jpg', 'Guests in tree pose on the oceanfront lawn as the sun rises'),
    ctaLabel: 'Wellness Journey in Wailea',
    ctaLink: '/offers/maui-wellness',
    listTitle: 'Ways to restore',
    items: ['maui-sunrise-yoga', 'paris-morning-pilates', 'tokyo-garden-walk', 'maui-lomi-lomi', 'lanai-aerial-or-aerial-restorative-yoga', 'newyork-private-running-session-with-a-coach-in-central-park'].map((p) => `/experiences/${p}`),
  },
  returning: {
    name: 'Returning guest',
    who: 'Has been here before on this device. Nothing more is known, so the page gives a reason to stay longer.',
    headline: 'Welcome back',
    intro: 'Stay longer at the places you know, with a night on us.',
    image: img('./media/fs/oahu/oahu-stay-longer-fourth-night-free.jpg', 'Stay Longer – Fourth Night Free, Four Seasons Resort O‘ahu at Ko Olina'),
    ctaLabel: 'Fourth night free in O‘ahu',
    ctaLink: '/offers/oahu-stay-longer-fourth-night-free',
    listTitle: 'Stay longer',
    items: ['oahu-stay-longer-fourth-night-free', 'lanai-stay-longer-fifth-night-free', 'borabora-stay-longer-fourth-night-free-with-breakfast', 'kyoto-stay-longer-third-night-free', 'tokyo-stay-longer-third-night-free', 'otemachi-stay-longer-third-night-free'].map((p) => `/offers/${p}`),
  },
  'returning-hawaii': {
    name: 'Returning guest who browsed Hawaii',
    who: 'Came back after looking at Maui, O‘ahu, Lanai or Hualalai on an earlier visit.',
    headline: 'Back to the islands',
    intro: 'Four resorts across Maui, O‘ahu, Lanai and Hawai‘i Island, and what to do at each.',
    image: img('./media/fs/lanai/lanai.jpg', 'Four Seasons Resort Lanai'),
    ctaLabel: 'Return to Maui',
    ctaLink: '/properties/maui',
    listTitle: 'Hawai‘i',
    items: ['/properties/maui', '/properties/oahu', '/properties/lanai', '/properties/hualalai', '/experiences/maui-sunrise-yoga', '/offers/lanai-stay-longer-fifth-night-free'],
  },
  japan: {
    name: 'Visitor from Japan',
    who: 'Their browser is set to Japanese, so the page leads with the three hotels in Japan.',
    headline: 'Tokyo and Kyoto',
    intro: 'Two hotels in Tokyo, at Otemachi and Marunouchi, and one in Kyoto, centred on an 800-year-old pond garden.',
    image: img('./media/fs/kyoto/kyoto.jpg', 'Four Seasons Hotel Kyoto'),
    ctaLabel: 'Discover Kyoto',
    ctaLink: '/properties/kyoto',
    listTitle: 'Japan',
    items: ['/properties/tokyo', '/properties/marunouchi', '/properties/kyoto', '/experiences/tokyo-garden-walk', '/experiences/kyoto-calligraphy-experience', '/experiences/otemachi-kodo-the-way-of-incense'],
  },
  france: {
    name: 'Visitor from France',
    who: 'Their browser is set to French, so the page leads with Paris.',
    headline: 'Paris, at the George V',
    intro: 'A landmark palace hotel steps from the Champs-Élysées, with a flower-filled courtyard, celebrated restaurants and a spa.',
    image: img('./media/fs/paris-property.jpg', 'A Paris suite with open balcony doors and the Eiffel Tower in morning light'),
    ctaLabel: 'Discover the George V',
    ctaLink: '/properties/paris',
    listTitle: 'Paris',
    items: ['/restaurants/paris-le-cinq', '/restaurants/paris-l-orangerie', '/restaurants/paris-le-george', '/experiences/paris-galerie-dior-visit', '/experiences/paris-private-river-cruise', '/experiences/paris-morning-pilates'],
  },
};

const PAGE = `<body>
<header></header>
<main>
  <div>
    <div class="film">
      <div>
        <div></div>
      </div>
    </div>
  </div>
  <div>
    <div class="chapter">
      <div>
        <div>source</div>
        <div>items</div>
      </div>
    </div>
  </div>
  <div>
    <div class="booking">
      <div>
        <div></div>
      </div>
    </div>
  </div>
  <div>
    <div class="metadata">
      <div><div>Title</div><div>Four Seasons Hotels and Resorts | Luxury Hotels | Four Seasons</div></div>
      <div><div>Description</div><div>Luxury hotels and resorts around the world, shown for each visitor from the same records.</div></div>
      <div><div>Cohorts</div><div>on</div></div>
      <div><div>Robots</div><div>noindex, nofollow</div></div>
    </div>
  </div>
</main>
<footer></footer>
</body>
`;

// every record an audience names must exist, or its card or action would be missing
const named = [...new Set(Object.values(AUDIENCES).flatMap((a) => [a.ctaLink, ...a.items]))];
const missing = (await Promise.all(named.map(async (p) => ((await readSource(`${p}.json`)) ? null : p)))).filter(Boolean);
if (missing.length) {
  console.error('missing records:', missing.join(', '));
  process.exit(1);
}
console.log(`references ok: ${named.length} records`);

const written = [];
await pool(Object.entries(AUDIENCES), 4, async ([id, data]) => {
  const path = `/audiences/${id}.json`;
  if (!FORCE && await readSource(path)) { console.log('keep ', path); return; }
  const rec = { metadata: { schemaName: 'audience', title: data.name, locale: 'en', tags: ['audience', 'homepage-cohorts'] }, data };
  if (DRY) { console.log('would write', path); return; }
  console.log(await writeSource(path, JSON.stringify(rec), 'application/json'), path);
  written.push(path);
});

if (FORCE || !(await readSource('/new.html'))) {
  if (DRY) console.log('would write /new.html');
  else { console.log(await writeSource('/new.html', PAGE, 'text/html'), '/new.html'); written.push('/new'); }
} else console.log('keep  /new.html');

if (!DRY) {
  const paths = [...Object.keys(AUDIENCES).map((id) => `/audiences/${id}.json`), '/new'];
  for (const action of PREVIEW_ONLY ? ['preview'] : ['preview', 'live']) {
    const res = await pool(paths, 3, (p) => activate(action, p));
    const bad = res.filter((r) => r.status >= 300);
    console.log(`${action}: ${res.length - bad.length}/${res.length}`, bad.map((r) => `${r.path} ${r.status} ${r.error || ''}`).join('; '));
  }
}
