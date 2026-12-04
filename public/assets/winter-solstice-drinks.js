/* The Winter Solstice drinks, for the guest menu at /recipes/winter-solstice/.
 * The menu lists FINAL.picks in order; each drink's icon opens its recipe.
 *
 * Each recipe makes one batch of `serves`. An ingredient is an amount `n` in
 * `unit` 'ml' or 'g', a count when unit is '' (`one` is the singular), or
 * 'pinch'. On the menu each drink shows `menuName` (or `name`), the `taste`
 * line and `spec`, its ingredients; the recipe book shows `name` and `spec`. The other
 * fields (kind, stock, bottle, key and so on) were used by the retired
 * Christmas Bar planner and are harmless.
 *
 * Used by /recipes/winter-solstice/ (the menu), the Drinks tab of /recipes/
 * (the recipes) and /recipes/bar-stock/ (the Winter Solstice stock list).
 *
 * Usage: <script src="/assets/winter-solstice-drinks.js"></script> -> window.XMAS
 */
(function () {
  const DRINKS = [
  { id: 'cider', name: 'Mulled Cider', role: 'On arrival', tint: '#F6E0C8',
    tag: 'Warm mugs as the coats come off',
    blurb: 'Dry cider, a splash of spiced rum, clementines and spices, kept warm in the slow cooker so people help themselves.',
    menuName: 'Mulled Cider',
    taste: 'Warm apple, clementine and sweet spice',
    spec: 'dry cider \u00b7 spiced rum \u00b7 clementine \u00b7 cinnamon \u00b7 clove \u00b7 star anise',
    serves: 9, keeps: 'Same evening', ahead: '2 hours before', work: 'Ladle', where: 'Slow cooker',
    ingredients: [
      { key: 'cider', item: 'dry cider', n: 2000, unit: 'ml', kind: 'bar', bottle: 500 },
      { key: 'spiced-rum', item: 'spiced rum or brandy', n: 200, unit: 'ml', kind: 'bar', bottle: 700 },
      { key: 'clementines', item: 'clementines', one: 'clementine', n: 2, unit: '', kind: 'fresh' },
      { key: 'cloves', item: 'cloves', one: 'clove', n: 6, unit: '', kind: 'cupboard' },
      { key: 'cinnamon', item: 'cinnamon sticks', one: 'cinnamon stick', n: 2, unit: '', kind: 'cupboard' },
      { key: 'star-anise', item: 'star anise', one: 'star anise', n: 4, unit: '', kind: 'cupboard' },
      { key: 'ginger', item: 'fresh ginger', n: 30, unit: 'g', kind: 'fresh' },
      { key: 'brown-sugar', item: 'light brown sugar', n: 50, unit: 'g', kind: 'cupboard' },
    ],
    steps: ['Stud the clementines with the cloves and slice the ginger.', 'Put everything in the Possiblecooker on slow cook, low, for 1½–2 hours, then switch to keep-warm.', 'Do not let it boil, or the alcohol cooks off and the spices turn bitter.'],
    serve: 'Ladle into mugs.',
    score: 3 },
  { id: 'margarita', name: 'Clementine-Salt Margarita', role: 'With dinner', tint: '#E3EFD6',
    tag: 'The house favourite, by the jug',
    menuName: 'Midwinter Margarita',
    taste: 'Sharp lime and tequila, with a salted clementine rim',
    spec: 'blanco tequila \u00b7 Cointreau \u00b7 fresh lime \u00b7 clementine salt \u00b7 garden rosemary',
    blurb: 'The usual margarita, mixed by the jug. The festive part is the glass: a rim of flaky salt mixed with clementine zest, and a sprig of rosemary from the garden.',
    serves: 10, keeps: 'Same day', ahead: 'Morning of serving', work: 'Rim the glass, pour', where: 'Fridge, in a jug',
    ingredients: [
      { key: 'tequila', item: 'blanco tequila', n: 500, unit: 'ml', kind: 'bar', stock: 'tequila', bottle: 700 },
      { key: 'cointreau', item: 'Cointreau', n: 250, unit: 'ml', kind: 'bar', stock: 'cointreau', bottle: 700 },
      { key: 'limes', item: 'limes', one: 'lime', n: 10, unit: '', kind: 'fresh', note: 'for 250ml juice, plus wedges for the rims' },
      { key: 'agave', item: 'agave syrup', n: 50, unit: 'ml', kind: 'cupboard' },
      { key: 'water', item: 'cold water', n: 150, unit: 'ml', kind: 'tap' },
      { key: 'salt-rim', item: 'flaky sea salt', n: 30, unit: 'g', kind: 'cupboard', stock: 'salt', note: 'for the rims' },
      { key: 'clementines', item: 'clementines', one: 'clementine', n: 2, unit: '', kind: 'fresh', note: 'zest for the salt' },
      { key: 'rosemary', item: 'rosemary sprigs', one: 'rosemary sprig', n: 10, unit: '', kind: 'cupboard', note: 'from the garden' },
    ],
    steps: ['Make the clementine salt: mix the salt with the finely grated zest of the clementines and spread it on a plate to dry for an hour. It keeps a few days in a jar.', 'Juice the limes.', 'Mix the tequila, Cointreau, lime juice, agave syrup and water in a jug and keep it in the fridge.'],
    serve: 'Run a lime wedge round the rim of a glass and dip it in the clementine salt. Fill with ice, pour about 120ml from the jug and add a rosemary sprig.',
    score: 2 },
  { id: 'espresso', name: 'Christmas Espresso Martini', role: 'After dinner', tint: '#EADBCB',
    tag: 'Fresh nutmeg on a proper foam',
    menuName: 'Christmesso',
    taste: 'Rich coffee, lightly sweet, finished with fresh nutmeg',
    spec: 'vodka \u00b7 coffee liqueur \u00b7 espresso \u00b7 nutmeg',
    blurb: 'Vodka, coffee liqueur and cold espresso with a little sugar syrup, finished with freshly grated nutmeg. The only batch that needs shaking, at about 15 seconds a drink.',
    serves: 10, keeps: '4 days', ahead: '4 days before', work: 'Shake each drink', where: 'Fridge',
    ingredients: [
      { key: 'vodka', item: 'vodka', n: 400, unit: 'ml', kind: 'bar', stock: 'vodka', bottle: 700 },
      { key: 'coffee-liqueur', item: 'coffee liqueur', n: 250, unit: 'ml', kind: 'bar', stock: 'coffee-liqueur', bottle: 700 },
      { key: 'coffee', item: 'espresso or cold-brew concentrate', n: 300, unit: 'ml', kind: 'cupboard', stock: 'coffee' },
      { key: 'caster-sugar', item: 'caster sugar', n: 50, unit: 'g', kind: 'cupboard', stock: 'caster-sugar', note: 'for 50ml sugar syrup' },
      { key: 'nutmeg', item: 'whole nutmeg', one: 'whole nutmeg', n: 1, unit: '', kind: 'cupboard', stock: 'nutmeg', fixed: true, note: 'grated over each drink' },
    ],
    steps: ['Make the sugar syrup: dissolve the sugar in 50ml hot water and let it cool.', 'Brew the espresso and let it cool.', 'Mix the vodka, coffee liqueur, espresso and sugar syrup, and keep it in the fridge.'],
    serve: 'Shake 100ml hard with ice, strain into a coupe and grate nutmeg over the foam.',
    score: 3 },
  { id: 'penicillin', name: 'Penicillin', role: 'On request', tint: '#F5E3B8', toOrder: true,
    tag: 'Shaken to order for the whisky drinkers',
    menuName: 'Penicillin',
    taste: 'Honey, lemon and fresh ginger, with a hint of peat smoke',
    spec: 'blended Scotch \u00b7 lemon \u00b7 house honey-ginger \u00b7 Islay malt',
    blurb: 'Scotch shaken with lemon and a honey-ginger syrup, with a float of smoky Islay malt on top. The syrup is made ahead in a big batch, so each drink takes a minute.',
    serves: 6, keeps: 'Syrup keeps 2–3 weeks', ahead: 'Syrup 2 days before', work: 'Shake each drink', where: 'Syrup in the fridge',
    ingredients: [
      { key: 'scotch', item: 'Scotch whisky', n: 300, unit: 'ml', kind: 'bar', stock: 'scotch', bottle: 700, note: 'a blend or Glen Moray 12' },
      { key: 'islay', item: 'Islay single malt', n: 45, unit: 'ml', kind: 'bar', stock: 'islay', bottle: 700, note: 'for the float' },
      { key: 'lemons', item: 'lemons', one: 'lemon', n: 4, unit: '', kind: 'fresh', note: 'for 120ml juice' },
      { key: 'honey', item: 'honey', n: 300, unit: 'g', kind: 'cupboard', stock: 'honey', fixed: true, syrup: true, note: 'for the syrup' },
      { key: 'ginger', item: 'fresh ginger', n: 150, unit: 'g', kind: 'fresh', fixed: true, syrup: true, note: 'for the syrup' },
    ],
    steps: ['Make the honey-ginger syrup: simmer the honey, 250ml water and the sliced ginger for 10 minutes, then leave it to steep for 20 minutes. Strain, bottle and keep it in the fridge. It makes about 450ml, enough for about 20 Penicillins.', 'For each drink, shake 50ml Scotch, 20ml lemon juice and 20ml honey-ginger syrup hard with ice.'],
    serve: 'Strain over a large ice cube in a rocks glass, then pour 7.5ml Islay malt slowly over the back of a spoon so it floats on top.',
    score: 1 },
  ];

  const FINAL = { picks: ['cider', 'margarita', 'espresso', 'penicillin'] };

  /* How many batches of each to make for the weekend (6 people: cider on the
   * arrival night, margarita jugs on two nights in). The bar stock page's
   * Winter Solstice section totals the ingredients from these. */
  const BATCHES = { cider: 1.5, margarita: 2.5, espresso: 1, penicillin: 1 };
  const ICE_KG = { margarita: 1.5, espresso: 1, penicillin: 1 };   // per batch, plus 1kg spare

  /* Everything needed for the batches above, merged across drinks:
   * [{key, label, qty, sub, kind, stock, for: [menu names]}]. Scaled amounts
   * add up; `fixed` ones (a syrup batch, a nutmeg) count once. */
  function stockList() {
    const byId = Object.fromEntries(DRINKS.map(d => [d.id, d]));
    const map = new Map();
    for (const id of FINAL.picks) {
      const d = byId[id], m = BATCHES[id] || 1;
      if (!d) continue;
      for (const ing of d.ingredients) {
        if (ing.kind === 'tap' || ing.kind === 'made') continue;
        const cur = map.get(ing.key) || { key: ing.key, item: ing.item, one: ing.one, unit: ing.unit, kind: ing.kind, stock: ing.stock, bottle: ing.bottle, scaled: 0, fixedMax: 0, for: [] };
        if (ing.fixed) cur.fixedMax = Math.max(cur.fixedMax, ing.n); else cur.scaled += ing.n * m;
        const who = d.menuName || d.name;
        if (!cur.for.includes(who)) cur.for.push(who);
        map.set(ing.key, cur);
      }
    }
    const ice = FINAL.picks.reduce((t, id) => t + (ICE_KG[id] || 0) * (BATCHES[id] || 1), 0);
    if (ice) map.set('ice', { key: 'ice', item: 'ice', unit: 'kg', kind: 'fresh', scaled: Math.ceil(ice + 1), fixedMax: 0, for: ['everything served cold'] });
    const size = (ml) => ml === 1000 ? '1 litre' : ml === 500 ? '500ml' : (ml / 10) + 'cl';
    const order = { bar: 0, fresh: 1, cupboard: 2 };
    return [...map.values()].map(it => {
      const total = it.scaled + it.fixedMax;
      let qty, sub = '', label = it.item;
      if (it.unit === 'kg') { qty = total + 'kg'; sub = Math.ceil(total / 2) + ' \u00d7 2kg bags'; }
      else if (it.unit === 'pinch') qty = 'a pinch';
      else if (it.unit === 'ml' || it.unit === 'g') {
        const r = it.unit === 'g' ? Math.ceil(total / 5) * 5 : Math.round(total / 5) * 5;
        qty = it.unit === 'ml' && r >= 1000 ? (r / 1000).toLocaleString('en-GB', { maximumFractionDigits: 2 }) + ' litres' : r + it.unit;
        if (it.bottle) { const b = Math.ceil(r / it.bottle); sub = b + ' \u00d7 ' + size(it.bottle) + ' bottle' + (b === 1 ? '' : 's'); }
      } else { const c = Math.ceil(total); qty = String(c); if (c === 1 && it.one) label = it.one; }
      return { key: it.key, label, qty, sub, kind: it.kind, stock: it.stock || null, for: it.for };
    }).sort((a, b) => (a.key === 'ice') - (b.key === 'ice') || order[a.kind] - order[b.kind] || a.label.localeCompare(b.label));
  }

  window.XMAS = { DRINKS, FINAL, BATCHES, stockList };
})();
