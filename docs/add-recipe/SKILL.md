---
name: add-recipe
description: >
  Use this skill any time Ben wants to add, update, or fill in a recipe in the Recipe Book
  at myonlinehome.co.uk/recipes. Trigger whenever the user says things like "add this recipe
  to my recipe book", "save this recipe", "update the recipe book", "fill in the recipe for X", or
  pastes a recipe they developed in Claude Chat. Also trigger if the user asks to add a "no recipe
  saved" placeholder for a dish they haven't developed yet.
---

# Add a recipe to the Recipe Book

## Where the recipe book actually is

The recipe book is a page on Ben's website:

    live    https://myonlinehome.co.uk/recipes/
    source  brglawman-lab/myonlinehome → public/recipes/recipes.json

**The old locations are dead.** The `RecipeBook` and `chef-claude-recipes`
repositories have been deleted, and `Desktop\Claude\Chef Claude\Chef Claude —
Recipe Book.html` is a stale snapshot. Editing any of them changes nothing.

Recipes live in `public/recipes/recipes.json`: a JSON array, one recipe object
per line. The recipe book page (`public/recipes/index.html`) loads it at start-up
as `DEFAULT_RECIPES`, and the Meal Builder, Jodie, Food Storage, the dashboard
and the cookbook read the same file. (Recipes used to be written straight into
`index.html`; they are not there any more.)

## Before editing the file: check which layer the recipe is in

The page has two sources. `recipes.json` holds the seed recipes. A **database** holds anything Ben has added, edited or deleted through
the site. Where both have a recipe with the same id, **the database wins**.

- **Adding a new recipe** — edit the file, or use the site's `+ Add` form.
  Either works.
- **Changing an existing recipe** — ask whether Ben has edited that recipe on
  the site. If he has, or does not know, a file edit will be silently
  overridden and the change must go to the database instead.

Check by fetching `https://myonlinehome.co.uk/api/recipes` — anything listed
there is in the database and overrides the file.

## Recipe object format

One line per recipe in the file (wrapped here for reading):

