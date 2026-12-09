// bArIsta's "Did you know?" facts. Country facts are keyed by the country
// names in origins.ts. Facts marked † in docs/BARISTA_PLAN.md are left out
// until they have been checked.

import type { Bean } from './types';
import { findCountries, findRegion, type CoffeeCountry } from './origins';
import { processIdsOf, varietalIdsOf } from './badges';

export const COUNTRY_FACTS: Record<string, string[]> = {
  Ethiopia: [
    'Arabica coffee comes from the forests of south-west Ethiopia, where it still grows wild.',
    'Legend says a goatherd called Kaldi found coffee when his goats danced after eating the cherries. It’s a story first written down centuries later.',
    'Ethiopians drink about half the coffee they grow. In the coffee ceremony beans are roasted, ground and brewed in a clay jebena, then served in three rounds.',
    '“Heirloom” on a bag means one of the thousands of local varieties that grow in Ethiopia, most never formally named.',
  ],
  Kenya: [
    'Much of Kenya’s coffee is SL28 and SL34, varieties selected by Scott Laboratories in the 1930s.',
    'Kenyan beans are graded by size: AA is the largest, then AB.',
    'Much of Kenya’s crop is sold through the weekly Nairobi Coffee Exchange auction.',
  ],
  Colombia: [
    'Many Colombian regions have two harvests a year, the main crop and the smaller “mitaca”, so fresh coffee arrives for much of the year.',
    'Juan Valdez, the farmer with his mule, is a fictional character created in 1958 to promote Colombian coffee.',
    'The Coffee Cultural Landscape of Colombia is a UNESCO World Heritage Site.',
    'Castillo, now widely planted, was bred in Colombia to resist coffee leaf rust.',
  ],
  Brazil: [
    'Brazil has been the world’s largest coffee producer for over 150 years and grows about a third of all coffee.',
    'Legend says coffee reached Brazil in 1727, smuggled from French Guiana in a bouquet of flowers.',
    'Much of Brazil’s coffee is natural or pulped natural, and flat farms like the Cerrado’s are often harvested by machine.',
  ],
  Peru: [
    'Peru is one of the world’s largest exporters of organic coffee.',
    'Most Peruvian coffee comes from smallholders, many working in cooperatives.',
    'Peruvian coffee grows on the eastern slopes of the Andes, where the mountains drop towards the Amazon.',
  ],
  Bolivia: [
    'Most of Bolivia’s coffee grows in the Yungas, steep forested valleys below La Paz, around Caranavi.',
    'Some Bolivian coffee grows at around 2,000 m, among the highest anywhere.',
  ],
  Ecuador: [
    'Ecuador grows both arabica and robusta.',
    'The equator runs through Ecuador, so with altitude the harvest timing varies from farm to farm.',
  ],
  Venezuela: [
    'In the 1800s Venezuela was one of the world’s leading coffee exporters.',
    'Venezuela’s coffee grows mainly in the Andean states such as Táchira and Lara.',
    'Venezuelan production has fallen a long way, and much of what’s grown is now drunk at home.',
  ],
  Panama: [
    'Gesha, originally from Ethiopia, became famous after Hacienda La Esmeralda’s Gesha won the Best of Panama competition in 2004.',
    'The Best of Panama auction regularly sets record prices per pound.',
    'Boquete’s farms climb the slopes of Volcán Barú, Panama’s highest peak.',
  ],
  'Costa Rica': [
    'For decades it was illegal to plant robusta in Costa Rica: arabica only.',
    'In the 2000s, small “micromills” let Costa Rican farmers process their own coffee, and honey processing took off.',
    'Coffee money helped build San José’s National Theatre in the 1890s.',
  ],
  Nicaragua: [
    'Jinotega and Matagalpa in the north grow most of Nicaragua’s coffee.',
    'Much of Nicaragua’s coffee grows under shade trees.',
  ],
  Honduras: [
    'Honduras is Central America’s largest coffee producer.',
    'Marcala was the first Honduran coffee region with a protected designation of origin.',
  ],
  'El Salvador': [
    'The Pacas variety was found on a Salvadoran farm in 1949, and Pacamara was bred there by crossing Pacas with Maragogype.',
    'Much of El Salvador’s coffee is still Bourbon, often on old trees.',
    'Farms around Santa Ana grow on rich volcanic soil.',
  ],
  Guatemala: [
    'Guatemala’s coffee board recognises eight coffee regions, from Huehuetenango to Nuevo Oriente.',
    'Antigua sits in a valley ringed by three volcanoes: Agua, Fuego and Acatenango.',
    'Warm, dry winds from Mexico keep frost off Huehuetenango’s high plateau, so coffee grows up to about 2,000 m.',
  ],
  Mexico: [
    'Chiapas, Oaxaca and Veracruz grow most of Mexico’s coffee.',
    'Mexico is one of the biggest producers of organic coffee.',
    'Café de olla is brewed in a clay pot with cinnamon and piloncillo, an unrefined cane sugar.',
  ],
  Jamaica: [
    'Jamaica Blue Mountain is traditionally shipped in wooden barrels, not sacks.',
    '“Blue Mountain” is a protected name, only for coffee from set areas of the Blue Mountains.',
    'Much of Jamaica’s crop has historically gone to Japan.',
  ],
  Cuba: [
    'Coffee reached Cuba in the mid-1700s.',
    'A café cubano is espresso with sugar whipped into a sweet foam called espumita.',
    'Most of Cuba’s coffee grows in the Sierra Maestra mountains in the east.',
  ],
  Haiti: [
    'In the 1780s, Saint-Domingue (now Haiti) produced around half of the world’s coffee.',
    'Old Typica, descended from early plantings, is still common in Haiti.',
    'Most Haitian coffee is grown by smallholders on steep mountain slopes.',
  ],
  'Dominican Republic': [
    'Most Dominican coffee is drunk at home rather than exported.',
    'Dominicans often brew coffee in a “greca”, a stovetop moka pot.',
    'Barahona, in the south-west mountains, is one of the Dominican Republic’s best-known coffee regions.',
  ],
  'Puerto Rico': [
    'Hurricane Maria in 2017 destroyed a large share of Puerto Rico’s coffee farms.',
    'Yauco, in the south-west mountains, is one of Puerto Rico’s best-known coffee towns.',
  ],
  Rwanda: [
    'After 2000, new washing stations turned Rwanda into a specialty origin. In 2008 it hosted Africa’s first Cup of Excellence.',
    'Almost all Rwandan coffee is Bourbon.',
    'Coffees from Rwanda and Burundi occasionally carry the “potato defect”, a raw-potato smell linked to an insect. One bean can cause it, and it’s obvious in the grounds.',
  ],
  Burundi: [
    'Most Burundian coffee comes from very small farms, often just a few hundred trees.',
    'Like Rwanda’s, Burundi’s coffee is mostly Bourbon.',
    'Kayanza and Ngozi in the north grow much of Burundi’s crop.',
  ],
  Uganda: [
    'Uganda is one of Africa’s biggest coffee exporters, mostly robusta.',
    'Robusta is native to the region and still grows wild in Ugandan forests.',
    'Uganda’s arabica grows on the slopes of Mount Elgon and the Rwenzori mountains.',
  ],
  Tanzania: [
    'Tanzania is famous for peaberries: round, single beans from cherries that grew one seed instead of two.',
    'On Kilimanjaro’s slopes, Chagga farmers grow coffee among banana plants.',
    'Much of Tanzania’s crop is sold at the coffee auction in Moshi.',
  ],
  'DR Congo': [
    'DR Congo’s best-known arabica grows around Lake Kivu, on the border with Rwanda.',
    'DR Congo was once a major coffee exporter, until conflict cut production sharply.',
  ],
  Malawi: [
    'Malawi’s coffee grows mainly in the northern highlands, such as the Misuku Hills.',
    'Coffee is a small crop next to Malawi’s tea and tobacco.',
  ],
  Zambia: [
    'Zambia exports only a little coffee, so a Zambian bag is a rare find.',
    'Zambia shares a high plateau with its coffee-growing neighbours, Tanzania and Malawi.',
  ],
  Zimbabwe: [
    'Zimbabwe’s coffee grows in the Eastern Highlands, around Chipinge and Chimanimani near Mozambique.',
    'Zimbabwe’s coffee production collapsed in the 2000s and is slowly being rebuilt.',
    'A Zimbabwean bag is a rare find outside specialty roasters.',
  ],
  Cameroon: [
    'Cameroon grows arabica in its western highlands and robusta in the lowlands.',
    'Cameroon’s arabica grows around old volcanic peaks in the west.',
    'Coffee is a long-standing Cameroonian export, alongside cocoa.',
  ],
  "Côte d'Ivoire": [
    'In the 1970s Côte d’Ivoire was among the world’s largest coffee producers.',
    'Almost all of Côte d’Ivoire’s coffee is robusta.',
    'Today Côte d’Ivoire is better known as the world’s largest cocoa producer.',
  ],
  Madagascar: [
    'Madagascar grows mostly robusta.',
    'Madagascar is home to dozens of wild coffee species found nowhere else, many with little or no caffeine.',
    'Madagascar is also one of the world’s biggest vanilla growers, so try a vanilla drink with it.',
  ],
  Yemen: [
    'Coffee drinking is first recorded among Sufi monks in Yemen in the 1400s, who drank it to stay awake for night prayers.',
    'The name “mocha” comes from the Yemeni port of Mocha, where coffee was traded for centuries.',
    'Yemeni coffee grows on ancient mountain terraces and is often dried on rooftops.',
    'Qishr is a Yemeni drink made from coffee husks, spiced with ginger.',
  ],
  India: [
    'Legend says the Sufi Baba Budan smuggled seven coffee seeds from Yemen in the 1600s and planted them in the Chikmagalur hills.',
    '“Monsooned Malabar” is left open to monsoon winds for months, which mellows its acidity.',
    'Indian coffee often grows in shade alongside pepper and cardamom.',
    'South Indian filter coffee is often made with chicory and poured between a tumbler and bowl to cool and froth it.',
  ],
  Nepal: [
    'Nepal is a young coffee origin, grown in mid-hill districts such as Gulmi.',
  ],
  Myanmar: [
    'Specialty coffee from Myanmar’s Shan State is a 2010s success story.',
    'Myanmar is mostly a tea country, where tea leaves are even eaten in a salad (lahpet).',
  ],
  Thailand: [
    'Thailand’s Royal Project introduced coffee to northern hill farms to replace opium.',
    'Thai arabica grows in the north around Chiang Rai and Chiang Mai; robusta in the south.',
    'Doi Chaang and Doi Tung are northern Thai mountains now known for coffee.',
  ],
  Laos: [
    'Coffee on the Bolaven Plateau was started by French colonists in the early 1900s.',
    'Most Lao coffee is robusta.',
    'In Laos coffee is often drunk with sweetened condensed milk, as in Vietnam.',
  ],
  Vietnam: [
    'Vietnam is the world’s second-largest coffee producer, mostly robusta.',
    'Vietnam’s coffee output grew hugely after economic reforms in the late 1980s.',
    'Egg coffee, whipped egg yolk with sugar on top, was invented in Hanoi in the 1940s.',
    'The phin is a small metal drip filter that sits on the cup. Try it with condensed milk over ice: cà phê sữa đá.',
  ],
  China: [
    'Yunnan grows almost all of China’s coffee. Its Pu’er region is also famous for tea.',
    'Much of Yunnan’s coffee is Catimor, with more specialty lots each year.',
  ],
  Taiwan: [
    'Taiwan’s coffee growing dates back to the late 1800s.',
    'Alishan, famous for oolong tea, also grows small amounts of coffee.',
    'Berg Wu, from Taiwan, won the World Barista Championship in 2016.',
  ],
  Philippines: [
    'In the 1880s, while rust hit other origins, the Philippines briefly became one of the world’s top coffee exporters.',
    'The Philippines grows all four commercial coffees: arabica, robusta, liberica and excelsa.',
    'Kapeng barako, from Batangas, is liberica: big, bold and smoky.',
  ],
  Indonesia: [
    'The Dutch brought coffee to Java in the late 1600s, and “java” became slang for coffee.',
    'Sumatra’s earthy, heavy body comes from wet-hulling: beans are hulled while still damp.',
    'Kopi luwak passes through civets. Much of it now comes from caged animals, which is why many roasters avoid it.',
    'In Bali’s Kintamani highlands, coffee is often grown alongside citrus trees.',
  ],
  'Timor-Leste': [
    'The Timor Hybrid, a natural cross of arabica and robusta found in Timor in the 1920s, is a parent of many rust-resistant varieties.',
    'Coffee is one of Timor-Leste’s main exports.',
    'Ermera is Timor-Leste’s biggest coffee district.',
  ],
  'Papua New Guinea': [
    'Most Papua New Guinea coffee comes from small “garden” plots in the highlands.',
    'Much PNG coffee is grown without chemicals: organic in practice, if not certified.',
  ],
};

