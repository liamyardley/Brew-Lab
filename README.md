# Brew Log

A personal coffee brew logger built as an installable PWA (Android Chrome first). It's simple on the surface, with more detail when you want it.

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
| IndexedDB (Dexie): beans, brewers, grinders, profiles, brews | `src/lib/db.ts` |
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
2. **Tasting:** stars, a "what went wrong" tag, food-anchored sliders, "did you taste?" chips and the flavour wheel. Also drink assembly.
3. **Google Drive backup:** same approach as Little Milestones (`drive.appdata`, Google Identity Services).
4. **LLM features:** Barista AI, bean label scanning, and specs from equipment product links.
5. **Analytics.**
