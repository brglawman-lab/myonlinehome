/* The Christmas Bar's drinks — shared by /recipes/christmas-drinks/ (the
 * planner: quiz, stock list, prep plan) and /recipes/winter-solstice/ (the
 * guest menu, which lists FINAL.picks and opens each recipe).
 *
 * Each recipe makes one batch of `serves`. Ingredient `kind`:
 *   bar      a bottle; ticked if /api/bar-stock has `stock`, else to buy
 *   fresh    always bought fresh
 *   cupboard probably in the cupboard; ticked if bar stock has `stock`, else "check"
 *   tap      water: shown in the recipe, left off the stock list
 * `n` is an amount in `unit` 'ml' or 'g', a count when unit is '', or 'pinch'.
 * `bottle` (ml) turns a total into bottles. `key` merges the same ingredient
 * across drinks. `fixed` amounts don't scale with the batch; where two drinks
 * share one fixed batch (a syrup) the larger is counted once. `spec` is the
 * one-line ingredient list on the guest menu.
 *
 * Usage: <script src="/assets/christmas-drinks.js"></script> → window.XMAS
 */
(function () {
  const DRINKS = [
  { id: 'cider', name: 'Mulled Cider', role: 'On arrival', tint: '#F6E0C8',
    tag: 'Warm mugs as the coats come off',
    blurb: 'Dry cider, a splash of spiced rum, clementines and spices, kept warm in the slow cooker so people help themselves.',
    spec: 'Cider, spiced rum, clementine, winter spices',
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
    spec: 'Blanco tequila, Cointreau, lime, clementine salt',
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
    spec: 'Vodka, coffee liqueur, espresso, grated nutmeg',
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
    spec: 'Scotch, lemon, honey-ginger, Islay float',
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
  { id: 'paloma', name: 'Paloma', role: 'With dinner', tint: '#FBE1E4',
    tag: 'The margarita’s winter cousin',
    blurb: 'Tequila, fresh pink grapefruit and lime, topped with soda. Same salty-citrus hit as a margarita, using fruit that is at its best in December.',
    serves: 10, keeps: '48 hours', ahead: 'Morning of serving', work: 'Pour, top with soda', where: 'Fridge',
    ingredients: [
      { key: 'tequila', item: 'blanco tequila', n: 500, unit: 'ml', kind: 'bar', stock: 'tequila', bottle: 700 },
      { key: 'grapefruit', item: 'pink grapefruits', one: 'pink grapefruit', n: 3, unit: '', kind: 'fresh', note: 'for 400ml juice' },
      { key: 'limes', item: 'limes', one: 'lime', n: 5, unit: '', kind: 'fresh', note: 'for 125ml juice' },
      { key: 'agave', item: 'agave syrup', n: 75, unit: 'ml', kind: 'cupboard' },
      { key: 'salt', item: 'flaky sea salt', n: 1, unit: 'pinch', kind: 'cupboard', stock: 'salt', fixed: true },
      { key: 'soda', item: 'soda water', n: 600, unit: 'ml', kind: 'bar', stock: 'soda', bottle: 1000 },
    ],
    steps: ['Juice the grapefruits and limes.', 'Mix the tequila, juices, agave syrup and salt, and keep it in the fridge.'],
    serve: 'Pour 110ml over ice in a tall glass and top with about 60ml soda.',
    score: 2 },
  { id: 'negroni', name: 'Freezer Negroni', role: 'Before dinner', tint: '#F8DADD',
    tag: 'Bottled, frozen, poured',
    blurb: 'Gin, Campari and sweet vermouth with water added for dilution, so it pours straight from the freezer at the right strength. It does not freeze.',
    serves: 10, keeps: 'Weeks', ahead: 'Any time now', work: 'Pour', where: 'Freezer, 1 litre bottle',
    ingredients: [
      { key: 'gin', item: 'gin', n: 300, unit: 'ml', kind: 'bar', stock: 'gin', bottle: 700 },
      { key: 'campari', item: 'Campari', n: 300, unit: 'ml', kind: 'bar', stock: 'campari', bottle: 700 },
      { key: 'sweet-vermouth', item: 'sweet vermouth', n: 300, unit: 'ml', kind: 'bar', stock: 'sweet-vermouth', bottle: 750 },
      { key: 'water', item: 'water', n: 150, unit: 'ml', kind: 'tap' },
      { key: 'clementines', item: 'clementines', one: 'clementine', n: 2, unit: '', kind: 'fresh', note: 'peel for garnish' },
    ],
    steps: ['Mix the gin, Campari, vermouth and water.', 'Bottle it and put it in the freezer.'],
    serve: 'Pour 105ml over one large ice cube and add a strip of clementine peel. For whisky drinkers, make it with bourbon instead of gin: that is a Boulevardier.',
    score: 3 },
  { id: 'punch', name: 'Clarified Milk Punch', role: 'Any time', tint: '#FBF0C8',
    tag: 'The technique project',
    blurb: 'A traditional English Christmas punch: brandy, rum, tea, citrus and spice, clarified through milk until it is completely clear. All the work is done the weekend before.',
    serves: 12, keeps: 'Months', ahead: 'Any time now', work: 'Pour', where: 'Fridge',
    ingredients: [
      { key: 'brandy', item: 'brandy', n: 250, unit: 'ml', kind: 'bar', bottle: 700 },
      { key: 'dark-rum', item: 'dark rum', n: 250, unit: 'ml', kind: 'bar', bottle: 700 },
      { key: 'lemons', item: 'lemons', one: 'lemon', n: 3, unit: '', kind: 'fresh', note: 'zest of 2, plus 100ml juice' },
      { key: 'cinnamon', item: 'cinnamon sticks', one: 'cinnamon stick', n: 1, unit: '', kind: 'cupboard' },
      { key: 'cloves', item: 'cloves', one: 'clove', n: 4, unit: '', kind: 'cupboard' },
      { key: 'star-anise', item: 'star anise', one: 'star anise', n: 1, unit: '', kind: 'cupboard' },
      { key: 'caster-sugar', item: 'caster sugar', n: 150, unit: 'g', kind: 'cupboard', stock: 'caster-sugar' },
      { key: 'tea', item: 'black tea bags', one: 'black tea bag', n: 3, unit: '', kind: 'cupboard', note: 'for 300ml strong tea' },
      { key: 'milk', item: 'whole milk', n: 250, unit: 'ml', kind: 'fresh' },
      { key: 'filters', item: 'coffee filter papers', one: 'coffee filter paper', n: 4, unit: '', kind: 'cupboard', fixed: true },
    ],
    steps: ['Steep the lemon zest and spices in the brandy and rum for 24 hours, then strain.', 'Dissolve the sugar in 300ml hot strong tea and let it cool.', 'Combine the spirits, tea and lemon juice. Pour this mixture into the milk, not the other way round, and leave it 30 minutes to curdle.', 'Strain through a coffee filter, pouring the first cloudy part back through until it runs clear. Bottle and refrigerate.'],
    serve: 'Pour 90ml over ice.',
    score: 1 },
  { id: 'sloe', name: 'Sloe Gin Royale', role: 'Fizz on arrival', tint: '#EFD8E4',
    tag: 'Zero prep, all sparkle',
    blurb: 'Sloe gin topped with cold prosecco. Nothing to batch: just keep the bottles in the fridge. A good backup for any night.',
    serves: 12, keeps: 'Not applicable', ahead: 'No prep', work: 'Pour two bottles', where: 'Fridge for the prosecco',
    ingredients: [
      { key: 'sloe-gin', item: 'sloe gin', n: 300, unit: 'ml', kind: 'bar', bottle: 700 },
      { key: 'prosecco', item: 'prosecco', n: 1500, unit: 'ml', kind: 'bar', stock: 'prosecco', bottle: 750 },
    ],
    steps: ['Chill the prosecco and the sloe gin.'],
    serve: 'Pour 25ml sloe gin into a flute and top with about 100ml prosecco.',
    score: 1.5 },
  { id: 'cordial', name: 'Clementine & Ginger Cordial', role: 'Alcohol-free', tint: '#FDE5C6',
    tag: 'Festive, and nobody misses the booze',
    blurb: 'A spiced clementine and ginger cordial topped with soda, for anyone not drinking. It also makes a good mixer with gin or rum.',
    serves: 11, keeps: '5 days', ahead: '5 days before', work: 'Pour, top with soda', where: 'Fridge',
    ingredients: [
      { key: 'caster-sugar', item: 'caster sugar', n: 150, unit: 'g', kind: 'cupboard', stock: 'caster-sugar' },
      { key: 'ginger', item: 'fresh ginger', n: 50, unit: 'g', kind: 'fresh' },
      { key: 'cinnamon', item: 'cinnamon sticks', one: 'cinnamon stick', n: 1, unit: '', kind: 'cupboard' },
      { key: 'cloves', item: 'cloves', one: 'clove', n: 3, unit: '', kind: 'cupboard' },
      { key: 'clementines', item: 'clementines', one: 'clementine', n: 8, unit: '', kind: 'fresh', note: 'zest of 3, plus 300ml juice' },
      { key: 'lemons', item: 'lemons', one: 'lemon', n: 1, unit: '', kind: 'fresh', note: 'for 50ml juice' },
      { key: 'soda', item: 'soda water', n: 1650, unit: 'ml', kind: 'bar', stock: 'soda', bottle: 1000 },
    ],
    steps: ['Simmer the sugar, 150ml water, sliced ginger, spices and clementine zest for 10 minutes.', 'Cool, add the clementine and lemon juice, and strain into a bottle.'],
    serve: 'Pour 50ml over ice and top with 150ml soda.',
    score: 0 },
];

  /* The line-up chosen for the weekend. The planner applies it once to each
   * browser (its id is remembered there); the guest menu lists these. */
  const FINAL = { id: 'final-2', picks: ['cider', 'margarita', 'espresso', 'penicillin'] };

  window.XMAS = { DRINKS, FINAL };
})();
