import cv2,numpy as np
O='MUNKA/build/'; k=4096/1400; RM=np.load(O+'rm.npy'); L=[]
for V in ('cap','iran','turk'):
    f=cv2.imread(O+'skin'+V+'.png'); y,x=np.mgrid[215:445:.5,980:1415:.5].astype(np.float32); a=cv2.remap(f,(1400-x)*np.float32(k),(1230-y)*np.float32(k),1)
    tx=RM[0,0]*x+RM[0,1]*y+RM[0,2]; ty=RM[1,0]*x+RM[1,1]*y+RM[1,2]; b=cv2.remap(f,(tx*k).astype(np.float32),(ty*k).astype(np.float32),1)
    m=np.zeros(x.shape,np.uint8); cv2.fillPoly(m,[((np.array([(1340,268),(1372,276),(1307,398),(1220,405)])-(980,215))*2).astype(int)],1); a[m>0]=b[m>0]
    o=np.zeros(x.shape,np.uint8); cv2.fillPoly(o,[((np.array([(980,378),(1015,372),(1295,228),(1400,228),(1400,240),(1372,278),(1307,398),(1300,445),(980,445)])-(980,215))*2).astype(int)],1); a[o==0]=230
    L.append(np.hstack([a,cv2.resize(f[int(20*k):int(20*k)+614,int(860*k):int(860*k)+1260],(945,460))]))
cv2.imwrite(O+'nf5.png',np.vstack(L))
