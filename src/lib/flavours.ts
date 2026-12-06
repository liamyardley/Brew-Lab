// Coffee flavour wheel: 9 families → groups → specific notes, following the
// structure of the SCA / World Coffee Research Coffee Taster's Flavor Wheel
// (inner, middle and outer rings, in the same clockwise order). Some groups
// have no outer ring ("Black tea", "Vanilla"); they are notes in their own
// right. Picking can stop at any ring: "Fruity", "Berry" or "Blueberry".

export interface FlavourGroup {
  name: string;
  /** Empty when the group is itself the most specific note. */
  notes: string[];
}

export interface FlavourFamily {
  name: string;
  colour: string;
  groups: FlavourGroup[];
}

export const FLAVOUR_WHEEL: FlavourFamily[] = [
  {
    name: 'Floral', colour: '#b45fa6', groups: [
      { name: 'Black tea', notes: [] },
      { name: 'Floral', notes: ['Chamomile', 'Rose', 'Jasmine'] },
    ],
  },
  {
    name: 'Fruity', colour: '#d0435b', groups: [
      { name: 'Berry', notes: ['Blackberry', 'Raspberry', 'Blueberry', 'Strawberry'] },
      { name: 'Dried fruit', notes: ['Raisin', 'Prune'] },
      { name: 'Other fruit', notes: ['Coconut', 'Cherry', 'Pomegranate', 'Pineapple', 'Grape', 'Apple', 'Peach', 'Pear'] },
      { name: 'Citrus fruit', notes: ['Grapefruit', 'Orange', 'Lemon', 'Lime'] },
    ],
  },
  {
    name: 'Sour / Fermented', colour: '#b8a531', groups: [
      { name: 'Sour', notes: ['Sour aromatics', 'Acetic acid', 'Butyric acid', 'Isovaleric acid', 'Citric acid', 'Malic acid'] },
      { name: 'Alcohol / Fermented', notes: ['Winey', 'Whiskey', 'Fermented', 'Overripe'] },
    ],
  },
  {
    name: 'Green / Vegetative', colour: '#5f8a3c', groups: [
      { name: 'Olive oil', notes: [] },
      { name: 'Raw', notes: [] },
      { name: 'Green / Vegetative', notes: ['Under-ripe', 'Peapod', 'Fresh', 'Dark green', 'Vegetative', 'Hay-like', 'Herb-like'] },
      { name: 'Beany', notes: [] },
    ],
  },
  {
    name: 'Other', colour: '#6f7f86', groups: [
      { name: 'Papery / Musty', notes: ['Stale', 'Cardboard', 'Papery', 'Woody', 'Moldy / Damp', 'Musty / Dusty', 'Musty / Earthy', 'Animalic', 'Meaty brothy', 'Phenolic'] },
      { name: 'Chemical', notes: ['Bitter', 'Salty', 'Medicinal', 'Petroleum', 'Skunky', 'Rubber'] },
    ],
  },
  {
    name: 'Roasted', colour: '#6b4a32', groups: [
      { name: 'Pipe tobacco', notes: [] },
      { name: 'Tobacco', notes: [] },
      { name: 'Burnt', notes: ['Acrid', 'Ashy', 'Smoky', 'Brown roast'] },
      { name: 'Cereal', notes: ['Grain', 'Malt'] },
    ],
  },
  {
    name: 'Spices', colour: '#b5532c', groups: [
      { name: 'Pungent', notes: [] },
      { name: 'Pepper', notes: [] },
      { name: 'Brown spice', notes: ['Anise', 'Nutmeg', 'Cinnamon', 'Clove'] },
    ],
  },
  {
    name: 'Nutty / Cocoa', colour: '#8a5a3c', groups: [
      { name: 'Nutty', notes: ['Peanuts', 'Hazelnut', 'Almond'] },
      { name: 'Cocoa', notes: ['Chocolate', 'Dark chocolate'] },
    ],
  },
  {
    name: 'Sweet', colour: '#d9902f', groups: [
      { name: 'Brown sugar', notes: ['Molasses', 'Maple syrup', 'Caramelized', 'Honey'] },
      { name: 'Vanilla', notes: [] },
      { name: 'Vanillin', notes: [] },
      { name: 'Overall sweet', notes: [] },
      { name: 'Sweet aromatics', notes: [] },
    ],
  },
];

/** Outer-ring slots a group takes: its notes, or one if it has none. */
export const groupWeight = (g: FlavourGroup) => Math.max(1, g.notes.length);
export const familyWeight = (f: FlavourFamily) => f.groups.reduce((n, g) => n + groupWeight(g), 0);

/** Where a name sits on the wheel, for any ring; undefined if it is a custom note. */
export const locateFlavour = (name: string): { family: FlavourFamily; group?: FlavourGroup; ring: 1 | 2 | 3 } | undefined => {
  const n = name.toLowerCase();
  for (const f of FLAVOUR_WHEEL) {
    if (f.name.toLowerCase() === n) return { family: f, ring: 1 };
    for (const g of f.groups) {
      if (g.name.toLowerCase() === n) return { family: f, group: g, ring: 2 };
      if (g.notes.some((x) => x.toLowerCase() === n)) return { family: f, group: g, ring: 3 };
    }
  }
  return undefined;
};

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
export const flavourColour = (note: string): string | undefined => locateFlavour(note)?.family.colour;
