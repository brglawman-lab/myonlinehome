/* How recipes are grouped. Shared by the recipe book (/recipes/), the Meal
 * Builder (/recipes/combinator/) and the admin recipe list (/admin/recipes/).
 *
 * Every recipe has two independent fields:
 *
 *   course   what kind of dish it is — decides which heading it sits under.
 *   protein  its main ingredient — the filter chips and the coloured tag.
 *            'none' for things with no main ingredient to speak of (sides,
 *            dips, breads, sweet things, drinks).
 *
 * `veg` means the dish is built on vegetables, beans, cheese or eggs rather
 * than meat or fish. It is not a promise that the dish is vegetarian: a few
 * use chicken stock, fish sauce or Worcestershire sauce. Check the recipe.
 *
 * The older `section` field is still stored and still read by the Jodie page,
 * the cookbook and the storage guidance, so it must stay one of the nine
 * values below. New and edited recipes get it from legacySection(). Recipes
 * without course/protein (database rows written before December 2026, or
 * anything else that only knows about sections) fall back to their section.
 */
(function () {
  const COURSES = [
    { id: 'brunch',       label: 'Brunch & toast',            short: 'Brunch' },
    { id: 'small-plates', label: 'Small plates & snacks',     short: 'Small plates' },
    { id: 'handheld',     label: 'Sandwiches, wraps & tacos', short: 'Sandwiches & tacos' },
    { id: 'main',         label: 'Mains',                     short: 'Mains' },
    { id: 'side',         label: 'Sides',                     short: 'Sides' },
    { id: 'dip',          label: 'Dips, sauces & butters',    short: 'Dips & sauces' },
    { id: 'bread',        label: 'Breads & doughs',           short: 'Breads' },
    { id: 'sweet',        label: 'Sweet',                     short: 'Sweet' },
  ];
  /* Shown on the Drinks tab, below the cocktails, not on the Recipes tab. */
  const DRINK_COURSES = [
    { id: 'drink', label: 'Soft drinks', short: 'Soft drinks' },
  ];
  const ALL_COURSES = COURSES.concat(DRINK_COURSES);

  const PROTEINS = [
    { id: 'beef',    label: 'Beef' },
    { id: 'pork',    label: 'Pork' },
    { id: 'chicken', label: 'Chicken' },
    { id: 'fish',    label: 'Fish' },
    { id: 'veg',     label: 'Veg' },
  ];
  const NO_PROTEIN = 'none';

  /* The nine values the `section` field may hold. */
  const SECTIONS = ['starters', 'fish', 'beef', 'pork', 'chicken', 'veg', 'sides', 'dips', 'baking', 'soft-drinks'];

  const COURSE_IDS = ALL_COURSES.map(c => c.id);
  const PROTEIN_IDS = PROTEINS.map(p => p.id).concat(NO_PROTEIN);

  const COURSE_FROM_SECTION = {
    starters: 'small-plates', sides: 'side', dips: 'dip', baking: 'sweet', 'soft-drinks': 'drink',
    beef: 'main', pork: 'main', chicken: 'main', fish: 'main', veg: 'main',
  };
  const MEATS = ['beef', 'pork', 'chicken', 'fish'];

  function courseOf(r) {
    if (r && COURSE_IDS.includes(r.course)) return r.course;
    return (r && COURSE_FROM_SECTION[r.section]) || 'main';
  }
  /* A protein id, or null for none/unknown. */
  function proteinOf(r) {
    if (r && PROTEIN_IDS.includes(r.protein)) return r.protein === NO_PROTEIN ? null : r.protein;
    if (!r) return null;
    if (MEATS.includes(r.section)) return r.section;
    if (r.section === 'veg') return 'veg';
    return null;
  }
  function isDrink(r) { return courseOf(r) === 'drink'; }
  function courseLabel(id) { const c = ALL_COURSES.find(x => x.id === id); return c ? c.label : 'Other'; }
  function proteinLabel(id) { const p = PROTEINS.find(x => x.id === id); return p ? p.label : ''; }

  /* The `section` value for a course and protein, for the pages that still
   * read sections. */
  function legacySection(course, protein) {
    switch (course) {
      case 'drink': return 'soft-drinks';
      case 'dip': return 'dips';
      case 'side': return 'sides';
      case 'bread': case 'sweet': return 'baking';
      case 'small-plates': return 'starters';
    }
    return MEATS.includes(protein) ? protein : 'veg';
  }

  /* A database row for a recipe that is also in recipes.json may predate the
   * course and protein fields. It keeps the file's values rather than falling
   * back to its section. */
  function fillFromSeed(row, seed) {
    if (!row || !seed) return row;
    const needCourse = !COURSE_IDS.includes(row.course) && COURSE_IDS.includes(seed.course);
    const needProtein = !PROTEIN_IDS.includes(row.protein) && PROTEIN_IDS.includes(seed.protein);
    if (!needCourse && !needProtein) return row;
    const out = Object.assign({}, row);
    if (needCourse) out.course = seed.course;
    if (needProtein) out.protein = seed.protein;
    return out;
  }

  window.RecipeKinds = {
    COURSES, DRINK_COURSES, ALL_COURSES, PROTEINS, NO_PROTEIN, SECTIONS,
    courseOf, proteinOf, isDrink, courseLabel, proteinLabel, legacySection, fillFromSeed,
  };
})();
