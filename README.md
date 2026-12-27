# Kopogó

Saját vezérlőprogram Endorfy vezetékes billentyűzetekhez (Omnis, Thock, Thock TKL, Thock Compact, Thock 75%).
Egyetlen fájl, telepítés nélkül: a `kopogo.html`.

## Használat

1. Zárd be a gyári Endorfy programot, a tálcáról is.
2. Nyisd meg a `kopogo.html` fájlt Chrome-ban vagy Edge-ben. (Firefox és Safari nem éri el a billentyűzetet.)
3. Kattints a **Csatlakozás** gombra, és válaszd ki a billentyűzetet.

A profilok a böngészőben tárolódnak. A Beállítások fülön fájlba menthetők.

## Mi marad meg a billentyűzeten?

| Funkció | A program nélkül is működik |
| --- | --- |
| Beépített effektek | igen |
| Festés, mentés után | igen |
| Kiosztás és makrók, feltöltés után | igen |
| Élő effektek (hangsáv, képernyő, saját képlet és a többi) | nem, csak nyitott ablak mellett |

## Fejlesztés

```bash
npm install
npm run build
npm test
```

- `src/protocol.js`: a billentyűzet HID-parancsai
- `src/effects.js`: beépített effektek rajza és az élő effektek
- `src/keys.js`: billentyűkódok, feliratok, műveletek
- `src/models.js`: modellek billentyűhelyei
- `tests/browser.mjs`: böngészős végigpróbálás szimulált billentyűzettel (Playwright kell hozzá)

A protokoll a gyári program elemzéséből és az [OpenRGB](https://gitlab.com/CalcProgrammer1/OpenRGB) EVision V2 vezérlőjének
megfigyeléseiből származik; a kód saját. A program csak ezekből ismert parancsokat küld, firmware-t nem ír.
Betűtípus: Barlow (SIL Open Font License 1.1).

Nem hivatalos program, az Endorfyhoz nincs köze.
