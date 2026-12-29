-- myonlinehome D1 schema
-- Run once against the D1 database (dashboard console or `wrangler d1 execute`).

-- sightings and custom_species belonged to the Yorkshire Wildlife Tracker,
-- taken down in October 2026. Nothing reads or writes them now; they stay
-- here only so a re-run of this file matches the live database. They can be
-- dropped (DROP TABLE sightings; DROP TABLE custom_species;) once the old
-- records are no longer wanted.
CREATE TABLE IF NOT EXISTS sightings (
  id            TEXT PRIMARY KEY,
  species_id    TEXT NOT NULL,
  date          TEXT NOT NULL,          -- YYYY-MM-DD
  time          TEXT,                   -- HH:MM, nullable
  location_name TEXT,
  county        TEXT,
  note          TEXT,
  lat           REAL,
  lon           REAL,
  logged_at     TEXT NOT NULL,          -- ISO timestamp
  deleted_at    TEXT                    -- soft delete; NULL = live
);

CREATE INDEX IF NOT EXISTS idx_sightings_species ON sightings (species_id);
CREATE INDEX IF NOT EXISTS idx_sightings_date    ON sightings (date);
CREATE INDEX IF NOT EXISTS idx_sightings_live    ON sightings (deleted_at);

CREATE TABLE IF NOT EXISTS custom_species (
  id                  TEXT PRIMARY KEY,
  common_name         TEXT NOT NULL,
  class               TEXT,
  taxon_order         TEXT,             -- "order" is reserved in SQL
  family              TEXT,
  occurrence_status   TEXT,
  conservation_status TEXT,
  created_at          TEXT NOT NULL,
  deleted_at          TEXT
);

CREATE TABLE IF NOT EXISTS recipes (
  id           TEXT PRIMARY KEY,
  section      TEXT NOT NULL,
  title        TEXT NOT NULL,
  category     TEXT,
  serves       TEXT,
  time         TEXT,
  calories     TEXT,
  description  TEXT,
  ingredients  TEXT,                    -- JSON array
  steps        TEXT,                    -- JSON array
  notes        TEXT,
  image        TEXT,
  storage      TEXT,                    -- JSON object: {fridge, freezer, reheat}
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  deleted_at   TEXT,
  course       TEXT,                    -- heading: brunch, small-plates, handheld, main, side, dip, bread, sweet, drink
  protein      TEXT                     -- main ingredient: beef, pork, chicken, fish, veg, none
);
-- course and protein were added in December 2026. The Worker adds them to an
-- older table itself (ensureRecipeColumns in src/api.js), so there is nothing
-- to run by hand. NULL = not set; the pages fall back to recipes.json, then to
-- section. section stays NOT NULL and is still read by the Jodie page, the
-- cookbook and older code.

CREATE INDEX IF NOT EXISTS idx_recipes_section ON recipes (section);

