# fourseasons.com → structured records: field mapping

How each record field is filled from the source site. A field the source doesn't have stays empty; nothing is made up. Code: [`lib/html-mappers.mjs`](lib/html-mappers.mjs) (server-rendered pages), [`lib/feed-mapper.mjs`](lib/feed-mapper.mjs) (experiences), [`rooms-map.mjs`](rooms-map.mjs) (rooms) and [`videos.mjs`](videos.mjs) (hero films).

## Scope

| | |
|---|---|
| Properties | Maui, Oahu, Lanai, Hualalai, Bora Bora, Paris, New York, Tokyo (Marunouchi), Tokyo at Otemachi, Kyoto |
| Source list | `https://www.fourseasons.com/en/<property>/sitemap.xml` |
| In scope per property | the home page; every `/dining/restaurants/*/`, `/dining/lounges/*/` and `/dining/bars/*/` page; every `/offers/*/` page; 10 `/experiences/<category>/<item>/` pages, taken round-robin across categories |
| Rooms (second pass) | every `/<property>/accommodations/<group>/<room>/` page in the sitemap, except accessible-room pages ([`rooms-inventory.mjs`](rooms-inventory.mjs)) |
| Out of scope | menus, spa treatments, meetings, weddings, landing pages (linked from the records, not migrated) |
| Crawl | headed Chrome through Stardust's live session (the site refuses plain HTTP clients), one request every 10 s (`robots.txt` Crawl-delay) |

Counts per run: `out/inventory.json` (found and selected) and `out/report.json` (crawled, mapped, valid, failures).

## Record paths

| Source URL | Record |
|---|---|
| `/<property>/` | `/properties/<property>` |
| `/<property>/dining/restaurants/<name>/` (and `lounges`, `bars`) | `/restaurants/<property>-<name>` |
| `/<property>/offers/<name>/` | `/offers/<property>-<name>` |
| `/<property>/experiences/<category>/<name>/` | `/experiences/<property>-<name>` |
| `/<property>/accommodations/<group>/<room>/` | `/rooms/<property>-<room>` |

`_` becomes `-` in record names. The page keeps its original URL on the new site, underscores and trailing slash included (Helix 6 serves `/maui/dining/lounges/lobby_lounge/` as is), so no redirect is needed for a migrated page.

**Tokyo exception** (`lib/property-path.mjs`). The curated record `/properties/tokyo` is the Otemachi hotel, and SC Studio, the Next.js site and the guest app read it by that path. So `/otemachi/` maps to `/properties/tokyo`, and `/tokyo/` (Four Seasons Hotel Tokyo at Marunouchi) maps to `/properties/marunouchi`. Restaurant, offer and experience record names keep the URL segment (`/restaurants/tokyo-…` are Marunouchi's, `/restaurants/otemachi-…` Otemachi's); their `property` field points to the right record. `slug` always holds the URL segment.

## Property (`/<property>/`, server HTML)

| Field | Source |
|---|---|
| `name` | JSON-LD `Hotel.name`; else, when that block is malformed JSON (Kyoto, Marunouchi), the `"name": "Four Seasons …"` text in it; else `h1` |
| `slug` | the URL folder |
| `region` | from the country: United States → Americas; France → Europe; Japan, French Polynesia → Asia Pacific |
| `country` | JSON-LD `address.addressCountry` (ISO code, spelled out); else the last part of `.Heading-subtitle` |
| `city` | JSON-LD `address.addressLocality`; else the part of `.Heading-subtitle` before the country, without the postcode |
| `address` | JSON-LD `streetAddress, addressLocality, addressRegion, postalCode`; else `.Heading-subtitle` (Tokyo at Otemachi and Kyoto give the address as one string) |
| `phone` | JSON-LD `telephone`, with the doubled country code fixed (`+1 1 (808)…` → `+1 (808)…`) |
| `summary` | JSON-LD `Hotel.description`; else `meta[name=description]` |
| `image` | JSON-LD `Hotel.image`; else the first content image (when JSON-LD gives the logo) |
| `restaurants`, `offers`, `experiences`, `rooms` | the records migrated for this property |
| `hotelCode` | the `hotelCode=` of the room pages' reservations links (e.g. Maui `OGG516`) |
| `heroVideo` | the hero's ambient film (the `video/mp4` `<source>` in `.Hero-video`), re-encoded and on this site's media; New York has none |
| `spa.url` | `/<property>/spa/` when the sitemap lists it |
| `bookingUrl` | the property's home page |

