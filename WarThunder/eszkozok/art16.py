import re
src=open('MUNKA/skin/make2.py').read()
ns={}; exec(open('MUNKA/skin/make.py').read().split('# Oldalnézet')[0],ns)
exec('def num'+src.split('def num')[1].split('body=')[0],ns)
num,arrow,wasp=(ns[k] for k in ('num','arrow','wasp'))
W_,R_='#f1efe8','#c4302b'
# A 12-es gép oldalnézeti fotójáról mért arány (hossz : magasság = 1,36)
def tri(x,y,s): return f'<g transform="translate({x} {y}) scale({s})"><path d="M-6 0 107 -43V43Z" fill="{W_}"/><path d="M4 0 103 -37V37Z" fill="{R_}"/><path d="M40 0 103 -23.5V23.5Z" fill="{W_}"/><path d="M71 0 103 -12V12Z" fill="#2f7a48"/></g>'
# Címkeszínek: 0 sötétzöld, G középzöld, O olív, B barna, T zöld rádióáteresztő végek
G,O,B,D,T='#00ff00','#ffff00','#ff0000','#000000','#00ffff'
P=lambda c,*L:''.join(f'<path fill="{c}" d="{d}"/>' for d in L)
# Oldalak közös, orr-balra rendszerben (x: orr 85 → farok 1400, y: gerinc 380 → has 615)
# 16-os gép: a jobb oldal a taszári közeli fotók szerint, a bal a század többi gépének sávos rendszerével
star=P(G,'M70 420H232Q250 470 236 520Q226 560 214 575H70Z','M420 376H498Q510 410 488 440Q470 470 476 505Q466 540 430 545Q400 520 404 486Q420 450 424 420Z','M640 376H740Q770 420 752 470Q770 530 730 566H640Q610 520 636 470Q620 420 640 376Z','M880 376H960Q990 440 960 490Q980 540 940 566H870Q840 510 872 460Z','M1080 356Q1130 322 1160 340Q1176 380 1150 420Q1110 440 1070 420Z','M1150 460H1290V566H1170Q1140 520 1150 460Z')\
+P(B,'M326 436H386Q372 470 352 500Q340 540 338 575H290Q288 530 306 494Q318 466 326 436Z','M560 376H622Q610 430 590 470Q600 530 570 566H520Q524 510 546 470Q550 420 560 376Z','M1010 440Q1070 430 1080 476Q1096 530 1060 566H1000Q984 500 1010 440Z','M1020 384Q1060 366 1070 392Q1060 420 1020 420Z')\
+P(O,'M780 420Q836 410 846 460Q840 520 796 526Q766 480 780 420Z','M1270 268Q1320 276 1326 330Q1310 384 1262 402Q1296 340 1270 268Z')
port=P(G,'M70 420H214Q236 462 222 512Q230 548 200 575H70Z','M420 376H498Q520 420 506 470Q520 520 480 560H410Q392 510 416 470Q430 420 420 376Z','M640 376H740Q750 430 730 480Q744 530 700 566H620Q604 520 630 480Q646 430 640 376Z','M880 376H960Q960 440 940 480Q960 530 920 566H840Q826 510 866 470Q890 430 880 376Z','M1080 356Q1130 322 1160 340Q1180 390 1140 430Q1100 440 1070 420Z','M1120 460H1290V566H1130Q1100 510 1120 460Z')\
+P(B,'M560 376H622Q600 430 576 470Q590 520 560 566H512Q500 510 530 470Q556 430 560 376Z','M766 440Q820 430 826 480Q832 540 790 566H748Q756 500 766 440Z','M1000 450Q1060 440 1066 500Q1070 540 1040 566H984Q980 500 1000 450Z','M1020 384Q1060 366 1070 392Q1060 420 1020 420Z')\
+P(O,'M250 440Q300 430 318 470Q316 520 280 536Q246 500 250 440Z','M1270 268Q1320 276 1326 330Q1310 384 1262 402Q1296 340 1270 268Z')
wing1=P(G,'M440 230Q520 190 590 210Q610 260 560 300Q490 310 440 280Z','M700 190H820Q840 230 780 262Q720 262 690 230Z','M1000 130Q1070 120 1090 160Q1070 206 1010 210Q980 170 1000 130Z','M540 50H650Q660 100 610 130Q550 130 530 100Z','M350 110H420V200H350Z','M1150 215H1240Q1260 250 1220 276H1150Z')\
+P(B,'M600 230Q680 220 690 270Q660 330 610 346Q570 320 600 230Z','M880 90Q960 100 966 140Q940 190 890 186Z','M1150 150Q1230 146 1246 176Q1226 214 1160 210Z','M660 90Q740 80 750 130Q710 180 650 176Z','M246 190H290V280H246Z')\
+P(O,'M380 300Q460 290 480 330Q450 372 390 366Z','M830 200Q890 196 900 220Q870 246 830 236Z','M1070 180Q1110 176 1120 214H1070Z','M1290 230H1350V272H1290Z')
wing2=P(G,'M400 300Q500 280 540 330Q520 380 430 370Z','M560 200H680Q690 250 640 280Q570 270 560 200Z','M900 100Q1000 110 1010 160Q970 206 910 200Z','M690 60Q780 50 790 100Q750 150 690 130Z','M1180 160Q1260 156 1280 200Q1240 230 1180 214Z','M246 260H310V340H246Z','M1250 220H1390V276H1250Z')\
+P(B,'M470 210Q560 200 566 250Q530 300 460 290Z','M740 190Q840 190 836 226Q790 266 730 256Z','M1040 130Q1130 140 1136 186Q1090 214 1040 206Z','M556 110Q640 104 650 160Q610 196 540 190Z','M400 110H456V160H400Z')\
+P(O,'M600 300Q670 290 676 320Q640 366 590 360Z','M960 170Q1020 170 1030 210H960Z','M1160 224H1220V272H1160Z')
tips=P(T,'M0 225H105Q150 240 164 268L156 284Q110 262 60 266L28 292Q6 262 0 240Z')
tipsP='<g transform="translate(0 1230) scale(1 -1)">'+tips+'</g>'
misc=P(G,'M10 142H90V172H10Z','M190 84H250V180H190Z','M10 1010H70V1050H10Z','M130 1012H200V1052H130Z','M330 66H470V112H330Z','M300 1115H440V1160H300Z','M700 1190H790V1250H740Z','M560 1192H640V1240H560Z')+P(B,'M110 142H170V206H110Z','M500 20H580V112H510Z','M810 1210Q880 1220 880 1270H800Z','M90 1012H120V1060H90Z')+P(O,'M40 176H90V206H40Z','M260 66H320V112H260Z','M470 1115H560V1160H470Z')
Sx='xmlns="http://www.w3.org/2000/svg" width="4096" height="4096" viewBox="0 0 1400 1400"'
fus=lambda s:f'<g>{s}</g>'
camo=f'''<svg {Sx} shape-rendering="crispEdges"><defs><clipPath id="up"><path d="M0 376H1400V615H0ZM0 215H400L520 376H0Z"/></clipPath><clipPath id="dn"><path d="M0 615H1400V850H400L330 1015H0Z"/></clipPath><clipPath id="w1"><path d="M240 40H1400V376H400L330 345H240Z"/></clipPath></defs><rect width="1400" height="1400" fill="#000"/>{misc}
<g clip-path="url(#w1)">{wing1}</g><g transform="translate(0 1230) scale(1 -1)"><g clip-path="url(#w1)">{wing2}</g></g>
<g clip-path="url(#up)"><g transform="translate(1400 0) scale(-1 1)">{star}</g></g><g clip-path="url(#dn)"><g transform="rotate(180 700 615)">{port}</g></g>{tips}{tipsP}</svg>'''
# Jelzések: mindkét oldalon olvashatóan, a nyíl és a háromszög az orr felé mutat
st=lambda x,y,t,s=3.1,c='#c9b352':f'<text x="{x}" y="{y}" font-family="Liberation Sans, Arial" font-weight="700" font-size="{s}" fill="{c}" letter-spacing=".25">{t}</text>'
import math
def csillag(x,y,r,rot=0):
    p=lambda R,q:' '.join(f'{R_i*math.sin(math.pi*i/5):.2f},{-R_i*math.cos(math.pi*i/5):.2f}' for i in range(10) for R_i in [R if i%2==0 else R*q])
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({r/100})"><polygon points="{p(100,.392)}" fill="{W_}" stroke="{W_}" stroke-width="13" stroke-linejoin="miter"/><polygon points="{p(97,.392)}" fill="{R_}"/><circle r="33" fill="{W_}"/><circle r="16" fill="#2c6a42"/></g>'
def num16(x,y,s,sk=-7):
    e='M27 0H50V152H25V50L4 62V38Q21 25 27 0Z'; h='M66 44V36Q66 0 36 0Q2 0 2 44V110Q2 152 35 152Q68 152 68 110V94Q68 60 42 60Q32 60 25 65V42Q25 24 35 24Q44 24 44 38V44ZM35 83Q25 83 25 96V112Q25 129 35 129Q45 129 45 112V96Q45 83 35 83Z'
    cut='<g stroke="#e9e6dc" stroke-width="2.6" fill="none"><path d="M25 112H50"/><path d="M123 129V152M124 0V24" /></g>'
    return f'<g transform="translate({x} {y}) scale({s}) skewX({sk})"><g fill="{R_}" fill-rule="evenodd" stroke="{W_}" stroke-width="7.5" stroke-linejoin="round" paint-order="stroke"><path d="{e}"/><path d="{h}" transform="translate(88 0)"/></g>{cut}</g>'
