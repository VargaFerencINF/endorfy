import cv2,numpy as np,etcpak,struct,zipfile,os,sys,io
from PIL import Image
O='MUNKA/build/'
V,F,T,cim=dict(t37=('37','su_22m4_szovjet_37_feher','rus37','szovjet piros 37-es, ezüstfehér (Tyemrjuk)'),cap=('cap','su_22m4_lengyel_3508_capa','pl3508','lengyel 3508-as, cápaszájas'),iran=('iran','su_22m4_irani_15_2474_zold','ir2474','iráni 15-2474, élénkzöld (2021)'),turk=('turk','su_22m4_lengyel_3213_turkiz','pl3213','lengyel 3213-as, türkiz-barna (Powidz)'),tig=('tig','su_22m4_lengyel_707_tigris','pl707','lengyel 707-es, NATO-tigris festés'),h56=('56','su_22m4_szovjet_56_homok','rus56','szovjet homokszínű 56-os (Monino)'),h05=('05','su_22m4_szovjet_05_kifakult','rus05','szovjet Szu-17M4, 05-ös, kifakult (Monino)'),ndk=('546','su_22m4_ndk_546_bucsu','ndk546','NDK 546, JBG-77, búcsúfestés, 1990'),viet=('viet','su_22m4_vietnam_5832','vn5832','vietnámi piros 5832-es, ezüst'),a24=('24','su_22m4_szovjet_24_ezust','rus24','szovjet kék 24-es, festetlen fém (Monino)'),peru=('peru','su_22m4_peru_003','peru003','perui 003-as (Las Palmas)'))[sys.argv[1]]
Zn=dict(t37='Szu-22M4-szovjet-37-ezustfeher.zip',cap='Szu-22M4-lengyel-3508-capa.zip',iran='Szu-22M4-irani-elenkzold.zip',turk='Szu-22M4-lengyel-3213-turkiz.zip',tig='Szu-22M4-lengyel-707-tigris-v2.zip',h56='Szu-22M4-szovjet-56-homok.zip',h05='Szu-22M4-szovjet-05-kifakult.zip',ndk='Szu-22M4-NDK-546.zip',viet='Szu-22M4-vietnam-5832.zip',a24='Szu-22M4-szovjet-24-ezust.zip',peru='Szu-22M4-peru-003.zip')[sys.argv[1]]
def dds(im,bc3):
    f=etcpak.compress_bc3 if bc3 else etcpak.compress_bc1; bs=16 if bc3 else 8; mips=[]; a=im
    while True:
        h=a.shape[0]; p=a if h>=4 else cv2.resize(a,(4,4),interpolation=cv2.INTER_NEAREST); mips.append(f(np.ascontiguousarray(p).tobytes(),p.shape[1],p.shape[0]))
        if h==1: break
        a=cv2.resize(a,(h//2,h//2),interpolation=cv2.INTER_AREA)
    assert len(mips[0])==(im.shape[0]//4)**2*bs
    b=b'DDS '+struct.pack('<7I',124,0xA1007,im.shape[0],im.shape[1],len(mips[0]),0,len(mips))+b'\0'*44+struct.pack('<II4s5I',32,4,b'DXT5' if bc3 else b'DXT1',0,0,0,0,0)+struct.pack('<5I',0x401008,0,0,0,0)+b''.join(mips)
    q=np.array(Image.open(io.BytesIO(b)).convert('RGBA')); e=[round(float(10*np.log10(65025/max(1e-9,np.mean((q[...,c].astype(float)-im[...,c])**2)))),1) for c in range(4 if bc3 else 3)]; print(V,'csatornánként dB',e,len(b)); return b
c=cv2.cvtColor(cv2.imread(O+'skin'+V+'.png'),cv2.COLOR_BGR2RGBA); n=cv2.imread(O+'norm'+V+'.png',-1)[...,[2,1,0,3]]
blk=f'name:t="user"\r\n\r\nreplace_tex{{\r\n  from:t="su_22m4_c*"\r\n  to:t="su_22m4_{T}_c.dds"\r\n}}\r\n\r\nreplace_tex{{\r\n  from:t="su_22m4_n*"\r\n  to:t="su_22m4_{T}_n.dds"\r\n}}\r\n'
TK=V in('546','tig','iran')
if TK: blk+=f'\r\nreplace_tex{{\r\n  from:t="su_800l_su_17_22_25_drop_tank_c*"\r\n  to:t="su_800l_{T}_c.dds"\r\n}}\r\n'
with zipfile.ZipFile(O+Zn,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    z.writestr(f'{F}/su_22m4_{T}_c.dds',dds(c,0)); z.writestr(f'{F}/su_22m4_{T}_n.dds',dds(n,1))
    if TK: z.writestr(f'{F}/su_800l_{T}_c.dds',dds(cv2.cvtColor(cv2.imread(O+('skintigtank.png' if V=='tig' else 'skiniftank.png' if V=='iran' else 'skintank.png')),cv2.COLOR_BGR2RGBA),0))
    for v in ('su_22m4_de_wtd61','su_22m4'): z.writestr(f'{F}/{v}.blk',blk)
    z.writestr(f'{F}/OLVASSEL.txt','\ufeff'+f'Szu-22M4, {cim}\r\n\r\nTelepítés: Arclight > War Thunder > Skin kiválasztása.\r\nJátékban: Su-22M4 > Testreszabás > User Skin > {F}\r\n\r\nA festés saját rajz valódi gépek fotói alapján. A panelvonalak és az alkatrészek a játék saját alapjából valók.\r\n')
print(Zn,os.path.getsize(O+Zn))
