import numpy as np, cv2
O='MUNKA/build/'; N=4096; k=N/1400
rng=np.random.default_rng(101)
def noise(sx,sy,seed):
    r=np.random.default_rng(seed); a=r.standard_normal((max(2,int(N/sy)),max(2,int(N/sx)))).astype(np.float32); a=cv2.resize(a,(N,N),interpolation=cv2.INTER_CUBIC); return a/a.std()
b=np.load(O+'base.npz'); med=b['med'].astype(np.float32); m=np.load(O+'mask.npz'); n=np.load(O+'nrm.npz'); R=n['R'].astype(np.float32); C=n['C'].astype(np.float32)
metal=m['metal'].astype(np.float32)/255; blue=m['blue'].astype(np.float32)/255; paint=m['paint'].astype(np.float32)/255
big=cv2.morphologyEx((metal>.5).astype(np.uint8),cv2.MORPH_OPEN,np.ones((23,23),np.uint8)); big=cv2.dilate(big,np.ones((9,9),np.uint8)).astype(np.float32)*(metal>.4); big=cv2.GaussianBlur(big,(0,0),1)
# A kis fémpöttyök festékhibák: a festék alá kerülnek
cam=cv2.imread(O+'camo16.png')[...,:3][...,::-1]
col=dict(D=(43,54,48),G=(72,90,62),O=(94,98,68),B=(118,86,70),T=(86,104,76),U=(124,141,146),K=(29,34,33))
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
s=(top-w); bel=np.clip(s/3.2+.5,0,1)*fus; band=np.exp(-((s+7)/6.5)**2)*fus
belly=np.maximum(bel,cv2.GaussianBlur(np.where(fus,0,blue).astype(np.float32),(0,0),1.5))
base=base*(1-band[...,None]*.85)+np.array(col['K'],np.float32)*band[...,None]*.85
base=base*(1-belly[...,None])+np.array(col['U'],np.float32)*belly[...,None]
del cam,r,g_,bb,wx,wy
# Szívócsatorna-kúp és belső
kup=(X>1290)&(Y>1186)&(Y<1322); base[kup]=np.array(col['T'],np.float32)*.86; ins=kup&(X>1362); base[ins]=(54,62,60); paint[kup]=1
# Jelzések, enyhén kopottan
d=cv2.imread(O+'dec16.png',cv2.IMREAD_UNCHANGED).astype(np.float32); da=d[...,3]/255; wear=np.clip(1-np.clip(noise(9,9,21)*.5+noise(40,40,22)*.5-1.35,0,1)*.9,0,1)*np.clip(1+np.minimum(R,0)*1.2,.45,1); da=(da*wear)[...,None]
base=base*(1-da)+d[...,:3][...,::-1]*.93*da
# Felület: napszítta foltok, koszcsíkok, panelvonalak, szegecsek
fade=np.exp(noise(170,120,31)*.035+noise(45,30,32)*.025+noise(9,5,33)*.018+rng.standard_normal((N,N)).astype(np.float32)*.012)
flow=np.clip(noise(150,7,41)*.6+noise(60,4,42)*.4-.75,0,2); drip=np.clip(noise(5,70,43)*.6+noise(3,40,44)*.4-1.15,0,2)*(fus&(top>450))
line=np.clip(-R-.05,0,.8); grime=cv2.GaussianBlur(line,(0,0),7)
soot=np.clip((xl-1130)/170,0,1)**2*fus*np.clip(noise(120,14,51)*.25+.75,0,1.3)
L=fade*np.exp(-flow*.10-drip*.13-line*1.75-np.clip(grime,0,.35)*1.5-soot*.38+np.clip(R,0,.25)*.55+np.clip(cv2.GaussianBlur(C,(0,0),.8),-1.2,1.2)*.055)
base=base; out=base*L[...,None]
dirt=np.clip(grime*1.6+flow*.06+drip*.08,0,.4)[...,None]; out=out*(1-dirt)+np.array((40,37,31),np.float32)*dirt
# Lepattogzások a panelélek mentén
edge=np.clip(cv2.GaussianBlur(np.abs(R),(0,0),3)*7,0,1.3); ch=((noise(4,3,61)*.55+noise(16,12,62)*.6+edge)>3.0).astype(np.float32); chips=np.maximum(cv2.GaussianBlur(ch,(0,0),.6)*.75,np.clip(metal*(1-big),0,1)*.5)[...,None]
out=out*(1-chips)+np.array((150,152,148),np.float32)*chips*np.clip(L,.6,1.1)[...,None]
mt=(big>.4)&(poly((128,526),(496,526),(496,615),(128,615))|poly((905,498),(990,498),(990,550),(905,550))|poly((1155,40),(1281,40),(1281,150))|poly((313,175),(382,175),(382,350),(313,350)))
mc=np.array((132,129,125),np.float32)*np.exp(noise(140,18,71)*.035+noise(20,20,72)*.012-line*1.6-grime*1.1+np.clip(C,-1.2,1.2)*.05)[...,None]; mt=cv2.GaussianBlur(mt.astype(np.float32),(0,0),1)[...,None]; med=med*(1-mt)+mc*mt
ex=cv2.GaussianBlur(((big>.4)&poly((90,440),(129,440),(129,790),(90,790),mir=False)).astype(np.float32),(0,0),1)[...,None]
med=med*(1-ex)+ex*np.array((84,70,64),np.float32)*np.exp(noise(6,120,73)*.09+noise(40,60,74)*.07-line*1.4-grime*.6)[...,None]
p=paint[...,None]; fin=med*(1-p)+out*p
fin=np.clip(fin,0,255).astype(np.uint8); cv2.imwrite(O+'skin16.png',fin[...,::-1],[cv2.IMWRITE_PNG_COMPRESSION,1])
cv2.imwrite(O+'s_all16.png',cv2.resize(fin,(1500,1500),interpolation=3)[...,::-1])
cv2.imwrite(O+'s_port16.png',cv2.rotate(fin[1800:2560,2600:3900],cv2.ROTATE_180)[...,::-1]); cv2.imwrite(O+'s_star16.png',fin[1080:1800,2600:3900][...,::-1])
cv2.imwrite(O+'s_fin16.png',np.hstack([fin[640:1300,0:1100],cv2.rotate(fin[2300:2960,0:1100],cv2.ROTATE_180)])[...,::-1]); cv2.imwrite(O+'s_wing16.png',cv2.resize(fin[40:1120,1000:4096],None,fx=.6,fy=.6,interpolation=3)[...,::-1]); cv2.imwrite(O+'s_bot16.png',cv2.resize(fin[3380:,:],None,fx=.45,fy=.45,interpolation=3)[...,::-1])

h=cv2.rotate(fin[int(612*k):int(1012*k),:],cv2.ROTATE_180); cv2.imwrite(O+'oldal_bal16.png',cv2.resize(h,None,fx=.45,fy=.45,interpolation=3)[...,::-1])
h=fin[int(220*k):int(620*k),:]; cv2.imwrite(O+'oldal_jobb16.png',cv2.resize(h,None,fx=.45,fy=.45,interpolation=3)[...,::-1])
