# How to post updates to myonlinehome.co.uk

Paste this into the project instructions of any Claude project that used to
work on the old repositories — Chef Claude, Yorkshire Wildlife, WY Food.

---

## What changed (August 2026)

Three separate projects were merged into one website at
**https://myonlinehome.co.uk**, and the old repositories have been **deleted**.

| If you were told to use… | It is now |
|---|---|
| `brglawman-lab/RecipeBook` | **deleted** |
| `brglawman-lab/chef-claude-recipes` | **deleted** |
| `brglawman-lab/YorkshireWildlife` | **deleted** |
| `Desktop\Claude\Chef Claude\Chef Claude — Recipe Book.html` | a stale snapshot, no longer the source |
| `Desktop\Claude\Farmers Market\WY Food V1.1 230526.html` | a stale snapshot, no longer the source |

Everything now lives in one repository, **`brglawman-lab/myonlinehome`**:

    public/recipes/index.html     Recipe Book (the page)
    public/recipes/recipes.json   Recipe Book (the recipes)
    public/markets/index.html     UK Food Markets — markets and festivals
    public/markets/uk-markets.json  UK Food Markets — the UK-wide market list
    src/                          the API
    db/                           database schema and setup notes

Pushing to `main` redeploys the live site automatically, in about a minute.

**Do not edit the files on Ben's Desktop.** They are snapshots left over from
before the merge. Editing them changes nothing on the site and creates exactly
the drift this merge was done to end.

---

## First, work out which kind of update this is

**Content** — a new recipe, a market that has changed its
dates. This belongs in the **database**, added through the site itself. No file
needs editing and no repository access is needed.

**Design or behaviour** — layout, a new feature, a bug, restyling. This belongs
in the **repository**, as a change to a file under `public/` or `src/`.

Most requests are content. Reach for a file edit only when the request is
genuinely about how the site works rather than what is on it.

---

## If your project cannot reach GitHub

Most chat projects cannot. That is fine — the job is to produce correct content
and hand it over, not to pretend to have published it.

**Do not tell Ben the site has been updated.** Say what you have produced and
what he needs to do with it. Getting this wrong is worse than useless: he will
believe a recipe is saved when it is not.

Give him the content in the format below, then one line telling him how to
apply it.

### How Ben applies it

1. **Through the site.** Open the relevant page and use its own form — `+ Add`
   on the recipe book. Best for a
   single item. It syncs to the database on its own.
2. **Hand it to the myonlinehome project**, which has repository access and can
   push the change directly. Best for several items at once, or anything that
   needs a file edited.
3. **GitHub's web editor**, for a one-off text fix he is comfortable making
   himself.

---

## Recipe format

A recipe is a JSON object in the array in `public/recipes/recipes.json`, one
object per line (shown wrapped here). It is JSON, not JavaScript: double quotes,
no trailing comma after the last recipe.

```json
{"id":"kebab-case-id","section":"beef","course":"handheld","protein":"beef","title":"Full Recipe Title","category":"beef",
 "serves":"2–3","time":"35 mins","calories":"640",
 "description":"One or two sentences for the list view.",
 "ingredients":[{"amount":"250g","item":"macaroni"},{"amount":"1 tsp","item":"Dijon mustard"}],
 "steps":["Step one text.","Step two text."],
 "notes":"Optional tips, substitutions, make-ahead advice."},
```

### `course` and `protein` decide where it appears

The recipe book groups by **course** (the headings) and filters by **protein**
(the main-ingredient chips and the coloured tag on each row). Both are defined
in `public/assets/recipe-kinds.js`.

| `course` | Heading |
|---|---|
| `brunch` | Brunch & toast |
| `small-plates` | Small plates & snacks |
| `handheld` | Sandwiches, wraps & tacos |
| `main` | Mains |
| `side` | Sides |
| `dip` | Dips, sauces & butters |
| `bread` | Breads & doughs |
| `sweet` | Sweet |
| `drink` | Soft drinks — shown on the **Drinks** tab, below the cocktails, not on the Recipes tab |

| `protein` | Meaning |
|---|---|
| `beef`, `pork`, `chicken`, `fish` | The main ingredient (`fish` includes prawns) |
| `veg` | Built on vegetables, beans, cheese or eggs. Not a promise that it is vegetarian — say so in `notes` if it uses meat stock, fish sauce or similar |
| `none` | Sides, dips, breads, sweet things, drinks |

