# Jelzések és festési terv; minden saját rajz, a fotók csak mintának szolgáltak
W='#f1efe8'; R='#c4302b'; Y='#efc62c'; K='#17181a'
DK='#27322b'; GR='#3c5a3c'; OL='#59653f'; BR='#8a5f45'; UN='#8d9ba6'; BLK='#1c2221'
def num(x,y,s,sk=-9,t='01'):
    g={'0':'M22 0H48Q70 0 70 24V126Q70 150 48 150H22Q0 150 0 126V24Q0 0 22 0ZM30 26Q26 26 26 32V118Q26 124 30 124H40Q44 124 44 118V32Q44 26 40 26Z','1':'M30 0H52V150H26V44H4V26Q24 24 30 0Z'}
    o=''
    for i,c in enumerate(t): o+=f'<path d="{g[c]}" transform="translate({i*86} 0)" fill="{R}" fill-rule="evenodd" stroke="{W}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>'
    return f'<g transform="translate({x} {y}) scale({s}) skewX({sk})">{o}</g>'
def tri(x,y,s,rot=0,flip=1):
    # Mai magyar felségjel: háromszög, kívül piros, középen fehér, belül zöld
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({s*flip} {s})"><path d="M0 0 100 -29 100 29Z" fill="{W}" stroke="{W}" stroke-width="7" stroke-linejoin="miter"/><path d="M0 0 100 -29 100 29Z" fill="{R}"/><path d="M35 0 100 -19 100 19Z" fill="{W}"/><path d="M69 0 100 -9 100 9Z" fill="#2f7a48"/></g>'
def arrow(x,y,s):
    return f'<g transform="translate({x} {y}) scale({s})"><path d="M0 -70 150 0 0 70Z" fill="{R}"/><path d="M0 -54 116 0 0 54Z" fill="{Y}"/><g fill="{K}"><path d="M34 -36 44 -31V31L34 36Z"/><path d="M53 -27 63 -22V22L53 27Z"/><path d="M72 -18 82 -13V13L72 18Z"/></g></g>'
