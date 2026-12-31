import random,math
exec(open('art2.py').read().split('# ---------- 24-es')[0])
SZ={'5':'M50 8H10V44H34Q49 44 49 60V78Q49 92 34 92H20Q8 92 8 78','4':'M34 8L8 68H53M42 42V92','6':'M46 22Q44 8 28 8Q8 8 8 30V74Q8 92 28 92Q48 92 48 72V64Q48 46 30 46Q14 46 8 58','8':'M28 8Q47 8 47 26Q47 46 28 47Q9 46 9 26Q9 8 28 8ZM28 47Q50 48 50 70Q50 92 28 92Q6 92 6 70Q6 48 28 47Z','3':'M10 22Q12 8 28 8Q47 8 47 26Q47 46 28 47M28 47Q50 48 50 70Q50 92 28 92Q8 92 7 74','2':'M9 26Q9 8 28 8Q47 8 47 28Q47 42 34 58L9 92H51'}
def szamok(t,x,y,s,c,sw=14,koz=70,res=4):
    g=''.join(f'<path d="{SZ[q]}" transform="translate({i*koz} 0)"/>' for i,q in enumerate(t)); cut=''.join(f'<rect x="{i*koz+26-(8 if q=="4" else 0)}" y="-5" width="{res}" height="{110 if q!="4" else 0}" fill="#000"/><rect x="{i*koz-5}" y="{54 if q!="4" else 74}" width="0" height="0"/>' for i,q in enumerate(t))
    m='m'+t+str(int(x)); return f'<mask id="{m}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="{len(t)*koz+60}" height="150"><rect x="-20" y="-20" width="{len(t)*koz+60}" height="150" fill="#fff"/>{cut}</mask><g transform="translate({x} {y}) scale({s})"><g mask="url(#{m})" fill="none" stroke="{c}" stroke-width="{sw}" stroke-linejoin="miter">{g}</g></g>'
