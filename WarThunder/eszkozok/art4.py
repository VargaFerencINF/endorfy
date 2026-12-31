import random,math
exec(open('art3.py').read().split('# ---------- Vietnámi 5832')[0].split('Y1,R1,B1=')[0])
exec('def camo(ny'+open('art3.py').read().split('def camo(ny')[1].split("port=star")[0])
K='#1d1b1b'; rn=random.Random(707)
def sima(P,z=True):
    n=len(P); o=f'M{P[0][0]:.1f} {P[0][1]:.1f}'
    for i in range(n if z else n-1):
        a,b,c,d=P[(i-1)%n],P[i],P[(i+1)%n],P[(i+2)%n]; o+=f'C{b[0]+(c[0]-a[0])/7:.1f} {b[1]+(c[1]-a[1])/7:.1f} {c[0]-(d[0]-b[0])/7:.1f} {c[1]-(d[1]-b[1])/7:.1f} {c[0]:.1f} {c[1]:.1f}'
    return o+('Z' if z else '')
def csik(x0,y0,x1,y1,w,mod=0):
    n=max(6,int(abs(y1-y0)/8)); L,R=[],[]; sw=rn.uniform(2,4.5)*rn.choice((-1,1))*min(1,abs(y1-y0)/90); ph=rn.uniform(0,3); q=1.
    for i in range(n+1):
        t=i/n; cx=x0+(x1-x0)*t+sw*math.sin(ph+t*6.5)+rn.uniform(-.8,.8); cy=y0+(y1-y0)*t
        f=(1-t)**.55*(1.25-.35*math.sin(t*7+ph)) if mod==0 else math.sin(math.pi*min(1,t*.9+.1))**.6*(1.1-.35*math.sin(t*6+ph))
        q=q*.45+rn.uniform(.6,1.4)*.55; h=w*f*q/2; L.append((cx-h*rn.uniform(.7,1.3),cy)); R.append((cx+h*rn.uniform(.7,1.3),cy+rn.uniform(-2.5,2.5)))
    return sima(L+R[::-1])
def csikok(S): # fehér, lágy szegély az egyik élen, fölötte a fekete csík
    return f'<g fill="#fff6e6" opacity=".95" filter="url(#lagy)" transform="translate(-1.7 .5)">{"".join(f"<path d={chr(34)}{d}{chr(34)}/>" for d in S)}</g><g fill="{K}">{"".join(f"<path d={chr(34)}{d}{chr(34)}/>" for d in S)}</g>'
