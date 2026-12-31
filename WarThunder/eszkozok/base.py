import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor as T
Z='MUNKA/wtdl/'; O='MUNKA/build/'
def rd(n):
    a=cv2.imread(Z+n+'.png',cv2.IMREAD_COLOR)[...,::-1]
    return cv2.resize(a,(4096,4096),interpolation=cv2.INTER_CUBIC) if a.shape[0]!=4096 else a.copy()
N=['sy','pl','af','ja','ae','al_c']; A=np.stack(list(T(4).map(rd,N))); print(A.shape)
med=np.empty((4096,4096,3),np.uint8); agree=np.empty((4096,4096),np.uint8); D=np.empty((4096,4096),np.float32)
def row(y):
    s=slice(y,y+256); a=A[:,s]; m=np.median(a,0); med[s]=m; agree[s]=(np.abs(a-m[None]).max(-1)<18).sum(0)
list(T(4).map(row,range(0,4096,256)))
def hp(k):
    l=np.log(cv2.cvtColor(A[k],cv2.COLOR_RGB2GRAY).astype(np.float32)+6); b=cv2.GaussianBlur(l,(0,0),9); return l-b, b-cv2.GaussianBlur(b,(0,0),40)
H=list(T(3).map(hp,range(6))); F=np.stack([h[0] for h in H]); M=np.stack([h[1] for h in H]); D2=np.empty_like(D)
def r2(y):
    s=slice(y,y+256); D[s]=np.median(F[:,s],0); D2[s]=np.median(M[:,s],0)
list(T(4).map(r2,range(0,4096,256)))
np.savez(O+'base.npz',med=med,agree=agree,D=D.astype(np.float16),D2=D2.astype(np.float16))
cv2.imwrite(O+'b_med.png',cv2.resize(med,(1300,1300),interpolation=3)[...,::-1])
cv2.imwrite(O+'b_agree.png',cv2.resize(agree*42,(1300,1300),interpolation=3))
cv2.imwrite(O+'b_D.png',cv2.resize(np.clip(150+D*160,0,255).astype(np.uint8),(1300,1300),interpolation=3))
cv2.imwrite(O+'b_Dz.png',np.clip(150+D[1250:2350,2600:3900]*160,0,255).astype(np.uint8))
cv2.imwrite(O+'b_D2.png',cv2.resize(np.clip(150+D2*160,0,255).astype(np.uint8),(1300,1300),interpolation=3))
