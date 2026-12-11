// Copies the website (site/) to the root of dist/, next to the app in dist/app/,
// plus the icons and link-preview image the website shares with the app.
import { cpSync, copyFileSync, existsSync, rmSync, readdirSync } from 'node:fs';

const out = 'dist';
// Clear anything at the root from an older build (but keep the app just built).
for (const f of readdirSync(out)) if (f !== 'app') rmSync(`${out}/${f}`, { recursive: true, force: true });
cpSync('site', out, { recursive: true });
for (const f of ['favicon.ico', 'favicon-32.png', 'apple-touch-icon.png', 'logo.png', 'logo-dark.png', 'og-image.png', 'icon-192.png']) {
  if (existsSync(`public/${f}`)) copyFileSync(`public/${f}`, `${out}/${f}`);
}
console.log('website copied to dist/');