defs='''<defs><filter id="lagy" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".7"/></filter>
<linearGradient id="tg" gradientUnits="userSpaceOnUse" x1="0" y1="440" x2="0" y2="615"><stop offset="0" stop-color="#ee5f28"/><stop offset=".17" stop-color="#f38424"/><stop offset=".36" stop-color="#f3ae22"/><stop offset=".54" stop-color="#ecd22a"/><stop offset=".7" stop-color="#dfdf3c"/><stop offset=".83" stop-color="#e6e5bb"/><stop offset=".92" stop-color="#e3e2da"/></linearGradient>
<linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="0" y1="440" x2="0" y2="505"><stop offset="0" stop-color="#ee6429"/><stop offset=".35" stop-color="#f28626"/><stop offset="1" stop-color="#efc92e"/></linearGradient>
<linearGradient id="fj" x2="0" y2="1"><stop offset="0" stop-color="#ec6224"/><stop offset=".55" stop-color="#f1932a"/><stop offset="1" stop-color="#f3ab32"/></linearGradient></defs>'''
# --- Tigrisfej (saját rajz az 5400 képpontos fotó arányaival)
fej=f'''<g transform="translate(89 462) scale(.095 .105)" stroke-linejoin="round">
<path d="M560 140Q760 40 1000 -60L1240 -70Q1180 120 1120 330L1060 480Q960 600 948 760L968 916Q900 890 845 835L700 700 520 500Z" fill="{K}"/>
<g fill="{K}" stroke="{K}" stroke-width="26"><path d="M108 492 205 380 300 300 350 240 430 193 585 146 700 105 840 72 942 44 905 140 872 200 905 262 942 322 930 350 850 400 890 500 905 610 885 655 800 690 812 780 838 832 600 822 540 800 490 810 480 885 440 932 400 960 350 938 300 872 225 772 160 600 112 560Z"/></g>
<path d="M112 490 205 385 300 305 352 245 432 199 582 150 594 190 622 300 650 345 688 384 700 345 720 340 765 240 830 205 872 182 852 232 905 264 940 322 928 345 855 352 800 420 842 470 880 520 895 562 855 540 800 440 768 492 735 445 748 492 700 445 702 520 640 445 600 384 520 402 462 378 400 402 345 440 300 402 232 420 190 470 170 497Z" fill="url(#fj)"/>
<path d="M598 152 640 128 690 106 702 120 684 152 640 186 624 180 632 160ZM716 146 760 96 842 74 862 92 806 104 772 132ZM862 66 940 46 902 132 880 172 852 206 868 130 890 88Z" fill="#ec6426"/>
<path d="M852 118 862 132 806 218 742 250 738 292 712 282 690 312 662 272 634 244 684 192 748 172 792 130Z" fill="#f6f2ec"/><path d="M690 252 712 206 752 184 800 172 748 214 716 236 712 262Z" fill="{K}"/>
<path d="M140 588 150 552 192 500 262 440 312 408 338 432 350 502 318 512 250 562 192 594Z" fill="#f6f2ec"/><path d="M352 330 400 250 450 222 560 192 540 232 500 262 512 292 470 330 452 312 410 352 362 378Z" fill="#f6f2ec"/>
<path d="M362 442 420 384 470 386 498 424 545 386 600 392 652 452 692 524 716 575 750 548 790 640 850 598 905 614 850 640 888 655 800 672 772 700 772 725 812 778 768 770 836 830 700 832 604 820 582 738 542 796 474 800 474 700 440 600 402 562 356 540 350 490Z" fill="#f6f2ec"/>
<path d="M298 870 362 896 432 880 470 802 480 880 442 930 402 954 392 925 372 950 350 932 342 908Z" fill="#f6f2ec"/>
<g fill="{K}"><path d="M400 292 432 252 462 232 440 268 470 262 432 300 400 306ZM470 222 520 206 500 240 476 246ZM508 292 540 246 566 226 556 272 566 292 532 306ZM500 340 560 332 582 350 556 366 540 378 500 384 512 360ZM350 352 372 324 412 322 420 342 470 306 462 346 420 366 372 384ZM390 396 420 362 436 378 420 398ZM800 330 830 306 860 322 852 352 812 354Z"/>
<path d="M205 432 252 402 290 398 240 424 214 448ZM232 452 288 428 262 456 240 462ZM206 486 250 470 292 446 266 480 226 496ZM194 536 236 520 292 486 262 526 216 552ZM380 446 412 440 424 462 392 474ZM428 470 462 440 472 420 474 462 440 502ZM508 478 532 436 540 402 580 400 588 418 566 432 552 482 560 566 532 520 524 560 500 602 482 570ZM598 560 640 548 640 600 664 652 690 640 702 716 742 762 690 730 652 680 640 752 662 782 616 752 590 690 552 702 556 652 590 624ZM708 566 742 604 770 662 742 640ZM500 470 480 520 476 560 492 500Z"/></g>
<path d="M366 344 390 324 412 330 402 352 378 364Z" fill="#e8dc3a" stroke="{K}" stroke-width="7"/><path d="M386 328 392 344 384 358 380 344Z" fill="{K}"/>
<path d="M108 502 172 496 160 520 138 532 136 566 116 540Z" fill="#c81f2c"/>
<path d="M140 602 200 598 322 526 400 566 436 640 466 742 462 836 402 888 312 862 226 772Z" fill="{K}"/>
<path d="M152 612 178 622 202 706 172 680ZM212 616 246 626 264 726 232 690ZM400 624 418 642 414 700 392 726 380 690ZM210 758 262 776 282 826 240 804ZM292 772 332 800 340 838 326 852 300 828ZM362 862 402 822 428 776 436 742 440 790 420 838 384 858Z" fill="#eeeae4"/>
<path d="M322 622 352 616 378 620 366 664 360 762 340 790 306 790 290 770 312 740 316 690 302 654Z" fill="#c81f2c"/><path d="M330 632 318 690 326 740" fill="none" stroke="#7d1119" stroke-width="7"/></g>'''
# --- Törzscsíkok
el=lambda x,ys,a:' '.join(f'{x[k]+(a if k%2 else -a)*rn.uniform(.5,1.2):.0f} {y:.0f}' for k,y in enumerate(ys))
test='M170 440H532L520 452 510 468 498 480 '+el([474,464,460,462,460,470,462,482,462,480,458,474,460],[482,494,503,513,522,531,540,550,559,569,579,590,602],5)+' 466 616H178L'+el([184,178,182,174,180,176],[600,588,578,566,554,545],4)+' 170 520Z'
S=[]
for x0,x1,y1,w in ((198,232,582,13),(222,240,540,8),(240,268,590,15),(268,274,548,9),(286,306,594,15),(312,310,530,9),(330,346,582,14),(350,344,540,8),(368,374,566,16),(394,384,532,9),(410,402,548,14),(434,420,520,8),(450,440,534,13),(472,464,510,8),(490,480,508,12),(512,506,486,8)): S.append(csik(x0,436,x1,y1,w))
for x0,y0,x1,y1,w in ((214,520,232,598,7),(322,565,330,607,11),(358,548,364,604,10),(384,548,380,588,6),(404,546,398,606,13),(430,540,424,588,9),(452,535,446,574,8),(236,452,238,492,5),(303,452,302,486,5),(345,450,346,494,5),(386,450,385,482,5),(447,446,444,470,4)): S.append(csik(x0,y0,x1,y1,w,1))
# --- Lángnyelvek a háton
hat=f'<path d="M222 372H880Q900 392 905 412L914 430 902 446H166Q180 420 196 404Q206 384 222 372Z" fill="{K}"/>'; foltok=''; nyelv=''; fek=''
px=506
for i in range(14):
    w=(27-i*.95)*rn.uniform(.72,1.25); x=px+w/2; px+=w+rn.uniform(5,11); h=(70-i*2.9)*rn.uniform(.75,1.12)
    top=(400 if i<5 else 405+i*.7)+rn.uniform(-7,7); Q_=[(x-w*.5,top+rn.uniform(0,7)),(x-w*.18,top-3),(x+w*.1,top+rn.uniform(0,6)),(x+w*.46,top-1),(x+w*.52,top+14),(x+w*.36,top+24),(x+w*.48,446),(x-w*.5,446),(x-w*.34,top+26),(x-w*.52,top+15)]; foltok+=f'<path d="{sima(Q_)}"/>'
    t=[(x-w*.52,436)]; k=max(2,round(w/7.5))
    for j in range(k):
        bx=x-w*.5+w*(j+.5)/k; l=h*rn.uniform(.45,1.08); d_=rn.uniform(-9,-3); t+=[(bx-w/k*.42,440+l*.45),(bx+d_,440+l),(bx+w/k*.3+d_*.3,440+l*.5)]+([(bx+w/k*.48,440+l*rn.uniform(.15,.4))] if j<k-1 else [])
    t+=[(x+w*.5,436)]; nyelv+=f'<path d="{sima(t)}"/>'
    bx=px-4; l=h*rn.uniform(.5,.85); fek+=f'<path d="{sima([(bx-9,438),(bx-6,440+l*.5),(bx-10,440+l),(bx-2,440+l*.45),(bx-3,440+l*.75),(bx+4,440+l*.35),(bx+9,438)])}"/>'