export const GENERAL_FACTS: string[] = [
  'Coffee “beans” are the seeds of a cherry, usually two to a fruit.',
  'Arabica is a natural cross between two other coffee species, robusta (Coffea canephora) and Coffea eugenioides.',
  'Robusta has roughly twice the caffeine of arabica.',
  'Caffeine helps protect the coffee plant: it’s bitter and toxic to many insects.',
  'The coffee belt lies between the Tropics of Cancer and Capricorn.',
  'Coffee cherries ripen unevenly, so specialty coffee is often hand-picked over several passes.',
  'Green coffee keeps for months; once roasted, it’s at its best for a few weeks.',
  '“First crack” is the popcorn-like pop as beans expand during roasting. Light roasts stop soon after it.',
  'Dark roasts don’t have more caffeine. By weight, light and dark are about the same.',
  'Coffee has over 800 aroma compounds, more than wine.',
  'Cascara is tea brewed from dried coffee cherry husks. It’s fruity, and it’s “coffee” without the bean.',
  'Gesha (often spelt Geisha) is named after the Gesha area of Ethiopia.',
  'Peaberries make up roughly 5–10% of a harvest.',
  'Coffee rust wiped out Sri Lanka’s (then Ceylon’s) coffee in the 1870s and 80s, so it switched to tea.',
  'Coffee drinking is first recorded in Yemen’s Sufi monasteries in the 1400s.',
  '17th-century London coffee houses were called “penny universities”: a penny bought coffee and conversation.',
  'Lloyd’s of London began in Edward Lloyd’s coffee house in the 1680s.',
  'Turkish coffee is on UNESCO’s list of Intangible Cultural Heritage.',
  'Melitta Bentz invented the paper coffee filter in 1908, using blotting paper from her son’s school book.',
  'The Chemex was designed by chemist Peter Schlumbohm in 1941 and is in New York’s Museum of Modern Art.',
  'Alfonso Bialetti’s moka pot appeared in 1933.',
  'The AeroPress (2005) was invented by Alan Adler, who also invented the Aerobie flying ring.',
  '“Espresso” comes from the Italian for “pressed out”.',
  'Achille Gaggia’s lever machine of 1948 made crema a feature of espresso.',
  'Cappuccino is named after the brown habits of Capuchin friars.',
  'Australia and New Zealand both claim the flat white.',
  'Ludwig Roselius started the first commercial decaf in 1903. It became Kaffee HAG.',
  'The Swiss Water method decaffeinates with water alone, no solvents.',
  'An espresso is stronger per sip, but a mug of filter usually has more caffeine.',
  'Brewed coffee is about 98% water, so the water you use matters.',
  'The World Barista Championship began in 2000.',
  'Coffee “cupping” is how professionals taste: hot water on grounds, break the crust, slurp from a spoon.',
  'The SCA’s ideal brewing water has about 150 mg/L of dissolved minerals: not distilled, not hard.',
  'Cold brew can taste less acidic because some compounds only dissolve well in hot water.',
  'Coffee tastes sweeter and more acidic as it cools from piping hot.',
  'Kyoto-style cold drip drips water onto coffee one drop at a time, over many hours.',
];

