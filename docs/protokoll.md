# A billentyűzet protokollja

Az Endorfy vezetékes billentyűzetekben EVision (VS11K09A) vezérlő van. A lenti leírás a gyári program elemzéséből és az [OpenRGB](https://gitlab.com/CalcProgrammer1/OpenRGB) EVision V2 vezérlőjének megfigyeléseiből származik; a kód saját.

## Csomag

- USB-gyártó: `0x3299`, HID usage page: `0xFF1C`, riportazonosító: `4`, hossz: 64 bájt
- A billentyűzet minden csomagra azonos fejlécű választ küld.

| Bájt | Tartalom |
| --- | --- |
| 0 | riportazonosító (4) |
| 1–2 | ellenőrző összeg: a 3–63. bájtok összege, alsó bájt elöl |
| 3 | parancs |
| 4 | adathossz, legfeljebb 56 |
| 5–6 | eltolás, alsó bájt elöl |
| 7 | válaszban hibakód, 0 = rendben |
| 8–63 | adat |

## Parancsok

| Kód | Jelentés |
| --- | --- |
| `01`, `02` | tartós írás kezdete és vége |
| `03` | képességek: `AA 55` azonosító, 5. bájt: mátrixméret, 6. bájt × 128: makrómemória |
| `05`, `06` | beállítások olvasása, írása |
| `07`, `09` | gyári kiosztás olvasása, kiosztás írása (helyenként 3 bájt) |
| `0B` | billentyűnkénti színek mentése |
| `12`, `13` | élő színek küldése, élő mód vége (nem ír a memóriába) |
| `15` | makrók írása |
| `1B` | mátrixhely és LED-sorszám megfeleltetése |

Más parancsot a program szándékosan nem küld. Firmware-t nem ír.

## Kiosztás

| Három bájt | Jelentés |
| --- | --- |
| `20 mm kk` | billentyű: módosító-bitmaszk és HID-kód |
| `30 aa ff` | média (consumer) kód, alsó bájt elöl |
| `40 xx 00` | rendszer: 1 kikapcsolás, 2 alvás, 4 ébresztés |
| `70 ii mm` | makró: sorszám és lejátszási mód |
| `71 ii nn` | makró: sorszám és ismétlésszám |

## Makrók

16 bájtos fejléc (`AA 55`, teljes hossz, darabszám), majd a makrók kezdőcímei. Minden makró a leütések számával és két nulla bájttal kezdődik, utána eseményenként 4 bájt: szünet ezredmásodpercben (2 bájt), típus (`0A` billentyű, `09` módosító, lenyomáskor `80` hozzáadva) és kód.

# Az egér protokollja

A G102 / G203 LIGHTSYNC (`046D:C092`, `046D:C09D`) a Logitech HID++ 2.0 protokollját beszéli. A leírás a Solaar, a libratbag és az OpenRGB nyilvános munkájára épül; a kód saját.

Minden üzenet 20 bájtos: `11 FF`, a funkció sorszáma, a hívás száma (felső 4 bit) és az azonosítónk (alsó 4 bit), majd 16 bájt adat. A funkciók sorszáma egerenként eltérhet, ezért a program csatlakozáskor kérdezi le.

| Funkció | Mire való |
| --- | --- |
| `2201` | DPI-tartomány és pillanatnyi DPI |
| `8060` | választható lekérdezési gyakoriságok |
| `8071` | beépített fényeffektek, és hogy ki vezérli a fényt |
| `8081` | a három fényzóna élő színei |
| `8100` | beépített memória: DPI-fokozatok, gombok, gyakoriság |

A memória írása előtt a program a teljes profilt kiolvassa, csak a kért bájtokat írja át, CRC-CCITT összeggel zárja, majd visszaolvasva ellenőrzi. Bal kattintás nélküli kiosztást nem ment.

# Játékok

Az Arclight nem olvassa a játékok memóriáját, és a folyamatukat sem nyitja meg. A játékokba semmit nem tesz; a CS2 és a WRC a saját, hivatalos beállítófájlján keresztül ad adatot. A játék küldi az adatot erre a gépre.

- **Counter-Strike 2**: Game State Integration. A `gamestate_integration_kopogo.cfg` a játék `cfg` mappájába kerül; a játék HTTP-n küld a `127.0.0.1:38271` címre, titkos kulccsal.
- **EA SPORTS WRC**: a játék UDP-telemetriája. A `Dokumentumok/My Games/WRC/telemetry/config.json` egy új bejegyzést kap, a csomag leírása az `udp/kopogo.json`. 31 bájt a `127.0.0.1:38272` címre: hét 4 bájtos tört (váltásjelző, fordulat, legnagyobb fordulat, sebesség, gáz, fék, kézifék), majd három 1 bájtos szám (fokozat, üres, hátramenet). Az eredeti beállításról `config.json.kopogo-mentes` néven másolat készül.

- **World of Tanks**: a játéknak nincs hivatalos adatkapcsolata, a modokat pedig a Wargaming megítélése kockázatossá teszi, ezért a fényeket a hangkimeneten szóló hang vezérli. A játék futását a folyamatlistából látja. A 2.6.0 által betett `kopogo.lights_*.wotmod` fájlt a program induláskor törli.

**Védett mód.** 2,5 másodpercenként megnézi a futó programok nevét. Ismert játéknál vagy csalásvédelemnél leáll a `GetAsyncKeyState` lekérdezése, a `SendInput` és a képernyő figyelése. Ez nem rejtőzés: a program látható marad, csak nem csinál olyat, amit félre lehetne érteni.

# Bluetooth

A `desktop/bt.c` a Windows dokumentált hívásait használja (keresés, párosítás, szolgáltatások), és külön folyamatban fut (`bt-host.cjs`), hogy egy lefagyó illesztőprogram ne vigye magával a programot. A csatlakozás a hangmeghajtó `KSPROPERTY_ONESHOT_RECONNECT` kérésével indul; ha ez kevés, a zene és a kihangosító szolgáltatás újraindítása következik. Az alapértelmezett hangkimenet átállítására nincs hivatalos hívás, ott a hangváltó programok által is használt belső felületet hívja. A sorrend és a hibák kezelése a `desktop/bluetooth.cjs` fájlban van, szimulált eszközzel tesztelve.

# Ki írja az egér fényét?

A `8071` 5-ös funkciója csak azt mondja meg, hogy *valamilyen* program vezérel-e (3), azt nem, hogy melyik. A Logitech LampArray szolgáltatása (`logi_lamparray_service.exe`, a Windows Update telepíti) ugyanígy szoftveres módban küldi a Windows Dinamikus megvilágítását, ezért a lekérdezésből nem látszik. Az egér válaszait viszont minden megnyitott program megkapja: ha olyan fényküldést nyugtáz, amelyet nem mi küldtünk, akkor más is írja. Ilyenkor a saját szín azonnal újra kimegy. A `8071` 0-s eseménye pihenéskor (0) és ébredéskor (nem 0) sorozatban érkezik, erre csak egyszer kell visszavenni a vezérlést.

# PS4-kontroller Bluetoothon

A kontroller hívja a gépet a PS gombra, a gép nem tudja őt hívni, és csak az utolsó gazdagépét jegyzi meg. Kétféleképp kerülhet a Windowsba: ha párosítás módban (Share + PS) a gép hívja, a párosítás tartós; ha a kontroller kezdeményezi, és a felhasználó az „Eszköz hozzáadása” értesítést fogadja el, a bejegyzés hibás, és később nem csatlakozik (forrás: DS4Windows dokumentáció, „Bluetooth connection issues”). A `pad` művelet ezért: beragadt kapcsolat bontása (`IOCTL_BTH_DISCONNECT_DEVICE`), várakozás a PS gombra, és ha nem jön vissza, a régi bejegyzés törlése, keresés, párosítás a gép felől, majd a HID szolgáltatás bekapcsolása. Félkész bejegyzést nem hagy hátra.

A fénysáv színe a 0x11 (PS4) és a 0x31 (PS5) kimeneti csomaggal állítható, a végén CRC-32-vel (kezdő bájt: 0xA2); a felépítés forrása a Linux `hid-playstation` meghajtója. Ettől a kontroller kikapcsolásig bővített módba vált, amit a régebbi DirectInput-játékok nem értenek (forrás: SDL, `SDL_HINT_JOYSTICK_ENHANCED_REPORTS`). Ezért csak akkor küldjük, ha legalább két kontroller csatlakozik, és ki is kapcsolható.

# Az egér DPI-listájának életbe léptetése

Az egér a működő memóriájából dolgozik. A tárolt profil átírása után ugyanannak a profilnak a kiválasztása nem biztos, hogy újratölti, ezért mentés után egy pillanatra szoftveres módba (2), majd vissza (1) váltunk.