hat+=f'<path d="M500 430H905L900 447H500Z" fill="{K}"/><g fill="{K}">{fek}</g><g fill="#fff0dc" filter="url(#lagy)" transform="translate(-1.5 0)">{foltok}{nyelv}</g><g fill="#ee6429">{foltok}</g><g fill="url(#lg)">{nyelv}</g>'
tigris=hat+f'<g fill="#fff6e6" filter="url(#lagy)"><path d="{test}" transform="translate(-1 1)"/></g><path d="{test}" fill="url(#tg)"/>'+csikok(S)+f'<path d="M165 436H530L510 445H168Z" fill="{K}"/>'+fej
SZ['7']='M4 8H50L20 94'; SZ['0']='M28 8Q48 8 48 32V68Q48 92 28 92Q8 92 8 68V32Q8 8 28 8Z'
def n707(x,y,s=.43):
    g=''.join(f'<path d="{SZ[q]}" transform="translate({i*68} 0)"/>' for i,q in enumerate('707'))
    return f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke-linejoin="miter"><g stroke="#c4302b" stroke-width="16">{g}</g><g stroke="#ecdf33" stroke-width="12">{g}</g><path d="M68 47H124M68 53H124" stroke="#c4302b" stroke-width="1.6"/></g>'
def sakk(x,y,a,rot=0): # lengyel felségjel
    h=a/2; b=a*.085; F,P='#f3f1ec','#cf2331'
    return f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-h-b}" y="{-h-b}" width="{h+b}" height="{h+b}" fill="{P}"/><rect y="{-h-b}" width="{h+b}" height="{h+b}" fill="{F}"/><rect x="{-h-b}" width="{h+b}" height="{h+b}" fill="{F}"/><rect width="{h+b}" height="{h+b}" fill="{P}"/><rect x="{-h}" y="{-h}" width="{h}" height="{h}" fill="{F}"/><rect y="{-h}" width="{h}" height="{h}" fill="{P}"/><rect x="{-h}" width="{h}" height="{h}" fill="{P}"/><rect width="{h}" height="{h}" fill="{F}"/></g>'
