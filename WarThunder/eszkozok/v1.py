import sys; sys.path.insert(0,'MUNKA')
from ld import *
from concurrent.futures import ThreadPoolExecutor as T
L=[('afrika','template_su_22m4_de_wtd61/su_22m4_camo.tga','af'),('pl3304','Su-22 3304 PL/su_22m4.dds','pl'),('syr','SYAAF_SU-17-22M4_B3237/su_17m4.dds','sy'),('pl3304','Su-22 3304 PL/su_22m4_n.dds','pn'),('afrika','template_su_22m4_de_wtd61/su_22m4_camo_n.tga','an')]
def f(a):
    im=load(a[0],a[1]); print(a[2],im.mode,im.size,[c.getextrema() for c in im.split()]); im.save(f'{Z}{a[2]}.png',compress_level=1)
    im.convert('RGB').resize((1400,1400),1).save(f'{Z}{a[2]}_s.png')
    if im.mode=='RGBA': im.split()[3].resize((1000,1000),1).save(f'{Z}{a[2]}_a.png')
list(T(4).map(f,L))
