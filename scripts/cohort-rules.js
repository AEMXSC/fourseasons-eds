/*
 * Four Seasons homepage cohorts (homepage-cohorts engine, scripts/cohorts.js; first match wins).
 * CHOSEN, NOT MEASURED: this demo site has no traffic of its own and no fourseasons.com Optel data,
 * so these cohorts are picked by hand. Each experience shows one audience record
 * (/audiences/<id>.json, the Audience model in Experience Workspace): the hero, the action and the
 * cards are that record, so an author changes what a cohort sees without touching this file.
 * Rule ids are measurement keys: never rename them.
 */
export default {
  experiment: 'homepage-cohorts',
  pocPath: '/new',

  // What a returning visitor browsed before (on-device, from the paths they visited).
  intents: [
    ['hawaii', '^/(maui|oahu|lanai|hualalai)(/|$)'],
    ['japan', '^/(tokyo|otemachi|kyoto)(/|$)'],
    ['paris', '^/paris(/|$)'],
    ['wellness', 'wellness|yoga|pilates|spa'],
  ],

  relationship: {
    groups: {
      loyalty: { label: 'Knows Four Seasons', sub: 'Came back, or came from a Four Seasons email' },
      new: { label: 'New or unknown', sub: 'Nothing says they know Four Seasons: the request is all we have' },
    },
    signals: [
      { id: 'email', label: 'Clicked a Four Seasons email', strength: 'strong', when: { utm: { medium: '^e-?mail$' } } },
      { id: 'repeat-visit', label: 'Visited before (on-device)', strength: 'weak', when: { visits: { min: 2 } } },
    ],
  },

  memory: {
    storeKey: 'fs-cohorts-v1',
    sessionGapMs: 30 * 60 * 1000,
    // demo site: on-device memory without a consent gate. A live fourseasons.com rollout serves the
    // EU, so it would set requireConsent: true and read the consent manager first.
    requireConsent: false,
  },

  // experience -> audience record; `default` is everyone no rule matched
  experiences: {
    default: { label: 'Everyone else', record: '/audiences/everyone' },
    'ai-assistant': { label: 'Sent by an AI assistant', record: '/audiences/ai-assistant' },
    wellness: { label: 'Wellness campaign', record: '/audiences/wellness' },
    returning: { label: 'Returning guest', record: '/audiences/returning' },
    japan: { label: 'Visitor from Japan', record: '/audiences/japan' },
    france: { label: 'Visitor from France', record: '/audiences/france' },
  },

  // a more specific record for an experience and what the visitor browsed (experience:intent)
  records: {
    'returning:hawaii': '/audiences/returning-hawaii',
  },

  rules: [
    {
      id: 'ai-assistant', label: 'Sent by an AI assistant', experience: 'ai-assistant', group: 'new', intent: false,
      when: { source: 'ai' },
    },
    {
      id: 'wellness', label: 'Clicked the wellness campaign', experience: 'wellness', group: 'new', intent: false,
      when: { utm: { any: 'wellness' } },
    },
    {
      id: 'returning', label: 'Came back', experience: 'returning', group: 'loyalty', intent: 'memory',
      when: { visits: { min: 2 } },
    },
    {
      id: 'japan', label: 'Browser set to Japanese', experience: 'japan', group: 'new', intent: false,
      when: { language: ['ja'] },
    },
    {
      id: 'france', label: 'Browser set to French', experience: 'france', group: 'new', intent: false,
      when: { language: ['fr'] },
    },
  ],

  // the presenter dock's visitors: [name, URL signals, on-device memory]
  scenarios: [
    ['Everyone else', { lang: 'en' }],
    ['Sent by ChatGPT', { ref: 'chatgpt.com', lang: 'en' }],
    ['Wellness campaign email', {
      utm_source: 'newsletter', utm_medium: 'email', utm_campaign: 'global-wellness-journey', lang: 'en',
    }],
    ['Browser set to Japanese', { lang: 'ja' }],
    ['Browser set to French', { lang: 'fr' }],
    ['Returning guest', { lang: 'en' }, { visits: 2 }],
    ['Returning guest, browsed Maui', { lang: 'en' }, { visits: 3, interests: { hawaii: 3 }, lastInterest: 'hawaii' }],
  ],

  // the presenter dock's own words (demo chrome, not page content)
  dock: {
    visitor: 'Visitor',
    switchVisitor: 'Switch visitor',
    showing: 'Showing the audience',
    edit: 'Edit in Experience Workspace',
    detected: 'How this visitor was detected',
    privacy: 'On-device only: no personal information, no third-party calls, decided before the page renders.',
    original: 'Compare with the homepage',
    close: 'Close',
    chosen: 'Cohorts chosen by hand for the demo, not sized on traffic.',
    rows: {
      rule: 'Rule',
      noRule: 'none matched',
      relationship: 'Relationship',
      referrer: 'Referrer',
      campaign: 'Campaign',
      language: 'Language',
      visits: 'Visits',
      browsed: 'Browsed before',
      none: 'none',
    },
  },
};