hat6=lambda x,y,t=1:f'<g transform="translate({x} {y}) scale({t} 1)" fill="none" stroke="#e6df3a"><path d="M7 -17Q-6 -6 -7 8Q-7 18 0 18Q7 18 7 10Q7 2 0 2Q-5 2 -7 7" stroke-width="2.600"/><path d="M5 -21 10 -22M8 -24 7 -18" stroke-width="1.400"/></g>'.replace('00"','"')
# --- farokvég, hasi uszony, szárnykerítések
def szigony(x0,x1,y0,y1,db,c,w=.55,dol=0):
    o='';st_=(x1-x0)/db
    for i in range(db):
        a=x0+i*st_; ww=st_*w*rn.uniform(.8,1.3); m=(y0+y1)/2; o+=f'<path d="{sima([(a,y0),(a+ww*1.1,y0),(a+ww+dol*.5+rn.uniform(-1,1),m),(a+ww*.95+dol,y1),(a+dol+ww*.3,y1),(a+dol*.4+rn.uniform(-1,2),m)])}" fill="{c}"/>'
        if i%2==0: o+=f'<path d="M{a+ww*.8:.1f} {m-5:.1f}L{a+st_+1:.1f} {y1-3:.1f} {a+st_-1:.1f} {y1+3:.1f} {a+ww*.7:.1f} {m+7:.1f}Z" fill="{c}"/>'
    return o
