# fourseasons.com → structured records: field mapping

How each record field is filled from the source site. A field the source doesn't have stays empty; nothing is made up. Code: [`lib/html-mappers.mjs`](lib/html-mappers.mjs) (server-rendered pages) and [`lib/feed-mapper.mjs`](lib/feed-mapper.mjs) (experiences).

## Scope

| | |
|---|---|
| Properties | Maui, Oahu, Lanai, Hualalai, Bora Bora, Paris, New York, Tokyo (Marunouchi), Tokyo at Otemachi, Kyoto |
| Source list | `https://www.fourseasons.com/en/<property>/sitemap.xml` |
| In scope per property | the home page; every `/dining/restaurants/*/`, `/dining/lounges/*/` and `/dining/bars/*/` page; every `/offers/*/` page; 10 `/experiences/<category>/<item>/` pages, taken round-robin across categories |
| Out of scope | menus, rooms, spa treatments, meetings, weddings, landing pages (linked from the records, not migrated) |
| Crawl | headed Chrome through Stardust's live session (the site refuses plain HTTP clients), one request every 10 s (`robots.txt` Crawl-delay) |

Counts per run: `out/inventory.json` (found and selected) and `out/report.json` (crawled, mapped, valid, failures).

## Record paths

| Source URL | Record |
|---|---|
| `/<property>/` | `/properties/<property>` |
| `/<property>/dining/restaurants/<name>/` (and `lounges`, `bars`) | `/restaurants/<property>-<name>` |
| `/<property>/offers/<name>/` | `/offers/<property>-<name>` |
| `/<property>/experiences/<category>/<name>/` | `/experiences/<property>-<name>` |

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
| `restaurants`, `offers`, `experiences` | the records migrated for this property |
| `spa.url` | `/<property>/spa/` when the sitemap lists it |
| `bookingUrl` | the property's home page |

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