/** What a country's coffee is often like, for "nothing from X on your map yet" tips. */
export const COUNTRY_STYLE: Record<string, string> = {
  Ethiopia: 'often floral, with citrus and berry',
  Kenya: 'often bright, with blackcurrant and tomato-like acidity',
  Colombia: 'often balanced, with caramel and red fruit',
  Brazil: 'often nutty and chocolatey, with low acidity',
  Guatemala: 'often chocolate and spice',
  'Costa Rica': 'often clean, with honey sweetness',
  Rwanda: 'often red fruit and black tea',
  Burundi: 'often red fruit and black tea',
  Indonesia: 'often earthy, herbal and full-bodied',
  Yemen: 'often winey and spiced',
  Panama: 'home of Gesha, often jasmine and bergamot',
};

// ---- More facts (December 2026) ------------------------------------------------
// Added after the first set, so the keys of facts already shown stay the same.

const MORE_COUNTRY_FACTS: Record<string, string[]> = {
  Ethiopia: [
    'Ethiopia is Africa’s largest coffee producer.',
    'In Amharic, coffee is “buna”.',
    'Many Ethiopian coffees are named after the washing station or cooperative that processed them, not a single farm.',
    'Ethiopian naturals are dried as whole cherries on raised beds, often for two to four weeks.',
  ],
  Kenya: [
    'Kenyan smallholders deliver their cherries to cooperative wet mills, which Kenyans call “factories”.',
    'Kenya’s main crop is picked around October to December, with a smaller “fly crop” in spring.',
    'Ruiru 11 and Batian are Kenyan-bred varieties that resist coffee berry disease and leaf rust.',
  ],
  Colombia: [
    'Colombia is the world’s largest producer of washed arabica.',
    'Colombian coffee grows along the three branches of the Andes that run through the country.',
    '“Tinto” is the small, everyday black coffee drunk all over Colombia.',
  ],
  Brazil: [
    'Brazil’s harvest runs roughly from May to September.',
    'Brazil is also one of the biggest coffee-drinking countries in the world.',
    'A cafezinho is Brazil’s small, sweet black coffee, offered as a welcome.',
  ],
  Peru: [
    'Much of Peru’s coffee grows between about 1,200 and 2,000 m.',
    'Peru’s main harvest runs roughly from April to September.',
  ],
  Bolivia: ['Bolivia grows very little coffee, so its best lots are prized when they appear.'],
  Ecuador: ['Loja, in the south, is Ecuador’s best-known speciality coffee region.'],
  Panama: [
    'Panama grows only a little coffee, but its Geshas are among the most expensive coffees in the world.',
    'Most Panamanian speciality coffee comes from the highlands of Chiriquí, near the Costa Rican border.',
  ],
  'Costa Rica': [
    'Coffee was Costa Rica’s main export in the 1800s and shaped its economy.',
    'Tarrazú, south of San José, is Costa Rica’s most famous coffee region.',
  ],
  Nicaragua: ['Nicaragua’s main harvest runs from about November to March.'],
  Honduras: [
    'Honduran coffee grew fast in the 2000s and 2010s, overtaking Guatemala’s.',
    'Honduras’s harvest runs roughly from November to April.',
  ],
  'El Salvador': ['El Salvador still has many old Bourbon trees, partly because farms weren’t replanted during the civil war of the 1980s.'],
  Guatemala: [
    'Coffee has been one of Guatemala’s main exports since the late 1800s.',
    'Many Guatemalan coffees grow in mineral-rich volcanic soil.',
  ],
  Mexico: ['Much Mexican coffee is grown by Indigenous smallholders in the southern states.'],
  Jamaica: ['Blue Mountain coffee grows in cool, misty mountains, which slow ripening.'],
  Cuba: ['Cuba’s coffee exports fell sharply after the 1960s.'],
  Rwanda: [
    'Coffee is one of Rwanda’s main exports.',
    'Rwanda is called “the land of a thousand hills”, and coffee grows on many of them.',
  ],
  Burundi: ['Most Burundian coffee is washed at central washing stations, from cherries delivered by many small farms.'],
  Uganda: ['Coffee is one of Uganda’s biggest exports.'],
  Tanzania: ['Tanzanian arabica grows on Kilimanjaro and Mount Meru in the north, and in the Southern Highlands around Mbeya.'],
  India: [
    'India grows both arabica and robusta, much of it in the state of Karnataka.',
    'India drinks a lot of its own coffee, especially in the south.',
  ],
  Vietnam: ['Vietnam’s coffee is centred on the Central Highlands, around Buôn Ma Thuột.'],
  Indonesia: [
    'Indonesia is one of the world’s biggest coffee producers, mostly robusta.',
    'Indonesian coffee comes from many islands: Sumatra, Java, Sulawesi, Bali, Flores and Papua.',
  ],
  'Papua New Guinea': ['Coffee is one of Papua New Guinea’s main farm exports.'],
  China: ['China’s coffee growing has expanded quickly this century, centred on Yunnan.'],
  'United States': [
    'Hawaii’s Kona coffee grows on the slopes of the Hualālai and Mauna Loa volcanoes on the Big Island.',
    'Coffee was first planted in Kona in the 1800s, and many Kona farms are small family plots.',
    'California now has small coffee groves too, mostly around Santa Barbara.',
  ],
  'Central African Republic': ['The Central African Republic grows mostly robusta, and exports very little.'],
  Guinea: ['Guinea’s coffee grows mostly in the forested south-east, around Macenta.'],
  Togo: ['Togo grows mostly robusta, in the hilly Plateaux region near Ghana.'],
  Angola: [
    'In the early 1970s Angola was among the world’s biggest coffee producers, mostly robusta.',
    'Angola’s coffee industry collapsed during its long civil war and is only slowly recovering.',
  ],
  Ghana: ['Ghana is famous for cocoa; coffee is only a small crop there.'],
  Nigeria: ['Nigeria grows mostly robusta, with a little arabica on the high Mambilla Plateau.'],
  'Sierra Leone': ['Sierra Leone is home to Coffea stenophylla, a rare wild species that tastes surprisingly like arabica but copes with more heat.'],
  Mauritius: ['Mauritius grows only a little coffee, mostly around Chamarel in the south-west.'],
  'Saudi Arabia': [
    'Saudi Arabia grows coffee on mountain terraces in the south-west, around Jazan, close to Yemen.',
    'Khawlani coffee from Jazan is on UNESCO’s list of Intangible Cultural Heritage.',
  ],
  Malaysia: [
    'Malaysia is one of the few places growing liberica commercially.',
    'Traditional Malaysian kopi is often roasted with sugar and margarine.',
  ],
  Australia: [
    'Australia grows coffee in tropical northern Queensland and in northern New South Wales.',
    'Australia grows very little coffee but drinks a lot of it: it’s famous for its café culture.',
  ],
};
for (const [c, list] of Object.entries(MORE_COUNTRY_FACTS)) COUNTRY_FACTS[c] = [...(COUNTRY_FACTS[c] ?? []), ...list];

