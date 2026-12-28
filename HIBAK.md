# A 3.2.0-ban talált hibák

Készült: 2026-12-27. Három ügynök nézte át a programot, mindegyik más területet. **Mind az 52 hibát javítottuk a 3.3.0-s változatban**, és a „Csak gyanú” részben felsoroltakat is. A lenti leírás a javítás előtti állapotot mutatja, a sorszámok a 3.2.0-s fájlokra vonatkoznak.

| Súlyosság | Darab | Mit jelent |
| --- | --- | --- |
| Súlyos | 8 | adat vagy beállítás veszhet el, vagy egy funkció egyáltalán nem működik |
| Közepes | 19 | zavaró, de van megkerülése, vagy csak bizonyos helyzetben jön elő |
| Kicsi | 25 | ritka, vagy inkább kellemetlen |
| **Összesen** | **52** | |

**Mennyire biztos?**
- *Előidézve*: szimulált eszközzel vagy böngészőben tényleg előjött.
- *Kódból*: a kód alapján egyértelmű, de nem futtattuk le.
- *Gyanú*: valószínű, de csak valódi gépen vagy eszközön derül ki.

Valódi billentyűzettel, egérrel és fejhallgatóval semmit sem próbáltunk, a javításokat sem. A súlyos hibákat a kódban külön is ellenőriztük.

## Súlyos

### S1. Egy rövid USB-akadás csatlakozáskor törölheti az egér saját beállításait
- **Mit látsz:** „Az egér memóriája hibás volt. Megjavítottam…”, és eltűnnek a gombok, a DPI-fokozatok és az okos gombok. Ha ez a legelső csatlakozás, az „Eredeti beállítások” mentése is a gyári profilt tartalmazza.
- **Mikor:** ha az egér a memória olvasása közben egyszer nagyjából 0,64–1,24 másodpercig nem válaszol (például ébredés vagy lassú indulás után).
- **Ok:** a program újra kérdez, majd a két válasz elcsúszik egymáshoz képest. Hibásnak hiszi az ép memóriát, és ellenőrzés nélkül felülírja. `src/mouse/protocol.js:80-83, 146-165, 171-177, 240`
- **Biztosság:** előidézve, 12-ből 12-szer. Azt nem tudjuk, valódi gépen milyen gyakori ekkora akadás.
- **Javítás:** minden kérés kapjon saját azonosítót. Javítás előtt olvassa újra a memóriát, és mentse el a régi tartalmat.

### S2. Ha az egér memóriájának írása tartósan hibás, a program a végtelenségig újraírja
- **Mit látsz:** egy hibaüzenet, utána az egér „nincs csatlakoztatva”. A háttérben percenként kb. 90 írás megy, ami koptatja az egér memóriáját.
- **Mikor:** ha az írás vagy a visszaellenőrzés minden alkalommal elbukik.
- **Ok:** a 2,5 másodpercenkénti automatikus csatlakozás mindig újraindítja a javítást. `src/mouse/panel.js:75-80, 104`, `src/mouse/protocol.js:184`
- **Biztosság:** előidézve.
- **Javítás:** egy sikertelen javítás után álljon le, amíg rá nem kattintasz vagy újra be nem dugod az egeret.

### S3. Kikapcsolva maradhatnak a fejhallgató szolgáltatásai
- **Mit látsz:** a fejhallgatónak a Windowsban sincs hangja, Arclight nélkül sem. Egy új csatlakozás a zenét visszahozza, a mikrofont nem.
- **Mikor:** ha a program épp a szolgáltatások újraindítása vagy a „Kapcsolat javítása” közben áll le (kilépés, vészleállítás, frissítés, lefagyott illesztőprogram).
- **Ok:** a program 1–3 másodpercre kikapcsolja őket, de sehova nem jegyzi fel, hogy vissza kell kapcsolnia, és kilépéskor nem várja meg a műveletet. `desktop/bluetooth.cjs:72, 112-113`, `desktop/main.cjs` (`btStop`, kilépés)
- **Biztosság:** előidézve a megszakítás; a Windows viselkedése a dokumentációból következik.
- **Javítás:** kikapcsolás előtt mentse el, mit kell visszakapcsolni, és a következő indításkor pótolja. Kilépéskor várja meg a futó műveletet.

