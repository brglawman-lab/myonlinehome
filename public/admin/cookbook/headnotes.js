/* Headnotes: the paragraph above each recipe in the Cookbook, by recipe id.
 * They appear only in the Cookbook. A recipe with none falls back to its
 * one-line description from the recipe book.
 *
 *   text  the headnote
 *   name  optional: what the dish is called where it comes from
 *
 * House style: say what is good about the dish, then the one thing that makes
 * or breaks it. Short sentences. Be specific about texture, smell and heat.
 * Where a dish has a home, say so, and use its own name. No invented memories.
 */
const HEADNOTES = {
  /* Small plates */
  'gambas-al-ajillo': { text: 'Prawns, garlic, chilli, a reckless amount of olive oil. In Spain this comes to the table still spitting in a little clay dish. The prawns are lovely, but the oil is the point, so have the bread torn and ready before you turn on the heat.' },
  'tahini-soy-mushroom-bagel': { text: 'Boil the mushrooms first. It sounds wrong and it works: they collapse, the water cooks off, and what is left browns properly instead of stewing. Then butter, garlic, and tahini and soy turned glossy in the pan.' },
  'roast-tomato-whipped-feta-toast': { text: 'An hour in a low oven turns ordinary vine tomatoes sweet and sticky, sitting in their own garlicky oil. Pile them on cold, sharp whipped feta and hot toast, then scatter over chorizo fried until it crackles. Dinner, on bread.' },
  'smooth-hummus': { name: 'حمص', text: 'Whip the tahini and lemon before anything else goes near the bowl. It seizes, looks ruined, then loosens into something pale and airy. That is the whole secret. Finish with good oil and a dusting of paprika.' },
  'addictive-hot-chilli-nuts': { name: 'Cacahuates con chile de árbol', text: 'Cantina food. Peanuts fried with whole garlic cloves and chiles de árbol, roasted with thyme, then hit with lime while they are still hot. Salty, sour, fiery, and gone before the first round is. Make the full 500g.' },
  'devilled-eggs': { text: 'Retro, and better for it. Kewpie makes the filling rich and silky; Dijon and a splash of jalapeño brine stop it being too polite. Three toppings, so everyone gets to have a favourite.' },
  'baked-camembert-chorizo-tomatoes': { text: 'A whole cheese, molten, in a puddle of brick-red chorizo oil and burst tomatoes. Use a snug dish so everything runs together. Put it in the middle of the table, still bubbling, and let people fight over it with bread.' },

  /* From the sea */
  'kewpie-prawn-baguette': { text: 'Sweet prawns, Kewpie, lemon, crisp lettuce, a warm baguette. Nothing to hide behind, so buy decent prawns and dry them well. Sriracha if you like. Eat it straight away, over the sink if necessary.' },
  'salmon-rice-bowls': { text: 'Hot salmon, warm rice, cold pickles. That contrast is what you are after, so get the carrot and cucumber into the vinegar first and give them as long as you can. Avocado for richness, sesame for crunch, Kewpie over the lot.' },
  'thomas-straker-salmon-slaw': { text: 'After Thomas Straker. Skin like glass, flesh just set, and a sharp, creamy slaw underneath to cut through it. Press the fish down when it hits the pan, then leave it alone. The skin will let go when it is ready.' },
  'wild-salmon-beetroot-labneh': { text: 'Deep pink, magenta and white: a plate that looks after itself. Earthy beetroot and peppery rocket under crisp-skinned salmon, with cool labneh to drag everything through. Build it on your biggest platter and let people pull it apart.' },
  'tuna-cannellini-bean-salad': { text: 'Proof that a good lunch can come out of two tins. Creamy beans, meaty tuna, and enough vinegar and capers to wake the whole thing up. Even better once it has sat for ten minutes and the onion has calmed down.' },
  'bbq-salmon-dill-creme-fraiche': { text: 'Smoke and dill were made for salmon. Oil the bars well, start skin side down, and don’t fiddle. The sauce is cold, sharp and green, and improves with a few hours in the fridge, so make it first and forget about it.' },
  'gambas-pil-pil-bbq': { text: 'In Málaga, pil pil is the sound the oil makes: garlic and chilli sizzling around fat prawns. A foil tray with a few holes in it lets the smoke in too. Not remotely traditional. Very good.' },
  'fish-cakes-greek-salad': { text: 'Shop-bought fish cakes. No apology. Get them properly crisp, then give them something fresh to sit on: ripe tomatoes, cucumber, parsley, a sharp dressing and a whole block of feta. Twenty minutes, and it tastes like you tried.' },
  'smoked-mackerel-sour-cream-baguette': { text: 'Mackerel is rich and smoky, so everything else here is sharp or crunchy. Lemon and sour cream to loosen it, raw red onion for bite. No cooking at all, unless you count opening the packet.' },
  'smoked-mackerel-pate-toast': { text: 'Butter the toast while it is too hot to hold, then spread the pâté on thick and cold. That is where the pleasure is. Leave the mackerel in proper flakes: you want to know there is fish in it.' },
  'lemon-caper-linguine-smoked-mackerel': { text: 'A store-cupboard pasta that tastes of somewhere sunnier. Garlic, lemon and capers make the sauce; the mackerel only wants warming through. One bowl gets the fish and one does not, so nobody has to compromise.' },

  /* Beef */
  'beef-short-rib': { text: 'Short ribs start tough and end up spoonable. Red wine, time, and a low oven do the work; you just have to stay out of the way. Make it the day before if you can. The sauce settles, the fat lifts off, and it is better in every way.' },
  'roast-beef-christmas': { text: 'Salt it the night before and leave it uncovered in the fridge. The surface dries, the seasoning goes deep, and the crust you get is worth the forethought. Then trust the thermometer: out at 52°C, and a long rest while you make the gravy.' },
  'steak-peppercorn': { text: 'Bistro food, and nobody has improved on it. A hard sear, a proper rest, then a sauce made in the same pan so none of the good bits are wasted. Cream, pepper, done. You will want chips.' },
  'thomas-straker-burgers': { text: 'After Thomas Straker. Two thin patties, smashed hard on to a ferociously hot pan so the edges go lacy and dark. You need fatty mince, 25–30%. Charred onion, Red Leicester, pickle-garlic sauce. Eat leaning forward.' },
  'rump-steak-ciabatta': { text: 'Rump has more flavour than cuts at twice the price, and it repays you for resting it. Sweet, jammy onions, smoky chipotle mayo, and Gouda caught at the moment it slumps. Let the bread soak up what the steak gives out.' },
  'sirloin-baguette-caramelised-onion': { text: 'A steak sandwich for the end of a long week. Don’t rush the onions: they should be dark, sticky and almost jam. Tomato and spinach keep it honest. Double Gloucester does not.' },
  'asian-beef-bao': { name: '牛肉包 · niúròu bāo', text: 'Shin of beef, cooked until it gives up, then turned through its own sticky, peppery glaze. The buns should be as soft as pillows. The cucumber is smashed rather than sliced, 拍黃瓜, because the ragged edges hold more dressing. Put it all out and let everyone build their own.' },

  /* Pork */
  'red-pepper-pepperoni-orzotto': { text: 'Orzo cooked like risotto, with half the stirring. Sweet roasted peppers, and pepperoni fried until its edges curl and its fat runs orange into the pan. Loosen it at the end. It should slump on the plate, not stand up.' },
  'smashed-potatoes-pancetta-raclette': { text: 'Raclette is what the Alps eat when it is cold, and they are right. Let the boiled potatoes steam dry before you smash them or they will never crisp. Then pancetta, molten cheese, and cornichons, which are not optional.' },
  'pork-belly-carnitas': { name: 'Tacos de carnitas', text: 'Carnitas come from Michoacán, where the pork is cooked slowly in its own fat until it is tender inside and crisp at the edges. This is a kitchen-sized version, after Thomasina Miers. Wait until the last of the liquid has gone and you hear it start to fry. That is when it gets good.' },
  'chorizo-al-vino': { text: 'Fat little chorizo braised in red wine until the sauce turns glossy and brick red. The roasties are there to mop. Chipotle mayo has no business in a Spanish dish, and it is brilliant.' },
  'caramelised-asian-pulled-pork': { text: 'Pork shoulder left to fall apart in coconut milk, soy and Shaoxing wine, then finished in a dark sugar caramel. Use a heavy pan you can see the bottom of. Take the caramel further than feels comfortable: bitter at the edges is what stops it being sweet.' },
  'marinated-pork-tomahawk-charred-hispi-apple-sage-sauce': { text: 'A chop on the bone with a handle on it. Char the hispi hard, until the outside leaves are black and the middle is sweet, then make the sauce in the same skillet: apple, sage, a glass of wine, everything the pork left behind.' },
  'sticky-asian-pork-belly': { text: 'Cook it slowly the day before and let it go cold. It slices cleanly, and those slices go into a hot pan until the edges catch, then under a sticky lacquer of soy, hoisin and ginger. Eat it as it is, or save it for the bánh mì that follows.' },
  'pork-belly-banh-mi': { name: 'Bánh mì', text: 'France left the baguette in Vietnam, and Vietnam made it better: lighter, crisper, and filled with pickles, herbs and heat. You want a crust that shatters. Rich pork, sharp carrot, cold cucumber, sriracha mayo, and glaze running down your wrist.' },
  'five-spice-roast-pork-belly': { name: '燒肉 · siu yuk', text: 'The roast pork that hangs in Cantonese restaurant windows, done in a domestic oven. The crackling is all in the preparation: prick the skin all over, salt it, dry it, then dry it again. Keep the spice on the meat and off the skin. Then listen for the crunch.' },
  'nduja-fried-eggs': { text: 'Nduja is Calabria’s spreadable salami, mostly pork fat and chilli, and it melts into a fierce red oil the second it hits the pan. Fry eggs in that. Spoon it over as you go until the whites frill and crisp. Buttered toast. Good morning.' },
  'slow-cooker-glazed-gammon': { text: 'Yes, cola. It is sweet, sharp and spiced, which is exactly what salty gammon wants. The slow cooker does the hard part the day before, leaving you the fun: scoring the fat, studding it with cloves, and glazing it until it is dark and shining.' },

  /* Chicken */
  'cajun-chicken-nachos': { text: 'Loaded, properly. Spiced chicken, a beer cheese sauce that gets into every gap, cold soured cream and jalapeños. Build it in layers so there are no dry chips at the bottom. There is no elegant way to eat this.' },
  'cajun-chicken-wraps': { text: 'Get the pan very hot and let the spices catch a little. Charred, smoky chicken against cold lettuce, soft avocado and raw onion. Warm the wraps or they will crack, and roll them tight.' },
  'chicken-caesar': { text: 'The salad was born in Tijuana, and it was always meant to be bold. So: anchovies, a raw-yolk dressing with real punch, whole leaves you can pick up, and hot chicken pulled into its own roasting juices. The croutons should be big enough to be annoying.' },
  'shawarma-roast-chicken': { name: 'شاورما', text: 'Shawarma takes its name from the turning of the spit. No spit here, just a hot oven, spiced yoghurt and a whole bird. Marinate it overnight, roast it until the skin blisters, then shred it while it is too hot to touch. Flatbreads, slaw, hands.' },
  'grilled-herb-chicken-sandwich': { text: 'A barbecue sandwich with some thought behind it. Lemon and herbs in the marinade, garlic in the mayo, Emmental melted under a closed lid. Toast the buns on the grill. Always toast the buns.' },

  /* Noodles */
  'homemade-egg-noodles': { name: '雞蛋麵 · jīdàn miàn', text: 'What separates a Chinese noodle from Italian pasta is a pinch of alkali. Kansui, 鹼水, turns the dough yellow and gives it spring, so the noodles hold their bite in hot broth. The dough will look too dry. It is meant to. Rest it, roll it, and watch it come good.' },
  'crispy-tofu-khao-soi': { name: 'ข้าวซอย', text: 'Chiang Mai in a bowl. Noodles twice, soft below and crisp on top, in a coconut broth stained gold with turmeric and curry. The trick is the fight between rich and sharp, so be generous with the lime and raw onion. Fry the paste until the kitchen smells of nothing else.' },
  'pad-thai': { name: 'ผัดไทย', text: 'Sweet, sour, salty, smoky, and all over in minutes. Cook one batch at a time in the hottest pan you have. Leave the chicken alone for the first ninety seconds and let the noodles catch at the edges. That char is what you have been missing at home.' },
  'pork-belly-ramen': { name: 'ラーメン', text: 'Ramen began as a Chinese noodle soup and became a Japanese obsession. This is the quick, honest kind: a soy and miso broth, springy wheat noodles, green beans with some snap left, and a thick slab of glazed pork belly sinking slowly into it all.' },

  /* From the garden */
  'baked-mac-cheese': { text: 'Gruyère for flavour, cheddar for pull, breadcrumbs for noise. Drain the pasta while it is still too firm, because it carries on in the oven. It should come to the table bubbling at the edges and blistered on top.' },
  'baked-mac-cheese-crowd': { text: 'The same pleasure, for a full table. Bay in the milk, three cheeses, a whole bag of pasta, and a white sauce you can make two days before. All the glory, and you get to sit down with everyone else.' },
  'sundried-tomato-chickpea-stew': { text: 'A tin of chickpeas and a jar of sundried tomatoes, made to work hard. Harissa, Tunisia’s great gift to the store cupboard, brings smoke and slow heat. Better tomorrow, so make too much.' },
  'leek-potato-soup': { text: 'Leeks, potatoes, stock. Nothing clever, and nothing needed. Season it with more confidence than you think and snip over plenty of chives. Crusty bread, cold butter, a wet day.' },
  'chipotle-black-bean-halloumi-tacos': { text: 'Ancho is a dried poblano: dark, raisiny, more warm than hot. Chop it into roughly mashed black beans with garlic and cumin, and pile hot, squeaking halloumi on top. Mexico by way of Cyprus. It makes complete sense in the mouth.' },
  'creamy-harissa-butter-beans': { text: 'Butter beans are the most luxurious thing you can buy in a tin. Let them go soft and creamy in tomato and harissa, stir in yoghurt or cream, and eat them from a bowl with something to scoop.' },
  'harissa-butter-beans-aubergine': { text: 'Brown the aubergine on its own until it is dark, collapsing and smoky. Do not be tempted to simmer it raw. Then fold it through harissa-spiked beans, and finish with cold yoghurt, lemon and a lot of mint.' },
  'spicy-bean-enchiladas': { text: 'Smoky beans rolled up tight, buried in tomato sauce and melted cheese, and baked until the corners go crisp. The corners are the best bit. Take one early and say nothing.' },
  'cheesy-bean-burritos': { text: 'Smash half the beans and leave the rest whole. That gives you a filling that holds together and still has some texture. Then the important part: seal the burrito in a dry, hot pan until it is golden and tight as a drum.' },
  'black-bean-cheddar-quesadillas': { text: 'Fifteen minutes from hungry to happy. Smoky chipotle beans, strong cheddar, and a pan at a steady medium-high: hot enough to crisp the tortilla, not so hot that it burns before the cheese gives in.' },
  'bbq-courgettes-asparagus': { text: 'Early summer, barely interfered with. Cut the courgettes thick so they char outside and stay juicy within. Olive oil, flaky salt, lemon. Give it ten minutes on the grill and get out of its way.' },
  'apple-walnut-tahini-toast': { text: 'Five minutes, one slice. Use a sharp, crisp apple, a Cox or a Braeburn in autumn, because tahini is rich and wants something to push against. Walnuts, cinnamon, a thread of honey.' },

  /* On the side */
  'spiced-red-cabbage': { text: 'Sweet, sour, and dark as velvet. Based on Marco Pierre White’s, with redcurrant jelly for shine. It goes with anything rich and roasted, and it is happiest made a day or two before you need it.' },
  'dauphinois': { text: 'From the Dauphiné, in the south-east of France, where they know what to do with a potato. Thin slices, garlic, cream, and a low oven until it is silk underneath and bronze on top. No shortcuts, and no regrets.' },
  'mash': { text: 'Use a ricer. Dry the potatoes well, add more butter than you would admit to, and stop as soon as it is smooth. Mash is a sauce as much as a side. Treat it like one.' },
  'hash-browns': { text: 'Water is the enemy. Grate the potatoes, wring them out in a clean tea towel until your hands hurt, and then do it once more. After that it is just hot fat and patience.' },
  'roasties': { text: 'Boil them until the edges are ready to fall apart, then shake the pan like you mean it. All that rough fluff turns to crunch. Hot fat, plenty of room, and nobody opening the oven door to have a look.' },
  'dirty-wedges': { text: 'Parboil first. It is the difference between a wedge and a disappointment. Spice them, roast them hard, then finish with a drift of Parmesan and a lot of sriracha mayo. They are called dirty for a reason.' },
  'coconut-rice': { text: 'Fragrant, faintly sweet, and very good at soothing anything with chilli in it. Rinse the rice, shake the tin, and once the lid goes on leave it there. Ten minutes off the heat finishes the job.' },
  'creamed-spinach': { text: 'A steakhouse classic, and rightly so. Squeeze the spinach until it is bone dry before it meets the cream, or you will have soup. Crack in a few eggs and it stops being a side dish altogether.' },
  'bbq-corn-smoky-garlic-butter': { text: 'Corn steams sweetly inside its own husk. Soak it first, cook it over the coals, then peel it back and let the kernels blacken on the bars. Butter while it is hot. Napkins.' },
  'bbq-corn-chipotle-lime-butter': { text: 'Charred corn, smoke, lime: the smell of a street corner in Mexico. Make the butter ahead, roll it into a log, and lay cold slices on the hot cobs so it runs into every row.' },

  /* Dips, butters and sauces */
  'kewpie-sriracha-mayo': { text: 'Two bottles, one bowl. Rich, sweet, hot, and good on almost everything in this book.' },
  'chipotle-mayo': { text: 'Smoke, tang and a slow burn. Chipotles are ripe jalapeños, dried over smoke, and a spoonful changes any sandwich.' },
  'whipped-feta': { text: 'Dry the feta well, then whip it until it is smooth as cream cheese. Salty, lemony, and very hard to leave alone.' },
  'labneh': { name: 'لبنة', text: 'Yoghurt, salt, a cloth and a night in the fridge. The easiest cheese you will ever make. Olive oil and za’atar over the top.' },
  'smoky-garlic-butter': { text: 'Soft enough to slather. Made for corn, but it would be a shame to stop at corn.' },
  'chipotle-lime-butter': { text: 'Keep a log of this in the fridge and you are never far from a good dinner. Slice it cold on to anything hot.' },
  'dill-creme-fraiche': { text: 'Cold, sharp and green. Any fish off a grill will be glad to see it.' },

  /* Bread and baking */
  'yogurt-flatbreads': { text: 'Self-raising flour and yoghurt. No yeast, no proving, no excuse. Roll them thinner than feels right and use a dry, very hot pan, so they puff up and scorch in patches. Eat them while they are too hot to hold.' },
  'classic-pizza-dough': { text: 'Flour, water, salt, yeast. With so little in it, every gram counts, so weigh everything. Give it time, stretch it by hand, never with a rolling pin, and get the oven as hot as it will go. The leopard spots will come.' },
  'cheese-stuffed-arepas': { name: 'Arepas de queso', text: 'Colombia and Venezuela both claim the arepa, and both are worth listening to. These are Felicity Cloake’s: salty cheese worked through the dough for flavour, mozzarella hidden in the middle for drama. Wet hands, hot pan, butter.' },
  'gruyere-dijon-palmiers': { text: 'Named for palm leaves, and mostly butter. Shop-bought pastry, strong mustard, good cheese, rolled up and sliced. Bake them darker than you think. They should shatter, and they will not make it as far as the table.' },
  'lemon-drizzle': { text: 'Mary Berry’s, and you do not argue with Mary Berry. The timing is everything: spoon the topping over while the cake is warm, so the lemon sinks in and the sugar stays on top and sets to a crunch.' },
  'chocolate-black-cherry-torte': { text: 'The Black Forest, without the piping bag. Dense and dark, a crackled top, black cherries running through the middle. Test it near the centre, because the fruit keeps it wet. The cardamom cream is what people will ask you about.' },

  /* Drinks */
  'rhubarb-shrub': { text: 'Shrub comes from the Arabic for drink: fruit, sugar and vinegar, an old way of keeping a harvest. Leave the rhubarb raw and it stays loud, pink and sour. Top it up with fizzy water, or with gin, and don’t feel you have to choose early.' },
};
