# BrewTheory

A personal coffee brew logger built as an installable PWA (Android Chrome first). It's simple on the surface, with more detail when you want it.

**Live:** https://brewtheory.uk (website) and https://brewtheory.uk/app/ (the app) — open the app in Chrome on Android, then menu → **Add to home screen**. Every push to `main` is tested and deployed by [.github/workflows/deploy.yml](.github/workflows/deploy.yml).

## Run it

```
npm install
npm run dev        # http://localhost:5180
npm test           # unit tests (data layer, profiles, backup)
npm run build      # production build in dist/
```

The build uses relative paths and hash routing, so `dist/` works from any sub-path, including GitHub Pages.

## How it's put together

| Area | Where |
|---|---|
| Data shapes | `src/lib/types.ts` |
| IndexedDB (Dexie): beans, brewers, grinders, profiles, brews, drinks, café tastings | `src/lib/db.ts` |
| Café tastings: drink picks, map links, per-café summaries | `src/lib/cafe.ts` |
| Analytics: rankings, trends, dial-in, sweet spot | `src/lib/insights.ts` |
| Coffee countries, spellings and regions | `src/lib/origins.ts` |
| bArIsta's brew tips (rules, rest periods, choosing one) and coffee facts | `src/lib/tips.ts`, `src/lib/facts.ts` |
| Badges: every rule, levels and ring colours | `src/lib/badges.ts` |
| bArIsta AI: the key on this device, OpenRouter calls, reading a bag and the roaster's page | `src/lib/barista.ts`, `src/lib/scan.ts` |
| bArIsta AI: persona, what it's told about your kit and brews, starting recipe, dial-in help | `src/lib/advice.ts` |
| Bean map counts per country and region | `src/lib/beanMap.ts` |
| Map shapes, drawn once by `npm run build:map` (run it after changing `origins.ts`) | `scripts/build-bean-map.ts` → `src/data/bean-map.json` |
| Brew profiles: stage types, slider ranges, built-in presets, graph maths | `src/lib/profiles.ts` |
| Per-grinder scales | `src/lib/grind.ts` |
| JSON export / import (also the future Drive backup format) | `src/lib/backup.ts` |
| Screens | `src/screens/` |

**Key rules**

- **Bean stock stays in step with the log.** Logging a brew takes its dose off the bag. Editing or deleting a brew puts it back.
- **Each brew keeps its own copy of the profile stages,** so editing or deleting a profile never changes past brews.
- **Built-in profiles can't be edited.** They're re-seeded on every start, so you save a copy to change one.
- **Equipment used by past brews is retired, not deleted.**

## Roadmap

1. **Core logging** (done): beans, kit, profiles, brew again, history, export and import.
2. **Tasting and drinks** (done): half-star rating, a "what went wrong" tag with a hint for next time, food-anchored balance sliders, "did you taste?" chips and a three-ring flavour wheel. Notes you find are remembered on the bean. Optional drink layer with saved recipes.
3. **Google Drive backup** (done, needs a client ID; see [DRIVE_SETUP.md](DRIVE_SETUP.md)): connect, back up, restore, auto-backup after changes, a home-screen reminder, and a guard that stops an empty device overwriting a fuller backup.
4. **Tasting out** (done): log a coffee at a café (café, optional location, drink, bean details, the same tasting). Shows in History under **Out** and on a Cafés page. A bean you liked can go on a **To buy** list.
5. **The Daily Grind** (stats, done; the code calls it Insights): rating over time, what you rate highest (origin, process, roast, roaster, bean, brewer, café, drink), what your favourite cups have in common, dial-in charts with your sweet spot per method, common misses, and the flavours you find.
6. **Bean map and top cafés** (done): 56 coffee-growing countries (Hawaii in its own box) shaded by how many of your beans (or cups) came from each, scaled to your most-bought country. Blends ("Brazil, Colombia") count for each country at a share. Tap a country for its regions as pins. Your top 5 cafés by cups logged, on the Cafés page and in The Daily Grind.
7. **bArIsta offline** (done): one quiet tip on the new brew screen from rules over your log (freshness, last time's result, technique, exploring, care) and coffee facts for every origin. **Bean There, Done That**: about 150 badges earned from your log (cups, methods, drinks, a passport stamp per country, areas, varietals, processes, altitude, roasts, bags, tasting skill, cafés, habits), most levelling up every 5 cups. Plan and full lists in [docs/BARISTA_PLAN.md](docs/BARISTA_PLAN.md).
8. **bArIsta (LLM features)**, in progress. Done: your own OpenRouter key in Settings (kept on the device), **Scan the bag** on the bean form, which reads the label from a photo and fills gaps from the roaster's own page; a **starting recipe** on the new brew form; and **dial-in help** on a tasted brew ("what should I change?", with "Brew again with this"). All advice uses your own kit, grinder scale and brews. Still to come: new drink recipes. Runs on Gemma 4 (26B-A4B) through OpenRouter.
