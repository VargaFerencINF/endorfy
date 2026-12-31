import cv2,numpy as np,etcpak,struct,zipfile,os
O='MUNKA/build/'; im=cv2.cvtColor(cv2.imread(O+'skin16.png'),cv2.COLOR_BGR2RGBA)
def psnr(a,b): return 10*np.log10(65025/np.mean((a[...,:3].astype(float)-b[...,:3])**2))
mips=[]; a=im
while True:
    h=a.shape[0]; p=a if h>=4 else cv2.resize(a,(4,4),interpolation=cv2.INTER_NEAREST)
    d=etcpak.compress_bc1(np.ascontiguousarray(p).tobytes(),p.shape[1],p.shape[0]); mips.append(d)
    if h==1: break
    a=cv2.resize(a,(h//2,h//2),interpolation=cv2.INTER_AREA)
hdr=b'DDS '+struct.pack('<7I',124,0x1|0x2|0x4|0x1000|0x20000|0x80000,4096,4096,len(mips[0]),0,len(mips))+b'\0'*44+struct.pack('<II4s5I',32,4,b'DXT1',0,0,0,0,0)+struct.pack('<5I',0x401008,0,0,0,0)
assert len(hdr)==128; dds=hdr+b''.join(mips); print(len(mips),[len(m) for m in mips[-4:]],len(dds))
F='su_22m4_magyar_16_csillagos'; blk='name:t="user"\r\n\r\nreplace_tex{\r\n  from:t="su_22m4_c*"\r\n  to:t="su_22m4_hun16_c.dds"\r\n}\r\n'
txt='Szu-22M4, magyar 16-os, csillagos festés (Taszár)\r\n\r\nTelepítés: Arclight > War Thunder > Skin kiválasztása, vagy a mappát másold a War Thunder UserSkins mappájába.\r\nJátékban: Su-22M4 > Testreszabás > User Skin > su_22m4_magyar_16_csillagos\r\n\r\nA festés saját rajz valódi magyar gépek fotói alapján. A panelvonalak és az alkatrészek a játék saját alapjából valók.\r\n'
z=zipfile.ZipFile(O+'Szu-22M4-magyar-16-csillagos.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9)
z.writestr(F+'/su_22m4_hun16_c.dds',dds)
for v in ('su_22m4_de_wtd61','su_22m4'): z.writestr(f'{F}/{v}.blk',blk)
z.writestr(F+'/OLVASSEL.txt','\ufeff'+txt); z.close(); print(os.path.getsize(O+'Szu-22M4-magyar-16-csillagos.zip'))
# Visszaolvasás független dekódolóval
from PIL import Image; import io
b=zipfile.ZipFile(O+'Szu-22M4-magyar-16-csillagos.zip').read(F+'/su_22m4_hun16_c.dds'); q=np.array(Image.open(io.BytesIO(b)).convert('RGBA')); print(q.shape,'PSNR',round(psnr(q,im),1)); cv2.imwrite(O+'vissza16.png',q[1300:1800,3000:3900][...,[2,1,0]])