YE='#e3dc36'; OR='#ee6728'
vegek=f'<clipPath id="tv"><path d="M0 225H105Q150 240 164 268L156 284Q110 262 60 266L28 292Q6 262 0 240Z"/></clipPath><g clip-path="url(#tv)"><rect y="215" width="180" height="90" fill="{K}"/>{szigony(2,168,222,292,9,YE,.5,-7)}</g>'
usz=f'<clipPath id="us"><path d="M690 1205 818 1180 865 1212 905 1247 865 1290 818 1322 690 1290Z"/></clipPath><g clip-path="url(#us)"><rect x="680" y="1170" width="240" height="160" fill="{K}"/><g>{szigony(700,905,1176,1247,11,YE,.5,5)}</g><g transform="translate(0 2494) scale(1 -1)">{szigony(700,905,1176,1247,11,YE,.5,5)}</g></g>'
def kerites(id,d,x0,x1,y0,y1,n):
    o=f'<clipPath id="{id}"><path d="{d}"/></clipPath><g clip-path="url(#{id})"><rect x="{x0-20}" y="{y0-10}" width="{x1-x0+60}" height="{y1-y0+20}" fill="{K}"/>'
    for i in range(n): a=x0+(x1-x0)*i/n; c=(OR,YE,OR,OR,YE)[i%5]; o+=f'<path d="{csik(a,y0-6,a+rn.uniform(-6,8),y1+6,(x1-x0)/n*1.35,1)}" fill="{c}"/>'
    return o+'</g>'
kr=kerites('k1','M508 0H590V46L520 40Q500 22 508 0ZM520 70 590 60V112H508Q500 88 520 70Z',500,586,2,110,6)+kerites('k2','M218 140H254V214H218Q226 178 218 140Z',216,254,140,214,3)
jel=sakk(1050,168,21,-19)+sakk(1050,1062,21,19)+sakk(1110,86,21,-19)+sakk(1110,1144,21,19)+sakk(1400-1243,301,24)
stp=lambda L:''.join(st(x,y,t,2.4,'#b8402f') for x,y,t in L)
bal=tigris+n707(272,488)
open('dectig.svg','w').write(ketoldal(bal+sakk(1243,301,24)+hat6(1210,328),tigris,n707(1400-272-82,488)+jel+hat6(1400-1210,328)+vegek+tuk(vegek)+kr+tuk(kr)).replace('<g transform="rotate(180 700 615)">',defs+'<g transform="rotate(180 700 615)">',1))
bal=P(B,'M620 470Q700 440 770 470Q800 520 760 566H640Q600 520 620 470Z','M1190 440Q1260 440 1290 480V540L1200 530Z')+P(G,'M930 440Q1000 430 1020 490Q1000 560 930 566Q900 500 930 440Z','M1172 300Q1230 262 1290 270L1262 330Q1240 380 1200 392L1160 372Q1150 340 1172 300Z')+P(O,'M800 440H880Q900 500 870 560L810 540Z')
jobb=P(B,'M700 460Q780 440 820 480Q820 540 760 566H690Z','M1180 450Q1250 440 1290 470V530L1190 540Z')+P(G,'M880 440Q960 440 980 500Q950 566 880 560Z','M1172 300Q1230 262 1290 270L1262 330Q1240 380 1200 392L1160 372Q1150 340 1172 300Z')+P(O,'M1010 450Q1070 440 1090 500L1040 550Z')
wA=P(B,'M440 230Q540 200 590 250Q590 310 500 310Z','M980 130Q1080 130 1090 180L1000 210Z','M560 50H660L640 130Q560 140 540 120Z')+P(G,'M660 200H800Q820 260 720 290Z','M1130 150Q1220 150 1240 190L1150 214Z','M880 95 940 110 930 200 890 190Z','M690 70Q770 60 760 130L700 150Z')+P(O,'M380 300Q460 290 480 330Q450 372 390 366Z','M1150 215H1250V276H1160Z')
wB=P(B,'M560 200H680Q700 260 620 300Z','M900 100Q990 120 990 180L910 200Z','M690 60H790L770 120L690 130Z')+P(G,'M400 300Q520 270 550 330L440 376Z','M1040 130Q1140 150 1150 200L1050 210Z')+P(O,'M740 190H850L820 250Q740 270 740 190Z','M1260 220H1390V276H1260Z')
camo('camotig.svg',bal,jobb,wA,wB,'')
open('decntigtank.svg','w').write('')
# --- Tigrises tartály: elöl sárga-narancs csíkok, hátul zöld-kék
def hull(y0,s): return ' '.join(f'{x} {y0+s*(5*math.sin(x*.021)+3*math.sin(x*.05+1)):.1f}' for x in range(1040,690,-14))
def fel(cy,s,el=0):
    y=lambda v:cy+s*v
    o=f'<rect x="90" y="{min(y(0),y(275))}" width="950" height="275" fill="#dfdc35"/>'
    for x,b,w in ((205,158,60),(292,132,54),(372,150,50),(452,104,56),(536,128,48),(612,92,54)): # hátrahajló narancs nyelvek
        x+=el; b*=rn.uniform(.85,1.12); f=lambda k,z,d:sima([(x-w*.5+d,y(-2)),(x+w*.5-d,y(-2)),(x+w*.62-d,y(b*.3*z)),(x+w*.42-d,y(b*.62*z)),(x+w*.72-d*.4,y(b*z)),(x+w*.12,y(b*.86*z)),(x-w*.12+d*.6,y(b*.56*z)),(x-w*.38+d,y(b*.3*z))])
        o+=f'<path d="{f(0,1,0)}" fill="{K}"/><path d="{f(1,.86,8)}" fill="{OR}"/>'
    for x,h0,h1,w in ((250,96,222,20),(338,150,240,15),(424,112,236,22),(502,84,196,13),(580,128,244,22),(650,70,210,16)): o+=f'<path d="{csik(x+el+22,y(h0),x+el-16,y(h1),w,1)}" fill="{K}"/>'
    o+=f'<path d="{sima([(712,y(-6)),(698,y(36)),(716,y(84)),(684,y(126)),(706,y(172)),(676,y(214)),(694,y(275)),(745,y(275)),(745,y(-6))])}" fill="{K}"/><path d="M1040 {y(-2)}H722V{y(275)}H1040Z" fill="#83a29c"/><path d="M1040 {y(-2)}L{hull(y(168),s)} 722 {y(168)} 722 {y(-2)}Z" fill="#4f4c3a"/>'
    return o
