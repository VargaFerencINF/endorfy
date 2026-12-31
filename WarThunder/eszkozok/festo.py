import numpy as np, cv2
O='MUNKA/build/'; N=4096; k=N/1400
import sys
V=sys.argv[1]; EZ=V in('24','viet','37'); T3=V=='37'; VN=V=='viet' or T3; ND=V=='546'; TG=V=='tig'; H56=V=='56'; H05=V=='05'; CA=V=='cap'; IR=V=='iran'; TU=V=='turk'; UJ=CA or IR or TU
rng=np.random.default_rng(101)
def noise(sx,sy,seed):
    r=np.random.default_rng(seed); a=r.standard_normal((max(2,int(N/sy)),max(2,int(N/sx)))).astype(np.float32); a=cv2.resize(a,(N,N),interpolation=cv2.INTER_CUBIC); return a/a.std()
b=np.load(O+'base.npz'); med=b['med'].astype(np.float32); m=np.load(O+'mask.npz'); n=np.load(O+'nrm.npz'); R=n['R'].astype(np.float32); C=n['C'].astype(np.float32)
metal=m['metal'].astype(np.float32)/255; blue=m['blue'].astype(np.float32)/255; paint=m['paint'].astype(np.float32)/255
big=cv2.morphologyEx((metal>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((23,23),np.uint8)); big=cv2.dilate(big,np.ones((9,9),np.uint8)).astype(np.float32)*(metal>.4); big=cv2.GaussianBlur(big,(0,0),1)
# A kis fémpöttyök festékhibák: a festék alá kerülnek
cam=cv2.imread(O+'camo'+V+'.png')[...,:3][...,::-1]
col=dict(D=(184,187,189),T=(146,54,40),U=(180,183,185),K=(182,185,187),G=(0,0,0),O=(0,0,0),B=(0,0,0)) if T3 else dict(D=(76,77,60),G=(41,43,47),O=(66,78,58),B=(84,62,54),T=(30,30,33),U=(116,128,128),K=(56,58,50)) if CA else dict(D=(118,168,106),G=(34,84,50),O=(36,48,46),B=(134,96,70),T=(34,84,50),U=(190,194,188),K=(150,160,150)) if IR else dict(D=(126,124,94),G=(86,134,124),O=(80,102,72),B=(66,64,54),T=(92,128,80),U=(142,178,182),K=(110,120,108)) if TU else dict(D=(84,80,60),G=(48,45,41),O=(66,72,54),B=(80,63,53),T=(48,45,41),U=(132,160,154),K=(60,62,52)) if TG else dict(D=(152,126,82),G=(116,114,86),O=(188,176,160),B=(148,124,117),T=(84,132,88),U=(180,189,197),K=(158,160,160)) if H56 else dict(D=(136,106,98),G=(112,104,92),O=(140,142,112),B=(136,106,98),T=(82,124,82),U=(140,148,143),K=(112,110,104)) if H05 else dict(D=(184,187,190),T=(84,122,88),U=(184,187,190),K=(184,187,190),G=(0,0,0),O=(0,0,0),B=(0,0,0)) if V=='24' else dict(D=(172,174,173),T=(34,84,70),U=(168,171,171),K=(170,172,172),G=(0,0,0),O=(0,0,0),B=(0,0,0)) if VN else dict(D=(54,60,56),G=(64,78,54),O=(84,90,62),B=(98,80,64),T=(44,66,52),U=(128,143,150),K=(38,43,42)) if ND else dict(D=(186,192,190),G=(143,169,178),T=(182,190,187),U=(166,175,180),K=(166,175,180),O=(0,0,0),B=(0,0,0))
def poly(*pts,mir=True):
    a=np.zeros((N,N),np.uint8); p=np.array(pts,np.float32)*k; cv2.fillPoly(a,[p.astype(np.int32)],255)
    if mir: q=p.copy(); q[:,1]=1230*k-q[:,1]; cv2.fillPoly(a,[q.astype(np.int32)],255)
    return a>0
lowW=poly((868,25),(915,42),(1094,40),(1097,20),(1114,20),(1114,42),(1245,42),(1281,110),(1281,157),(890,90))
upW=poly((884,90),(1281,159),(1302,222),(935,213)); fin=poly((0,228),(105,228),(385,372),(385,440),(130,440),(180,405),(60,268)); glove=poly((345,346),(484,268),(484,198),(918,198),(598,374),(560,346))
spine=poly((385,378),(820,378),(820,440),(385,440)); fusP=poly((130,440),(1313,452),(1313,615),(130,615)); tailU=poly((536,190),(585,50),(825,47),(610,188))
blue=cv2.morphologyEx(blue,cv2.MORPH_CLOSE,np.ones((31,31),np.uint8)); blue[upW|fin|spine|(tailU&(blue<.5))]=0; blue[lowW]=1
stock=(b['agree']>=4)&(med.max(-1)<48); stock=cv2.morphologyEx(stock.astype(np.uint8),cv2.MORPH_OPEN,np.ones((13,13),np.uint8))>0
pods=poly((0,400),(158,400),(158,450),(0,450)); force=((pods&~stock)|poly((700,1185),(860,1185),(905,1250),(855,1315),(700,1315),mir=False)|upW|fin|glove|spine|lowW|(fusP&~stock)); paint[force&(big<.5)]=1; del force
A=np.zeros((N,N),bool); cv_=np.zeros((N,N),np.uint8); [cv2.circle(cv_,(int(x*k),int(y*k)),int(q*k),1,-1) for x,y,q in ((872,1348,47),(963,1348,47),(1130,1286,33),(1036,1362,26))]; A|=cv_>0; A[int(998*k):int(1182*k),int(1288*k):]=1; A[int(1160*k):int(1255*k),:int(262*k)]=1; A[int(1222*k):int(1400*k),int(330*k):int(560*k)]=1; A[int(1255*k):,:int(178*k)]=1; paint[A]=0
solid=cv2.morphologyEx(((np.maximum(paint,metal*(1-big))>.5)&~A).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((7,7),np.uint8)).astype(np.float32); paint=cv2.GaussianBlur(solid*(1-(big>.5)),(0,0),1)
yy,xx=np.mgrid[0:N,0:N].astype(np.float32)
mx=noise(330,260,1)*30+noise(110,110,5)*13+noise(28,28,2)*2.5; my=noise(330,260,3)*24+noise(110,110,6)*11+noise(28,28,4)*2.5
# A két oldal torzítása tükrözött, így a foltok a gerincen összeérnek
c_=int(615*k); hh=min(c_,N-c_); mx[c_:c_+hh]=mx[c_-hh:c_][::-1]; my[c_:c_+hh]=-my[c_-hh:c_][::-1]; wx=xx+mx; wy=yy+my
base=np.zeros((N,N,3),np.float32)+np.array(col['D'],np.float32)
r,g_,bb=[cam[...,i]>127 for i in range(3)]
for key,mask in (('G',g_&~r&~bb),('O',r&g_&~bb),('B',r&~g_&~bb),('T',g_&bb)):
    a=mask.astype(np.float32) if key=='T' else cv2.remap(mask.astype(np.float32),wx,wy,cv2.INTER_LINEAR); a=cv2.GaussianBlur(a,(0,0),2.2 if key=='T' else 7)[...,None]; base=base*(1-a)+np.array(col[key],np.float32)*a
# Has: hullámos határ, fölötte sötét sáv
X=xx/k; Y=yy/k; top=np.where(Y<615,Y,1230-Y); xl=1400-X
px=[60,110,160,205,250,300,350,400,450,520,600,700,800,900,960,1020,1080,1140,1200,1300]; py=[574,578,571,577,568,574,566,573,562,556,552,549,551,548,543,548,540,545,538,540]
t=np.arange(0,1401,1.); q=np.interp(t,px,py); g=np.exp(-.5*(np.arange(-45,46)/15.)**2); q=np.convolve(np.pad(q,45,'edge'),g/g.sum(),'valid'); w=np.interp(xl,t,q)+noise(190,190,9)*1.5+noise(60,60,10)*.5; fus=(xl>78)&(xl<1290)&(top>430)
s=(top-w) if ND else (top-w-4) if TG or CA or TU else (top-570-noise(260,200,9)*1.5) if IR else (top-534-noise(260,200,9)*1.6-noise(50,50,10)*.5) if H56 else (top-524-noise(260,120,9)*6-noise(60,30,10)*3) if H05 else top-582-noise(200,200,9)*3; bel=np.clip(s/(5 if ND else 6 if TG or CA or TU else 2.4 if IR else 2.4 if H56 else 34 if H05 else 16)+.5,0,1)*fus; band=np.exp(-((s+7)/6.5)**2)*fus*(1. if ND else 0.)
belly=np.maximum(bel,cv2.GaussianBlur(np.where(fus,0,blue).astype(np.float32),(0,0),1.5))
base=base*(1-band[...,None]*.85)+np.array(col['K'],np.float32)*band[...,None]*.85
base=base*(1-belly[...,None])+np.array(col['U'],np.float32)*belly[...,None]
del cam,r,g_,bb,wx,wy
# Szívócsatorna-kúp és belső
kup=(X>1290)&(Y>1186)&(Y<1322); base[kup]=(150,38,34) if V=='24' else (46,78,58); ins=kup&(X>1362); base[ins]=(54,62,60); paint[kup]=1
if T3: base[kup]=(146,50,38); base[ins]=(176,178,180); base[(X<20)&(np.abs(np.abs(Y-615)-188)<24)]=(146,54,40)
if TG or CA: base[kup]=(40,96,52); base[ins]=(216,176,34)
if H56 or H05: base[kup]=(168,40,34) if H56 else (150,42,38)
ln=(cv2.resize(R,(2048,2048),interpolation=cv2.INTER_AREA)<-.055).astype(np.uint8); rv=(cv2.resize(np.abs(C),(2048,2048),interpolation=cv2.INTER_AREA)>.45).astype(np.uint8)
for ker in ((1,17),(17,1)):
    c=cv2.morphologyEx(rv,cv2.MORPH_CLOSE,np.ones(ker,np.uint8)); ln|=cv2.morphologyEx(c,cv2.MORPH_OPEN,np.ones(tuple(max(1,3*(z-1)) for z in ker),np.uint8))
_,lab=cv2.connectedComponents(1-ln,connectivity=4); rr=np.random.default_rng(24); tint=np.clip(rr.standard_normal(lab.max()+1),-2.2,2.2).astype(np.float32); tint[0]=0; pan=cv2.resize(cv2.medianBlur(tint[lab],5),(N,N),interpolation=cv2.INTER_LINEAR); pan=cv2.GaussianBlur(pan,(0,0),1.2)
tip=cv2.GaussianBlur((cv2.imread(O+'camo'+V+'.png')[...,0]>127).astype(np.float32),(0,0),1)
moon=cv2.GaussianBlur((poly((905,498),(990,498),(990,550),(905,550))&(big>.4)).astype(np.float32),(0,0),1); csik=np.sin(xx/3.1)*.5+np.sin(xx/1.7+1)*.2
if EZ:
    base*=np.exp(pan*(.02 if T3 else .026 if VN else .055)*(1-tip))[...,None]
    ring=np.clip((116-xl)/2+.5,0,1)*fus; base=base*(1-ring[...,None]*.6)+np.array((160,165,168),np.float32)*ring[...,None]*.6
    ho=(np.clip((xl-1120)/160,0,1)*fus*np.clip(.55+noise(90,60,81)*.35,0,1))[...,None]; ho=ho*(.35 if VN else 1); base=base*(1-ho*.45)+np.array((158,146,130),np.float32)*ho*.45
else:
    base*=np.exp(pan*.018)[...,None]; z=0*tip[...,None] if (ND or TG or H56 or H05 or UJ) else (tip*np.clip(noise(70,30,82)*1.6+noise(18,12,83)*1.1+.2,0,1))[...,None]; base=base*(1-z)+np.array((88,128,104),np.float32)*z
aj=np.clip((97-xl)/1.5+.5,0,1)*((xl>78)&(top>430))*(1. if ND else 0.); base=base*(1-aj[...,None])+np.array((176,176,172),np.float32)*aj[...,None]
paint[(X>1383)&(Y>620)&(Y<778)&ND]=1; paint[(X<34)&(X>20)&(np.abs(np.abs(Y-615)-188)<20)&ND]=1
if ND: base[(X<34)&(X>21)&(np.abs(np.abs(Y-615)-188)<20)]=(214,150,30)
if H05: # napszítta, lemállott festék, zöldes foltok
    fz=np.clip(noise(120,60,111)*.35+noise(30,18,112)*.3+.1,0,.75)*(1-belly)*(1-tip); base=base*(1-fz[...,None])+np.array((161,139,131),np.float32)*fz[...,None]
    sz=(np.clip(noise(26,14,113)+noise(8,6,114)*.6-2.0,0,1)*(1-belly)*.75)[...,None]; base=base*(1-sz)+np.array((142,146,114),np.float32)*sz
    sv=(np.clip(noise(10,90,115)*.6+noise(24,60,116)*.5-.5,0,1)*belly*.5)[...,None]; base=base*(1-sv)+np.array((106,112,104),np.float32)*sv
    vk=(np.clip(noise(5,60,117)*.5+noise(16,44,118)*.6-1.0,0,1)*(1-belly)*fus*.5)[...,None]; base=base*(1-vk)+np.array((96,78,72),np.float32)*vk
if H56:
    fz=(np.clip(noise(150,80,111)*.3+noise(26,16,112)*.22,0,.5)*(1-tip))[...,None]; base=base*(1-fz)+(base*.55+np.array((92,86,78),np.float32))*fz
    sz=(np.clip(noise(8,46,113)*.6+noise(20,30,114)*.5-1.1,0,1)*(1-belly)*.5)[...,None]; base=base*(1-sz)+np.array((104,98,62),np.float32)*sz
if T3: # rozsdás elszíneződés a gerincen, halvány foltos ezüst
    rz=(np.clip(noise(40,26,121)*.6+noise(9,7,122)*.7-1.25,0,1)*np.exp(-((xl-330)/90)**2)*((top>376)&(top<440))*.6)[...,None]; base=base*(1-rz)+np.array((134,102,84),np.float32)*rz
# Jelzések, enyhén kopottan
d=cv2.imread(O+'dec'+V+'.png',cv2.IMREAD_UNCHANGED).astype(np.float32); da=d[...,3]/255; wear=np.clip(1-np.clip(noise(9,9,21)*.5+noise(40,40,22)*.5-1.35,0,1)*.9,0,1)*np.clip(1+np.minimum(R,0)*1.2,.45,1); wear=.72+.28*wear if TG else .55+.45*wear if (ND or H56 or H05 or UJ) else wear; da=(da*wear)[...,None]
base=base*(1-da)+d[...,:3][...,::-1]*.96*da
# Felület: napszítta foltok, koszcsíkok, panelvonalak, szegecsek
fade=np.exp(noise(170,120,31)*.035+noise(45,30,32)*.025+noise(9,5,33)*.018+rng.standard_normal((N,N)).astype(np.float32)*.012)
flow=np.clip(noise(150,7,41)*.6+noise(60,4,42)*.4-.75,0,2); drip=np.clip(noise(5,70,43)*.6+noise(3,40,44)*.4-1.15,0,2)*(fus&(top>450))
line=np.clip(-R-.05,0,.8); grime=cv2.GaussianBlur(line,(0,0),7)
soot=np.clip((xl-1130)/170,0,1)**2*fus*np.clip(noise(120,14,51)*.25+.75,0,1.3)
L=fade*np.exp(-flow*.10-drip*.13-line*(2.3 if EZ else 2.0)-np.clip(grime,0,.35)*(1.3 if EZ else 1.0)-soot*(.16 if EZ else .22)+np.clip(R,0,.25)*.55+np.clip(cv2.GaussianBlur(C,(0,0),.8),-1.2,1.2)*(.12 if EZ else .06))
base=base; out=base*L[...,None]
dirt=np.clip(grime*(1.5 if EZ else 1.1)+flow*.05+drip*(.12 if EZ else .10),0,.42)[...,None]; out=out*(1-dirt)+np.array((74,62,48) if EZ else (42,40,34) if (ND or TG or UJ) else (78,66,50) if (H56 or H05) else (92,88,78),np.float32)*dirt
# Lepattogzások a panelélek mentén
edge=np.clip(cv2.GaussianBlur(np.abs(R),(0,0),3)*7,0,1.3); ch=((noise(4,3,61)*.55+noise(16,12,62)*.6+edge)>(9 if EZ else 3.2 if IR else 3.1 if TG or CA else 2.75 if H05 else 2.9)).astype(np.float32); chips=np.maximum(cv2.GaussianBlur(ch,(0,0),.6)*.75,np.clip(metal*(1-big),0,1)*(0 if EZ else .35))[...,None]
out=out*(1-chips)+np.array((118,122,120),np.float32)*chips*np.clip(L,.6,1.1)[...,None]
mt=(big>.4)&(poly((128,526),(496,526),(496,615),(128,615))|poly((905,498),(990,498),(990,550),(905,550))|poly((1155,40),(1281,40),(1281,150))|poly((313,175),(382,175),(382,350),(313,350)))
mc=np.array((132,129,125),np.float32)*np.exp(noise(140,18,71)*.035+noise(20,20,72)*.012-line*1.6-grime*1.1+np.clip(C,-1.2,1.2)*.05)[...,None]; mt=cv2.GaussianBlur(mt.astype(np.float32),(0,0),1)[...,None]; med=med*(1-mt)+mc*mt
ex=cv2.GaussianBlur(((big>.4)&poly((90,440),(129,440),(129,790),(90,790),mir=False)).astype(np.float32),(0,0),1)[...,None]
med=med*(1-ex)+ex*np.array((84,70,64),np.float32)*np.exp(noise(6,120,73)*.09+noise(40,60,74)*.07-line*1.4-grime*.6)[...,None]
tar=np.array((128,112,98) if H05 else (104,98,91) if EZ else (118,114,108),np.float32)*np.exp(csik*.16+noise(30,30,84)*.05-line*1.5)[...,None]; med=med*(1-moon[...,None])+tar*moon[...,None]
if 1:
    hb=cv2.GaussianBlur(((big>.4)&(poly((128,526),(496,526),(496,615),(128,615))|poly((1155,40),(1281,40),(1281,150))|poly((313,175),(382,175),(382,350),(313,350)))).astype(np.float32),(0,0),1)[...,None]; med=med*(1-hb)+out*(.93 if EZ else 1)*hb
p=paint[...,None]; fin=med*(1-p)+out*p
fin=np.clip(fin,0,255).astype(np.uint8); cv2.imwrite(O+'skin'+V+'.png',fin[...,::-1],[cv2.IMWRITE_PNG_COMPRESSION,1])
cv2.imwrite(O+'s_all'+V+'.png',cv2.resize(fin,(1500,1500),interpolation=3)[...,::-1])
cv2.imwrite(O+'s_port'+V+'.png',cv2.rotate(fin[1800:2560,2600:3900],cv2.ROTATE_180)[...,::-1]); cv2.imwrite(O+'s_star'+V+'.png',fin[1080:1800,2600:3900][...,::-1])
cv2.imwrite(O+'s_fin'+V+'.png',np.hstack([fin[640:1300,0:1100],cv2.rotate(fin[2300:2960,0:1100],cv2.ROTATE_180)])[...,::-1]); cv2.imwrite(O+'s_wing'+V+'.png',cv2.resize(fin[40:1120,1000:4096],None,fx=.6,fy=.6,interpolation=3)[...,::-1]); cv2.imwrite(O+'s_bot'+V+'.png',cv2.resize(fin[3380:,:],None,fx=.45,fy=.45,interpolation=3)[...,::-1])

h=cv2.rotate(fin[int(612*k):int(1012*k),:],cv2.ROTATE_180); cv2.imwrite(O+'oldal_bal'+V+'.png',cv2.resize(h,None,fx=.45,fy=.45,interpolation=3)[...,::-1])
h=fin[int(220*k):int(620*k),:]; cv2.imwrite(O+'oldal_jobb'+V+'.png',cv2.resize(h,None,fx=.45,fy=.45,interpolation=3)[...,::-1])

# ---------- Fényvisszaverés: R simaság, B fémesség, G és A a játék saját domborzata
Z='MUNKA/wtdl/'; an=cv2.imread(Z+'an.png',-1); al=cv2.resize(cv2.imread(Z+'al_n.png',-1),(N,N),interpolation=cv2.INTER_CUBIC); pn=cv2.imread(Z+'pn.png',-1)
Bs=np.median(np.stack([an[...,0],al[...,0],pn[...,0]]),0).astype(np.float32); Rs=al[...,2].astype(np.float32); D_=da[...,0]
fest=np.maximum(paint,hb[...,0])
if EZ: Bn=(138 if T3 else 118 if VN else 188)*(1-D_)*(1-tip)*(1-ring*.35); Rn=(136 if T3 else 120 if VN else 158)+pan*(5 if VN else 11)+noise(60,40,91)*5-line*190-np.clip(grime,0,.35)*110-flow*10-drip*16; Rn=Rn*(1-D_)+128*D_; Rn=Rn*(1-tip)+120*tip; Bn[kup]=0; Rn[kup]=150; Bn[ins&T3]=138
else: Bn=170*aj; Rn=(128 if ND else 134 if TG or IR else 120 if CA or TU else 92 if H05 else 100 if H56 else 112)+30*aj+noise(60,40,91)*6-line*120-grime*60; Rn=Rn*(1-D_)+128*D_
nm=np.empty((N,N,4),np.uint8); nm[...,0]=np.clip(Rs*(1-fest)+Rn*fest,8,245); nm[...,2]=np.clip(Bs*(1-fest)+Bn*fest,0,255); nm[...,1]=an[...,1]; nm[...,3]=an[...,3]
cv2.imwrite(O+'norm'+V+'.png',nm[...,[2,1,0,3]],[cv2.IMWRITE_PNG_COMPRESSION,1])
# Előnézet: henger, egyszerű ég-föld tükröződéssel, hogy a fém látsszon
def nez(rot,jobb=0,x0=85,x1=1290,h=300,sc=1.5):
    W=int((x1-x0)*sc); v,u=np.mgrid[0:h,0:W].astype(np.float32); ny=(v-h/2)/(h/2-2); a=np.arcsin(np.clip(ny,-1,1)); x_=(x1-u/sc) if jobb else x0+u/sc; th=-(a+rot) if jobb else a+rot; sg=th>=0
    y_=440+np.abs(th)/np.pi*175; mxx=((1400-x_)*k).astype(np.float32); myy=(np.where(sg,1230-y_,y_)*k).astype(np.float32)
    c=cv2.remap(cv2.GaussianBlur(fin,(0,0),.9),mxx,myy,cv2.INTER_LINEAR).astype(np.float32)/255; q=cv2.remap(nm,mxx,myy,cv2.INTER_LINEAR).astype(np.float32)/255
    n_=-ny; hor=1/(1+np.exp(-(n_*2-.15)*(5+12*q[...,:1][...,0]))); eg=np.stack([.55+.45*np.clip(n_,0,1)*0+.25*hor,.62+.25*hor,.72+.28*hor],-1)*hor[...,None]+np.array((.30,.32,.24))*(1-hor)[...,None]
    dif=c**2.2*(.35+.85*np.clip(n_*.8+.45,0,1))[...,None]; spec=c**2.2*eg**2.2*1.75; mm=q[...,2:3]; o=(dif*(1-mm)+(spec*.8+dif*.25)*mm+np.exp(-((n_-.55)/.12)**2)[...,None]*(.05+.25*mm)*q[...,:1])**(1/2.2); o[np.abs(ny)>1]=.12
    return (np.clip(o,0,1)*255).astype(np.uint8)
el=np.vstack([nez(np.pi/2),np.full((14,int(1205*1.5),3),30,np.uint8),nez(np.pi/2,1)]); cv2.imwrite(O+'elo'+V+'.png',el[...,::-1])
