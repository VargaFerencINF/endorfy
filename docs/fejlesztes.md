# Fejlesztés és kiadás

## Összeállítás

Node.js 22 kell hozzá.

```bash
npm install
npm run build
npm test
```

A `npm run build` a `dist/kopogo.html` fájlt készíti el. A telepítőhöz Linuxon még ez kell:

```bash
sudo apt install nsis gcc-mingw-w64-x86-64 unzip
npm run installer
```

A végleges tömörítés percekig tart. Próbához gyorsabb a `FAST=1 npm run installer`.

## Tesztek

- `tests/unit`: protokoll, kódolás, effektek, játékok. A `npm test` futtatja.
- `tests/e2e/browser.mjs`: végigkattintja a programot Chromiumban, szimulált billentyűzettel. Playwright kell hozzá.
- `tests/e2e/windows.mjs`: valódi Windowson telepít, elindít, kipróbál és eltávolít. A GitHub Actions futtatja minden módosítás után.

## Új effekt

A `src/lights/effects.js` fájlban a `LIVE_EFFECTS` egy új eleme. Minden effekt egy függvény, amely egy billentyű helyéből és az időből `[piros, zöld, kék]` színt ad vissza. A több lépésből álló jelenetek a `src/lights/animations.js` fájlban vannak.

## Kiadás

1. Írd át a verziót a `package.json` fájlban, és futtasd a `npm install` parancsot.
2. Vegyél fel egy bejegyzést a `CHANGELOG.md` elejére.
3. A GitHubon a **Releases**, **Draft a new release** alatt hozz létre egy kiadást új, a verzióval egyező címkével, például `v2.1.0`. Egy feltöltött címke is elég.

A többi automatikus: a `release.yml` elkészíti a telepítőt, kipróbálja Windowson, és csak siker esetén teszi mellé a fájlokat és a leírást.