def hat_(cy,s):
    e=' '.join(f'{x} {cy+s*(168+5*math.sin((x+1024)*.021)+3*math.sin((x+1024)*.05+1)):.1f}' for x in range(-14,704,14))
    return f'<rect x="-5" y="{min(cy,cy+s*275)}" width="700" height="275" fill="#83a29c"/><path d="M-14 {cy-s*2}L{e} 704 {cy-s*2}Z" fill="#4f4c3a"/><path d="{sima([(170,cy-s*2),(330,cy-s*2),(318,cy+s*50),(352,cy+s*110),(300,cy+s*158),(232,cy+s*150),(206,cy+s*96),(176,cy+s*50)])}" fill="#3b362f"/>'
rn=random.Random(41); F1=fel(266,1); rn=random.Random(41); F2=fel(266,-1)
open('dectigtank.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="4096" viewBox="0 0 1024 1024"><defs><clipPath id="a"><rect width="1024" height="492"/></clipPath><clipPath id="b"><rect y="492" width="690" height="532"/></clipPath></defs><g clip-path="url(#a)">{F1}{F2}<path d="M100 200H222Q250 266 222 332H100Z" fill="{OR}"/><path d="M100 20H214Q236 60 226 110H100ZM100 422H226Q236 472 214 512H100Z" fill="{OR}"/></g><g clip-path="url(#b)">{hat_(758,1)}{hat_(758,-1)}</g></svg>')
# ---------- Szovjet 56: okker, mályva, homok
D5={'5':'M48 8H11V43H38L47 52V83L38 92H8V80','6':'M46 20V17L37 8H18L9 17V83L18 92H38L47 83V54L38 45H9','0':'M18 8H38L47 17V83L38 92H18L9 83V17Z'}
def tompa(t,x,y,s,kul,bel,sw=15,ext='',koz=68):
    g=''.join(f'<path d="{D5[q]}" transform="translate({i*koz} 0)"/>' for i,q in enumerate(t)); return f'<g transform="translate({x} {y}) scale({s})" fill="none" stroke-linejoin="miter"><g stroke="{kul}" stroke-width="{sw+7}">{g}</g><g stroke="{bel}" stroke-width="{sw}">{g}</g>{ext.replace("@",g)}</g>'