def wasp(x,y,s,flip=1):
    return f'''<g transform="translate({x} {y}) scale({s*flip} {s})" stroke-linejoin="round" stroke-linecap="round">
<path d="M118 34Q112 0 130 2Q146 8 140 40Z" fill="#c9cfda" stroke="{K}" stroke-width="2.5"/><path d="M140 42Q176 -14 214 -12Q232 -6 210 14Q184 34 146 46Z" fill="#dde1ea" stroke="{K}" stroke-width="2.5"/><path d="M150 40Q178 8 206 0" fill="none" stroke="#8f98a8" stroke-width="2"/>
<path d="M236 80 292 72 238 94Z" fill="{W}" stroke="{K}" stroke-width="2.5"/>
<path d="M84 60Q104 34 146 36Q206 46 242 84Q222 126 170 144Q124 152 96 136Q76 104 84 60Z" fill="{Y}" stroke="{K}" stroke-width="3"/>
<g fill="{K}"><path d="M112 42Q130 35 150 37Q178 86 152 147Q138 149 126 147Q150 92 112 42Z"/><path d="M172 43Q186 48 200 56Q214 96 190 136Q180 142 168 145Q196 92 172 43Z"/><path d="M220 67Q234 76 242 84Q236 98 222 113Q230 90 220 67Z"/></g>
<path d="M82 112Q112 108 128 82Q136 98 146 104Q132 126 92 130Q84 124 82 112Z" fill="#a3261f" stroke="{K}" stroke-width="3"/><path d="M84 113 96 122 102 109 111 120 118 101 126 112 129 90 138 102" fill="{W}" stroke="{K}" stroke-width="1.6"/>
<path d="M70 104 34 142" stroke="{K}" stroke-width="7"/><ellipse cx="42" cy="78" rx="24" ry="36" fill="{W}" stroke="{K}" stroke-width="3"/><ellipse cx="66" cy="72" rx="31" ry="38" fill="{W}" stroke="{K}" stroke-width="3"/>
<ellipse cx="38" cy="99" rx="9" ry="11" fill="{K}"/><ellipse cx="60" cy="94" rx="11" ry="13" fill="{K}"/><circle cx="41" cy="95" r="3" fill="{W}"/><circle cx="64" cy="89" r="3.6" fill="{W}"/></g>'''
def svg(w,h,b,bg=''): return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{bg}{b}</svg>'
# Oldalnézet
body='M78 318Q92 296 116 292L300 268Q340 262 372 262L398 262Q440 206 520 200Q600 198 640 222L1010 276 1120 268 1196 128Q1204 112 1222 112L1262 112 1290 268 1336 282Q1352 292 1352 322Q1352 354 1332 362L1120 392Q900 412 640 408L300 396 130 384Q92 378 78 358Z'
blobs=lambda c,L: ''.join(f'<path d="{d}" fill="{c}"/>' for d in L)
camo=f'<rect width="1420" height="560" fill="{DK}"/>'+blobs(GR,['M420 190H640Q600 260 640 330Q600 392 520 372Q500 300 540 262Z','M860 230Q960 240 1010 330Q960 392 860 372Q900 300 860 230Z','M1180 90H1300L1300 230Q1230 220 1180 180Z','M1200 300H1360V380H1230Z'])+blobs(OL,['M600 210Q690 220 700 300Q650 330 620 290Z','M330 262Q380 262 392 300Q360 330 330 312Z'])+blobs(BR,['M96 280Q200 268 300 266Q330 300 292 348Q240 372 180 352Q120 372 96 350Z','M730 230Q800 240 836 330Q800 372 760 352Q770 290 730 230Z','M1120 170Q1190 150 1222 196Q1200 262 1130 280Q1080 250 1120 170Z','M1040 280Q1110 276 1120 330Q1080 372 1030 350Z'])
wave='M60 362Q110 372 160 360Q210 352 250 372Q300 388 350 374Q400 362 450 378Q510 392 560 376Q620 362 680 380Q740 394 800 378Q860 366 930 380Q1000 390 1060 372Q1130 356 1200 362Q1280 366 1360 348'
lines=''.join(f'<path d="M{x} 200V420" />' for x in (212,302,372,455,560,662,770,880,990,1090,1180,1270))+'<path d="M80 330H1350M300 296H1120"/>'
rivets=''.join(f'<path d="M{x+4} 200V420" stroke-dasharray="1.6 5.5"/>' for x in (212,302,372,455,560,662,770,880,990,1090,1180,1270))
side=f'''<defs><clipPath id="b"><path d="{body}"/></clipPath><filter id="soft"><feGaussianBlur stdDeviation="5"/></filter><filter id="s2"><feGaussianBlur stdDeviation="2.2"/></filter><linearGradient id="sh" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>
<filter id="wear" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".012 .09" numOctaves="4" seed="7"/><feColorMatrix values="0 0 0 0 1 0 0 0 0 .97 0 0 0 0 .9 0 0 0 1.5 -.72"/></filter><filter id="dirt" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency=".02 .05" numOctaves="4" seed="21"/><feColorMatrix values="0 0 0 0 .05 0 0 0 0 .05 0 0 0 0 .04 0 0 0 1.7 -.84"/></filter></defs>
<g clip-path="url(#b)"><g filter="url(#soft)">{camo}</g><path d="{wave}" fill="none" stroke="{BLK}" stroke-width="22" filter="url(#s2)"/><path d="{wave}L1360 460H60Z" transform="translate(0 9)" fill="{UN}" filter="url(#s2)"/>
<path d="M1196 128Q1204 112 1222 112H1262L1267 146 1186 150Z" fill="{GR}"/>
<rect width="1420" height="560" filter="url(#wear)" opacity=".34"/><rect width="1420" height="560" filter="url(#dirt)" opacity=".5"/><g fill="none" stroke="#0c0f0e" stroke-width="1.5" opacity=".55">{lines}</g><g fill="none" stroke="#d8ddd6" stroke-width="1.4" opacity=".28">{rivets}</g>
<rect x="352" y="292" width="22" height="58" rx="3" fill="#101312"/>{arrow(112,330,.72)}{wasp(216,286,.24)}{num(500,292,.56)}{tri(1214,214,.52,-58)}
<path d="{body}" fill="url(#sh)"/><path d="M1300 280 1352 292V354L1300 366Z" fill="#6f6a63" opacity=".85"/></g>
<path d="M404 262Q446 210 520 204Q560 204 580 216L596 262Z" fill="#7d97a5" stroke="{GR}" stroke-width="7"/><path d="M470 214 452 262M532 206 540 262" stroke="{GR}" stroke-width="7"/><path d="M412 257Q450 220 500 212" stroke="#fff" stroke-width="3" opacity=".5" fill="none"/>
<path d="M78 318 6 338 78 358Z" fill="{GR}"/><path d="M90 290 -20 268M118 288 -8 258" stroke="{BR}" stroke-width="7"/><path d="{body}" fill="none" stroke="#0e1110" stroke-width="2.5"/>
<path d="M640 330 1000 318Q1040 322 1050 336L760 352Q670 352 640 330Z" fill="{GR}" stroke="#0e1110" stroke-width="2"/><path d="M640 338Q760 356 1050 338L1048 344 760 360Q670 358 640 338Z" fill="{UN}"/><path d="M1130 330 1330 322 1376 338 1180 350Z" fill="{DK}" stroke="#0e1110" stroke-width="2"/>'''
def dec(x,w,t,b): return f'<g transform="translate({x} 0)"><rect y="640" width="{w}" height="250" rx="12" fill="#3b4a3b"/>{b}<text x="0" y="922" font-size="19" fill="#c8ccd2">{t}</text></g>'
sheet=svg(1560,1010,f'''<g font-family="Instrument Sans, Segoe UI, sans-serif"><text x="60" y="72" font-size="34" font-weight="700" fill="#f1f2f4">Szu-22, 01-es oldalszám, Taszár</text><text x="60" y="104" font-size="19" fill="#a6aab3">Festési terv a War Thunder-skinhez. A végső foltok helyét a játék sablonja adja meg.</text></g>
<g transform="translate(70 70)">{side}</g><g font-family="Instrument Sans, Segoe UI, sans-serif">
{dec(60,300,'Oldalszám',num(76,690,1.02))}{dec(390,330,'Darázs az orron',wasp(16,692,1.02))}{dec(750,280,'Szívócsatorna-jelzés',arrow(66,765,1.05))}{dec(1060,210,'Felségjel',tri(30,765,1.5))}
{''.join(f'<g transform="translate({1300} {640+i*42})"><rect width="34" height="32" rx="6" fill="{c}"/><text x="46" y="22" font-size="18" fill="#c8ccd2">{t}</text></g>' for i,(c,t) in enumerate([(DK,'sötétzöld alap'),(GR,'középzöld'),(OL,'olívzöld'),(BR,'vörösesbarna'),(BLK,'elválasztó sáv'),(UN,'kékesszürke has')]))}</g>''','<rect width="100%" height="100%" fill="#17181b"/>')
open('terv.svg','w').write(sheet)
for n,b,w,h in [('oldalszam-01',num(60,40,2.2),520,410),('darazs',wasp(30,60,3),940,540),('szivocsatorna',arrow(10,170,2.3),380,340),('felsegjel',tri(20,120,3.6),410,240)]: open(n+'.svg','w').write(svg(w,h,b))
