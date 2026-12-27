# Kopogó

Saját vezérlőprogram Endorfy vezetékes billentyűzetekhez (Omnis, Thock, Thock TKL, Thock Compact, Thock 75%).

Két formában használható:

- **Windows-program** (`Kopogo-telepito-*.exe`): a háttérben is fut, és minden funkciót tud.
- **Weboldal** (`kopogo.html`): telepítés nélkül nyitható meg Chrome-ban vagy Edge-ben, kevesebb funkcióval.

Használat előtt zárd be a gyári Endorfy programot, a tálcáról is.

## Mit tud?

| Funkció | Windows-program | Weboldal |
| --- | --- | --- |
| Beépített effektek, festés, kiosztás, makrók | igen | igen |
| Élő effektek, rétegek, kijelzők a billentyűkön | igen, a háttérben is | nyitott ablaknál |
| Reagálás minden programban leütött billentyűre | igen | nem |
| Okos billentyűk (program, weboldal, szöveg, profil) | igen | nem |
| Profilváltás az előtérben lévő program szerint, elalvás | igen | nem |
| Kopogáshang, időzítő, játékok, statisztika | igen | csak ebben az ablakban |

A beépített effektek, a mentett festés, a feltöltött kiosztás és a makrók a billentyűzetben maradnak, a program nélkül is működnek.

A program a leütéseket nem naplózza és nem küldi sehová. A statisztika külön bekapcsolható, és csak darabszámot tárol.

## Fejlesztés

```bash
npm install
npm run build
npm test
npm run installer
```

A telepítőhöz `nsis`, `gcc-mingw-w64-x86-64` és `unzip` kell. A `.github/workflows/windows.yml` minden módosítás után elkészíti, és valódi Windowson ki is próbálja.

- `src/protocol.js`: a billentyűzet HID-parancsai
- `src/effects.js`: beépített effektek rajza és az élő effektek
- `src/keys.js`: billentyűkódok, feliratok, műveletek
- `src/models.js`: modellek billentyűhelyei
- `src/extras.js`, `src/sounds.js`, `src/games.js`: automatika, okos billentyűk, hangok, játékok
- `desktop/`: a Windows-program kerete (Electron), a natív modul (`win32.c`) és a telepítő
- `tests/browser.mjs`: böngészős végigpróbálás szimulált billentyűzettel (Playwright kell hozzá)

A protokoll a gyári program elemzéséből és az [OpenRGB](https://gitlab.com/CalcProgrammer1/OpenRGB) EVision V2 vezérlőjének
megfigyeléseiből származik; a kód saját. A program csak ezekből ismert parancsokat küld, firmware-t nem ír.
Betűtípus: Barlow (SIL Open Font License 1.1).

Nem hivatalos program, az Endorfyhoz nincs köze.