def fakocs(x,y,r,k1,k2,rot=0):
    p=lambda R:' '.join(f'{(R if i%2==0 else R*.382)*math.sin(math.pi*i/5):.1f},{-(R if i%2==0 else R*.382)*math.cos(math.pi*i/5):.1f}' for i in range(10))
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({r/100})"><polygon points="{p(108)}" fill="{k1}"/><polygon points="{p(84)}" fill="{k2}"/></g>'
sr=lambda L,c:''.join(st(x,y,t,2.5,c) for x,y,t in L)
n=lambda x:tompa('56',x,503,.45,'#c9b8a8','#99463c'); cs=lambda x,y,r=0:fakocs(x,y,22,'#e2dcd6','#b5716a',r)
w=cs(1050,166,-19)+cs(1050,1064,19)+cs(1110,86,161)+cs(1110,1144,-161)
open('dec56.svg','w').write(ketoldal(n(278)+cs(1258,306)+sr([(440,428,'НЕ БРАТЬСЯ'),(700,480,'НЕ СТАНОВИТЬСЯ'),(900,470,'ЗАЗЕМЛЕНИЕ'),(300,462,'АВАР. СБРОС ФОНАРЯ')],'#6d5a40'),cs(1258,306),n(1400-278-56)+sr([(860,428,'НЕ БРАТЬСЯ'),(700,480,'НЕ СТАНОВИТЬСЯ'),(330,470,'ЗАЗЕМЛЕНИЕ')],'#6d5a40')+w))
bal=P(B,'M70 420H190Q206 460 178 500Q196 520 180 566H70Z','M352 430Q400 420 436 452Q452 520 420 566H350Q326 520 340 480Z','M470 376H560Q560 420 520 440Q470 430 470 376Z','M640 440Q700 430 720 480Q700 540 660 566H610Q600 490 640 440Z','M790 376H870Q890 420 850 450Q800 430 790 376Z','M930 450Q990 440 1010 490Q990 550 930 566Q900 510 930 450Z','M1204 262H1330L1300 340Q1290 400 1240 410Q1230 340 1204 262Z','M1180 470H1290V566H1190Q1160 520 1180 470Z')+P(O,'M448 440H508Q530 480 500 566H450Q470 510 448 440Z','M690 376H760Q770 420 740 446Q690 430 690 376Z','M800 460Q850 450 870 500Q850 560 800 566Q780 510 800 460Z','M1130 340Q1180 290 1206 290Q1226 350 1220 410Q1170 430 1130 410Z','M1060 450H1120Q1140 510 1110 566H1060Z')
jobb=P(B,'M70 420H172Q190 470 166 510Q180 540 160 566H70Z','M300 430Q360 420 380 470Q370 540 320 566Q280 510 300 430Z','M470 376H560Q590 430 560 480Q500 470 480 440Z','M700 460Q770 440 790 500Q770 560 710 566Z','M790 376H870Q880 420 850 440Q800 420 790 376Z','M980 440Q1050 430 1070 490Q1050 560 990 566Z','M1204 262H1330L1300 340Q1290 400 1240 410Q1230 340 1204 262Z')+P(O,'M400 470Q450 450 470 500L440 566H400Z','M610 440Q670 430 680 490Q660 560 610 566Z','M690 376H760Q770 420 740 446Q690 430 690 376Z','M880 440Q940 440 950 500L900 566Q870 510 880 440Z','M1130 340Q1180 290 1206 290Q1226 350 1220 410Q1170 430 1130 410Z','M1160 460H1290V540L1180 566Z')
wA=P(B,'M440 220Q540 190 590 240Q600 310 500 320Z','M880 90 960 100 970 200 890 200Z','M1120 140Q1210 140 1230 190L1140 214Z','M560 50H640L620 130Q560 140 540 120Z','M350 110H410V205H350Z','M1150 215H1240V276H1160Z')+P(O,'M620 220Q710 210 720 280Q650 340 610 330Z','M1010 120Q1080 130 1090 200L1020 210Z','M670 60Q760 60 750 130L690 150Z')+P(G,'M380 300Q470 280 490 330Q450 376 390 370Z','M770 195H860L820 250Q760 270 770 195Z','M1250 150H1300V222H1246Z')
wB=P(B,'M400 300Q500 270 540 330L440 376Z','M640 200H760Q760 260 680 290Z','M940 100Q1040 120 1040 180L950 205Z','M700 50H790L770 120L690 130Z','M246 200H310V340H246Z')+P(O,'M480 210Q570 200 580 260L500 300Z','M1090 130Q1180 150 1180 200L1100 212Z','M560 100Q640 100 640 160L560 190Z','M1260 220H1390V276H1260Z')+P(G,'M780 195H850L820 250Q770 260 780 195Z','M560 300Q650 280 660 330L590 366Z','M886 90 926 100 920 200 890 196Z')
camo('camo56.svg',bal,jobb,wA,wB,P(B,'M700 1190H800V1300H740Z'))
# ---------- Szovjet 05: kifakult mályvabarna, lekopott kék szám
zaj='<filter id="kop" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".16 .11" numOctaves="3" seed="5"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 9 -5.15"/><feComposite in="SourceGraphic" operator="in"/></filter>'
kek='<g filter="url(#kop)" stroke="#2f5fa8" stroke-width="13">@</g><g stroke="#2a59ac" stroke-width="14"><path d="M116 8H79V20M115 60V83L106 92H96"/></g>'
n=lambda x:tompa('05',x,494,.47,'#a9c3d3','#83736c',14,kek); cs=lambda x,y,r=0:fakocs(x,y,22,'#a89a96','#8c5a54',r)
nyil=f'<g opacity=".88"><path d="M88 503 165 541 88 579Z" fill="#5f4744"/><path d="M88 514 142 541 88 568Z" fill="#9a9c98"/><path d="M92 537H122V545H92Z" fill="#6a4f4a"/><path d="M88 522 94 525V557L88 560Z" fill="#a08a4a" opacity=".6"/></g>'
w=cs(1050,166,-19)+cs(1050,1064,19)+cs(1110,86,161)+cs(1110,1144,-161)
open('dec05.svg','w').write(ketoldal(nyil+n(236)+cs(1258,306)+sr([(440,428,'НЕ БРАТЬСЯ'),(700,480,'НЕ СТАНОВИТЬСЯ')],'#6e625a'),nyil+cs(1258,306),n(1400-236-58)+sr([(860,428,'НЕ БРАТЬСЯ'),(700,480,'НЕ СТАНОВИТЬСЯ')],'#6e625a')+w).replace('<g transform="rotate(180 700 615)">',f'<defs>{zaj}</defs><g transform="rotate(180 700 615)">',1))
bal=P(G,'M330 470Q400 450 430 500Q420 560 350 566Q310 520 330 470Z','M560 440Q620 430 640 470Q620 510 570 500Z','M700 490Q790 470 820 520Q800 566 720 566Z','M960 450Q1030 440 1050 500Q1020 550 970 540Z')+P(O,'M240 440Q270 436 276 458Q256 470 240 460Z','M470 452Q500 446 506 470L480 480Z','M880 440 910 446 900 470 876 466Z')
camo('camo05.svg',bal+P(T,'M1130 352 1196 306 1202 316 1170 344 1150 372 1128 376Z'),bal+P(T,'M1130 352 1196 306 1202 316 1170 344 1150 372 1128 376Z'),P(G,'M460 230Q560 210 580 270L480 310Z','M700 200H820L760 270Z','M1010 130Q1100 140 1100 190L1020 206Z','M600 60 680 70 640 130Z'),P(G,'M400 300Q500 280 540 340L440 370Z','M620 210H740L680 280Z','M930 110 1030 130 1020 190 940 200Z'),'')