Y1,R1,B1='#e9a31c','#c4242e','#1f56a3'
# ---------- NDK jelzés: fekete-piros-arany rombusz, kalapács, körző, kalászkoszorú
def ndk(x,y,r,rot=0):
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({r/100})"><path d="M0 -106 106 0 0 106 -106 0Z" fill="#111"/><clipPath id="ro{int(x)}{int(y)}"><path d="M0 -100 100 0 0 100 -100 0Z"/></clipPath><g clip-path="url(#ro{int(x)}{int(y)})"><rect x="-100" y="-100" width="67" height="200" fill="#151515"/><rect x="-34" y="-100" width="68" height="200" fill="#c4202b"/><rect x="33" y="-100" width="67" height="200" fill="#e6a91d"/></g><g fill="none" stroke="#e8b22a" stroke-width="9"><path d="M-22 -34Q-46 0 -20 36M22 -34Q46 0 20 36" stroke-dasharray="7 3" stroke-width="13"/><path d="M0 -24 -14 22M0 -24 14 22M-11 8H11"/><path d="M0 -6V26M-10 -8H10" stroke-width="8"/></g><path d="M-20 38H20L12 48H-12Z" fill="#c4202b" stroke="#e8b22a" stroke-width="3"/></g>'
# Tigrisfej az orron: fekete száj, fehér fogak, piros nyelv; bajusz és szem
szaj=f'<path d="M97 512Q112 506 126 512Q140 504 152 516L172 560Q160 588 132 596H97Z" fill="#121212"/><path d="M97 528 110 531 104 541 116 545 97 552ZM112 509 120 527 129 513ZM134 509 137 526 147 516ZM97 572 110 566 108 580 121 577 116 592 97 594ZM126 596 130 580 142 592Z" fill="#eceae4"/><circle cx="160" cy="536" r="25" fill="{R1}"/><path d="M142 549Q160 536 184 543Q182 558 164 561Q150 560 142 549Z" fill="#c99a68"/><path d="M137 527 150 519 146 532ZM139 545 152 552 142 557Z" fill="#eceae4"/>'
bajusz=''.join(f'<path d="{d}" fill="none" stroke="#141414" stroke-width="3.6"/><path d="{d}" fill="none" stroke="{Y1}" stroke-width="2.1"/>' for d in ('M194 508Q202 520 197 534T201 552','M206 536Q211 546 208 560','M213 510Q209 522 214 534T212 558'))
szem='<g transform="translate(226 462)"><path d="M-14 9Q-4 -12 16 -11Q12 5 -2 9L-6 14Z" fill="#141414"/><path d="M-11 7Q-2 -9 13 -9Q9 3 -3 7Z" fill="#e9a31c"/><ellipse cx="2" cy="-1" rx="4.200" ry="5" fill="#f4f2ea"/><circle cx="1" cy="0" r="2.500" fill="#111"/></g>'.replace('00"','"')
szalag=''.join(f'<path d="M{a} 376H{a+73}L{a+73-88} 511H{a-88}Z" fill="{c}"/>' for a,c in ((540,B1),(612.5,Y1),(685,R1)))
rn=random.Random(546)
def csepp(x,y,l,h): return f'<path d="M{x} {y}Q{x+l*.18:.1f} {y-h:.1f} {x+l:.1f} {y}Q{x+l*.18:.1f} {y+h:.1f} {x} {y}Z" fill="#e0662a"/><path d="M{x+1:.1f} {y}Q{x+l*.18:.1f} {y-h*.62:.1f} {x+l*.82:.1f} {y}Q{x+l*.18:.1f} {y+h*.62:.1f} {x+1:.1f} {y}Z" fill="#f3c02c"/>'
lang='<path d="M986 442H1032V566H986Z" fill="'+R1+'"/>'+''.join(csepp(1030,y,rn.uniform(16,38),rn.uniform(3,5)) for y in range(444,566,7))+''.join(csepp(round(1038+rn.random()**1.4*98,1),round(rn.uniform(446,560),1),rn.uniform(12,30),rn.uniform(2,4.2)) for _ in range(62))+f'<path d="M1030 442H1037V566H1030Z" fill="{Y1}"/>'
farok=f'<path d="M1034 380 1212 266 1176 326 1242 373Z" fill="{Y1}"/>'+'§'+f'<g transform="translate(1276 279)"><circle r="12" fill="#dfe5e8"/><circle r="10.5" fill="#3c86bd"/><path d="M-7 4Q-1 -7 6 -5Q3 1 -2 4Z" fill="#14232e"/><path d="M-13 7 13 -7" stroke="#cf7a2a" stroke-width="2.200"/></g>'.replace('2.200','2.2')
ora=f'<rect x="296" y="446" width="15" height="9" fill="{Y1}"/>'
st2=lambda L:''.join(st(x,y,t,2.7,'#c9b352') for x,y,t in L)
kozos=szaj+bajusz+szem+szalag+lang+farok+ora
num=lambda x:szamok('546',x,508,.46,Y1,14,72,3)+f'<rect x="{x+103}" y="531" width="15" height="6" fill="{Y1}"/>'
bel=f'<path d="M905 94 1281 158 1278 168 902 111Z" fill="{Y1}"/>'
jelek=ndk(1050,170,27,-19)+ndk(1050,1060,27,199)+ndk(1110,86,27,161)+ndk(1110,1144,27,19)+ndk(164,316,25)
kormany=f'<path d="M716 1188H848L892 1238V1256L848 1307H716Z" fill="{Y1}"/>'
ab=num(1400-376)+bel+tuk(bel)+jelek+kormany+f'<rect x="1384" y="622" width="16" height="155" fill="{Y1}"/>'+st2([(860,428,'НЕ БРАТЬСЯ'),(780,480,'НЕ СТАНОВИТЬСЯ'),(330,470,'ЗАЗЕМЛЕНИЕ')])
open('dec546.svg','w').write(ketoldal(kozos.replace('§',ndk(1236,316,25))+num(258)+st2([(440,428,'НЕ БРАТЬСЯ'),(800,480,'НЕ СТАНОВИТЬСЯ'),(900,470,'ЗАЗЕМЛЕНИЕ')]),kozos.replace('§',''),ab))
star=P(G,'M70 420H190Q210 470 180 530L70 560Z','M300 430Q360 424 380 470Q372 540 330 566Q290 530 300 430Z','M400 376H480Q500 420 470 480Q430 470 400 376Z','M780 376H880Q900 440 860 500Q800 520 780 376Z','M1070 450Q1150 440 1180 500Q1160 560 1080 566Z','M1080 350Q1130 320 1160 350Q1170 400 1100 420Z')+P(B,'M820 480Q880 470 900 520Q880 566 820 566Z','M1190 470H1290V540H1200Z','M560 440Q620 430 640 480Q620 520 570 510Z','M1230 330Q1280 320 1300 370L1260 400Z')
wA=P(G,'M430 240Q540 200 590 250Q590 310 500 310Z','M700 190H850Q850 260 760 280Z','M980 130Q1080 130 1090 180L1000 210Z','M560 50H660L640 130Q560 140 540 120Z','M1150 215H1250V276H1160Z')+P(B,'M600 230Q690 230 680 290Q620 350 590 330Z','M1140 150Q1230 150 1240 190L1150 214Z','M690 70Q770 60 760 130L700 150Z','M880 95 940 110 930 200 890 190Z')
wB=P(G,'M400 300Q520 270 550 330L440 376Z','M640 200H760Q760 260 680 290Z','M900 100Q990 120 990 180L910 200Z','M700 50H790L770 120L690 130Z','M1260 220H1390V276H1260Z')+P(B,'M480 215Q580 200 590 260L500 300Z','M780 195H850L820 250Q770 260 780 195Z','M1070 140Q1160 150 1160 200L1080 210Z','M560 100Q640 100 640 160L560 190Z')
def camo(ny,bal,jobb,u,d,m): open(ny,'w').write(f'''<svg {Sx} shape-rendering="crispEdges"><defs><clipPath id="up"><path d="M0 376H1400V615H0ZM0 215H400L520 376H0Z"/></clipPath><clipPath id="dn"><path d="M0 615H1400V850H400L330 1015H0Z"/></clipPath><clipPath id="w1"><path d="M0 0H1400V376H400L330 345H240V215H0Z"/></clipPath></defs><rect width="1400" height="1400" fill="#000"/>{m}<g clip-path="url(#w1)">{u}</g><g transform="translate(0 1230) scale(1 -1)"><g clip-path="url(#w1)">{d}</g></g><g clip-path="url(#up)"><g transform="translate(1400 0) scale(-1 1)">{jobb}</g></g><g clip-path="url(#dn)"><g transform="rotate(180 700 615)">{bal}</g></g>{tips}{tipsP}</svg>''')
port=star.replace('M300 430Q360 424 380 470','M330 430Q390 424 410 470').replace('M560 440Q620 430','M480 440Q560 430')
camo('camo546.svg',port,star,wA,wB,'')
# ---------- Vietnámi 5832
def vn(x,y,r,rot=0):
    p=' '.join(f'{(78 if i%2==0 else 30)*math.sin(math.pi*i/5):.1f},{-(78 if i%2==0 else 30)*math.cos(math.pi*i/5):.1f}' for i in range(10))
    return f'<g transform="translate({x} {y}) rotate({rot}) scale({r/100})"><rect x="-205" y="-34" width="410" height="68" fill="#e8b92c"/><rect x="-195" y="-24" width="390" height="48" fill="#c0282c"/><circle r="104" fill="#e8b92c"/><circle r="94" fill="#c0282c"/><polygon points="{p}" fill="#f0c52e"/></g>'
