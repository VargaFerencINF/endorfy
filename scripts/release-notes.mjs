// Kiírja a CHANGELOG.md adott verzióhoz tartozó részét: node scripts/release-notes.mjs v2.1.0
import { readFileSync } from 'node:fs';
const version = process.argv[2].replace(/^v/, ''), log = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
const part = log.split(/^## /m).find((x) => x.startsWith(`${version} `) || x.startsWith(`${version}\n`));
if (!part) throw new Error(`Nincs ${version} bejegyzés a CHANGELOG.md fájlban.`);
console.log(`${part.slice(part.indexOf('\n') + 1).trim()}

### Telepítés

1. Zárd be a gyári Endorfy programot, a tálcáról is.
2. Töltsd le és indítsd el a \`Arclight-telepito-${version}.exe\` fájlt. 64 bites Windows 10 vagy 11 kell hozzá.
3. Az exe nincs digitálisan aláírva, ezért a Windows figyelmeztethet. Ilyenkor: **További információ**, majd **Futtatás mindenképpen**.

A \`arclight.html\` a telepítés nélküli változat, Chrome-ban vagy Edge-ben nyisd meg.`);
