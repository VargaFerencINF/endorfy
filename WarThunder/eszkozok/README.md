# A skinek festőprogramja

```bash
export NODE_PATH=$(npm root -g)          # Playwright kell hozzá
bash WarThunder/eszkozok/elokeszit.sh /teljes/ut/munka
cd /teljes/ut/munka/build
python3 art37.py                         # SVG: camo37.svg (foltok), dec37.svg (jelzések)
node ren.cjs camo37 dec37                # 4096×4096 PNG
python3 -I festo.py 37                   # skin37.png, norm37.png, előnézet: elo37.png, s_all37.png
python3 -I pack2.py t37                  # zip
```

Egyszerre legfeljebb két `festo.py` fusson, három már kifogy a 15 GB memóriából.

| Skin | Rajz | Festő | Csomagoló |
|---|---|---|---|
| magyar 01 | `art.py` (camo, dec) | `paint.py` | `pack.py` |
| magyar 16 | `art16.py` (camo16, dec16) | `paint16.py` | `pack16.py` |
| szovjet 24, perui 003 | `art2.py` (camo24, dec24, camoperu, decperu) | `festo.py 24`, `festo.py peru` | `pack2.py a24`, `pack2.py peru` |
| NDK 546, vietnámi 5832 | `art3.py` (camo546, dec546, camoviet, decviet, dectank) | `festo.py 546`, `festo.py viet`, `tank.py` | `pack2.py ndk`, `pack2.py viet` |
| tigris 707, szovjet 56, 05 | `art4.py` (camotig, dectig, camo56, dec56, camo05, dec05, dectigtank) | `festo.py tig`, `56`, `05`, `tank.py tig` | `pack2.py tig`, `h56`, `h05` |
| szovjet 37 | `art37.py` | `festo.py 37` | `pack2.py t37` |
| félbehagyott: cápaszájas 3508, élénkzöld iráni, türkiz 3213 | `art5.py` (camocap, deccap, camoiran, deciran, camoturk, decturk, deciftank) | `festo.py cap`, `iran`, `turk`, `tank.py iran` | `pack2.py cap`, `iran`, `turk` |

## A textúra elrendezése (1400×1400-as rács, a 4096-os kép arányosan)

- Törzs: y 440–615 a jobb oldal, 615–790 a bal. A gerinc a külső széleken, a has középen (y 615) van. Az orr jobbra, x ≈ 1315-nél.
- Az `art*.py` oldalnézetben rajzol: orr balra (x 85), farok jobbra, y lefelé. A `ketoldal()` teszi a helyére mindkét oldalt.
- Függőleges vezérsík: bal szél, y 228–440 és tükörképe (y → 1230 − y). A teteje zöldre, pirosra stb. festhető a `T` színnel.
- **Oldalkormány: x 690–905, y 1180–1322, a zsanér a középvonalon (y 1250).** Nem hasi uszony! Az `art5.py` `kormany()` függvénye a vezérsík mintáját folytatja rajta.
- Külső szárny felül: 884–1300, y 90–222; alul: 868–1281, y 25–157. Tükörképük lent.
- Orrkúp: x 1290–1400, y 1186–1322 (1362-től a kúp alja). Szárnykerítések: bal felső sarok.
- Póttartály: külön 1024-es kép, `su_800l_su_17_22_25_drop_tank_c*`.
- Fényréteg (`su_22m4_n*`): R simaság, B fémesség, G és A a domborzat.
- A `.blk` két néven kell: `su_22m4.blk` és `su_22m4_de_wtd61.blk`.