nyil=arrow(86,541,.475).replace('#efc62c','#dd7a22')
n5=lambda x:szamok('5832',x,509,.44,'#b5362a',15,70,5)
s3=lambda L:''.join(st(x,y,t,2.6,'#8c3a30') for x,y,t in L)
w=vn(1050,168,17,-19); l=vn(1110,86,17,-19); zl='<path d="M772 272 850 240 856 250 779 281Z" fill="#1f5a49"/>'
open('decviet.svg','w').write(ketoldal(nyil+n5(266)+s3([(500,428,'KHONG DAM'),(700,506,'№ 1'),(860,470,'CAM')]),nyil,n5(1400-386)+s3([(860,428,'KHONG DAM'),(500,470,'CAM')])+w+tuk(w)+l+tuk(l)+zl+tuk(zl))); open('camoviet.svg','w').write(f'<svg {Sx}><rect width="1400" height="1400" fill="#000"/>{tips}{tipsP}</svg>')
# ---------- Tigrises póttartály (1024×1024)
cs=''
for i,x in enumerate(range(140,610,27)):
    d=[18,30,8,26,14,32][i%6]; cs+=f'<path d="M{x-9} -47Q{x+10} -22 {x+3+(i%3)*3} {d}Q{x-1} -18 {x-22} -46Z"/>'
    if i%2 and x<520: cs+=f'<path d="M{x+4} 43Q{x+14} 22 {x+20} 6Q{x+24} 26 {x+20} 42Z"/>'
