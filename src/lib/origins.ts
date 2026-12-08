// Coffee-growing countries and their best-known regions, for the bean map.
//
// Kept free of other imports: scripts/build-bean-map.ts reads this file
// directly (Node strips the types) to draw the map at build time.
//
// Region positions are rough centres, good enough for a pin on a phone map.
// Coffee regions rarely follow official borders, so they are pins, not shapes.

export type PanelKey = 'americas' | 'africa' | 'asia';

export interface Inset {
  /** The country drawn at its own scale in the box. */
  iso: string;
  label: string;
  /** West, south, east, north of the area shown in the box. */
  bbox: [number, number, number, number];
  /** Where the box sits on the panel, in panel units (340 wide): x, y, width, height. */
  at: [number, number, number, number];
}

export interface Panel {
  key: PanelKey;
  label: string;
  /** West, south, east, north in degrees. */
  bbox: [number, number, number, number];
  insets?: Inset[];
}

export const PANELS: Panel[] = [
  // Hawaii sits in a box over the empty Pacific, bottom left.
  { key: 'americas', label: 'Americas', bbox: [-118, -34, -34, 32], insets: [{ iso: '840', label: 'Hawaii', bbox: [-160.4, 18.8, -154.7, 22.4], at: [6, 200, 108, 70] }] },
  // East to 60° for Mauritius; north to 24° for Saudi Arabia's coffee hills.
  { key: 'africa', label: 'Africa & Arabia', bbox: [-18, -28, 60, 24] },
  // South to 30° for Australia's coffee in Queensland and New South Wales.
  { key: 'asia', label: 'Asia & Pacific', bbox: [66, -30, 156, 32] },
];

