// A simplified three-ring coffee flavour wheel: 9 families → groups → notes.
// Picking can stop at any ring ("Fruity", "Berry" or "Blueberry").

export interface FlavourGroup {
  name: string;
  notes: string[];
}

export interface FlavourFamily {
  name: string;
  /** Swatch for the family chip. */
  colour: string;
  groups: FlavourGroup[];
}

export const FLAVOUR_WHEEL: FlavourFamily[] = [
  {
    name: 'Fruity', colour: '#d0435b', groups: [
      { name: 'Berry', notes: ['Blueberry', 'Strawberry', 'Raspberry', 'Blackberry', 'Blackcurrant'] },
      { name: 'Citrus', notes: ['Lemon', 'Lime', 'Orange', 'Grapefruit', 'Mandarin'] },
      { name: 'Stone fruit', notes: ['Peach', 'Apricot', 'Cherry', 'Plum', 'Nectarine'] },
      { name: 'Tropical', notes: ['Mango', 'Pineapple', 'Passion fruit', 'Papaya', 'Lychee'] },
      { name: 'Orchard fruit', notes: ['Apple', 'Green apple', 'Pear', 'Red grape'] },
      { name: 'Dried fruit', notes: ['Raisin', 'Prune', 'Date', 'Fig'] },
    ],
  },
  {
    name: 'Sweet', colour: '#d9902f', groups: [
      { name: 'Sugary', notes: ['Brown sugar', 'Caramel', 'Honey', 'Maple syrup', 'Molasses', 'Toffee'] },
      { name: 'Vanilla & cream', notes: ['Vanilla', 'Butterscotch', 'Cream', 'Marshmallow'] },
    ],
  },
  {
    name: 'Nutty & Cocoa', colour: '#8a5a3c', groups: [
      { name: 'Nutty', notes: ['Almond', 'Hazelnut', 'Peanut', 'Walnut', 'Pecan'] },
      { name: 'Cocoa', notes: ['Milk chocolate', 'Dark chocolate', 'Cocoa', 'Cacao nib'] },
    ],
  },
  {
    name: 'Floral', colour: '#b45fa6', groups: [
      { name: 'Flowers', notes: ['Jasmine', 'Rose', 'Chamomile', 'Lavender', 'Orange blossom', 'Hibiscus'] },
      { name: 'Tea-like', notes: ['Black tea', 'Earl Grey', 'Green tea', 'Bergamot'] },
    ],
  },
  {
    name: 'Spices', colour: '#b5532c', groups: [
      { name: 'Warm spice', notes: ['Cinnamon', 'Clove', 'Nutmeg', 'Cardamom', 'Ginger', 'Anise'] },
      { name: 'Pungent', notes: ['Black pepper'] },
    ],
  },
  {
    name: 'Roasted', colour: '#6b4a32', groups: [
      { name: 'Cereal', notes: ['Malt', 'Biscuit', 'Toast', 'Grain'] },
      { name: 'Roasty', notes: ['Smoky', 'Tobacco', 'Burnt', 'Ash'] },
    ],
  },
  {
    name: 'Green & Vegetative', colour: '#5f8a3c', groups: [
      { name: 'Herbal', notes: ['Mint', 'Basil', 'Lemongrass', 'Sage'] },
      { name: 'Vegetal', notes: ['Grassy', 'Hay', 'Green pepper', 'Pea', 'Under-ripe'] },
    ],
  },
  {
    name: 'Sour & Fermented', colour: '#b8a531', groups: [
      { name: 'Sour', notes: ['Sour', 'Vinegar', 'Citric'] },
      { name: 'Fermented', notes: ['Winey', 'Boozy', 'Rum', 'Whisky', 'Overripe', 'Funky'] },
    ],
  },
  {
    name: 'Other', colour: '#7c7c7c', groups: [
      { name: 'Earthy & woody', notes: ['Earthy', 'Woody', 'Cedar', 'Musty'] },
      { name: 'Off notes', notes: ['Papery', 'Rubbery', 'Medicinal', 'Stale'] },
    ],
  },
];

export interface FlavourHit {
  note: string;
  /** Where it sits on the wheel, e.g. "Fruity › Berry". */
  path: string;
  colour: string;
}

/** Every name on the wheel (families, groups, notes) matching a search. */
export const searchFlavours = (query: string, limit = 12): FlavourHit[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: FlavourHit[] = [];
  for (const f of FLAVOUR_WHEEL) {
    if (f.name.toLowerCase().includes(q)) hits.push({ note: f.name, path: 'Family', colour: f.colour });
    for (const g of f.groups) {
      if (g.name.toLowerCase().includes(q)) hits.push({ note: g.name, path: f.name, colour: f.colour });
      for (const n of g.notes) if (n.toLowerCase().includes(q)) hits.push({ note: n, path: `${f.name} › ${g.name}`, colour: f.colour });
    }
  }
  // Names that start with the query first.
  hits.sort((a, b) => Number(!a.note.toLowerCase().startsWith(q)) - Number(!b.note.toLowerCase().startsWith(q)));
  return hits.slice(0, limit);
};

/** Colour for a note anywhere on the wheel (for chip dots); undefined if custom. */
export const flavourColour = (note: string): string | undefined => {
  const n = note.toLowerCase();
  for (const f of FLAVOUR_WHEEL) {
    if (f.name.toLowerCase() === n) return f.colour;
    for (const g of f.groups) {
      if (g.name.toLowerCase() === n || g.notes.some((x) => x.toLowerCase() === n)) return f.colour;
    }
  }
  return undefined;
};