GENERAL_FACTS.push(
  'Coffee is grown in over 70 countries.',
  'Roughly 60% of the world’s coffee is arabica and 40% robusta.',
  'A new coffee tree takes three to four years to produce its first crop.',
  'Coffee flowers are white and smell a little like jasmine.',
  'Most coffee is roasted in the country where it’s drunk, not where it’s grown.',
  'Roasting turns sugars and amino acids into hundreds of new flavour compounds, through the Maillard reaction and caramelisation.',
  'Beans lose around 12–20% of their weight in the roaster, mostly as water.',
  'Fresh beans give off carbon dioxide for days. The one-way valve on the bag lets it out without letting air in.',
  'Grinding exposes far more surface, which is why ground coffee goes stale so much faster than whole beans.',
  'Finer grinds extract faster, which is why grind is the main dial when dialling in.',
  'Most hot coffee is brewed with water between about 90 and 96 °C.',
  'Very hard water can make coffee taste flat; very soft water can make it taste sour and thin.',
  'Crema is carbon dioxide bubbles, oils and fine particles. Fresher coffee makes more of it.',
  'The word “coffee” reached English in the late 1500s, via the Dutch “koffie” from the Turkish “kahve” and the Arabic “qahwa”.',
  'England’s first coffee house opened in Oxford in the 1650s.',
  'Angelo Moriondo patented a steam-driven espresso machine in Turin in 1884.',
  'Coffee is often called the second most traded commodity after oil. It’s a myth: coffee is big, but nowhere near second.',
  'Decaf is made from green beans, before they’re roasted.',
  'Coffee scoring 80 or more out of 100 at cupping counts as “speciality”.',
);

