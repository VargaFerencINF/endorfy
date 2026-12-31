import numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor as T
Z='MUNKA/wtdl/'; O='MUNKA/build/'
def rd(n):
    a=cv2.imread(Z+n+'.png',cv2.IMREAD_UNCHANGED); a=cv2.resize(a,(4096,4096),interpolation=cv2.INTER_CUBIC) if a.shape[0]!=4096 else a
    R=np.log(a[...,2].astype(np.float32)+20); R-=cv2.GaussianBlur(R,(0,0),14)
    x=a[...,3].astype(np.float32); y=a[...,1].astype(np.float32)
    s=1/ max(4,np.percentile(np.abs(x-np.median(x)),99.5)); C=(cv2.Sobel(x,cv2.CV_32F,1,0,ksize=3)+cv2.Sobel(y,cv2.CV_32F,0,1,ksize=3))*s
    print(n,round(1/s,1)); return R,C
L=list(T(3).map(rd,['al_n','pn','an','ja_n','sy_n']))
out={}
for k,nm in ((0,'R'),(1,'C')):
    F=np.stack([l[k] for l in L]); o=np.zeros((4096,4096),np.float32)
    def f(y): o[y:y+256]=np.median(F[:,y:y+256],0)
    list(T(4).map(f,range(0,4096,256))); out[nm]=o; print(nm,np.percentile(o,[1,5,50,95,99]))
np.savez(O+'nrm.npz',R=out['R'].astype(np.float16),C=out['C'].astype(np.float16))
c=(slice(1250,2350),slice(2600,3900)); cv2.imwrite(O+'n1.png',np.hstack([np.clip(150+out['R'][c]*180,0,255),np.clip(150+out['C'][c]*90,0,255)]).astype(np.uint8))