The site's Check rates links use `hotelCode`: `https://reservations.fourseasons.com/en?hotelCode=<code>` opens "Plan your stay" with the hotel chosen. Date parameters are not used: their format is not documented.

## Restaurant (`/dining/restaurants|lounges|bars/<name>/`, server HTML)

| Field | Source |
|---|---|
| `name` | `h1` |
| `kind` | the URL folder: restaurants → `restaurant`, lounges → `lounge`, bars → `bar` |
| `cuisine` | the page title, when it reads `<Name>: <Cuisine> Restaurant…` (e.g. "Ferraro's: Italian Restaurant in Maui" → Italian); else empty |
| `summary` | `.Introduction-text`; else `meta[name=description]` |
| `hours` | the `dt`/`dd` pairs of the list after the "Hours" heading |
| `dressCode` | the `dd` in that list that starts "Dress Code:" |
| `awards` | `li` after the "Awards" heading |
| `highlights` | the titles of the `ImageCtaCollage` cards |
| `faq` | `ComponentAccordion` `dt` (question) / `dd` (answer) |
| `menuUrl` | the first link after the "Menus" heading |
| `bookingUrl` | the first "Book Now" / "Reserve" link; else the source page |
| `image` | the `StandardHero` image |

## Offer (`/offers/<name>/`, server HTML)

| Field | Source |
|---|---|
| `headline` | `h1` |
| `body` | `.Introduction-text`; else `meta[name=description]` |
| `validity` | the `dd` after the "Valid for…" `dt` (e.g. "Dec 23 2026 – Dec 31 2028") |
| `ends` | the last date in `validity`, as `YYYY-MM-DD` |
| `minimumStay` | "minimum (of) N night(s)" in the page text; else empty |
| `included` | `li` after the "included" heading |
| `cta` | the first "Check Rates" / "Book Now" link (the reservations deep link with the rate plan code) |
| `layout` | `card` (the hero offers are authored as `featured`) |
| `image` | the `StandardHero` image |

## Room (`/accommodations/<group>/<room>/`, server HTML)

| Field | Source |
|---|---|
| `name` | `h1` |
| `kind` | the URL group: a group naming bungalows → `bungalow`, villas → `villa`, suites → `suite`; any other → `room` |
| `summary` | `.Introduction-text`; else `meta[name=description]` |
| `size` | the first line of the "Size" detail ("600 sq.ft. (56 m²), plus lanai") |
| `sizeSquareMetres` | the first metric figure in `size`, rounded; a range keeps its smaller end |
| `beds`, `occupancy`, `features` | the "Beds", "Occupancy" and "Unique Features" detail lists, one item per line |
| `views`, `bathroom` | the "Views" and "Bathroom" details |
| `property` | the property record |
| `bookingUrl` | the room's reservations deep link (`…?hotelCode=OGG516&roomOwsCodes=P1K,P2Q`), only when it is on reservations.fourseasons.com |
| `image` | the `.Hero` image (1800 px rendition) |