### S4. Windows 10-en a hang a fejhallgató rossz minőségű, telefonos kimenetére kerülhet
- **Mit látsz:** tompa hang, miközben a program szerint minden rendben: „itt szól a hang”.
- **Mikor:** Windows 10, mikrofonos fejhallgató, kikapcsolt „Csak zene” mód. Windows 11-en csak egy kimenet van, ott nem jön elő.
- **Ok:** a program bármelyik élő kimenetet jónak veszi, nem nézi, hogy a zenei vagy a kihangosító kimenet-e. `desktop/bluetooth.cjs:34-35, 78`, `src/bluetooth/panel.js` (`toggle`, `FIX.output`)
- **Biztosság:** előidézve szimulációval. A valódi sorrendet csak fejhallgatóval lehet látni.
- **Javítás:** a natív modul jelezze, melyik kimenet melyik, és csak a zeneit használja.

### S5. A „Képernyő” effekt sosem működik, a billentyűzet fekete marad
- **Mit látsz:** elindítod a képernyő megosztását, de a billentyűzet és a hozzá igazított egér sötét. A mintaképen jónak látszik.
- **Ok:** az effekt rossz nevű mezőkből olvassa a kép méretét (`w`, `h` a `width`, `height` helyett). `src/lights/effects.js:284`
- **Biztosság:** előidézve, biztos.
- **Javítás:** két név cseréje, és a teszt adatainak javítása, mert az elfedte a hibát.

### S6. Amíg a G HUB fut, az oldal 2,5 másodpercenként újraépül
- **Mit látsz:** eltűnik a félig beírt szöveg, és a húzott csúszka megáll. Semmi nem árulja el, hogy a G HUB miatt van.
- **Mikor:** ha be van dugva a G102, és fut a G HUB.
- **Ok:** a figyelés akkor is újrarajzol, ha semmi nem változott. `src/mouse/panel.js:44, 79`
- **Biztosság:** előidézve.
- **Javítás:** csak akkor rajzoljon újra, ha a G HUB állapota megváltozott.

### S7. Szöveg beírása után az első kattintás nem csinál semmit
- **Mit látsz:** beírsz egy webcímet, rákattintasz a „Feltöltés a billentyűzetre” gombra, és nem történik semmi. Azt hiheted, feltöltötte. Ugyanez van az Időzítő „Indítás” gombjánál.
- **Ok:** a mező elhagyásakor az oldal újraépül, és kicseréli a gombot a kattintás közben. `src/extras/extras.js:132, 137, 141, 199`, `src/app/main.js:503`
- **Biztosság:** előidézve.
- **Javítás:** az újrarajzolás várja meg a kattintás végét.

### S8. A „Beállítás leütéssel” élesben marad, és átír egy billentyűt
- **Mit látsz:** rákattintasz, meggondolod magad, és mást csinálsz. A következő leütés eltűnik, és a kijelölt billentyű új feladata lesz. Az Esc sem állítja le.
- **Ok:** csak a menü, a kirajzolt billentyűzet és a profilváltás szakítja meg. `src/app/main.js:756-768, 928`
- **Biztosság:** előidézve.
- **Javítás:** bármilyen más kattintás vagy ablak szakítsa meg, és legyen látható „Mégse”.

## Közepes

### Egér és billentyűzet

| # | Mit látsz, és mikor | Ok és hely | Biztosság | Javítás |
| --- | --- | --- | --- | --- |
| K1 | Az „Egér javítása” vagy a vészleállítás után nem működik a kattintás, ha a memória tartalomjegyzékének írása elbukik. | Csak a profil írásának van biztonsági visszaútja, a tartalomjegyzékének nincs. `src/mouse/protocol.js:203-214, 251` | Előidézve; valódi egérrel nem bizonyított | Az egész mentés kapjon visszautat; az ép tartalomjegyzéket ne írja újra. |
| K2 | Beépített effektnél, például alvás után, „csatlakoztatva” látszik, de minden változtatás „Failed to write the report” hibát ad, amíg kézzel le nem választod. | A megszakadást csak élő fényküldéskor veszi észre. `src/app/main.js:248-267, 445-460`, `src/mouse/panel.js:116-120, 141, 149-152` | Előidézve mindkét eszközzel | A sikertelen mentés is indítsa az újracsatlakozást. |
| K3 | Az egér beépített effektje pihenés vagy DPI-váltás után visszaáll a régire. | Csak akkor küldi újra, ha a beállítás változik. `src/mouse/panel.js:139-141` | Előidézve; valódi egérrel ellenőrizendő | Küldje újra, ha elvesztette az irányítást. |
| K4 | Ha az Fn-gombokkal állítasz a fényen, a programban ugyanarra az effektre kattintva nem történik semmi. Profilváltás után a mentés rossz profilba megy. | A beállításokat csak csatlakozáskor olvassa ki. `src/app/main.js:463-465`, `src/keyboard/protocol.js:174-191` | Előidézve; valódi billentyűzettel ellenőrizendő | Írás előtt olvassa újra. |
| K5 | A leütésre induló tanklövés vagy robbanás félbeszakad, ha az effekt sebessége 1 fölött van. | Az időt rossz sebességgel számolja. `src/app/main.js:149, 221` | Előidézve | A leütés rétege mindig a saját sebességével járjon le. |

