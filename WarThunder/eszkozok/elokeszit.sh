#!/bin/bash
# Új munkamappa a skinfestéshez: bash elokeszit.sh /teljes/ut/munka
# A textúra elrendezését nyilvános WT Live-skinekből olvassa ki. Ezek mások munkái: csak helyben maradhatnak, a repóba nem kerülhetnek.
set -e
S="$1"; H="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$S/skin" "$S/build"
pip install -q --break-system-packages numpy pillow scipy opencv-python-headless etcpak 2>&1 | grep -v -i warning || true
for f in "$H"/*.py "$H"/ren.cjs; do n=$(basename "$f"); case $n in ld.py|v1.py|v2.py|tk.py) d="$S";; make.py|make2.py) d="$S/skin";; *) d="$S/build";; esac; sed "s#MUNKA#$S#g" "$f" > "$d/$n"; done
g() { mkdir -p "$S/wtdl/$1"; [ -s "$S/wtdl/$1/a.zip" ] || curl -sfL -m 170 -A "Mozilla/5.0 (generic client)" -o "$S/wtdl/$1/a.zip" "https://live.warthunder.com/dl/$2/"; }
g afrika 9c56deae41a20d50589f9d06b0611751940f4db4; g pl3304 18f040f59612cd7a5201ec951f57dbdd81f07ce4; g dzik 7a0da4d35cac96dc72393d4d9b46b99a13f7b3fd; g syr 563c30bde817920bd974953c01e9301d14ee9142
g roon f757d4a241f74d1ffa36632fac673aaea0e5c021; g james 0247b7bd1aa048e0df8952b97c4490cc6b9066a0; g ae86 29eb9403231c5fbd7432ad5d4d71eecd1b7db8ca; g almond 5c0202322a1e5cfb01a6de3bb22230dcbb34d4e7
cd "$S"; python3 -I v1.py >/dev/null; python3 -I v2.py >/dev/null; python3 -I tk.py >/dev/null
cd build; python3 -I base.py >/dev/null; python3 -I masks.py; python3 -I nrm.py >/dev/null; echo kesz
