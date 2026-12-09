// The drinks menu: classic coffee drinks with a short build sheet each. Picking
// one on a brew fills in the drink layer (name, what goes in, how to make it).

import type { Brewer, DrinkAssembly, MethodKind } from './types';
import { uid } from './util';

export type MenuGroup = 'Milk' | 'Black' | 'Sweet' | 'Cold' | 'Vietnamese';

export interface MenuDrink {
  id: string;
  name: string;
  /** Other names, e.g. the English for a Vietnamese drink. */
  aka?: string;
  group: MenuGroup;
  blurb: string;
  /** The coffee it starts from. */
  coffee: string;
  /** Brew methods that make a good base, best first. */
  methods: MethodKind[];
  ingredients: { item: string; amount?: string }[];
  steps: string[];
  cup?: string;
  /** Steamed milk shows the milk and texture pickers; cold just the milk. */
  milk?: 'steamed' | 'cold';
  /** Worth knowing before you make it. */
  caution?: string;
  /** The caution doesn't apply on this kind of brewer (e.g. sugar in the basket on a lever). */
  safeOn?: 'lever';
}

export const MENU_GROUPS: { key: MenuGroup; title: string }[] = [
  { key: 'Milk', title: 'Milk drinks' },
  { key: 'Black', title: 'Black and long' },
  { key: 'Sweet', title: 'Sweet and treats' },
  { key: 'Cold', title: 'Cold' },
  { key: 'Vietnamese', title: 'Vietnamese coffee' },
];

const ESPRESSO: MethodKind[] = ['espresso'];
const STRONG: MethodKind[] = ['espresso', 'moka'];
const PHIN: MethodKind[] = ['filter', 'moka', 'espresso'];
const PHIN_COFFEE = '20 g dark roast (robusta or a robusta blend is traditional), medium-coarse, in a phin';