### Bluetooth, hang és telepítő

| # | Mit látsz, és mikor | Ok és hely | Biztosság | Javítás |
| --- | --- | --- | --- | --- |
| K6 | Ha keresés közben rákattintasz a „Napló másolása” gombra, a keresés és a másolás is hibával leáll. | A napló 5 másodperces korlátja leállítja az egész modult. `desktop/main.cjs` (`BT_LIMIT`), `src/bluetooth/panel.js` (`trouble`) | Előidézve | Közben legyen letiltva a gomb. |
| K7 | Ha kikapcsolod a fejhallgatót, a „Visszacsatlakozás” háromszor, kb. 29 másodpercig próbálkozik, közben minden Bluetooth-gomb áll, és a meghajtók is újratelepülnek. | A háttérben is a legerősebb módszert használja. `desktop/bluetooth.cjs:70-75` | Előidézve | A háttérben csak az enyhe módszer fusson. |
| K8 | Sikertelen javítás után kikapcsolva maradnak a szolgáltatások, a hibaüzenet pedig mást mond. | A visszakapcsolás hibáját csak naplózza. `desktop/bluetooth.cjs:72, 112-113` | Előidézve szimulált hibával; Windowson ellenőrizendő | Ellenőrizze, próbálja újra, és jelezze. |
| K9 | Leválasztáskor a hang elugrik a régi hangszóróra akkor is, ha épp máshol szólt (például HDMI-n). | Nem nézi, hogy a hang a fejhallgatón volt-e. `desktop/bluetooth.cjs:84` | Előidézve | Csak akkor állítsa vissza, ha a fejhallgatón szólt. |
| K10 | Ha külön hangeszközt állítottál be a hívásokhoz, egy csatlakozás elveszi. | Mindhárom szerepet átállítja, de csak egyet jegyez meg. `desktop/bt.c` (`bt_default`) | Kódból | A hívások eszközét hagyja békén. |
| K11 | Frissítéskor vagy eltávolításkor félbeszakadhat egy lassú mentés az eszközre. | A telepítő kb. 8 másodperc után leállítja a programot, annak viszont 15–40 másodperc a saját korlátja. `desktop/installer.nsi` (`StopExe`) | Kódból | Várjon legalább 45 másodpercet. |

### Felület, profilok és makrók

| # | Mit látsz, és mikor | Ok és hely | Biztosság | Javítás |
| --- | --- | --- | --- | --- |
| K12 | Keskenyebb ablaknál a fejléc részei egymásra csúsznak, és a „Leválasztás” gomb a Windows ablakgombjai alá kerül. Fejhallgatóval kb. 1200 képpontig, az alap 1320-nál nem. | A feliratok nem tudnak összemenni. `src/app/style.css:27, 40, 242-245` | Előidézve szimulált ablakgombokkal | A feliratok rövidüljenek, és mindig maradjon hely az ablakgomboknak. |
| K13 | Csak billentyűzettel használva a fókusz minden változtatás után elugrik, a makrók lejátszási módjainak többsége el sem érhető. | Több mezőnek azonos a belső neve. `src/app/main.js:488, 508` | Előidézve | Minden mező kapjon egyedi azonosítót. |
| K14 | A beírt, még nem mentett szöveg eltűnik, amikor elindul a Védett mód, programot váltasz, vagy lejár az időzítő. | Az oldal újraépül, a szöveg nincs megjegyezve. `src/app/main.js:503`, `src/extras/extras.js:152` | Előidézve | Jegyezze meg a félkész szövegeket. |
| K15 | Makró felvétele közben az „Átnevezés” ablakába nem lehet írni, az Esc sem zárja be, a leütések pedig a makróba kerülnek. | A felvétel minden leütést elvisz. `src/app/main.js:939` | Előidézve | Ablak nyitásakor álljon le a felvétel. |
| K16 | Az „Újrafelvétel” azonnal törli a régi makrót, akkor is, ha semmit sem veszel fel. | `src/app/main.js:812` | Előidézve | Csak akkor cserélje le, ha van új felvétel. |
| K17 | A „Pillanatkép a Festésbe” kérdés nélkül felülírja a kézzel festett színeket. | Nincs rákérdezés és visszavonás. `src/app/main.js:612-615` | Előidézve | Kérdezzen rá, vagy legyen visszavonás. |
| K18 | Ha a program egy játékhoz kötött profil közben indul újra, utána sem vált vissza a saját profilodra. | Nem menti, hova kell visszatérni. `src/app/main.js:1036-1048` | Előidézve | Mentse el. |
| K19 | Törölt profilra mutató okos billentyűnél az első profil látszik kiválasztva, és azt nem is lehet kiválasztani. | A lista nem jelzi a hiányzó profilt. `src/extras/extras.js:138` | Előidézve | Legyen „Törölt profil” sor. |

