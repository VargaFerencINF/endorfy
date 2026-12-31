import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor as T
Z='MUNKA/wtdl/'; O='MUNKA/build/'
R=range(0,4096,256)
def rd(n):
    a=cv2.imread(Z+n+'.png',cv2.IMREAD_UNCHANGED)
    return cv2.resize(a,(4096,4096),interpolation=cv2.INTER_CUBIC) if a.shape[0]!=4096 else a
A=np.stack([x[...,:3][...,::-1] for x in T(3).map(rd,['sy','pl','af','ja','ae','al_c'])]); b=np.load(O+'base.npz'); med=b['med']; agree=b['agree'].astype(np.float32)
def hp(k):
    l=np.log(cv2.cvtColor(A[k],cv2.COLOR_RGB2GRAY).astype(np.float32)+6); return l-cv2.GaussianBlur(l,(0,0),8)
F=np.stack(list(T(3).map(hp,range(6)))); D=np.zeros((4096,4096),np.float32)
def cons(y): # Csak az marad, amiben legalább 5 szerző egyezik
    f=np.sort(F[:,y:y+256],0); lo,hi=f[1],f[-2]; D[y:y+256]=np.where(hi<0,(hi+f[-3])/2,np.where(lo>0,(lo+f[2])/2,0))
list(T(4).map(cons,R))
nm=np.stack([x for x in T(3).map(rd,['al_n','pn','an'])]); B=np.median(nm[...,0],0).astype(np.uint8); del nm
metal=cv2.GaussianBlur((B>95).astype(np.float32),(0,0),1.2)
m=med.astype(np.int16); blue=((m[...,2]-m[...,0]>22)&(m[...,2]>70)).astype(np.float32); blue=cv2.medianBlur((blue*255).astype(np.uint8),9)/255.
paint=(cv2.blur(agree,(11,11))<3.75).astype(np.uint8)*255; paint=cv2.medianBlur(paint,15)/255.
paint=np.clip(paint+blue,0,1)*(metal<.5)
np.savez(O+'mask.npz',D=D.astype(np.float16),metal=(metal*255).astype(np.uint8),blue=(blue*255).astype(np.uint8),paint=(paint*255).astype(np.uint8))
v=np.zeros((4096,4096,3),np.uint8); v[...,0]=metal*255; v[...,1]=paint*170; v[...,2]=blue*255
cv2.imwrite(O+'m.png',cv2.resize(v,(1300,1300),interpolation=3)[...,::-1]); cv2.imwrite(O+'dz.png',np.clip(150+D[1250:2350,2600:3900]*260,0,255).astype(np.uint8))