export interface CoffeeRegion {
  name: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export interface CoffeeCountry {
  name: string;
  /** ISO 3166-1 numeric, as used by the world map data. */
  iso: string;
  panel: PanelKey;
  aliases?: string[];
  regions: CoffeeRegion[];
  /** Grows only a tiny amount: a bag from here earns a hidden badge. */
  rare?: boolean;
}

const r = (name: string, lat: number, lng: number, ...aliases: string[]): CoffeeRegion => ({ name, lat, lng, aliases });

export const COFFEE_COUNTRIES: CoffeeCountry[] = [
  // ---- Americas
  { name: 'Brazil', iso: '076', panel: 'americas', aliases: ['Brasil'], regions: [
    r('Sul de Minas', -21.8, -45.5, 'South Minas', 'Minas Gerais'), r('Cerrado Mineiro', -18.9, -46.9, 'Cerrado'), r('Mogiana', -21.2, -47.2, 'Alta Mogiana'),
    r('Matas de Minas', -20.6, -42.2), r('Chapada Diamantina', -12.5, -41.4, 'Bahia'), r('Espírito Santo', -19.6, -40.6, 'Espirito Santo'),
    r('Paraná', -23.3, -51.2, 'Parana'), r('Rondônia', -10.9, -62.0, 'Rondonia'),
  ] },
  { name: 'Colombia', iso: '170', panel: 'americas', regions: [
    r('Huila', 2.5, -75.7), r('Nariño', 1.3, -77.4, 'Narino'), r('Cauca', 2.4, -76.6, 'Popayán', 'Popayan'), r('Tolima', 4.0, -75.2),
    r('Antioquia', 6.4, -75.6, 'Medellín', 'Medellin'), r('Quindío', 4.5, -75.7, 'Quindio', 'Armenia'), r('Caldas', 5.3, -75.5, 'Manizales'),
    r('Risaralda', 5.0, -75.9), r('Santander', 6.8, -73.3), r('Sierra Nevada', 10.8, -73.7, 'Santa Marta'), r('Valle del Cauca', 3.8, -76.5),
  ] },
  { name: 'Peru', iso: '604', panel: 'americas', aliases: ['Perú'], regions: [
    r('Cajamarca', -5.8, -78.8, 'Jaén', 'Jaen', 'San Ignacio'), r('Amazonas', -5.9, -77.9), r('San Martín', -6.5, -76.4, 'San Martin'),
    r('Junín', -11.05, -75.3, 'Junin', 'Chanchamayo'), r('Cusco', -13.0, -72.6, 'Cuzco', 'La Convención', 'La Convencion'), r('Puno', -14.3, -69.45, 'Sandia'),
  ] },
  { name: 'Bolivia', iso: '068', panel: 'americas', regions: [r('Caranavi', -15.83, -67.57), r('Yungas', -16.3, -67.5)] },
  { name: 'Ecuador', iso: '218', panel: 'americas', regions: [r('Loja', -4.0, -79.2), r('Zamora-Chinchipe', -4.4, -78.9, 'Zamora'), r('Pichincha', -0.05, -78.75), r('Imbabura', 0.35, -78.3)] },
  { name: 'Venezuela', iso: '862', panel: 'americas', rare: true, regions: [r('Táchira', 7.8, -72.2, 'Tachira'), r('Lara', 10.0, -69.8)] },
  { name: 'Panama', iso: '591', panel: 'americas', aliases: ['Panamá'], regions: [r('Boquete', 8.78, -82.43), r('Volcán', 8.77, -82.64, 'Volcan', 'Chiriquí', 'Chiriqui')] },
  { name: 'Costa Rica', iso: '188', panel: 'americas', regions: [
    r('Tarrazú', 9.65, -84.03, 'Tarrazu'), r('West Valley', 10.08, -84.37, 'Naranjo', 'Valle Occidental'), r('Central Valley', 9.95, -84.1, 'Valle Central'),
    r('Tres Ríos', 9.9, -83.98, 'Tres Rios'), r('Orosi', 9.8, -83.85), r('Brunca', 9.0, -83.4),
  ] },
  { name: 'Nicaragua', iso: '558', panel: 'americas', regions: [r('Jinotega', 13.09, -86.0), r('Matagalpa', 12.93, -85.92), r('Nueva Segovia', 13.6, -86.3)] },
  { name: 'Honduras', iso: '340', panel: 'americas', regions: [
    r('Santa Bárbara', 14.9, -88.24, 'Santa Barbara'), r('Marcala', 14.15, -88.03, 'La Paz'), r('Copán', 14.84, -89.15, 'Copan'),
    r('Ocotepeque', 14.43, -89.18), r('Comayagua', 14.45, -87.64), r('Opalaca', 14.5, -88.3), r('El Paraíso', 13.9, -86.6, 'El Paraiso'),
  ] },
  { name: 'El Salvador', iso: '222', panel: 'americas', regions: [r('Santa Ana', 13.99, -89.56), r('Apaneca-Ilamatepec', 13.86, -89.8, 'Apaneca'), r('Chalatenango', 14.04, -88.94)] },
  { name: 'Guatemala', iso: '320', panel: 'americas', regions: [
    r('Huehuetenango', 15.3, -91.5), r('Antigua', 14.56, -90.73), r('Atitlán', 14.7, -91.2, 'Atitlan'), r('Acatenango', 14.5, -90.88),
    r('Cobán', 15.47, -90.37, 'Coban'), r('Fraijanes', 14.46, -90.44), r('San Marcos', 14.96, -91.8), r('Nuevo Oriente', 14.8, -89.6),
  ] },
  { name: 'Mexico', iso: '484', panel: 'americas', aliases: ['México'], regions: [r('Chiapas', 16.0, -92.6), r('Oaxaca', 16.0, -97.0, 'Pluma'), r('Veracruz', 19.5, -96.9, 'Coatepec')] },
  { name: 'Jamaica', iso: '388', panel: 'americas', regions: [r('Blue Mountains', 18.05, -76.6, 'Blue Mountain')] },
  { name: 'Cuba', iso: '192', panel: 'americas', rare: true, regions: [r('Sierra Maestra', 20.0, -76.8)] },
  { name: 'Haiti', iso: '332', panel: 'americas', rare: true, regions: [] },
  { name: 'Dominican Republic', iso: '214', panel: 'americas', aliases: ['Dominican Rep.', 'DR'], regions: [r('Barahona', 18.2, -71.1), r('Jarabacoa', 19.12, -70.64)] },
  { name: 'Puerto Rico', iso: '630', panel: 'americas', rare: true, regions: [r('Yauco', 18.03, -66.85)] },
  // Hawaii is drawn in its own box; California's few groves are off the map.
  { name: 'United States', iso: '840', panel: 'americas', rare: true, aliases: ['USA', 'US', 'United States of America', 'Hawaii', 'Hawai‘i', "Hawai'i", 'Kona', 'California'], regions: [
    r('Kona', 19.6, -155.95), r('Kaʻū', 19.2, -155.6, 'Kau', "Ka'u"), r('Maui', 20.8, -156.3), r('Kauai', 22.05, -159.5, 'Kauaʻi'), r('Oʻahu', 21.5, -158.0, 'Oahu'), r('Puna', 19.5, -155.0),
  ] },

  // ---- Africa & Arabia
  { name: 'Ethiopia', iso: '231', panel: 'africa', regions: [
    r('Yirgacheffe', 6.16, 38.2, 'Yirgachefe', 'Yirga Cheffe'), r('Gedeo', 6.3, 38.3), r('Sidama', 6.7, 38.5, 'Sidamo'), r('Guji', 5.6, 39.0, 'Hambela', 'Shakiso'),
    r('Limu', 7.9, 36.9), r('Jimma', 7.67, 36.83, 'Djimmah'), r('Kaffa', 7.3, 36.2, 'Kafa'), r('Bench Maji', 6.9, 35.6, 'Bench Sheko'),
    r('Lekempti', 9.1, 36.5, 'Nekemte', 'Wollega'), r('Harrar', 9.3, 42.1, 'Harar'),
  ] },
  { name: 'Kenya', iso: '404', panel: 'africa', regions: [
    r('Nyeri', -0.42, 36.95), r('Kirinyaga', -0.5, 37.3), r("Murang'a", -0.72, 37.15, 'Muranga'), r('Kiambu', -1.03, 36.83),
    r('Embu', -0.53, 37.45), r('Meru', 0.05, 37.65), r('Kisii', -0.68, 34.77), r('Mount Elgon', 0.95, 34.7, 'Bungoma'),
  ] },
  { name: 'Rwanda', iso: '646', panel: 'africa', regions: [
    r('Nyamasheke', -2.33, 29.1), r('Lake Kivu', -2.0, 29.2, 'Kivu'), r('Rutsiro', -1.93, 29.33), r('Huye', -2.6, 29.74),
    r('Nyaruguru', -2.7, 29.5), r('Gakenke', -1.7, 29.78),
  ] },
  { name: 'Burundi', iso: '108', panel: 'africa', regions: [r('Kayanza', -2.92, 29.63), r('Ngozi', -2.9, 29.83), r('Kirundo', -2.58, 30.1), r('Muramvya', -3.27, 29.6)] },
  { name: 'Uganda', iso: '800', panel: 'africa', regions: [r('Mount Elgon', 1.1, 34.5, 'Bugisu', 'Mt Elgon'), r('Rwenzori', 0.4, 30.0, 'Rwenzori Mountains'), r('West Nile', 2.8, 31.0)] },
  { name: 'Tanzania', iso: '834', panel: 'africa', regions: [r('Kilimanjaro', -3.3, 37.3), r('Arusha', -3.37, 36.68), r('Mbeya', -8.9, 33.45), r('Mbinga', -10.9, 35.0, 'Ruvuma'), r('Kagera', -1.6, 31.4)] },
  { name: 'DR Congo', iso: '180', panel: 'africa', aliases: ['Congo', 'DRC', 'Democratic Republic of the Congo', 'Dem. Rep. Congo', 'Congo (DRC)'], regions: [
    r('South Kivu', -2.5, 28.85, 'Sud-Kivu', 'Kivu'), r('North Kivu', -0.7, 29.2, 'Nord-Kivu'),
  ] },
  { name: 'Malawi', iso: '454', panel: 'africa', regions: [r('Misuku', -9.7, 33.5), r('Viphya', -11.5, 33.9, 'Mzuzu')] },
  { name: 'Zambia', iso: '894', panel: 'africa', rare: true, regions: [r('Northern Province', -10.2, 31.2, 'Kasama')] },
  { name: 'Zimbabwe', iso: '716', panel: 'africa', rare: true, regions: [r('Chipinge', -20.2, 32.6), r('Chimanimani', -19.8, 32.87)] },
  { name: 'Cameroon', iso: '120', panel: 'africa', regions: [r('West Region', 5.5, 10.4, 'Bamileke', 'Western Highlands')] },
  { name: "Côte d'Ivoire", iso: '384', panel: 'africa', aliases: ['Ivory Coast', "Cote d'Ivoire"], regions: [] },
  { name: 'Madagascar', iso: '450', panel: 'africa', rare: true, regions: [] },
  { name: 'Central African Republic', iso: '140', panel: 'africa', rare: true, aliases: ['CAR', 'Central African Rep.'], regions: [] },
  { name: 'Guinea', iso: '324', panel: 'africa', rare: true, aliases: ['Guinea-Conakry'], regions: [r('Macenta', 8.55, -9.47, 'Ziama', 'Guinée Forestière')] },
  { name: 'Togo', iso: '768', panel: 'africa', rare: true, regions: [r('Plateaux', 7.2, 0.9, 'Kpalimé', 'Kpalime')] },
  { name: 'Angola', iso: '024', panel: 'africa', rare: true, regions: [r('Uíge', -7.6, 15.06, 'Uige'), r('Kwanza Sul', -11.2, 14.4, 'Cuanza Sul')] },
  { name: 'Ghana', iso: '288', panel: 'africa', rare: true, regions: [] },
  { name: 'Nigeria', iso: '566', panel: 'africa', rare: true, regions: [r('Mambilla Plateau', 6.9, 11.3, 'Mambilla')] },
  { name: 'Sierra Leone', iso: '694', panel: 'africa', rare: true, regions: [r('Kailahun', 8.28, -10.57), r('Kenema', 7.88, -11.19)] },
  { name: 'Mauritius', iso: '480', panel: 'africa', rare: true, regions: [r('Chamarel', -20.43, 57.38)] },
  { name: 'Saudi Arabia', iso: '682', panel: 'africa', rare: true, aliases: ['KSA', 'Saudi'], regions: [r('Jazan', 17.3, 43.1, 'Jizan', 'Khawlani'), r('Asir', 18.2, 42.5, 'Aseer'), r('Al Bahah', 20.0, 41.47, 'Baha')] },
  { name: 'Yemen', iso: '887', panel: 'africa', regions: [r('Haraz', 15.15, 43.5), r('Bani Matar', 15.3, 44.0), r("Sana'a", 15.35, 44.2, 'Sanaa'), r("Bura'a", 14.9, 43.4, 'Buraa')] },

  // ---- Asia & Pacific
  { name: 'India', iso: '356', panel: 'asia', regions: [
    r('Chikmagalur', 13.3, 75.8, 'Chikkamagaluru', 'Baba Budan'), r('Coorg', 12.4, 75.7, 'Kodagu'), r('Wayanad', 11.7, 76.1), r('Nilgiris', 11.4, 76.7), r('Araku', 18.3, 82.9, 'Araku Valley'),
  ] },
  { name: 'Nepal', iso: '524', panel: 'asia', rare: true, regions: [r('Gulmi', 28.1, 83.3)] },
  { name: 'Myanmar', iso: '104', panel: 'asia', aliases: ['Burma'], regions: [r('Shan State', 21.0, 97.5, 'Ywangan', 'Shan')] },
  { name: 'Thailand', iso: '764', panel: 'asia', regions: [r('Chiang Rai', 19.9, 99.8, 'Doi Chaang'), r('Chiang Mai', 18.8, 98.98)] },
  { name: 'Laos', iso: '418', panel: 'asia', aliases: ['Lao PDR'], regions: [r('Bolaven Plateau', 15.2, 106.3, 'Bolaven')] },
  { name: 'Vietnam', iso: '704', panel: 'asia', aliases: ['Viet Nam'], regions: [r('Đắk Lắk', 12.7, 108.1, 'Dak Lak', 'Buon Ma Thuot'), r('Lâm Đồng', 11.94, 108.44, 'Lam Dong', 'Da Lat', 'Dalat'), r('Sơn La', 21.3, 103.9, 'Son La')] },
  { name: 'China', iso: '156', panel: 'asia', regions: [r('Yunnan', 22.8, 100.97, "Pu'er", 'Puer'), r('Baoshan', 25.1, 99.17)] },
  { name: 'Taiwan', iso: '158', panel: 'asia', rare: true, regions: [r('Alishan', 23.5, 120.8)] },
  { name: 'Philippines', iso: '608', panel: 'asia', regions: [r('Benguet', 16.4, 120.6, 'Cordillera'), r('Mindanao', 8.0, 125.0, 'Bukidnon')] },
  { name: 'Indonesia', iso: '360', panel: 'asia', regions: [
    r('Aceh', 4.6, 96.8, 'Gayo', 'Aceh Gayo'), r('Lintong', 2.3, 98.85), r('Mandheling', 1.4, 99.3, 'Mandailing'), r('Sumatra', 0.5, 101.0),
    r('Java', -7.6, 110.0), r('Ijen', -7.9, 114.2, 'East Java'), r('Bali', -8.25, 115.35, 'Kintamani'), r('Flores', -8.8, 121.0, 'Bajawa'),
    r('Toraja', -3.0, 119.85, 'Sulawesi'), r('Papua', -4.0, 138.9, 'Wamena'),
  ] },
  { name: 'Timor-Leste', iso: '626', panel: 'asia', aliases: ['East Timor', 'Timor'], regions: [r('Ermera', -8.75, 125.4)] },
  { name: 'Malaysia', iso: '458', panel: 'asia', rare: true, regions: [r('Johor', 1.9, 103.4), r('Sabah', 5.5, 116.8)] },
  { name: 'Australia', iso: '036', panel: 'asia', rare: true, regions: [r('Atherton Tablelands', -17.27, 145.48, 'Atherton', 'Queensland'), r('Northern Rivers', -28.8, 153.3, 'New South Wales', 'NSW', 'Byron Bay')] },
  { name: 'Papua New Guinea', iso: '598', panel: 'asia', aliases: ['PNG'], regions: [r('Eastern Highlands', -6.3, 145.5, 'Goroka'), r('Western Highlands', -5.86, 144.2, 'Mount Hagen'), r('Simbu', -6.0, 144.9, 'Chimbu')] },
];

/** Wider areas for the badges: the map panels, with the Americas and Arabia split out. */
export type Area = 'South America' | 'Central America' | 'Caribbean' | 'Africa' | 'Arabia' | 'Asia & Pacific';
export const AREAS: Area[] = ['South America', 'Central America', 'Caribbean', 'Africa', 'Arabia', 'Asia & Pacific'];
const SOUTH = new Set(['Brazil', 'Colombia', 'Peru', 'Bolivia', 'Ecuador', 'Venezuela']);
const CARIBBEAN = new Set(['Jamaica', 'Cuba', 'Haiti', 'Dominican Republic', 'Puerto Rico']);

export const areaOf = (c: CoffeeCountry): Area => {
  if (c.panel === 'asia') return 'Asia & Pacific';
  if (c.panel === 'africa') return c.name === 'Yemen' || c.name === 'Saudi Arabia' ? 'Arabia' : 'Africa';
  if (c.name === 'United States') return 'Asia & Pacific'; // Hawaii
  if (SOUTH.has(c.name)) return 'South America';
  return CARIBBEAN.has(c.name) ? 'Caribbean' : 'Central America';
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const byName = new Map<string, CoffeeCountry>();
for (const c of COFFEE_COUNTRIES) for (const n of [c.name, ...(c.aliases ?? [])]) byName.set(fold(n), c);

/** The coffee country a typed origin means, if any ("ethiopia", "Ivory Coast", "Brasil"). */
export const findCountry = (text?: string): CoffeeCountry | undefined => (text ? byName.get(fold(text)) : undefined);

/**
 * The parts of a typed origin: one country, or a blend such as
 * "Brazil, Colombia", "Ethiopia / Kenya", "Brazil & India" or "Kenya-Rwanda".
 * Names with their own hyphen or space ("Timor-Leste", "Costa Rica") stay whole.
 */
export const splitOrigin = (text?: string): string[] => {
  const t = text?.trim();
  if (!t) return [];
  if (findCountry(t)) return [t];
  return t
    .split(/\s*(?:[,;/&+|·•]|\s-\s|–|—|\band\b)\s*/i)
    .flatMap((part) => (findCountry(part) || !part.includes('-') ? [part] : part.split('-')))
    .map((p) => p.trim())
    .filter(Boolean);
};

/** Every coffee country in a typed origin, in order, without repeats. Two or more means a blend. */
export const findCountries = (text?: string): CoffeeCountry[] => {
  const out: CoffeeCountry[] = [];
  for (const part of splitOrigin(text)) {
    const c = findCountry(part);
    if (c && !out.includes(c)) out.push(c);
  }
  return out;
};

/**
 * Tidy a typed origin to the map's spelling; anything not on the map is kept
 * as typed (trimmed). Blends are tidied part by part: "brasil/ethopia" stays
 * a blend, "Brazil, ethopia".
 */
export const normaliseCountry = (text?: string): string | undefined => {
  const t = text?.trim();
  if (!t) return undefined;
  const whole = findCountry(t);
  if (whole) return whole.name;
  const parts = splitOrigin(t);
  if (parts.length < 2 || !parts.some((p) => findCountry(p))) return t;
  return parts.map((p) => findCountry(p)?.name ?? p).join(', ');
};

/** The known region a typed region means, matching names and common alternatives. */
export const findRegion = (country: CoffeeCountry | undefined, text?: string): CoffeeRegion | undefined => {
  if (!country || !text) return undefined;
  const t = fold(text);
  if (!t) return undefined;
  return (
    country.regions.find((x) => [x.name, ...(x.aliases ?? [])].some((n) => fold(n) === t)) ??
    // "Gedeb, Yirgacheffe" or "Huila, Pitalito": any known name inside the text.
    country.regions.find((x) => [x.name, ...(x.aliases ?? [])].some((n) => new RegExp(`\\b${fold(n)}\\b`).test(t)))
  );
};