## Kicsi

### Egér, billentyűzet és fények

| # | Mit látsz, és mikor | Hely | Biztosság |
| --- | --- | --- | --- |
| A1 | Egy sikertelen mentés utáni sikeres mentésnél az egér gombjai és DPI-je csak újracsatlakozás után működnek. | `src/mouse/protocol.js:205, 213` | Előidézve |
| A2 | Ha mentés közben kihúzod a billentyűzetet, az új beépített effekt elveszik, és a régi jön vissza. | `src/app/main.js:382-386, 454` | Előidézve |
| A3 | Ha gyorsan váltasz hangforrást, a zenés fények némák maradhatnak, pedig a program azt írja, hogy hallja. | `src/app/main.js:308-310` | Előidézve |
| A4 | Beépített egéreffektnél, lekapcsolt fényekkel kilépve az egér sötét marad. | `src/mouse/panel.js:99, 161` | Előidézve |
| A5 | A „Bal Ctrl” egérgomb neve később „Ctrl + Kód 0”. A gomb működik. | `src/mouse/buttons.js:9, 20` | Előidézve |

### Bluetooth, Windows és frissítés

| # | Mit látsz, és mikor | Hely | Biztosság |
| --- | --- | --- | --- |
| A6 | Bekapcsolt visszacsatlakozásnál a program mindig visszaveszi a fejhallgatót, ha átviszed a telefonodra. | `src/bluetooth/panel.js` (`note`) | Előidézve |
| A7 | Ha a Bluetooth-adapter rövid időre eltűnik (alvás), utána nincs visszacsatlakozás. | `src/bluetooth/panel.js` (`note`) | Előidézve |
| A8 | Sikertelen „Elfelejtés” után is törlődik a kiválasztott fejhallgató. | `src/bluetooth/panel.js` (`forget`) | Kódból |
| A9 | A sikeresen párosított, de nem csatlakozott eszköz „Párosítható” marad, általános hibaüzenettel. | `src/bluetooth/panel.js` (`pair`) | Kódból |
| A10 | Kódot kérő Bluetooth-billentyűzet nem párosítható, mert a program nem írja ki a kódot. | `desktop/bt.c` (`answer`) | Kódból; a következménye gyanú |
| A11 | A „Játék indításakor” nem működik, ha a Védett mód mindig be van kapcsolva. | `desktop/main.cjs` (`checkSafe`), `src/app/main.js:679` | Kódból |
| A12 | Ha a letöltött frissítést valami (például a vírusirtó) blokkolja, a program hibával bezárul. | `desktop/main.cjs` (`handle('update')`) | A hiba előidézve, a kiváltó oka gyanú |
| A13 | Ha a Feladatkezelőben kikapcsolod az automatikus indítást, a program a következő indításkor visszakapcsolja. | `desktop/main.cjs` (`setLoginItemSettings`) | Kódból |
| A14 | A képernyőfigyelés nagyon ritkán bekapcsolva maradhat Védett módban, ha a játék pont az effekt indításakor indul. | `src/app/main.js` (`startSource`) | Kódból |
| A15 | A „Csak zene” kapcsoló hibát ír ki, ha a fejhallgató már abban az állapotban van. | `desktop/bluetooth.cjs` (`calls`) | Előidézve |

### Felület és mentett adatok

