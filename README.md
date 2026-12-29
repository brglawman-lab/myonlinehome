# myonlinehome

Source for **myonlinehome.co.uk**, a personal site. The site itself deliberately shows no owner name or email address; visitors use the contact form.

## Repository layout

    wrangler.toml   Worker config — assets directory, D1 binding
    src/            the Worker: src/index.js routes; api.js, gallery.js, contact.js,
                    auth.js (the sign-in) and inspiration.js handle
    public/         everything served as a static file
    db/             schema.sql and the Cloudflare setup instructions (not served)

This is a **Worker with static assets**, not a classic Pages project. There is
no "build output directory" setting and the Pages `functions/` convention does
not apply — routing is in `src/index.js`. The dashboard deploy command is
`npx wrangler deploy`, which reads `wrangler.toml`.

`run_worker_first` in `wrangler.toml` lists the paths the Worker sees before
the static files: `/admin/*` (so it can check the sign-in), `/api/*` and
`/private/*`. **A path not on that list never reaches the Worker** — a new API
prefix has to be added there or it will just get the 404 page.

## URL layout

| Path | What it is | Source |
|---|---|---|
| `/` | Landing page — "Food" (→ `/recipes/`) and "Photos" (→ `/gallery/`); Contact, Privacy and Dashboard in the footer | authored here |
| `/contact/` | Contact form. Messages are stored in D1 (`contact_messages`) and read at `/admin/messages/` — no email address is published | authored here |
| `/pinewood/` | Pinewood Therapy, a game. `public/pinewood/` is **built, not written here**: the source is kept outside this repository, so never edit `game.js`, `index.html` or `style.css` in it. Updates arrive as a pull request that replaces the folder; merging it is all there is to do. Saved games stay in the player's browser and are backed up in D1 (`pinewood_games`) under a short code each player gets, which brings them back on any phone. No accounts. `noindex`, and not linked | built elsewhere; backup in `src/pinewood.js` |
| `/admin/sitemap/` | Site map — every page and endpoint grouped by who can reach it, with a link checker. Signed in only (it was public at `/sitemap/` until October 2026). **Add new pages to its list** | authored here |
| `/signin/` | Sign-in for the owner. A normal username/password form so Chrome's password manager saves it, plus the Credential Management API so Chrome signs straight in next time. Goes to `/admin/` | authored here |
| `/admin/` | The **Dashboard** — the owner's area, behind the sign-in. A launchpad: one button per page, with a live note where there is one (things to buy, next bin, what's in season). Bin day opens a panel on the page. Buttons and the menu bar both come from `MENU` in `public/admin/nav.js`, which leaves out anything the public pages already link to. The old `/private/` addresses redirect here, and so do `/admin/dashboard/`, `/dashboard/` and `/food/` (the widgets were a separate page until December 2026) | authored here |
| `/privacy/` | Privacy notice. Update it if the site starts collecting anything new or loads a new third-party service | authored here |
| `/admin/trips/` | Trip planning — checklists for trips away. `/admin/trips/` lists them; `/admin/trips/?t=<trip>` opens one: sections, to-dos (tick, note, "Who?") and reference notes. Everything is in D1 (`trip_items`); no trip's details are in this repository. Behind the sign-in | authored here |
| `/admin/moles/` | Mole Check — keep dated skin photos, line new ones up with old ones, and list what looks new or changed, with a summary to print for a dermatologist. `?demo=1` opens an example with published research photos. All photos and notes are in D1 (`mole_records`, `mole_images`); **nobody's own photos or details go in this repository**. Behind the sign-in | authored here |
| `/admin/cookbook/` | The Cookbook — the recipe book typeset as a page-turning book, built live from `/recipes/`. Signed in only, reached from the Dashboard | authored here |
| `/admin/benicity/` | Benicity Cloake — the testing kitchen: each dish researched (how other cooks do it), then a recipe builder with effort presets; "Add to the recipe book" writes the chosen version to the database. Behind the sign-in; it was public at `/recipes/benicity/` until October 2026, which now redirects here. Add a dish by appending to `DISHES` | authored here |
| `/recipes/` | Recipe Book — 65+ recipes, with photos in `public/recipes/photos/`. The row of big buttons under the header on it and its sub-pages comes from `public/assets/recipe-nav.js` — change destinations there, not in the pages | from `Desktop\Claude\Chef Claude` (canonical copy) |
| `/recipes/r/<id>` | Shareable link to one recipe, handed out by the recipe's **Share link** button. Link-preview crawlers (WhatsApp, iMessage, Slack…) get a page with the recipe's title, description and main photo as Open Graph tags; everyone else is redirected to `/recipes/#recipe-<id>`. Unknown or deleted recipes go to `/recipes/`. `src/recipe-share.js`; listed in `run_worker_first` | authored here |
| `/admin/inspiration/` | Inspiration — a handful of recipes recently published by The Guardian, BBC Good Food and olive, read from their RSS feeds by `/api/inspiration` (`src/inspiration.js`) and cached for 3 hours | authored here |
| `/recipes/combinator/` | Meal Builder — pairs recipes into a meal | authored here |
| `/admin/jodie/` | What does Jodie want to eat? — behind the sign-in (public at `/recipes/jodie/` until November 2026, which now redirects here). A mood board of up to 5 picks (chicken, spicy, really hungry, healthy, …) that ranks mains, starters and sides by how many they match | authored here |
| `/admin/food-storage/` | Food Storage — how to store each ingredient once opened. (The room temperature/humidity tracker moved to `/admin/storage/`) | authored here |
| `/recipes/cocktail-menu/` | Cocktail Menu — the guest-facing menu to send visitors. Reads `/api/bar-stock` and crosses out any drink the bar can't make, saying what's missing. Drinks and what each needs are in `public/assets/bar-data.js` | authored here |
| `/admin/bar-stock/` | Bar Stock — what's in, synced through `/api/bar-stock` (D1 `bar_stock`). Signed in only since December 2026. "Add missing to shopping list" sends unticked items to `/admin/shopping/`. The item list is in `public/assets/bar-data.js` A **Winter Solstice** section at the top lists everything the guest menu's batches need, with quantities from `public/assets/winter-solstice-drinks.js` (`BATCHES`, `stockList()`); its ticks are saved separately as `ws-<ingredient>` and it has its own shopping-list button | authored here |
| `/recipes/winter-solstice/` | Winter Solstice Cocktails — a guest menu to send visitors: each drink's name and ingredient line only, no recipes. The full recipes are in the recipe book's Drinks tab, in a Winter Solstice section above Cocktails. Both read `public/assets/winter-solstice-drinks.js`, where `FINAL.picks` is the line-up | authored here |
| `/markets/` | UK Food Markets (was WY Farmer's Markets at `/wyfood/`, which now redirects here) — farmers markets across the UK, plus food festivals around West Yorkshire; default radius 35 miles. Two data sources: `MARKETS` in the page is the hand-checked West Yorkshire list (each entry keeps one `datesYYYY` array per year; swept October 2026, and the dashboard reads it straight from the page), and `public/markets/uk-markets.json` is 305 markets across England, Scotland, Wales and Northern Ireland, collected from regional directories with Firecrawl in November 2026. Those carry a `rule` (weekday, which week of the month, months active) instead of dates, and the page works the dates out; 45 have no reliable schedule and appear only under All markets | from `Desktop\Claude\Farmers Market`; UK list collected here |
| `/gallery/` | Wildlife Photography — portfolio gallery. Photos committed in `PHOTOS`, plus any uploaded or removed at `/admin/photos/` | authored here |
| `/assets/` | Shared scripts (recipe nav, bar data, shopping aisles), the site favicon and the shopping list's app icons | — |

## Hosting

A Cloudflare Worker with static assets (see the top of this file), connected
to this repo. Every push to `main` redeploys automatically with
`npx wrangler deploy`. No build step — the files in `public/` are served
as-is.

## API

    GET  /api/recipes                    public
    GET  /api/recipes/deleted            public
    GET  /api/inspiration                public, cached 3 h
    GET  /api/gallery                    public — {added, removed}
    GET  /api/gallery/image/:id          public — an uploaded photo
    GET  /api/session                    public — {signedIn, configured}
    GET  /api/bar-stock                  public — {have: [item ids], updatedAt}
    POST /admin/api/bar-stock            signed in — {set: {itemId: true|false}}
    GET  /admin/api/cleaning             signed in — {tasks, sections}: the cleaning list and its categories
    POST /admin/api/cleaning             signed in — save {tasks, sections} (newest change wins)
    GET  /admin/api/trips                signed in — {trips}: each trip's title and progress
    GET  /admin/api/trips/:trip          signed in — {items}: one trip
    POST /admin/api/trips/:trip          signed in — save items (newest change wins)
    GET  /admin/api/moles                signed in — {records, used, limit}: Mole Check's notes and results
    POST /admin/api/moles                signed in — save records (newest change wins)
    DEL  /admin/api/moles                signed in — erase everything ({confirm: "ERASE"})
    POST /admin/api/moles/photos         signed in — add a photo (id, full, thumb)
    GET  /admin/api/moles/photos/:id     signed in — one photo (?size=thumb)
    DEL  /admin/api/moles/photos/:id     signed in — erase one photo
    POST /api/signin                     public (10 wrong attempts/hour per connection)
    POST /api/signout                    public
    POST /api/contact                    public (honeypot, timing check, 5/hour per connection)
    GET  /admin/api/contact              signed in
    GET  /admin/api/shopping             signed in — the shopping list
    POST /admin/api/shopping             signed in — save items (newest change wins)
    POST /admin/api/shopping/add         signed in — add items, merging duplicates
    GET  /admin/api/shopping/key         signed in — the voice key (POST replaces it)
    POST /admin/api/shopping/transcribe  signed in — audio in, {text} out (Workers AI Whisper)
    GET  /admin/api/shopping/categories  signed in — {categories, learned}: aisles, and where you've put things
    GET  /api/shopping/voice             voice key — read the list out (plain text)
    POST /api/shopping/voice             voice key — add what was said (plain text reply)
    DEL  /admin/api/contact/:id          signed in
    POST /api/pinewood/save              public — back up a player's games (the code is the key; 20 new codes/hour per connection)
    POST /api/pinewood/open              public — get them back (20 wrong codes/hour per connection)
    POST /api/pinewood/forget            public — delete them
    POST /admin/api/recipes              signed in
    DEL  /admin/api/recipes/:id          signed in
    GET  /admin/api/storage-rooms        signed in
    POST /admin/api/storage-rooms        signed in
    DEL  /admin/api/storage-rooms/:id    signed in
    GET  /admin/api/storage-readings     signed in
    POST /admin/api/storage-readings     signed in
    DEL  /admin/api/storage-readings/:id signed in
    POST /admin/api/gallery              signed in — multipart photo upload
    DEL  /admin/api/gallery/:id          signed in — remove from the gallery
    POST /admin/api/gallery/:id/restore  signed in
    GET  /admin/api/bins                 signed in — next bin collections (Leeds City Council)
    GET  /admin/api/bins/addresses       signed in — ?postcode= → the council's addresses there
    POST /admin/api/bins/address         signed in — {uprn, address}: which property to show

Retired addresses answer 410 (`RETIRED` in `src/index.js`):
`/private/api/` (the old Cloudflare Access write API, which trusted an
unverified header), and `/api/storage-rooms` and `/api/storage-readings`,
which were public reads until December 2026 and are now signed in at
`/admin/api/`. The only authorisation is the site's own sign-in. The router
checks it for everything under `/admin/api/`, and every handler checks it
again (`authed()` in `src/api.js`), so a routing mistake can't open one up.

**Security headers.** Static files get them from `public/_headers`; anything
the Worker answers gets the same set from `SECURITY_HEADERS` in
`src/index.js`. Keep the two in step. `wrangler.toml` turns off the
`workers.dev` address and preview URLs so the Worker is only reachable on the
real domain.

**Signing in.** One account, whose password is the `ADMIN_PASSWORD` secret
(optionally with an `ADMIN_USERNAME`) set in the Cloudflare dashboard — see
`db/SETUP.md`. Signing in sets a signed, HttpOnly cookie that lasts 30 days;
`src/auth.js` has the details. While signed in, the recipe book shows its
+ Add / edit / delete controls; signed out, they are hidden.

**Gallery uploads.** `/admin/photos/` resizes each photo in the browser to
2000px on the long edge, reads the date and camera from its EXIF, and asks you
to click the subject. That point is saved as the photo's `focus`, and the
gallery uses it to keep the subject in the middle of every cropped tile (the
committed photos in `PHOTOS` have a `focus` too). Uploaded photos are stored in
D1 (`gallery_photos`), not committed; removing a committed photo writes a
tombstone row and can be undone from the same page.

The Yorkshire Wildlife Tracker (sightings log, species checklist and county
map at `/wildlife/`) was taken down in October 2026, with its
`/api/sightings` and `/api/custom-species` endpoints and the
work-in-progress page that linked to it. The `sightings` and `custom_species`
tables are still in D1 but nothing reads them.

The recipe book is offline-first: the database is the source of truth,
localStorage is a cache, and writes made with no signal or no login are
queued and flushed automatically. The recipes in
`public/recipes/recipes.json` are the seed — the page caches them in
localStorage, so a return visit paints instantly and works offline — and the
database holds the overlay: recipes added through
the form, edits to seeded ones, and deletions. The database wins by id.
Deleting a seeded recipe writes a tombstone row, otherwise the seed would put
it straight back on the next load.

Every recipe shows storage and reheating advice for leftovers — either its own
`storage` field, or sensible category-based default guidance when it doesn't
have one (see `defaultStorageAdvice()` in `public/recipes/index.html`).

Food Storage (`/admin/food-storage/`) lists every
distinct ingredient across the book (same seed + database merge as the recipe
book) and matches it against a hand-written storage guide — general
food-safety guidance on how to store something once it's opened, not
product-specific advice. The **Room storage tracker** (`/admin/storage/`,
signed in) is for tracking real conditions:
named rooms (pantry, garage store, …) with logged temperature/humidity
readings, trend charts per room, and a CSV export for analysis outside the
site. It follows the same offline-first pattern as the recipes.

The home page (`/`) is deliberately just a few words: Food goes straight to the
recipe book and Photos straight to the gallery. (A fuller version was tried in
December 2026 and undone.) UK Food Markets is public but linked only from
the Dashboard; the Cookbook is signed in only. The footer's Dashboard link goes to `/admin/`, and is the only public link to it. The recipe nav lists
Recipes, Drinks, Cocktail Menu and Meal Builder and nothing else. The other food
pages are signed in only: Jodie, Inspiration, Seasonal, Foraging, Food Storage
and Bar Stock are under `/admin/`, and old addresses redirect there. Winter
Solstice stays public because it is sent to guests. Seasonal and Foraging are
still tabs of `public/recipes/index.html`: the Worker serves that page at
`/admin/seasonal/` and `/admin/foraging/`, so their data is in its public source.

Every `/admin/` page except the Cookbook starts with the menu bar from
`public/admin/nav.js`. Its `MENU` list also draws the Dashboard's buttons,
so a new page is added there once (and to `/admin/sitemap/`).
The Dashboard's live notes are
read-only: they scrape `/recipes/` and `/markets/` the same way the Meal Builder
and Food Storage pages do (fetch the page, lift a named array out of its
`<script>`) and read the signed-in APIs. Bin day comes from Leeds City Council's
own bin-day API via `src/bins.js` — the address is picked once in the bin panel
and kept in D1 (`site_settings`), never in this public repository. `/photos/`, the old photography hub, redirects
to `/gallery/` (December 2026). The recipe
book supports `#recipe-<id>` and `#drinks` in its URL
so other pages can link straight to a recipe or tab.

Recipes can carry several photos: `photos: [{src, caption}]`, the first being
the main photo. The recipe list shows no photos; they appear when a recipe is
opened, and in the cookbook. Photo files are committed under `public/recipes/photos/` (about
1600px on the long edge, JPEG ~82). In the database they are stored as a JSON
array in the existing `image` column, so no migration was needed; a database
row with no photos of its own keeps the photos listed in the file.

**Cleaning list.** `/admin/cleaning/` (`src/cleaning.js`, D1 `cleaning_tasks` and
`cleaning_sections`) groups jobs into categories. Inside and Outside are the
starting two (`DEFAULT_SECTIONS`); "Edit the list" adds, renames, reorders and
removes categories and moves a job between them with a drop-down. Only an
empty category can be removed; a job whose category has gone (removed on
another phone) shows under the first one and moves there when next changed.
Each job has an owner — Ben, Jodie,
both, or nobody yet — and a `doneOn` date (the UK date it was ticked). Ticks
stay until someone presses "Untick everything"; nothing resets on a schedule,
and owners are kept through a reset. The Everyone / Ben / Jodie switch at the
top is remembered per browser, so each phone can open on its own person's
jobs; a person's view includes jobs marked Both. Sync works like the shopping
list: local copy, queued changes, newest change wins. The starting jobs are
`DEFAULT_TASKS` in `src/cleaning.js`, written with INSERT OR IGNORE on first
use — adding a line there adds that job to the live list on the next deploy,
and a job removed on the page stays removed (deletes are soft). The
dashboard's Cleaning list widget and the `/admin/` card show progress.

**Mole Check.** `/admin/moles/` (`src/moles.js`; page code in
`public/admin/moles/`). `vision.js` is the image engine: it has no
dependencies, runs in the page's worker on the visitor's own device, and never
judges whether a mole is harmful — keep it, and the wording, that way. Its
measured accuracy and limits are in `guide.html`; if you change the engine,
bump `ENGINE`, run `node --test tests/moles/vision.test.mjs`, and don't leave the Guide's
figures standing without testing again. The page has its own stricter
Content-Security-Policy (no inline scripts, nothing sent off the site) and is
the only one allowed the camera, both set in `src/index.js`. Photos are kept
under 1.4 MB each and capped at 380 MB in all, because the database is shared
with the rest of the site. The example photos in `demo/` are CC BY 4.0
(University of Pittsburgh Medical Center and Hillman Cancer Center,
https://doi.org/10.34970/630662). It is not a certified medical device: read
the Guide's note for clinicians before offering it to anyone else.

**Trip planning.** `/admin/trips/` (`src/trips.js`, D1 `trip_items`, keyed by
trip and id). A trip is rows of four kinds: one `title`, `section` headings,
and in each section `task` rows (label, note, free-text `who`, `doneOn`) and
`info` rows (a heading and a block of notes, shown open above the to-dos).
Notes take light formatting — blank line for a paragraph, `- ` bullets,
`**bold**`, `[text](https://…)` links, and `[text](#item-id)` to jump to an
item on the page; a link to `?t=<trip>#x-<item-id>` opens at that item.
**The repository is public, so trip details never go in it** — dates away
from home, names and plans live only in D1. A trip's starting list comes in
through the page's Import box, or a link ending `#import=<base64url JSON>`
(the fragment never reaches the server); the format is documented at the top
of the page's script, and items already in the trip are skipped. Sync is the
cleaning list's: local copy, queued changes, newest change wins, soft
deletes. The `/admin/` card shows the latest trip's progress.

**Shopping list.** `/admin/shopping/` (`src/shopping.js`) is a list shared
between phones. It keeps a copy in localStorage and queues changes made with
no signal, sending them when the connection comes back; each change carries
its time and the newest wins, so two phones editing at once agree. The
microphone button records a few seconds of audio and posts it to
`/admin/api/shopping/transcribe`, which turns it into text with Workers AI
(Whisper, the `AI` binding in `wrangler.toml`); the browser's own speech
recognition is only a fallback, because on Android it can sit "listening"
without returning anything. No audio is stored. For "Hey Siri",
an iPhone Shortcut posts what was said to `/api/shopping/voice` with the
voice key in an `Authorization: Bearer` header — the key is shown, copied and
replaced on the page, is stored in D1 (`site_settings`), and reaches nothing
but the shopping list. The page's "Paste a list" box takes one item per line.
**Aisles.** "To buy" is grouped by aisle (Fruit & veg, Bakery, Meat & fish,
Dairy & eggs, …) in the order you'd walk round a shop. The aisles and the word
list that places items are in `public/assets/shopping-categories.js`, an ES
module the page imports and `src/shopping.js` bundles, so both sort the same
way: a choice you've made before wins, then words like "frozen" or "tinned",
then the longest matching phrase in the word list. Anything it doesn't know is
sent to Workers AI once and the answer remembered (D1 `shopping_categories`).
Moving an item with ✎ → Aisle teaches the list for next time. To fix a
wrongly placed common word, add it to the word list; the longer phrase wins
("peanut butter" is Cupboard, not Dairy).
Signed in, every recipe in the book has an **Add to shopping list** button
that ticks off pantry staples and sends the rest (scaled to the servings
shown) to `/admin/api/shopping/add`, which folds duplicates together. The
tables are created on first use. `/assets/shopping.webmanifest` lets the page
be added to a phone's home screen, with an "Add by voice" shortcut.

The Cookbook (`/admin/cookbook/`) reads the same recipes, drinks, seasonal and
foraging lists (and gallery photographs for the interludes) and typesets them
into pages: cover, contents, introduction, chapter openers, recipe pages,
interludes and an index. The words that only exist in the book — intro,
chapter blurbs, "kitchen rules", the cook's photo — are in the `BOOK` object at
the top of its script. See `docs/cookbook-ideas.md` for what would improve it.

## Changes from the original sources

- WY Farmer's Markets: header logo image replaced with a text wordmark and the header
  background image removed — `images/wylogo1.png` and `images/header-hills2.png`
  no longer exist anywhere. Favicon repointed to `/assets/favicon.svg`.
- Each section page: a small fixed "Home" link added at top-left.