export const MENU: MenuDrink[] = [
  // ---- Milk
  {
    id: 'macchiato', name: 'Macchiato', group: 'Milk', blurb: 'Espresso “marked” with a spoon of foam.',
    coffee: 'A single or double shot', methods: ESPRESSO, milk: 'steamed', cup: '90 ml demitasse',
    ingredients: [{ item: 'Milk foam', amount: '1–2 tsp' }],
    steps: ['Pull the shot into a small cup.', 'Spoon a little foam on the middle.'],
  },
  {
    id: 'cortado', name: 'Cortado', aka: 'Gibraltar', group: 'Milk', blurb: 'Equal parts espresso and silky milk.',
    coffee: 'A double shot, about 36 g', methods: ESPRESSO, milk: 'steamed', cup: '120–150 ml glass',
    ingredients: [{ item: 'Steamed milk', amount: '60 ml' }],
    steps: ['Steam the milk with very little air: warm and glossy, not foamy.', 'Pour it into the shot until the glass is about half and half.'],
  },
  {
    id: 'piccolo', name: 'Piccolo', group: 'Milk', blurb: 'A ristretto topped up into a little latte.',
    coffee: 'A ristretto: 18 g in, 20–25 g out', methods: ESPRESSO, milk: 'steamed', cup: '90 ml glass',
    ingredients: [{ item: 'Steamed milk', amount: '60–70 ml' }],
    steps: ['Pull a short ristretto into the glass.', 'Steam latte-style milk (a thin layer of foam) and pour to the top.'],
  },
  {
    id: 'flatwhite', name: 'Flat white', group: 'Milk', blurb: 'Strong and silky, with a thin layer of microfoam.',
    coffee: 'A double shot or double ristretto', methods: ESPRESSO, milk: 'steamed', cup: '160–180 ml cup',
    ingredients: [{ item: 'Steamed milk', amount: '120 ml' }],
    steps: ['Stretch the milk only briefly, for a thin, velvety microfoam.', 'Pour low and steady so the foam stays thin (about 5 mm).'],
  },
  {
    id: 'cappuccino', name: 'Cappuccino', group: 'Milk', blurb: 'Espresso under a thick, airy cap of foam.',
    coffee: 'A double shot', methods: ESPRESSO, milk: 'steamed', cup: '150–180 ml cup',
    ingredients: [{ item: 'Steamed milk', amount: '100–120 ml' }, { item: 'Cocoa (optional)', amount: 'a dusting' }],
    steps: ['Stretch the milk for longer, until it has grown by about a third.', 'Pour, letting a thick layer of foam (1.5–2 cm) settle on top.'],
  },
  {
    id: 'latte', name: 'Latte', group: 'Milk', blurb: 'Mellow and milky, with a thin layer of foam.',
    coffee: 'A double shot', methods: ESPRESSO, milk: 'steamed', cup: '240–300 ml cup or glass',
    ingredients: [{ item: 'Steamed milk', amount: '200 ml' }],
    steps: ['Steam the milk with a short stretch, for about 1 cm of foam.', 'Pour into the shot.'],
  },
  {
    id: 'mocha', name: 'Mocha', group: 'Milk', blurb: 'A latte with chocolate.',
    coffee: 'A double shot', methods: ESPRESSO, milk: 'steamed', cup: '240–300 ml cup',
    ingredients: [{ item: 'Chocolate (melted or sauce)', amount: '15–20 g' }, { item: 'Steamed milk', amount: '180 ml' }],
    steps: ['Stir the chocolate into the hot shot until smooth.', 'Top with latte-style milk.'],
  },
  {
    id: 'conleche', name: 'Café con leche', group: 'Milk', blurb: 'Strong coffee and hot milk, half and half: Spain’s breakfast cup.',
    coffee: 'Moka pot coffee or a double shot', methods: STRONG, milk: 'steamed', cup: '200 ml cup',
    ingredients: [{ item: 'Hot milk', amount: '80–100 ml' }, { item: 'Sugar (optional)', amount: '1 tsp' }],
    steps: ['Heat the milk until steaming; it needn’t be foamed.', 'Pour coffee and milk into the cup in equal amounts.'],
  },

  // ---- Black
  {
    id: 'americano', name: 'Americano', group: 'Black', blurb: 'Espresso lengthened with hot water.',
    coffee: 'A double shot', methods: ESPRESSO, cup: '200–250 ml cup',
    ingredients: [{ item: 'Hot water', amount: '120–180 ml' }],
    steps: ['Pull the shot into the cup.', 'Top up with hot water (just off the boil).'],
  },
  {
    id: 'longblack', name: 'Long black', group: 'Black', blurb: 'Like an americano, but the shot goes on top, keeping its crema.',
    coffee: 'A double shot', methods: ESPRESSO, cup: '200 ml cup',
    ingredients: [{ item: 'Hot water', amount: '100–120 ml' }],
    steps: ['Put the hot water in the cup first.', 'Pull the shot straight on top of it.'],
  },

  // ---- Sweet
  {
    id: 'cubano', name: 'Café Cubano', aka: 'Cafecito', group: 'Sweet', blurb: 'Espresso sweetened with whipped sugar foam (espuma).',
    coffee: 'A single or double shot (moka works too)', methods: STRONG, cup: '90 ml demitasse',
    ingredients: [{ item: 'Demerara or brown sugar', amount: '1–2 tsp' }],
    steps: [
      'Put the sugar in a small jug.',
      'Catch the first few drops of the shot on the sugar and whip hard with a spoon into a pale, thick paste.',
      'Pull the rest of the shot into the cup, stir in the paste, and let the espuma rise to the top.',
    ],
  },
  {
    id: 'cubano-basket', name: 'Café Cubano (sugar in the basket)', group: 'Sweet', blurb: 'Brown sugar on the puck, pulled through with the shot: rich, caramel and crema-heavy.',
    coffee: 'A double shot', methods: ESPRESSO, cup: '90 ml demitasse',
    ingredients: [{ item: 'Fine brown sugar', amount: '1–2 tsp' }],
    steps: [
      'Dose and tamp as normal.',
      'Sprinkle the sugar in an even layer over the puck.',
      'Pull the shot as normal, then rinse the basket and screen straight away.',
    ],
    caution: 'Sugar caramelises inside a pump machine’s group head, shower screen and valves, and can clog them. Only do this on a manual lever (Flair, Robot and similar) that you clean by hand.',
    safeOn: 'lever',
  },
  {
    id: 'conpanna', name: 'Espresso con panna', group: 'Sweet', blurb: 'Espresso with a spoon of whipped cream.',
    coffee: 'A single or double shot', methods: ESPRESSO, cup: '90 ml demitasse',
    ingredients: [{ item: 'Whipped cream', amount: '1 heaped tbsp' }],
    steps: ['Pull the shot.', 'Top with a spoon of softly whipped cream.'],
  },
  {
    id: 'affogato', name: 'Affogato', group: 'Sweet', blurb: 'Hot espresso “drowning” a scoop of ice cream.',
    coffee: 'A single or double shot', methods: STRONG, cup: 'Small glass or bowl',
    ingredients: [{ item: 'Vanilla ice cream', amount: '1 scoop' }],
    steps: ['Put the ice cream in the glass.', 'Pour the hot shot over it and eat straight away.'],
  },

  // ---- Cold
  {
    id: 'icedlatte', name: 'Iced latte', group: 'Cold', blurb: 'A double shot over ice and cold milk.',
    coffee: 'A double shot', methods: STRONG, milk: 'cold', cup: '300 ml glass',
    ingredients: [{ item: 'Ice', amount: 'a glassful' }, { item: 'Cold milk', amount: '150–180 ml' }],
    steps: ['Fill the glass with ice and pour in the milk.', 'Pour the shot over the top.'],
  },
  {
    id: 'shaken', name: 'Iced shaken espresso', group: 'Cold', blurb: 'Espresso shaken hard with ice and syrup until frothy.',
    coffee: 'A double shot', methods: ESPRESSO, milk: 'cold', cup: '300 ml glass',
    ingredients: [{ item: 'Brown sugar syrup', amount: '10–15 ml' }, { item: 'Ice', amount: 'two handfuls' }, { item: 'Oat milk (optional)', amount: 'a splash' }],
    steps: ['Shake the hot shot, syrup and a handful of ice hard for 10–15 s.', 'Strain into a glass of fresh ice and top with a splash of milk if you like.'],
  },
  {
    id: 'freddo', name: 'Freddo espresso', group: 'Cold', blurb: 'Greece’s summer coffee: espresso whipped with ice until frothy.',
    coffee: 'A double shot', methods: ESPRESSO, cup: '300 ml glass',
    ingredients: [{ item: 'Ice', amount: 'two handfuls' }, { item: 'Sugar (optional)', amount: '1 tsp' }],
    steps: ['Blend or shake the hot shot with a few ice cubes (and sugar) until thick and foamy.', 'Pour over fresh ice.'],
  },
  {
    id: 'freddocappuccino', name: 'Freddo cappuccino', group: 'Cold', blurb: 'A freddo espresso topped with cold milk foam.',
    coffee: 'A double shot', methods: ESPRESSO, milk: 'cold', cup: '300 ml glass',
    ingredients: [{ item: 'Ice', amount: 'two handfuls' }, { item: 'Cold milk, frothed', amount: '60–80 ml' }],
    steps: ['Make a freddo espresso.', 'Froth cold milk (skimmed foams best) until thick and spoon it on top.'],
  },
  {
    id: 'tonic', name: 'Espresso tonic', group: 'Cold', blurb: 'Bright and fizzy: best with fruity naturals and light roasts.',
    coffee: 'A double shot', methods: STRONG, cup: '300 ml glass',
    ingredients: [{ item: 'Ice', amount: 'a glassful' }, { item: 'Tonic water', amount: '150 ml' }],
    steps: ['Fill the glass with ice and tonic.', 'Pour the shot slowly over the back of a spoon so it floats.'],
  },

  // ---- Vietnamese
  {
    id: 'suada', name: 'Cà phê sữa đá', aka: 'Vietnamese iced coffee', group: 'Vietnamese', blurb: 'Strong phin coffee and condensed milk over ice.',
    coffee: PHIN_COFFEE, methods: PHIN, cup: 'Tall glass',
    ingredients: [{ item: 'Sweetened condensed milk', amount: '2 tbsp (30 ml)' }, { item: 'Ice', amount: 'a tall glassful' }],
    steps: [
      'Put the condensed milk in a glass and sit the phin on top.',
      'Bloom with 20 ml of water just off the boil for 30–40 s, then fill to about 100 ml and put the lid on.',
      'Let it drip for 4–5 minutes, stir it into the milk, and pour over a glass of ice.',
    ],
  },
  {
    id: 'suanong', name: 'Cà phê sữa nóng', aka: 'Vietnamese hot coffee', group: 'Vietnamese', blurb: 'The hot version: phin coffee straight onto condensed milk.',
    coffee: PHIN_COFFEE, methods: PHIN, cup: 'Small glass',
    ingredients: [{ item: 'Sweetened condensed milk', amount: '2 tbsp (30 ml)' }],
    steps: ['Stand the glass in a bowl of hot water to keep it warm.', 'Brew the phin straight onto the condensed milk, then stir.'],
  },
  {
    id: 'denda', name: 'Cà phê đen đá', aka: 'Vietnamese black iced coffee', group: 'Vietnamese', blurb: 'Black phin coffee, sweetened, over ice.',
    coffee: PHIN_COFFEE, methods: PHIN, cup: 'Tall glass',
    ingredients: [{ item: 'Sugar', amount: '1–2 tsp' }, { item: 'Ice', amount: 'a tall glassful' }],
    steps: ['Brew the phin into a glass.', 'Stir in the sugar while it’s hot, then pour over ice.'],
  },
  {
    id: 'bacxiu', name: 'Bạc xỉu', aka: 'Saigon milk coffee', group: 'Vietnamese', blurb: 'Mostly milk with a little coffee: Saigon’s gentlest cup.',
    coffee: PHIN_COFFEE, methods: PHIN, milk: 'cold', cup: 'Tall glass',
    ingredients: [{ item: 'Sweetened condensed milk', amount: '40 ml' }, { item: 'Fresh milk', amount: '60 ml' }, { item: 'Ice', amount: 'a glassful' }],
    steps: ['Stir the condensed and fresh milk together over ice.', 'Pour 30–40 ml of phin coffee on top.'],
  },
  {
    id: 'trung', name: 'Cà phê trứng', aka: 'Egg coffee', group: 'Vietnamese', blurb: 'Hanoi’s famous coffee under a sweet, whipped egg cream, eaten with a spoon.',
    coffee: 'About 50 ml of strong phin coffee (or a double ristretto)', methods: PHIN, cup: 'Small cup in a bowl of hot water',
    ingredients: [{ item: 'Egg yolks', amount: '2' }, { item: 'Sweetened condensed milk', amount: '2 tbsp' }, { item: 'Sugar (optional)', amount: '1 tsp' }],
    steps: [
      'Whisk the yolks, condensed milk and sugar for 3–5 minutes (electric is easiest) until pale, thick and doubled.',
      'Brew the coffee into a small cup standing in a bowl of hot water.',
      'Spoon the egg cream over the top and serve with a spoon.',
    ],
    caution: 'Uses raw egg yolk. Use very fresh eggs, ideally pasteurised or British Lion-marked, especially for anyone pregnant, elderly, very young or with a weak immune system.',
  },
  {
    id: 'cotdua', name: 'Cà phê cốt dừa', aka: 'Coconut coffee', group: 'Vietnamese', blurb: 'Phin coffee under a frozen coconut slush.',
    coffee: 'About 50 ml of phin coffee', methods: PHIN, cup: 'Tall glass',
    ingredients: [{ item: 'Coconut cream', amount: '60 ml' }, { item: 'Sweetened condensed milk', amount: '30 ml' }, { item: 'Ice', amount: 'a cupful' }],
    steps: ['Blend the coconut cream, condensed milk and ice to a thick slush.', 'Pour the coffee into a glass and spoon the slush on top.'],
  },
  {
    id: 'muoi', name: 'Cà phê muối', aka: 'Salt coffee', group: 'Vietnamese', blurb: 'From Huế: sweet coffee under a lightly salted cream.',
    coffee: 'About 50 ml of phin coffee', methods: PHIN, cup: 'Glass with ice',
    ingredients: [{ item: 'Sweetened condensed milk', amount: '1 tbsp (+ 1 tbsp for the cream)' }, { item: 'Whipping cream', amount: '60 ml' }, { item: 'Salt', amount: 'a pinch' }, { item: 'Ice', amount: 'a glassful' }],
    steps: ['Whip the cream with a spoon of condensed milk and the salt to soft peaks.', 'Stir the coffee with the other spoon of condensed milk, pour over ice and float the salted cream on top.'],
  },
];