/** Facts about well-known regions, keyed "Country|Region" using the names in origins.ts. */
export const REGION_FACTS: Record<string, string[]> = {
  'Ethiopia|Yirgacheffe': ['Yirgacheffe, in the Gedeo zone, is famous for floral, citrusy washed coffees.'],
  'Ethiopia|Sidama': ['Sidama (often spelt Sidamo) is a large coffee region in southern Ethiopia, known for bright, fruity cups.'],
  'Ethiopia|Guji': ['Guji coffees were once sold as Sidamo; Guji is now famous in its own right, especially for intense naturals.'],
  'Ethiopia|Harrar': ['Harrar, in the dry east, is famous for wild, blueberry-like naturals.'],
  'Ethiopia|Limu': ['Limu, in the west, is known for washed coffees with a winey, spicy character.'],
  'Ethiopia|Jimma': ['Jimma, in the west, is one of Ethiopia’s largest coffee-growing areas.'],
  'Ethiopia|Kaffa': ['Kaffa is sometimes said to have given coffee its name, though that’s debated.'],
  'Kenya|Nyeri': ['Nyeri, on the slopes of Mount Kenya, is known for intense, blackcurrant-like coffees.'],
  'Kenya|Kirinyaga': ['Kirinyaga grows coffee in the rich volcanic soil of Mount Kenya’s southern slopes.'],
  'Kenya|Kiambu': ['Kiambu, just north of Nairobi, is one of Kenya’s oldest coffee areas.'],
  "Kenya|Murang'a": ['Murang’a, between Nyeri and Kiambu, has many smallholder cooperatives.'],
  'Colombia|Huila': ['Huila, in the south, is one of Colombia’s top coffee departments for both volume and quality.'],
  'Colombia|Nariño': ['Nariño, near Ecuador, grows coffee very high, often above 1,800 m, close to the equator.'],
  'Colombia|Cauca': ['Cauca’s coffee grows on the high plateau around Popayán.'],
  'Colombia|Antioquia': ['Antioquia, around Medellín, is one of Colombia’s biggest coffee departments.'],
  'Colombia|Quindío': ['Quindío is part of Colombia’s Coffee Axis (Eje Cafetero) and its UNESCO coffee landscape.'],
  'Colombia|Caldas': ['Caldas is part of Colombia’s Coffee Axis (Eje Cafetero) and its UNESCO coffee landscape.'],
  'Colombia|Risaralda': ['Risaralda is part of Colombia’s Coffee Axis (Eje Cafetero) and its UNESCO coffee landscape.'],
  'Colombia|Sierra Nevada': ['The Sierra Nevada de Santa Marta is the world’s highest coastal mountain range.'],
  'Brazil|Sul de Minas': ['Sul de Minas, in southern Minas Gerais, is one of Brazil’s largest coffee regions.'],
  'Brazil|Cerrado Mineiro': ['Cerrado Mineiro was the first Brazilian coffee region with a protected designation of origin.'],
  'Brazil|Mogiana': ['Mogiana takes its name from an old railway line that carried coffee to the coast.'],
  'Brazil|Espírito Santo': ['Espírito Santo grows much of Brazil’s robusta, which Brazilians call conilon.'],
  'Brazil|Rondônia': ['Rondônia, in the Amazon, is one of Brazil’s main robusta-growing states.'],
  'Guatemala|Antigua': ['Antigua’s coffee grows around the old colonial capital, in soil rich with volcanic ash.'],
  'Guatemala|Atitlán': ['Atitlán’s coffee grows around Lake Atitlán, ringed by volcanoes.'],
  'Guatemala|Cobán': ['Cobán is rainy and cloudy for much of the year, unusual for Guatemalan coffee country.'],
  'Costa Rica|Tarrazú': ['Tarrazú’s coffee grows on high, steep slopes and is picked by hand.'],
  'Costa Rica|West Valley': ['West Valley, around Naranjo, is home to many small micromills.'],
  'Panama|Boquete': ['Boquete’s farms are cooled by a fine mist from the Caribbean side called bajareque.'],
  'Honduras|Copán': ['Copán, home to famous Maya ruins, borders Guatemala.'],
  'Mexico|Chiapas': ['Chiapas, bordering Guatemala, is Mexico’s biggest coffee-growing state.'],
  'Peru|Cajamarca': ['Cajamarca, in the north, is one of Peru’s largest coffee regions.'],
  'Indonesia|Aceh': ['Aceh’s Gayo highlands surround the lake of Laut Tawar.'],
  'Indonesia|Bali': ['Bali’s Kintamani coffee grows near the volcano Mount Batur.'],
  'Indonesia|Toraja': ['Sulawesi’s Toraja highlands are known for full-bodied, earthy coffee.'],
  'Yemen|Haraz': ['The Haraz mountains, west of Sana’a, are famous for steep coffee terraces.'],
  'India|Chikmagalur': ['Chikmagalur is where coffee is said to have first been planted in India.'],
  'India|Coorg': ['Kodagu (Coorg) is India’s largest coffee-growing district.'],
  'Tanzania|Mbeya': ['Mbeya, in the Southern Highlands, is one of Tanzania’s main arabica areas.'],
  'Rwanda|Lake Kivu': ['Many Rwandan washing stations sit near Lake Kivu, which keeps the climate mild.'],
};