-- Named rooms Ben monitors for food storage conditions (pantry, garage store, …).
CREATE TABLE IF NOT EXISTS storage_rooms (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  notes       TEXT,
  created_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- Individual temperature/humidity readings logged against a room, over time.
CREATE TABLE IF NOT EXISTS storage_readings (
  id            TEXT PRIMARY KEY,
  room_id       TEXT NOT NULL,
  recorded_at   TEXT NOT NULL,          -- ISO date or datetime the reading was taken
  temp_c        REAL,
  humidity_pct  REAL,
  note          TEXT,
  logged_at     TEXT NOT NULL,          -- ISO timestamp the reading was saved
  deleted_at    TEXT
);

CREATE INDEX IF NOT EXISTS idx_storage_readings_room ON storage_readings (room_id);
CREATE INDEX IF NOT EXISTS idx_storage_readings_date ON storage_readings (recorded_at);

-- ---------------------------------------------------------------------------
-- Migrating an existing database (one already created before the lines above
-- existed): CREATE TABLE IF NOT EXISTS is safe to re-run, but SQLite has no
-- "ADD COLUMN IF NOT EXISTS", so the new recipes.storage column needs its own
-- one-off statement. Run this once, in the D1 console, only if `recipes`
-- already exists without a storage column (a second run will error, harmlessly):
--
--   ALTER TABLE recipes ADD COLUMN storage TEXT;
-- ---------------------------------------------------------------------------

-- Messages from the contact form on /contact/. Read on /private/messages/.
-- The Worker also creates this table on first use, so running this is optional.
-- sender_hash is a hash of IP address + date, used only for rate limiting;
-- rows older than a year are deleted automatically.
CREATE TABLE IF NOT EXISTS contact_messages (
  id          TEXT PRIMARY KEY,
  name        TEXT,
  email       TEXT NOT NULL,
  message     TEXT NOT NULL,
  page        TEXT,
  sender_hash TEXT,
  created_at  TEXT NOT NULL
);

-- Wildlife gallery photos uploaded or removed through /admin/photos/. Also
-- created by the Worker on first use. Uploaded photos (seed = 0) keep the
-- JPEG in `data`; seed = 1 rows are tombstones for photos committed in
-- public/gallery/ that have been taken off the gallery.
CREATE TABLE IF NOT EXISTS gallery_photos (
  id          TEXT PRIMARY KEY,
  title       TEXT,
  species     TEXT,
  tags        TEXT,                     -- JSON array
  location    TEXT,
  date        TEXT,
  camera      TEXT,
  caption     TEXT,
  size        TEXT,                     -- 'wide' or NULL
  focus       TEXT,                     -- "x% y%": where the subject is
  mime        TEXT,
  data        BLOB,
  width       INTEGER,
  height      INTEGER,
  seed        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- Failed sign-in attempts, for the 10-an-hour limit. Also created on first use.
CREATE TABLE IF NOT EXISTS signin_failures (
  sender_hash TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

-- The shopping list at /admin/shopping/ (src/shopping.js). Also created by the
-- Worker on first use. Removing an item is a soft delete so a phone that was
-- offline can't bring it back; cleared rows are purged after a fortnight.
CREATE TABLE IF NOT EXISTS shopping_items (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  qty         TEXT,
  recipe      TEXT,                     -- recipe titles it's for, joined with " · "
  done        INTEGER NOT NULL DEFAULT 0,
  source      TEXT,                     -- web, paste, voice, recipe
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,            -- the newest change wins
  deleted_at  TEXT,
  category    TEXT                      -- aisle id from public/assets/shopping-categories.js
);

-- Where you've put shopping items before, so the list sorts them the same way
-- next time (src/shopping.js). source: "you" (moved on the page) or "ai"
-- (Workers AI's answer for something the word list didn't know). Also created
-- by the Worker on first use; it adds shopping_items.category to an older table.
CREATE TABLE IF NOT EXISTS shopping_categories (
  key        TEXT PRIMARY KEY,
  category   TEXT NOT NULL,
  source     TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Small site-wide settings. Holds the shopping list's voice key and the bin-day
-- address (bins.uprn, bins.address — src/bins.js).
CREATE TABLE IF NOT EXISTS site_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- The cleaning list at /admin/cleaning/ (src/cleaning.js). Also created by
-- the Worker on first use, which adds the starting jobs (INSERT OR IGNORE) and
-- adds `section` to a table made before sections existed. section: a
-- cleaning_sections id ('inside', 'outside' or one added on the page). owner: 'ben', 'jodie', 'both' or NULL. done_on: the UK date the
-- job was ticked; ticks stay until unticked on the page. Soft deletes.
CREATE TABLE IF NOT EXISTS cleaning_tasks (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  owner       TEXT,
  done_on     TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  section     TEXT NOT NULL DEFAULT 'inside'
);

-- The cleaning list's categories (December 2026). Also created by the Worker,
-- which adds Inside and Outside (INSERT OR IGNORE). cleaning_tasks.section
-- holds a category id. Soft deletes; the page only removes empty categories.
CREATE TABLE IF NOT EXISTS cleaning_sections (
  id          TEXT PRIMARY KEY,
  label       TEXT NOT NULL,
  sort        INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT
);

-- Bar stock for /recipes/bar-stock/ and the guest cocktail menu
-- (src/barstock.js). Also created by the Worker on first use. One row per
-- item id from public/assets/bar-data.js.
CREATE TABLE IF NOT EXISTS bar_stock (
  id          TEXT PRIMARY KEY,
  have        INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL
);

-- Trip planning at /admin/trips/ (src/trips.js). Also created by the Worker
-- on first use. kind: 'title' (one per trip), 'section', 'task' or 'info'.
-- section: the id of the section row a task or info block sits in. who: free
-- text. done_on: the UK date a task was ticked. Soft deletes. No trip's
-- details are kept in the repository — only here.
CREATE TABLE IF NOT EXISTS trip_items (
  trip        TEXT NOT NULL,
  id          TEXT NOT NULL,
  kind        TEXT NOT NULL,
  section     TEXT,
  label       TEXT NOT NULL,
  note        TEXT,
  who         TEXT,
  done_on     TEXT,
  sort        INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  PRIMARY KEY (trip, id)
);

-- Mole Check at /admin/moles/ (src/moles.js). Also created by the Worker on
-- first use. mole_records: one row per photo's details, tracked mole,
-- comparison ('check') or settings, as JSON; a deleted row's data is wiped.
-- mole_images: the pictures, in pieces of up to 1.4 MB; deleting removes them.
CREATE TABLE IF NOT EXISTS mole_records (
  kind        TEXT NOT NULL,
  id          TEXT NOT NULL,
  data        TEXT,
  updated_at  TEXT NOT NULL,
  deleted_at  TEXT,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS mole_images (
  photo  TEXT NOT NULL,
  size   TEXT NOT NULL,
  piece  INTEGER NOT NULL,
  mime   TEXT NOT NULL,
  bytes  INTEGER NOT NULL,
  data   BLOB NOT NULL,
  PRIMARY KEY (photo, size, piece)
);

-- Saved games from the game at /pinewood/ (src/pinewood.js). Also created by the
-- Worker on first use. pinewood_games: one row per player. id is a hash of
-- their code, data is gzipped JSON in base64, rev goes up with every save.
-- Deleted 400 days after the last save. pinewood_tries counts new and wrong
-- codes for an hour, against a one-way code and never an address.
CREATE TABLE IF NOT EXISTS pinewood_games (
  id         TEXT PRIMARY KEY,
  rev        INTEGER NOT NULL,
  data       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pinewood_tries (
  sender_hash TEXT NOT NULL,
  kind        TEXT NOT NULL,
  created_at  TEXT NOT NULL
);