Details are read by their item class (`RoomDetailsList-item-beds`, `-occupancy`, `-size`, `-bathrooms`, `-views`, `-unique`); "Decor" is not kept. Category pages that share the URL scheme (they list rooms instead of describing one) are skipped. Run: 159 crawled, 156 records, 3 category pages; 15 without a booking link, 2 without a photo (their page opens on the hotel's photo).

## Hero films

- The mp4 `<source>` of the property hero's ambient video, fetched once through the live browser; the source stays at the property's internal `videoSourceUrl`.
- Re-encoded for the web: H.264 (Maui's source is HEVC, which not every browser plays), no audio, faststart, 1600 px wide, CRF 28 or more until under 4.5 MB. The Source Bus refuses a 5.6 MB upload (HTTP 413), well below aem.live's 36 MB file limit.
- Saved to media as `/media/fs/<property>/film.mp4`; the record holds its hashed aem.live URL. 3.0–4.1 MB each.
- Shown on wide screens only, after the page has loaded, never with reduced motion or Save-Data; the photograph stays the LCP image. A control pauses it (WCAG 2.2.2).

## Experience (`/experiences/<category>/<name>/`, product feed)

The experience page is drawn in the browser from the site's product feed, `/alt/apps/fshr/feeds/product/availability?productId=/content/fshr/collections/en/properties/<property>/products/experiences/<category>/<name>&owsCode=<code>&currencyCode=USD`. The migration reads the same feed: structured data to structured data, no screen-scraping. `owsCode` comes from the property's home page.

| Field | Feed field |
|---|---|
| `title` | `name` |
| `summary` | `description` |
| `category` | from the URL category: aquatic, airborne, land, adventure… → `adventure`; local, cultural, city… → `culture`; culinary, dining… → `dining`; spa, wellness, yoga… → `wellness`; family, kids… → `family`; facilities, cabanas, pools… → `leisure` |
| `subcategory` | `subCategory.name` (e.g. "Aquatic Escapades") |
| `durationMinutes` | `summaries.duration.text` ("2 hours" → 120); else empty |
| `schedule` | `summaries.timeOfDay.text` and `timeOfYear.text` |
| `price` | `summaries.price.from` (amount rounded, currency, `PER_PERSON` → per person); empty when complimentary |
| `whatToBring`, `included` | the "What to Bring" and "What's Included" items of `thingsToKnow` |
| `cancellationPolicy` | `cancellationPolicy.text`; else `terms` |
| `bookingUrl` | `detailPageUrl` |
| `image` | `landscapeImage.url` |
| `owner`, `reviewDate` | not in the source: `Unassigned (migrated)` and the migration date + 90 days, so the required governance fields are set and the record shows up for review |

## Metadata (every record)

| Field | Kept | Source |
|---|---|---|
| `title` | delivered | the record's name / title / headline |
| `locale` | delivered | `en` |
| `seoTitle` | delivered | `<title>`; experiences: the product name (the source page's title and description are placeholders: "…| Whale Watch" / "Whale Watch") |
| `seoDescription` | delivered | `meta[name=description]`; experiences: the product description |
| `tags` | delivered | the property and the model |
| `sourceUrl` | internal | the source page |
| `imageSourceUrl` | internal | the source image (before download) |
| `migratedAt` | internal | the run's time |
| `owner` | internal | `Unassigned (migrated)` (property, restaurant, offer) |

Internal fields are kept beside the record at `/.metadata/<path>`, never previewed, published or delivered.

## Images

- The source's 1800 px rendition, keeping its editor's crop (`/alt/img-opt/~75.1800.<crop>/publish/content/dam/…`).
- Any C2PA manifest (JPEG APP11/JUMBF) is removed for display; the original stays at its `imageSourceUrl`.
- Saved to the site's media as `/media/fs/<property>/<record>.jpg`; the record holds `./media/fs/<property>/<record>.jpg`.
- `alt`: the source hero images have no alt text, so it is the record's name and its property ("Ferraro's Restaurant & Bar, Four Seasons Resort Maui at Wailea"). Flagged for authors to improve.

## Hero records

The 12 curated demo records (3 properties, 5 experiences, 3 offers, 1 campaign, plus their French copies) are copied from `aemxsc/sc-studio-h6` unchanged. Where a migrated record has the same path (`/properties/maui`, `/paris`, `/tokyo`), the curated text wins and lists are joined (curated items first), so the demo script's content stays as rehearsed.

The curated experiences and offers have no page on fourseasons.com. Each gets a new page in the same URL scheme, under its property: `/<property>/experiences/<category>/<name>/` (e.g. `/maui/experiences/wellness/sunrise-yoga/`) and `/<property>/offers/<name>/`; the two property-less offers go to `/offers/<name>/`. The campaign is the home page `/`.
