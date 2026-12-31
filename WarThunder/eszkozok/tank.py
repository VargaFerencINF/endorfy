import cv2,numpy as np
import sys; V=sys.argv[1] if len(sys.argv)>1 else ''; TG=V=='tig'
O='MUNKA/build/'; Z='MUNKA/wtdl/'
A=np.stack([cv2.imread(Z+f'tank{k}.png')[...,:3][...,::-1] for k in range(3)]).astype(np.float32); med=np.median(A,0); rg=(A.max(0)-A.min(0)).max(-1)
m=(cv2.blur(rg,(9,9))>26).astype(np.uint8); m=cv2.morphologyEx(cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8)),cv2.MORPH_OPEN,np.ones((9,9),np.uint8))
yy,xx=np.mgrid[0:1024,0:1024]; h=np.clip((xx-135)*.57,0,72); g=np.clip((655-xx)*.55,0,60)
T=((yy<492)&(xx>258))|((yy>=492)&(xx<548)); K=((yy<492)&(xx<=258)&(xx>135)&((np.abs(yy-146)<h)|(np.abs(yy-387)<h)))|((yy>=492)&(xx>=548)&(xx<655)&((np.abs(yy-637)<g)|(np.abs(yy-879)<g))); m=(T|K).astype(np.float32)
L=np.log(np.stack([cv2.cvtColor(a.astype(np.uint8),cv2.COLOR_RGB2GRAY) for a in A]).astype(np.float32)+8); H=np.median(np.stack([l-cv2.GaussianBlur(l,(0,0),12) for l in L]),0); H=np.where(H<0,H,H*.4)
N=2048; up=lambda a:cv2.resize(a,(N,N),interpolation=cv2.INTER_CUBIC); r=np.random.default_rng(5); n=cv2.resize(r.standard_normal((24,24)).astype(np.float32),(N,N),interpolation=cv2.INTER_CUBIC)
y=np.zeros((N,N,3),np.float32)+(222,166,26); d=cv2.resize(cv2.imread(O+('dectigtank.png' if TG else 'deciftank.png' if V=='iran' else 'dectank.png'),-1),(N,N),interpolation=cv2.INTER_AREA).astype(np.float32); a=d[...,3:]/255 if d.shape[2]==4 else np.ones(d.shape[:2]+(1,),np.float32); y=y*(1-a)+d[...,:3][...,::-1]*a
y*=np.exp(up(np.clip(H,-.7,.3))*.85+n*.03)[...,None]; mm=np.clip(up(cv2.GaussianBlur(m,(0,0),.8)),0,1)[...,None]; f=np.clip(up(med)*(1-mm)+y*mm,0,255).astype(np.uint8); cv2.imwrite(O+('skintigtank.png' if TG else 'skiniftank.png' if V=='iran' else 'skintank.png'),f[...,::-1])
cv2.imwrite(O+('s_tigtank.png' if TG else 's_tank.png'),cv2.resize(f,(1100,1100),interpolation=cv2.INTER_AREA)[...,::-1])