| # | Mit látsz, és mikor | Hely | Biztosság |
| --- | --- | --- | --- |
| A16 | Egyes hibaüzenetek angol, technikai szöveggel kezdődnek. | `src/app/main.js:31` | Előidézve |
| A17 | Bármilyen JSON fájl üres profilként betöltődik. | `src/app/store.js:36-37`, `src/app/main.js:863` | Előidézve |
| A18 | Egyetlen sérült bejegyzés a mentett adatokban üres ablakot okoz, a program nem indul el. | `src/app/store.js:79` | Előidézve |
| A19 | Két böngészőlapon megnyitva a lapok felülírják egymás profiljait. A telepített programot nem érinti. | `src/app/store.js` (`save`) | Előidézve |
| A20 | A hosszú listák minden változtatás után az elejükre ugranak. | `src/app/main.js:503` | Előidézve |
| A21 | Túl sok (22-nél több) okos billentyűnél jelzésváltáskor több billentyű ugyanazt a jelet kapja, és félrevezető a hibaüzenet. | `src/app/main.js:750-752, 774` | Előidézve |
| A22 | A „Lejátszás hanggal” jelenet a Festés lapon is takarja a billentyűzetet, legfeljebb kb. 14 másodpercig. | `src/app/main.js` (`lightPanel`, `switchProfile`) | Előidézve |
| A23 | Az Esc többszöri lenyomása letöltés közben bezárja a frissítés ablakát, a program később szó nélkül újraindul. | `src/app/main.js:894` | Bezárás előidézve, az újraindulás kódból |
| A24 | A „Fényerő” okos billentyűk beépített effektnél és Festésnél változást jeleznek, pedig a fény nem változik. | `src/extras/extras.js:114` | Előidézve |
| A25 | Gyors dupla profilváltásnál a képernyős kijelzés az előző profil nevét mutathatja. | `desktop/main.cjs:236-251` | Gyanú |

## Csak gyanú, valódi gépen kell megnézni

Ezek nincsenek beleszámolva az 52-be.

- A „Vizsgálat” tévesen figyelmeztethet leállt Windows-szolgáltatásokra, ha azok csak csatlakoztatott fejhallgatóval indulnak el.
- Nagyon lassú illesztőprogramnál a „Kapcsolat javítása” elérheti a 2 perces korlátot, és ezzel kiválthatja az S3 hibát.
- „Beállítás leütéssel” közben az AltGr bal Ctrl-ként kerülhet be.
- Ha a billentyűzet egymás után két választ veszít el, írható állapotban maradhat.
- Mentés után egyes álló részek rövid időre sötétek maradhatnak a mozgó effekteknél.

## A javítások próbái

- `tests/unit/mouse.test.mjs` és `tests/unit/bluetooth.test.mjs`: az egér memóriája és a fejhallgató
- `tests/e2e/hibak.mjs`: a felület, a kapcsolat, a makrók és a profilok

Amihez nem készült külön próba, mert Windows vagy valódi eszköz kellene hozzá: A7, A10 (a kód megjelenítése az igazi billentyűzeten), A11, A12, A13, A14, K10, K11.

## Amit átnéztek, és rendben találtak

- Az effektek és jelenetek kb. 1,9 millió számítása szélsőséges beállításokkal: nincs hibás szín (kivéve az S5-öt; a saját képletes effekt ebből kimaradt).
- Idegen profil importálása: nem futtat kódot, a programindító billentyűk engedélyre várnak.
- A frissítés ellenőrzi a letöltött fájlt.
- A Védett mód leállítja a billentyű- és egérfigyelést, a beírást és a kijelzést. Az egyetlen rés az A14.
- Az átköltözés a régi Kopogó programból, és a böngészős változat eszközök nélkül.

# A 3.3.1-ben talált hibák

2026-12-28, öt ügynök, 76 találat. **Mind javítva a 3.4.0-ban.** Valódi eszközzel ezeket sem próbáltuk.

## Egér (12)
1. Leválasztáskor beragadt az utolsó színére. 2. Kilépéskor is, ha épp DPI-t váltottál vagy ébredt. 3. A beépített effekt pihenéskor és ébredéskor nyolcszor újraindult. 4. A vezérlőt el nem áruló változatnál 10 másodpercenként újraindult az effekt, vagy sosem világított. 5. A fény átvétele közben megnyomott DPI-t elfelejtette. 6. A fényt csak lekérdező programot is vetélytársnak hitte. 7. Egy visszautasított mentés után a következő csatlakozás felülírta az egér memóriáját. 8. A mentés közben végzett módosítás elveszett. 9. Visszadugás után egyetlen hiba is újra bontotta a kapcsolatot. 10. Jelzésváltás után az egér okos gombjai szó nélkül nem működtek. 11. Átírt DPI-szint után a régi „szellemként” visszajött. 12. A ki-be kapcsolt szint elvesztette az Induló vagy Célzó szerepét.