tigris=f"""<g transform="translate(640 0)" fill="#17140f" stroke-linecap="round" stroke-linejoin="round">{cs}<g fill="none" stroke="#17140f" stroke-width="5">
<path d="M112 -42Q200 -54 330 -46T540 -46Q604 -44 626 -16"/><path d="M196 42Q340 52 500 38"/><path d="M112 -42 104 -60 86 -44Q62 -44 46 -26L18 -14Q2 -8 6 6Q8 18 28 20L54 24Q78 42 112 32"/><path d="M8 7Q28 12 50 2"/>
<path d="M112 32Q106 50 78 56Q62 60 66 70H104Q136 64 150 38"/><path d="M158 40Q170 54 158 70H196Q206 54 198 42"/><path d="M500 38Q520 54 498 70H540Q572 60 584 26Q600 6 626 -16"/><path d="M566 -34Q524 -8 542 30"/></g>
<path d="M4 -4 22 -12 20 0 8 4Z"/><path d="M44 -16Q54 -24 64 -14Q54 -8 44 -16Z"/><path d="M92 -46 102 -54 106 -42Z"/><path d="M78 -40 88 -18 84 -40ZM94 -38 104 -14 101 -38ZM72 22 90 6 82 24ZM90 28 108 10 100 30Z"/><path d="M118 44 138 36 126 54ZM540 44 566 34 548 56Z"/>
<path d="M22 8 26 17 30 9ZM36 6 39 13 43 5Z"/><path d="M624 -14Q664 16 704 -2T760 -34" fill="none" stroke="#17140f" stroke-width="12"/><path d="M640 -3 652 2M672 5 686 3M708 -6 720 -14M734 -23 744 -29" fill="none" stroke="#e0a51c" stroke-width="6" stroke-linecap="butt"/></g>"""
old=lambda cy:f'<g transform="translate(0 {cy+121}) ">{{}}</g><g transform="translate(0 {cy-121}) scale(1 -1)">{{}}</g>'
szemt='<path d="M268 6Q288 -10 312 0Q292 14 268 6Z" fill="#17140f"/>'
el=(tigris+szemt); ha=f'<g transform="translate(-1024 0)">{tigris}</g>'
open('dectank.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="4096" viewBox="0 0 1024 1024"><defs><clipPath id="a"><rect width="1024" height="492"/></clipPath><clipPath id="b"><rect y="492" width="690" height="532"/></clipPath></defs><g clip-path="url(#a)">{old(266).format(el,el)}</g><g clip-path="url(#b)">{old(758).format(ha,ha)}</g></svg>')