/** Facts about the main processes, keyed by the ids in badges.ts. */
export const PROCESS_FACTS: Record<string, string[]> = {
  washed: [
    'Washed coffees have the fruit removed before drying, so they often taste cleaner and brighter.',
    'In washed processing, beans usually ferment for a day or two to loosen the sticky fruit before it’s washed off.',
  ],
  natural: [
    'Naturals are dried inside the whole cherry, often giving fruitier, heavier and sometimes winey cups.',
    'Natural processing is the oldest way to prepare coffee, and still common where water is scarce.',
  ],
  honey: [
    'Honey coffees are dried with some of the sticky fruit still on the bean. No bees are involved.',
    'Yellow, red and black honey describe how much fruit is left on and how slowly the beans dry.',
  ],
  anaerobic: ['Anaerobic coffees ferment in sealed tanks without oxygen, which can bring intense, boozy or tropical flavours.'],
  carbonic: ['Carbonic maceration borrows from winemaking: whole cherries ferment in tanks filled with carbon dioxide.'],
  thermal: ['Thermal shock is a modern experimental process that moves the coffee between hot and cold water during fermentation.'],
  wethulled: ['Wet-hulling strips the parchment while the beans are still damp, to speed drying in Indonesia’s humid climate.'],
  funky: ['Co-fermented coffees are fermented with added fruit, yeast or spices. They divide opinion.'],
  decaf: [
    'Sugarcane (EA) decaf uses ethyl acetate made from fermented sugarcane, and is common in Colombia.',
    'In the EU, roasted decaf can contain no more than 0.1% caffeine.',
  ],
};

