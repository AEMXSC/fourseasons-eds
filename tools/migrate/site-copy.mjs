// Site copy the importer writes into Experience Workspace documents. Every string is captured from
// fourseasons.com (stardust/current/pages) or approved for Concept C (stardust/direction.md
// § Authorised copy). After import it is authored in EW, not here.
export default {
  home: {
    // Captured home H1 and lede (stardust/current/pages/index.json), as in index-C-proposed.
    title: 'A world that knows you by heart',
    lede: 'Whether staying for business or leisure, discover our most inspiring properties all around the world.',
    seoTitle: 'Four Seasons Hotels and Resorts | Luxury Hotels | Four Seasons',
    seoDescription: 'Discover luxury hotels and resorts worldwide with Four Seasons Hotels and Resorts. Plan your dream vacation, wedding, or business trip in style.',
    experiences: ['/experiences/maui-sunrise-yoga', '/experiences/paris-morning-pilates', '/experiences/tokyo-garden-walk'],
    allHotels: 'Hotels & Resorts', // captured header label
  },
  nav: {
    brand: 'Four Seasons',
    links: [
      ['Hotels & Resorts', 'https://www.fourseasons.com/find_a_hotel_or_resort/'],
      ['Dining', 'https://www.fourseasons.com/dining/'],
      ['Residences', 'https://www.fourseasons.com/residences/private_residences/'],
    ],
    action: ['Check rates', 'https://reservations.fourseasons.com/en?cawConfig.customBooker=true'],
  },
  footer: {
    columns: [
      ['About', [
        ['About Us', 'https://www.fourseasons.com/about_four_seasons/'],
        ['Four Seasons for Good', 'https://www.fourseasons.com/landing-pages/corporate/esg/'],
        ['Careers', 'https://careers.fourseasons.com'],
        ['Contact Us', 'https://www.fourseasons.com/contact-us/']]],
      ['Reservations', [
        ['Request an Invoice', 'https://www.fourseasons.com/folio-request/'],
        ['Find a Reservation', 'https://reservations.fourseasons.com/find-reservations'],
        ['Email Preferences', 'https://www.fourseasons.com/email-sign-up/']]],
      ['News', [
        ['Press Room', 'https://press.fourseasons.com/'],
        ['New Openings', 'https://www.fourseasons.com/newopenings/'],
        ['Magazine', 'https://www.fourseasons.com/magazine/']]],
      ['More', [
        ['Shop', 'https://shop.fourseasons.com/'],
        ['Private Jet', 'https://www.fourseasons.com/privatejet/'],
        ['Yachts', 'https://www.fourseasonsyachts.com/'],
        ['Residences', 'https://www.fourseasons.com/residences/private_residences/'],
        ['Gift Cards', 'https://fourseasons.buyatab.com/custom/fourseasons/giftcard/']]],
    ],
    legal: [
      ['Legal Notice', 'https://www.fourseasons.com/legal/'],
      ['Privacy Notice', 'https://www.fourseasons.com/privacy/'],
      ['Do Not Sell My Personal Information', 'https://www.fourseasons.com/content/fshr/pages/en/do-not-sell-my-personal-information'],
      ['Accessibility Policy', 'https://www.fourseasons.com/legal/accessibility-policy/'],
    ],
    copyright: '©Four Seasons Hotels Limited 1997-2026. All Rights Reserved.',
  },
  // UI labels (the placeholders sheet). Keys are read by the blocks; field-named keys are also
  // the editor labels for that field.
  labels: {
    brand: 'Four Seasons',
    homeUrl: '/',
    checkRates: 'Check rates',
    chat: 'Chat with the team',
    book: 'Book',
    menus: 'Menus',
    related: 'You may also like',
    experiences: 'Experiences',
    restaurants: 'Dining',
    offers: 'Offers',
    properties: 'Destinations',
    duration: 'Duration',
    when: 'When',
    price: 'Price',
    where: 'Where',
    from: 'From',
    'per person': 'per person',
    'per group': 'per group',
    'per item': 'per item',
    cuisine: 'Cuisine',
    hours: 'Hours',
    dressCode: 'Dress code',
    awards: 'Awards',
    valid: 'Valid',
    minimumStay: 'Minimum stay',
    unitNights: 'nights',
    unitHour: 'hour',
    unitHours: 'hours',
    unitMinutes: 'min',
    whatToBring: 'What to bring',
    included: 'Included',
    cancellationPolicy: 'Cancellation',
    name: 'Name',
    title: 'Title',
    headline: 'Headline',
    summary: 'Summary',
    body: 'Body',
    messaging: 'Messaging',
    image: 'Image',
    // Rooms and suites (captured fourseasons.com detail headings), and the hero film control.
    rooms: 'Rooms & Suites',
    size: 'Size',
    beds: 'Beds',
    occupancy: 'Occupancy',
    views: 'Views',
    bathroom: 'Bathroom',
    features: 'Unique features',
    unitSquareMetres: 'm²',
    filmToggle: 'Play or pause video',
  },
};
