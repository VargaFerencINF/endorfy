import math
src=open('art16.py').read().split('port=P(')[0]; 
exec(src.split('# 16-os gép')[0])
exec("import math\n"+open('art16.py').read().split('import math\n')[1].split("wings=")[0])
for l_ in open('art16.py').read().split('\n'):
    if l_.startswith(('st=lambda','tips=','tipsP=')): exec(l_)
Sx='xmlns="http://www.w3.org/2000/svg" width="4096" height="4096" viewBox="0 0 1400 1400"'
def ketoldal(bal,jobb,abszolut=''): return f'<svg {Sx}><g transform="rotate(180 700 615)">{bal}</g><g transform="translate(1400 0) scale(-1 1)">{jobb}</g>{abszolut}</svg>'
tuk=lambda s:f'<g transform="translate(0 1230) scale(1 -1)">{s}</g>'
# ---------- 24-es: festetlen fém, kék szám, szovjet csillag
def szcs(x,y,r,rot=0):
    p=lambda R,q=.382:' '.join(f'{(R if i%2==0 else R*q)*math.sin(math.pi*i/5):.2f},{-(R if i%2==0 else R*q)*math.cos(math.pi*i/5):.2f}' for i in range(10))
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({r/100})" stroke-linejoin="miter"><polygon points="{p(100)}" fill="#b5332b" stroke="#b5332b" stroke-width="19"/><polygon points="{p(100)}" fill="#eef0ee" stroke="#eef0ee" stroke-width="12"/><polygon points="{p(94)}" fill="#c0312a"/></g>'
K2='M4 58V44Q4 0 42 0Q80 0 80 42Q80 70 62 94L36 126H78V152H2V130L43 79Q55 62 55 43Q55 23 42 23Q29 23 29 44V58Z'; K4='M12 0H37L27 97H53V56H77V97H88V121H77V152H53V121H0V101Z'
n24=lambda x,y,s:f'<g transform="translate({x} {y}) scale({s})" fill="#2f6db0" stroke="#e9eef2" stroke-width="5" stroke-linejoin="miter" paint-order="stroke"><path d="{K2}"/><path d="{K4}" transform="translate(94 0)"/></g>'
ks=lambda L:''.join(st(x,y,t,2.7,'#3f6fa6') for x,y,t in L)
bal=n24(260,501,.36)+szcs(1262,304,22)+'<rect x="304" y="585" width="26" height="5" fill="#b03a30"/>'+ks([(430,420,'КИСЛОРОД'),(500,428,'НЕ БРАТЬСЯ'),(610,424,'ЗАПРАВКА'),(720,430,'ГИДРО'),(560,480,'НЕ СТАНОВИТЬСЯ'),(700,506,'№ 1'),(860,470,'ЗАЗЕМЛЕНИЕ'),(980,500,'ДВИГАТЕЛЬ')])
jobb=szcs(1262,304,22)+'<rect x="304" y="585" width="26" height="5" fill="#b03a30"/>'
ab=n24(1078,501,.36)+ks([(940,420,'КИСЛОРОД'),(860,428,'НЕ БРАТЬСЯ'),(750,424,'ЗАПРАВКА'),(780,480,'НЕ СТАНОВИТЬСЯ'),(500,470,'ЗАЗЕМЛЕНИЕ'),(380,500,'ДВИГАТЕЛЬ')])
w=szcs(1050,166,24,-19); l=szcs(1110,86,24,161)
open('dec24.svg','w').write(ketoldal(bal,jobb,ab+w+tuk(w)+l+tuk(l))); open('camo24.svg','w').write(f'<svg {Sx}><rect width="1400" height="1400" fill="#000"/>{tips}{tipsP}</svg>')
# ---------- Perui 003: világoskék foltok törtfehéren
F=G
bal=P(F,'M60 420H250V492Q210 500 176 512Q150 500 120 502L60 512Z','M250 430H312Q316 470 304 500Q318 540 296 578H250Q262 540 250 500Z','M330 376H470Q486 410 470 446Q440 470 410 462Q396 486 366 470Q336 450 330 376Z','M566 376H690Q700 420 676 462Q664 520 690 566H590Q600 510 570 470Q556 420 566 376Z','M800 470Q850 456 880 480Q900 530 870 580H790Q780 520 800 470Z','M930 376H1010Q1020 420 990 446Q950 440 930 376Z','M1040 480Q1100 470 1120 510Q1120 560 1080 580H1030Q1020 530 1040 480Z','M1190 462H1300V566H1210Q1180 520 1190 462Z','M1216 300Q1230 262 1290 262Q1330 290 1326 340Q1300 384 1250 380Q1206 360 1216 300Z','M1080 372Q1130 336 1156 352Q1166 396 1130 420Q1096 420 1080 372Z')
jobb=P(F,'M60 420H196Q210 446 180 462Q130 470 60 462Z','M396 376H460Q466 430 446 470Q460 540 430 586H320Q300 556 330 530Q380 510 392 470Z','M576 376H842Q850 410 810 440Q850 480 900 500Q960 520 970 572H700Q716 530 676 500Q620 470 576 376Z','M930 376H1010Q1050 420 1086 446Q1096 500 1076 560H1000Q960 540 940 500Q990 460 960 430Q936 410 930 376Z','M1136 474Q1200 462 1270 480V560H1120Q1110 510 1136 474Z','M1216 300Q1230 268 1296 266Q1336 300 1320 350Q1290 390 1240 380Q1200 350 1216 300Z','M1080 380Q1130 350 1150 380Q1150 430 1100 440Q1066 420 1080 380Z')
pw=P(F,'M440 230Q540 200 580 240Q600 300 520 316Q450 300 440 230Z','M700 190H850Q850 250 780 290Q710 280 700 190Z','M560 320Q610 290 640 330Q610 370 570 366Z','M880 90Q960 100 976 150Q950 210 890 200Z','M1080 130Q1160 136 1170 180Q1140 216 1080 210Z','M1240 150H1300V222H1236Z','M560 50H660Q664 110 600 140Q540 130 560 50Z','M350 110H400V200H350Z','M1220 215H1310V276H1220Z','M10 142H80V206H10Z','M190 84H250V206H200Z','M300 60H400V112H300Z','M480 20H560V112H490Z')
pb=P(F,'M720 1190H800V1260H730Z','M20 1012H100V1060H20Z','M170 1012H250V1060H170Z','M330 1115H430V1165H330Z','M520 1115H590V1165H520Z')
open('camoperu.svg','w').write(f'''<svg {Sx} shape-rendering="crispEdges"><defs><clipPath id="up"><path d="M0 376H1400V615H0ZM0 215H400L520 376H0Z"/></clipPath><clipPath id="dn"><path d="M0 615H1400V850H400L330 1015H0Z"/></clipPath><clipPath id="w1"><path d="M0 0H1400V376H400L330 345H240V215H0Z"/></clipPath></defs><rect width="1400" height="1400" fill="#000"/>{pb}<g clip-path="url(#w1)">{pw}</g><g transform="translate(0 1230) scale(1 -1)"><g clip-path="url(#w1)">{pw}</g></g><g clip-path="url(#up)"><g transform="translate(1400 0) scale(-1 1)">{jobb}</g></g><g clip-path="url(#dn)"><g transform="rotate(180 700 615)">{bal}</g></g>{tips}{tipsP}</svg>''')
zaszlo=lambda x,y:f'<g transform="translate({x} {y})"><rect width="9" height="37" fill="#c22f35"/><rect x="9" width="9" height="37" fill="#eceeec"/><rect x="18" width="9" height="37" fill="#c22f35"/></g>'
szam=lambda x,y:f'<text x="{x}" y="{y}" font-family="Liberation Sans Narrow, Liberation Sans, Arial" font-weight="700" font-size="17" letter-spacing=".6" fill="#93b3bb" stroke="#dfe7e7" stroke-width="1.7" paint-order="stroke">003</text>'
haromszog='<path d="M300 468H318L309 486Z" fill="none" stroke="#8db3bd" stroke-width="1.6"/>'
sp=lambda L:''.join(st(x,y,t,2.5,'#5c6a70') for x,y,t in L)
bal=arrow(86,541,.475)+zaszlo(1260,276)+szam(1246,331)+haromszog+sp([(430,424,'NO PISAR'),(560,480,'NO PISAR'),(700,506,'№ 1'),(905,500,'PELIGRO')])
jobb=arrow(86,541,.475)+zaszlo(1260,276)+haromszog
open('decperu.svg','w').write(ketoldal(bal,jobb,szam(1400-1281,331)+sp([(930,424,'NO PISAR'),(800,480,'NO PISAR'),(450,500,'PELIGRO')])))
