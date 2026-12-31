# Arclight: memória a következő munkamenethez

Magyar nyelvű Windows-program (Electron) és egyfájlos `arclight.html`. Az Endorfy billentyűzet-szoftver és a Logitech G HUB saját kiváltása. 3.0.0-ig Kopogó volt a neve. Kiadott változat e fájl írásakor: **3.8.0**.

## Munkamód
- Magyarul, egyszerűen, szakszavak nélkül válaszolj. A kérések gyakran diktáltak, a nevek félrehallottak lehetnek („bartender”, „VT Live” = War Thunder, WT Live).
- **Csak azt csináld meg, amit kértek.** Ha keresést kérnek, képeket mutass, ne kezdj festeni vagy fejleszteni.
- „Animáció” mindig a billentyűzet fényeit jelenti.
- Mondd meg őszintén, mit nem próbáltunk valódi eszközön vagy játékban.
- Ez a repó nyilvános: személyes adat, más skinje, letöltött fotó nem kerülhet bele.

## Állandó szabályok
- World of Tanks-mod soha többé.
- Csalásvédelem mellett semmi kockázatos: védett játéknál (`checkSafe`, `aces.exe` is) Védett mód.
- A G HUB-ra soha ne legyen szükség. Az egér magától javuljon meg.
- PS4-kontrollert ne kelljen elfelejteni és újra párosítani.
- GPL-es forrásból csak tényeket veszünk, kódot nem.

## Felépítés
- `src/app/main.js` a felület és a fő ciklus, `store.js` a profilok, `src/keyboard`, `src/mouse` a HID-protokollok, `src/lights` az effektek, `src/bluetooth`, `src/skins`, `src/extras` egy-egy oldal.
- `desktop/main.cjs` a keret: minden `handle('…')` hívás itt van, a `preload.cjs` adja tovább. `osd.html` a játék fölötti felirat, `skins.cjs` a skintelepítő, `bluetooth.cjs` + `bt-host.cjs` a fejhallgató és a kontroller, `updater.cjs` a frissítés.
- `win32.c` és `bt.c` natív modulok, mingw-vel fordulnak.
- Részletek: `README.md`, `docs/fejlesztes.md`, `docs/protokoll.md`, `CHANGELOG.md`. A `HIBAK.md` 52 hibája a 3.3.0-ban javítva.

## Tesztek és kiadás
- `npm ci`, `npm run build`, `npm test`. Végponttól végpontig: `node tests/e2e/{ui,mouse,browser,hibak}.mjs`, külön-külön futtatva, mert több böngésző egyszerre álhibát ad.
- Feltöltés előtt `node --check` a módosított fájlokra és minden teszt.
- **Kiadás:** új verziószám a `package.json`-ban, `## x.y.z` bejegyzés a `CHANGELOG.md`-ben, feltöltés az **alapértelmezett ágra** (`claude/admiring-hypatia-harwwg`). A `release.yml` ekkor magától elkészíti az exét, valódi Windowson kipróbálja, és kiadja. Más ágról nem készül kiadás.
- Új fájl előtt nézd meg, nincs-e már ilyen nevű.

## Nyitott dolgok
- A játék fölötti felirat (3.7.1) javítását nem erősítették meg valódi gépen.
- Valódi egérrel, billentyűzettel, fejhallgatóval, kontrollerrel és .rar skinnel mi nem tudtunk próbálni.

## War Thunder-skinek (Su-22M4)
- A `WarThunder/` mappában tíz saját skin van, zip + WT Live-leírás. Csak a Su-22M4-re kell festeni, és **történelmi, érdekes színű** gépek érdekesek.
- A festőprogram, a textúra térképe és a használata: `WarThunder/eszkozok/README.md`. A szkriptek működését üres mappából ellenőriztük.
- Kész: magyar 01 (darazsas) és 16 (csillagos), szovjet 24, 56, 05, 37, NDK 546, lengyel 707 tigris, perui 003, vietnámi 5832.
- Félbehagyott, csak külön kérésre: lengyel 3508 cápaszájas, iráni élénkzöld 15-2474, lengyel türkiz 3213.
- Megmutatott, még el nem készített ötletek: lengyel piros-fehér 308 és „félbevágott” 509; magyar 12, 05 (darázs a farkán), 15 (kifakult), 04; szlovák 3312 és 2702; bolgár 818; cseh 3706 és 4009; líbiai 311 és 307; perui 163 és 027; afgán 804; iráni foltozott; szovjet „Fekete Ördög” 23, „Pandzsír Tigrisei” 42, sárga 40, vicsorgó 27, zöld-fehér 81, rózsaszínes 49, kék nyilas 24, ezüst 93.
- Fotóforrások: Wikimedia Commons (`Category:Sukhoi_Su-22_by_country_of_service`, `Sukhoi_Su-17_in_Russian_service`; lassan kérdezd, különben 429), aviadejavu.ru `Craft21197`, easternorbat.com, airbase.blog.hu, aviamuseum.ru, kpopov.ru.
- A magyar 01-es farkán egy kerek sárga jelvény van, a rajza nem ismert, ezért nincs a skinen.
- A tigris 707 csíkos hasi uszonya hiányzik, mert a helye a textúrán nem ismert.
- Játékban eddig csak a magyar 01-es első változatáról volt visszajelzés.
- A WT Live-ról letöltött 15 idegen skint nem szabad a repóba tenni.