## Billentyűzet, fények, hang (20)
1. Effektváltás elnémította az egér zenés fényét. 2. Egy átmeneti fény vége beragadhatott. 3. Újracsatlakozás után percekig akadozott a fény. 4. A tálcára zárva is rajzolt mindent. 5. Egy soha be nem fejeződő USB-küldés örökre lefogta a billentyűzetet. 6. A „Kapd el” játék célpontja a végén elsötétült. 7. A zenefigyelés indítása leállította a képernyőfigyelést. 8. Lassú effektnél a leütés tankja percnyi ideig maradt. 9. Gyors effektnél a lejátszott jelenet robbanásai elvágódtak. 10. Elveszett lezárás után írás módban maradt. 11. Festés mentésekor a néma mikrofon pirosa is rögzült. 12. A feltöltés közben átállított billentyű feltöltöttnek látszott. 13. A kézzel leválasztott billentyűzet az egér visszadugásakor visszacsatlakozott. 14. Nem válaszoló billentyűzetet nem lehetett leválasztani. 15. Eltűnt hangkimenetnél beragadt a zenés fény. 16. Kontrollerrel játszva elaludtak a fények. 17. Az Óra a számsoron 11-kor és 12-kor rosszat mutatott. 18. A billentyűzetes játék a tálcára zárás után is ott maradt. 19. A Kígyó néha nem fordult. 20. A Tanklövés 2 fölöslegesen sokat számolt.

## Bluetooth és mikrofon (17)
1. Piros mikrofongomb élő mikrofonnál. 2. A csak telefonos fejhallgató nem volt használható Windows 10-en. 3. Régi feljegyzés visszakapcsolta a „Csak zene” módot. 4. A félbemaradt javítást csak egyszer próbálta pótolni. 5. Fejhallgatóváltáskor magától csatlakozott az újhoz. 6. Leválasztáskor régi kimenetre ment a hang. 7. A sikertelen leválasztásról nem szólt. 8. Kilépés közben is kikapcsolt szolgáltatásokat. 9. A visszacsatlakozás máshol szóló hangot is elvitt. 10. A gyorsgomb háttérművelet közben nem csinált semmit. 11. Sikertelen átváltásnál is sikert írt ki. 12. A gyorsgomb több másodperces állapotra felelt. 13. Régi hibaüzenet maradt a képernyőn. 14. A párosítási kód elejéről hiányozhattak a nullák. 15. Elavult töltöttség régi párosításból. 16. Ismeretlen fajtájú fejhallgatónak nem volt gombja. 17. Be nem sorolható hangkimenetet nem talált meg.

## Windows-rész (11)
1. A „Visszakapcsolás” elutasított engedélynél is sikert írt. 2. Magyar Windowson valószínűleg nem kapcsolt vissza. 3. Azt is bekapcsolta, ami eredetileg ki volt kapcsolva. 4. Indulás közben elveszett a vészleállítás. 5. Más ágra feltöltött munka kiszoríthatott egy kiadást. 6. Elakadt letöltésnél nem lehetett bezárni az ablakot. 7. Egy hiba után nem volt többé képernyős kijelzés. 8. Egy játék több indulásnak számított. 9. Két szöveg összekeveredve íródott be. 10. Négy másodpercenként külön programot indított. 11. Lehúzott képernyőn nyílhatott az ablak.

## Felület (16)
1. Importált okos billentyűnél a javítás elveszett, és a régi cím lett engedélyezve. 2. Túl sok okos billentyű importálása után semmit nem lehetett átállítani. 3. A lenyíló lista és a színválasztó magától becsukódott. 4. Alacsony ablakban egymásra íródott a menü. 5. Közepes ablakban kilógtak a DPI-sorok. 6. Kis ablakban levágódott a mentés gomb. 7. A „Visszavonás” a kézi festést is törölte. 8. Ablakok után elveszett a billentyűzetes fókusz. 9. Kilépéskor elveszett a félbehagyott mező. 10. Sérült adatnál szó nélkül üresen indult, vagy el sem indult. 11. Az egér mentése felülírta a nyitott ablakot. 12. A sötétítés világosított. 13. Angol hibaüzenetek. 14. A festés bekapcsolva maradhatott. 15. Olvashatatlan felirat a fejlécben. 16. Teljes útvonal az Automatikában, becsukódó változatlista, két lap közti ütközés.