```json
{"id":"kebab-case-id","section":"beef","course":"handheld","protein":"beef","title":"Full Recipe Title","category":"beef",
 "serves":"2–3","time":"35 mins","calories":"640",
 "description":"One or two sentences for the list view.",
 "ingredients":[{"amount":"250g","item":"macaroni"},{"amount":"1 tsp","item":"Dijon mustard"}],
 "steps":["Step one text.","Step two text."],
 "notes":"Optional tips, substitutions, make-ahead advice.",
 "storage":{"fridge":"Up to 3 days, sealed container.","freezer":"Freezes well for up to 3 months.","reheat":"Microwave 2 mins, or oven 15 mins at 180°C."}},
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

### Other fields

- **id** — lowercase, hyphens, from the title, filler words dropped.
  "Gambas al ajillo with crusty bread" → `gambas-al-ajillo`. Must be unique.
- **serves** — `2`, `4–6`. En-dash for ranges.
- **time** — total time, `—` if unknown.
- **calories** — per serving, optional, digits as a string.
- **ingredients** — `amount` concise (`250g`, `2 tbsp`, `pinch`, `to taste`);
  `item` lowercase and descriptive (`Gruyère, grated`).
- **steps** — active imperative. Do not number them; they are auto-numbered.
- **description** — describe the dish directly, never "This recipe features…".
- **notes** — omit the field entirely rather than leaving it empty.
- **photos** — optional, `[{"src":"/recipes/photos/<id>-1.jpg","caption":"Optional"}, …]`.
  The **first** photo is the main one, shown at the top of the recipe when
  it is opened (the list shows no photos) and in the cookbook. Commit the files to `public/recipes/photos/`, named
  `<recipe-id>-1.jpg`, `-2.jpg`…, resized to ~1600px on the long edge.
  Omit the field when there are no photos.
- **noRecipe: true** — placeholder for a dish with no recipe yet. Include only
  when true, alongside empty `ingredients:[]` and `steps:[]`.
- **storage** — optional `{fridge, freezer, reheat}` object with specific
  storage/reheating advice for this dish. **Omit it entirely unless Ben gives
  you specific guidance to record** (e.g. "this only keeps a day" or "reheats
  badly, best fresh") — every recipe without one already gets sensible
  category-based default advice (see `defaultStorageAdvice()` in
  `public/recipes/index.html`), so an omitted field is not a gap. Any of the
  three keys can be set alone; the others still fall back to the default.

## Workflow

1. Read `public/recipes/recipes.json`.
2. Search for the title and a likely id. If a `noRecipe: true` placeholder
   exists, **replace that object** rather than adding a second entry.
3. Parse the recipe from what Ben gave you. Ask about anything ambiguous —
   quantities and timings especially — rather than inventing it.
4. Insert the object before the closing `]`, keeping one object per line and
   the comma placement correct. It is **JSON**, not JavaScript: double-quoted
   keys and strings, no trailing comma after the last recipe, no comments.
5. Check the file still parses: `node -e "JSON.parse(require('fs').readFileSync('public/recipes/recipes.json','utf8'))"`
   catches a stray comma or quote immediately.
6. Add a `MEAL_TAGS` entry for the new recipe in
   `public/recipes/combinator/index.html` — see below. Optional, but a recipe
   without one is treated as going with anything.
7. Commit and push to `main`. Cloudflare redeploys in about a minute.
8. Verify on the live page: the header count should have gone up by one, the
   recipe should appear under the right heading, and its main-ingredient chip
   should find it. A `drink` recipe is the exception: it is not counted on the
   Recipes tab, and appears under Soft Drinks on the Drinks tab instead.

## Tagging it for the Meal Builder

`/recipes/combinator/` builds meals out of the same recipes. It reads them
straight from `public/recipes/recipes.json`, so a new recipe appears there with
no extra work — but untagged it falls back to its `course` for a course role
and pairs as cuisine `neutral`, meaning it will be offered alongside anything.

To do better, add one line to `MEAL_TAGS` in
`public/recipes/combinator/index.html`:

```js
'yogurt-flatbreads':  { roles:['bread','side'], cuisine:'levantine' },
```

- **roles** — any of `starter`, `main`, `side`, `bread`, `sweet`, `drink`.
  More than one is fine.
- **cuisine** — `british`, `french`, `american`, `mexican`, `levantine`,
  `spanish`, `italian`, `asian`, `med`, or `neutral` for something that
  genuinely goes anywhere. Do not reach for `neutral` out of indecision; it
  makes the pairings worse.
- **family** — optional starch or main ingredient (`potato`, `rice`, `pasta`,
  `corn`, `prawn`). Two dishes with the same family are never served together.
- **hasBread: true** — a sandwich, wrap or taco, so no bread course is offered
  beside it.
- **whole: true** — a complete plate on its own; a side is marked optional.
- **avoid: ['id', …]** — never serve with these.

If the recipe has an obviously right partner already in the book, add it to
`SIGNATURE` too, keyed on the main:

```js
'shawarma-roast-chicken': ['yogurt-flatbreads','smooth-hummus'],
```

That is what produces "A natural fit with Shawarma Roast Chicken with Slaw"
rather than a merely compatible guess.

## Style

- **description** — punchy, one or two sentences.
- **steps** — complete sentences, one action or closely-related group each.
- **notes** — what Ben has actually found useful: substitutions, make-ahead,
  what goes wrong.
- Straight quotes inside JavaScript strings; escape any apostrophe.
- En-dash for ranges (`2–3`, `230–250°C`), em-dash in prose.

## Careful when patching this file

The page also contains cocktail, seasonal-produce and foraging sections whose
render functions reuse identical helper names and SVG strings. An anchor that
looks unique across the file often is not. Slice out the target function body
first, patch inside it, then splice it back.