/** Facts about varietals, keyed by the ids in badges.ts. */
export const VARIETAL_FACTS: Record<string, string[]> = {
  gesha: ['Gesha was collected from the Gesha area of Ethiopia in the 1930s and passed through research stations before reaching Panama.'],
  sl: ['SL28 copes well with drought and is known for bright, blackcurrant-like acidity.'],
  bourbon: ['Bourbon is named after the island of Bourbon (now Réunion), where the French grew it in the 1700s.'],
  pinkbourbon: ['Pink Bourbon, from Huila in Colombia, has pink-skinned cherries. Genetic studies suggest it’s related to Ethiopian landraces, not Bourbon.'],
  typica: ['Typica is one of the oldest cultivated arabicas; much of the world’s coffee descends from it.'],
  caturra: ['Caturra is a natural dwarf mutation of Bourbon found in Brazil, so it can be planted closely together.'],
  catuai: ['Catuaí is a Brazilian cross of Mundo Novo and Caturra.'],
  pacamara: ['Pacamara beans are famously large, from their Maragogype parent.'],
  maragogype: ['Maragogype is a Typica mutation found in Brazil, with giant beans.'],
  heirloom: ['“Heirloom” covers Ethiopia’s thousands of local varieties, many grown wild or in gardens.'],
  castillo: ['Castillo was bred by Colombia’s coffee research centre, Cenicafé, to resist leaf rust.'],
  sidra: ['Sidra’s origins are debated; it’s often described as a cross of Bourbon and Typica.'],
  mundonovo: ['Mundo Novo is a natural cross of Typica and Bourbon, found in Brazil.'],
  robusta: ['Robusta (Coffea canephora) is hardier than arabica and has more caffeine.'],
  liberica: ['Liberica has large, irregular beans and a smoky, fruity flavour. It’s grown in the Philippines and Malaysia.'],
};