export const menuDrink = (id?: string) => MENU.find((d) => d.id === id);

/** Drinks that suit this brew method, the ones it's best for first. */
export const menuFor = (method: MethodKind) =>
  MENU.filter((d) => d.methods.includes(method)).sort((a, b) => a.methods.indexOf(method) - b.methods.indexOf(method));

/** The caution to show, if any: sugar in the basket is fine on a lever. */
export const cautionFor = (d: MenuDrink, brewer?: Pick<Brewer, 'manualLever'> & { lever?: boolean }) =>
  d.caution && !(d.safeOn === 'lever' && (brewer?.manualLever || brewer?.lever)) ? d.caution : undefined;

/** A menu drink as the drink layer of a brew. */
export const drinkFromMenu = (d: MenuDrink): DrinkAssembly => ({
  name: d.name,
  menuId: d.id,
  ingredients: d.ingredients.map((i) => ({ id: uid(), item: i.item, amount: i.amount })),
  notes: d.steps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
});

export const MILKS = ['Whole', 'Semi-skimmed', 'Skimmed', 'Oat', 'Almond', 'Soy', 'Coconut'];
export const TEXTURES: { key: NonNullable<DrinkAssembly['milkTexture']>; label: string }[] = [
  { key: 'thin', label: 'Too thin' },
  { key: 'silky', label: 'Silky' },
  { key: 'foamy', label: 'Too foamy' },
  { key: 'bubbly', label: 'Big bubbles' },
];

/** Whether to ask about the milk: a menu milk drink, or milk in the ingredients (not condensed). */
export const usesMilk = (d: DrinkAssembly): 'steamed' | 'cold' | undefined => {
  const m = menuDrink(d.menuId)?.milk;
  if (m) return m;
  return d.ingredients.some((i) => /\bmilk\b/i.test(i.item) && !/condensed/i.test(i.item)) ? 'steamed' : undefined;
};

/** Vietnamese drinks by name, for badges. */
export const VIETNAMESE = /cà phê|ca phe|bạc xỉu|bac xiu|egg coffee|vietnam|salt coffee|coconut coffee/i;