Pick by what the dish *is*: a steak sandwich is `handheld` + `beef`, mac and
cheese is `main` + `veg`, eggs on toast is `brunch`.

### `section` — still required, one of nine values

Older pages (the Jodie page, the cookbook) still read `section`, and the
database column is NOT NULL. Set it from the course and protein:

| If `course` is | `section` |
|---|---|
| `drink` | `soft-drinks` |
| `dip` | `dips` |
| `side` | `sides` |
| `bread` or `sweet` | `baking` |
| `small-plates` | `starters` |
| anything else | the `protein` if it is `beef`, `pork`, `chicken` or `fish`, otherwise `veg` |

The nine valid values are `starters`, `fish`, `beef`, `pork`, `chicken`, `veg`,
`sides`, `dips`, `baking` (plus `soft-drinks`). A recipe without `course` falls
back to its section (starters → small plates, sides → sides, a meat or `veg`
section → mains), so nothing goes missing — but it will likely land under the
wrong heading. Always set `course` and `protein`.

`category` is not used for grouping. Set it to the same value as `section`.

### The rest of the fields

- **id** — lowercase, hyphens, derived from the title, no filler words.
  "Gambas al ajillo with crusty bread" → `gambas-al-ajillo`. Must be unique.
- **serves** — `2`, `4–6`. En-dash for ranges, not a hyphen.
- **time** — total time, `—` if unknown.
- **calories** — per serving, optional, digits only as a string.
- **ingredients** — `amount` concise (`250g`, `2 tbsp`, `pinch`, `to taste`);
  `item` lowercase and descriptive (`Gruyère, grated`).
- **steps** — active imperative, "Cook the pasta…". Do not number them; they
  are numbered automatically.
- **description** — describe the dish directly. Never "This recipe features…".
- **notes** — optional. Omit the field entirely rather than leaving it empty.
- **photos** — optional, `[{"src":"/recipes/photos/<id>-1.jpg","caption":"Optional"}, …]`.
  The **first** photo is the main one, shown at the top of the recipe (the list
  itself shows no photos). Photo files have to be committed to `public/recipes/photos/`, so this needs repository access.
- **noRecipe: true** — a placeholder for a dish with no recipe yet. Include
  only when true.

---

## One rule that catches people out

The recipe book works like this: the **file**
holds the original content, and the **database** holds anything Ben has added,
edited or deleted on the site. Where both have the same item, **the database
wins**.

So if a recipe has ever been edited or deleted through the site, changing it in
the file does nothing visible — the database row overrides it. When Ben asks
for a change to an existing recipe, ask whether he has edited that one on the
site. If he has, or if he does not know, the change has to go to the database
rather than the file.

New recipes are unaffected. This only bites on ones already touched.

---

## Things not to do

- Do not reference the deleted repositories, or the local Desktop files.
- Do not use the old category list. It is the single most likely way to make a
  recipe vanish.
- Do not claim the site has been updated unless the change actually reached
  `brglawman-lab/myonlinehome` or the database.
- Do not add a recipe that already exists — check the title first. If a
  `noRecipe: true` placeholder exists, replace it rather than adding a second
  entry.

## Photos: the small copies

Lists and the home page load small copies, so a page of photos stays quick.

- **Recipe photos.** For each `public/recipes/photos/<name>.jpg`, save a copy 480px
  wide (JPEG, quality about 78) as `public/recipes/photos/thumb/<name>.jpg`. If it
  is missing the page falls back to the full photo, so nothing breaks.
- **Gallery photos.** For each `public/gallery/photos/<name>.jpg`, save a copy 1200px
  wide (900px for a portrait) as `public/gallery/photos/small/<name>.jpg`. A missing
  one falls back to the full photo.
- **Home page.** The daily photograph comes from `HEROES` in `public/index.html`,
  with 1800px and 1000px copies in `public/assets/home/`.
- **Link previews.** Each public page names a 1200 × 630 picture in
  `public/assets/og/` (`og:image`). A shared recipe uses its own photo.

## Search engines

`public/sitemap.xml` lists the public pages; add any new one. `public/robots.txt`
points to it.