/** Facts about growing altitude, for beans with one. */
export const ALTITUDE_FACTS: string[] = [
  'Higher farms have cooler nights, so cherries ripen more slowly and the beans tend to be denser.',
  'Dense, high-grown beans often taste brighter and more complex, and can take a finer grind and hotter water.',
  'Altitude works with latitude: near the equator, coffee must grow higher to find the same cool conditions.',
  'Low-grown coffee, under about 1,000 m, tends to be softer and rounder, with less acidity.',
  '“SHB” (Strictly Hard Bean) on Central American coffee means it was grown high, roughly above 1,200–1,400 m depending on the country.',
  'Robusta usually grows lower and warmer than arabica.',
];

/** Facts about each brew method, for The Daily Grind and History. */
export const METHOD_FACTS: Record<string, string[]> = {
  espresso: [
    'Espresso is usually brewed at around 9 bar, about nine times the pressure of the air around us.',
    'A classic espresso ratio is about 1:2. A ristretto is shorter, a lungo longer.',
    'Lever machines let you shape pressure by hand, as the first crema-making machines did.',
  ],
  filter: [
    'Pour-over shows off origin character: the paper filter catches most of the oils and fine particles.',
    'The SCA’s “golden cup” standard is about 55 g of coffee per litre of water.',
  ],
  immersion: [
    'Immersion brewing extracts evenly, because all the coffee sits in all the water.',
    'French press coffee tastes heavier because its metal mesh lets oils and fine particles through.',
  ],
  moka: [
    'Alfonso Bialetti’s aluminium Moka Express went on sale in Italy in 1933.',
    'A moka pot brews at only about 1–2 bar, so it makes strong coffee, not true espresso.',
    'Starting with hot water in the base gets the coffee off the heat sooner, which keeps it from tasting burnt.',
    'Take a moka off the heat as soon as it sputters, and cool the base under the tap to stop it brewing.',
  ],
  coldbrew: [
    'Cold brew takes 12–24 hours because cold water extracts so slowly.',
    'Cold brew concentrate keeps for about one to two weeks in the fridge.',
  ],
};

// ---- Picking facts --------------------------------------------------------------

export interface Fact { key: string; text: string }

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export const countryFacts = (c: CoffeeCountry): Fact[] =>
  (COUNTRY_FACTS[c.name] ?? []).map((text, i) => ({ key: `I:${c.iso}:${i}`, text }));

export const regionFacts = (c: CoffeeCountry, region: string): Fact[] =>
  (REGION_FACTS[`${c.name}|${region}`] ?? []).map((text, i) => ({ key: `R:${c.iso}:${slug(region)}:${i}`, text }));

export const generalFacts = (): Fact[] => GENERAL_FACTS.map((text, i) => ({ key: `J:${i}`, text }));

export const methodFacts = (method: string): Fact[] => (METHOD_FACTS[method] ?? []).map((text, i) => ({ key: `M:${method}:${i}`, text }));

/** Every fact about one bean: its countries (all of a blend's), region, process, varietal and altitude. */
export const beanFacts = (b: Pick<Bean, 'originCountry' | 'region' | 'process' | 'varietal' | 'altitudeMasl'>): Fact[] => {
  const countries = findCountries(b.originCountry);
  const region = countries.map((c) => ({ c, r: findRegion(c, b.region) })).find((x) => x.r);
  return [
    ...countries.flatMap(countryFacts),
    ...(region ? regionFacts(region.c, region.r!.name) : []),
    ...processIdsOf(b.process).flatMap((id) => (PROCESS_FACTS[id] ?? []).map((text, i) => ({ key: `P:${id}:${i}`, text }))),
    ...varietalIdsOf(b.varietal).flatMap((id) => (VARIETAL_FACTS[id] ?? []).map((text, i) => ({ key: `V:${id}:${i}`, text }))),
    ...(b.altitudeMasl ? ALTITUDE_FACTS.map((text, i) => ({ key: `A:${i}`, text })) : []),
  ];
};
