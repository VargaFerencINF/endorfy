# Kopogó

Saját vezérlőprogram Endorfy vezetékes billentyűzetekhez: Omnis, Thock, Thock TKL, Thock Compact és Thock 75%.

**[A legújabb változat letöltése](https://github.com/VargaFerencINF/endorfy/releases/latest)**

| | |
| --- | --- |
| ![Tankpárbaj](docs/images/tankparbaj.gif) | ![Atombomba](docs/images/atombomba.gif) |
| ![Légicsapás](docs/images/legicsapas.gif) | ![Aknamező](docs/images/aknamezo.gif) |
| ![Tanklövés](docs/images/tankloves.gif) | ![Robbanás](docs/images/robbanas.gif) |

## Telepítés

1. Zárd be a gyári Endorfy programot, a tálcáról is.
2. Töltsd le és indítsd el a `Kopogo-telepito-….exe` fájlt. 64 bites Windows 10 vagy 11 kell hozzá, rendszergazdai jog nem.
3. Az exe nincs digitálisan aláírva, ezért a Windows figyelmeztethet. Ilyenkor: **További információ**, majd **Futtatás mindenképpen**.

Telepítés nélkül is kipróbálhatod: töltsd le a `kopogo.html` fájlt, és nyisd meg Chrome-ban vagy Edge-ben.

## Mit tud?

| Funkció | Windows-program | `kopogo.html` |
| --- | --- | --- |
| Beépített effektek, festés, kiosztás, makrók | igen | igen |
| Zenevillogás a gépen szóló hangra | igen, kérdés nélkül | megosztás után |
| Élő effektek, jelenetek, rétegek, kijelzők a billentyűkön | igen, a háttérben is | nyitott ablaknál |
| Reagálás minden programban leütött billentyűre | igen | nem |
| Okos billentyűk: program, weboldal, szöveg, profil, jelenet | igen | nem |
| Profilváltás az előtérben lévő program szerint, elalvás | igen | nem |
| Kopogáshang, időzítő, játékok, statisztika | igen | csak ebben az ablakban |

A beépített effektek, a mentett festés, a feltöltött kiosztás és a makrók a billentyűzetben maradnak, a program nélkül is működnek.

A program a leütéseket nem naplózza és nem küldi sehová. Az internetet egyetlen dologra használja: megnézi a GitHub nyilvános listáján, van-e új kiadás. Ez a Beállításokban kikapcsolható. A statisztika külön bekapcsolható, és csak darabszámot tárol.

![Fények](docs/images/fenyek.png)

![Kiosztás](docs/images/kiosztas.png)

## Felépítés

```text
src/app        felület: ablak, stílus, profilok tárolása
src/keyboard   a billentyűzet protokollja, modellek, billentyűkódok
src/lights     színek, effektek, jelenetek
src/extras     automatika, okos billentyűk, hangok, játékok
desktop        a Windows-program kerete, natív modulja és telepítője
assets         ikon
scripts        összeállítás, képek, kiadás
tests          egység- és végponttól végpontig tesztek
docs           leírások és képek
```

- [Fejlesztés és kiadás](docs/fejlesztes.md)
- [A billentyűzet protokollja](docs/protokoll.md)
- [Változások](CHANGELOG.md)

Nem hivatalos program, az Endorfyhoz nincs köze.