sten=lambda: st(212,496,'САМОПИСЕЦ')+st(212,500,'РЕГИСТРАТОРА')+st(214,456,'ВИДЕОУСИЛИТЕЛЬ')+st(214,460,'СПО')+st(250,540,'КРЕПЛЕНИЕ ТЯГИ РН')+st(400,500,'НЕ СТАНОВИТЬСЯ')+st(560,430,'НЕ БРАТЬСЯ')+st(700,506,'№ 1')+st(730,506,'№ 2')+st(905,520,'ДЛИНА БОЛТОВ 28 ММ')+st(1000,470,'ЗАЗЕМЛЕНИЕ')+st(1100,500,'ОПАСНО',3.6,'#c4302b')
W=.32
# Szárnyjelzés: a haladási irány a belépőéltől számítva (30 fokos nyilazás)
wt=lambda x,y,r:f'<g transform="translate({x} {y}) rotate({r})">{tri(-24,0,.48)}</g>'
wings=csillag(1050,168,25,-19)+f'<g transform="translate(0 1230) scale(1 -1)">{csillag(1050,168,25,-19)}</g>'
low=csillag(1110,86,25,161)+f'<g transform="translate(0 1230) scale(1 -1)">{csillag(1110,86,25,161)}</g>'
sr=lambda L:''.join(st(x,y,t) for x,y,t in L)
dec=f'''<svg {Sx}><g transform="rotate(180 700 615)">{arrow(86,541,.475)}{num16(290,516,.39)}{csillag(1243,325,25)}{sr([(214,456,'ВИДЕОУСИЛИТЕЛЬ'),(214,460,'СПО'),(212,496,'САМОПИСЕЦ'),(212,500,'РЕГИСТРАТОРА'),(400,500,'НЕ СТАНОВИТЬСЯ'),(560,430,'НЕ БРАТЬСЯ'),(700,506,'№ 1'),(730,506,'№ 2'),(905,520,'ДЛИНА БОЛТОВ 28 ММ'),(1000,470,'ЗАЗЕМЛЕНИЕ'),(1160,392,'НЕ БРАТЬСЯ')])}</g>
<g transform="translate(1400 0) scale(-1 1)">{arrow(86,541,.475)}{csillag(1243,325,25)}</g>{num16(1056,516,.39)}{sr([(1100,460,'ВИДЕОУСИЛИТЕЛЬ СПО'),(1006,470,'КРЕПЛЕНИЕ ТЯГИ РН'),(940,500,'НЕ СТАНОВИТЬСЯ'),(870,452,'НАЖАТЬ'),(800,430,'НЕ БРАТЬСЯ'),(660,506,'№ 1'),(690,506,'№ 2'),(420,520,'ДЛИНА БОЛТОВ 28 ММ'),(340,470,'ЗАЗЕМЛЕНИЕ'),(200,392,'НЕ БРАТЬСЯ')])}{wings}{low}</svg>'''
open('camo16.svg','w').write(camo); open('dec16.svg','w').write(dec)
