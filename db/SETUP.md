# Database and login setup

One-off Cloudflare steps. Everything else is already in the repo and deploys
itself on push.

## 1. Create the database

Cloudflare dashboard → **Storage & Databases → D1** → **Create database**.

Name it **`myonlinehome`**. Copy the **Database ID** it gives you.

## 2. Create the tables

Most tables need no setup: the site creates them the first time it uses them
(`contact_messages`, `gallery_photos`, `signin_failures`, `shopping_items`,
`shopping_categories`, `site_settings`, `cleaning_tasks`, `bar_stock` and
`trip_items`, `mole_records`, `mole_images`, `pinewood_games` and
`pinewood_tries`).

The recipe and room storage tables come from [`db/schema.sql`](./schema.sql).
Open the database → **Console** tab and run the `CREATE TABLE` statements for
`recipes`, `storage_rooms` and `storage_readings`. **The console takes one
statement at a time:** pasting several at once does nothing and shows no
error. Every statement is `CREATE TABLE IF NOT EXISTS`, so re-running one is
safe.

**Already have a database from before the storage feature?** Run this once,
on its own:

    ALTER TABLE recipes ADD COLUMN storage TEXT;

(Running it twice errors on the second try — that's fine, it just means it's
already there.)

The live database also still has `sightings` and `custom_species` from the
retired wildlife tracker. Nothing reads them; they can be exported and
dropped.

## 3. Bind the database to the site

This project is a **Worker with static assets**, not a classic Pages project,
so the binding lives in `wrangler.toml` at the repo root rather than in the
dashboard. It is already there:

    [[d1_databases]]
    binding = "DB"
    database_name = "myonlinehome"
    database_id = "affffb62-0294-4017-817a-c53635ce9cb2"

For a new database, replace `database_id` with the one from step 1. The
binding name must be exactly `DB` — that is what the code reads. Do not leave
a placeholder id in the file: `wrangler.toml` overrides the dashboard
settings, so a wrong id breaks the deploy.

Sanity check: <https://myonlinehome.co.uk/api/recipes> should return a list
rather than an error.

## 4. Set the sign-in password

The owner's area (`/admin/` — photos, recipes, room storage tracker,
messages) uses the site's own sign-in at `/signin/`. Its password lives in a
Cloudflare secret, never in the repo.

Cloudflare dashboard → **Workers & Pages** → **myonlinehome** → **Settings** →
**Variables and Secrets** → **Add**:

| Type | Name | Value |
|---|---|---|
| Secret | `ADMIN_PASSWORD` | a long password — let Chrome suggest one |
| Secret | `ADMIN_USERNAME` | optional; if set, the username must match too (any case) |
| Secret | `SESSION_SECRET` | optional; a long random string. Without it, sessions are signed with the password, so changing the password signs every device out |

Save, then open <https://myonlinehome.co.uk/signin/>, type the username and
password once, and let Chrome save them. After that Chrome signs you in
automatically whenever you open the sign-in page (Chrome Settings → Passwords
→ "Sign in automatically" must be on, which it is by default). Signing out
from `/admin/` stops Chrome doing it again until you next sign in by hand.

Until `ADMIN_PASSWORD` is set, the sign-in page says it isn't set up yet and
nothing under `/admin/` can be opened.

## 5. Cloudflare Access (no longer used)

Before the sign-in above existed, the private area was behind a Cloudflare
Access application called `myonlinehome private`, on the path `private`.
Nothing depends on it any more: `/private/api/` answers 410 and the old
`/private/` pages redirect to `/admin/`. If it is still in the dashboard
(**Zero Trust → Access → Applications**), delete it.

## How it fits together

    GET  /api/recipes                public    the recipe book's additions and edits
    POST /admin/api/recipes          Ben only  the site's own sign-in (step 4)
    GET  /admin/                     Ben only

The recipe book writes to the `/admin/api/` endpoints. If you are not signed
in, or have no signal, a change is saved on the device and queued — a small
note appears bottom-right — and it syncs the moment you are back online and
signed in.
