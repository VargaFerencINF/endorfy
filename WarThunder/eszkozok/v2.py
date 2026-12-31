import sys; sys.path.insert(0,'MUNKA')
from ld import *
from concurrent.futures import ThreadPoolExecutor as T
A='Almond Eye Su-17/'
L=[('almond',A+'su_22m3_hungary.tga','al_h'),('almond',A+'su_22m4.tga','al_4'),('almond',A+'su_22m4_camo.tga','al_c'),('almond',A+'su_22m3.tga','al_3'),('almond',A+'su_22m4_n.tga','al_n'),('roon','SU22-UM4 Roon/su_22m4_c.dds','ro'),('roon','SU22-UM4 Roon/su_22m4_n.dds','ro_n'),('james','template_su_17m4/su_17m4.dds','ja'),('james','template_su_17m4/su_17m4_n.dds','ja_n'),('ae86','SU22-UM4 - AE86 Trueno/Su-22M4/su_22m4_c.dds','ae'),('dzik','SU-22M4 Dzik/su_22m4_camo.dds','dz'),('syr','SYAAF_SU-17-22M4_B3237/su_22m4_n.dds','sy_n')]
def f(a):
    im=load(a[0],a[1]); im.save(f'{Z}{a[2]}.png',compress_level=1); im.convert('RGB').resize((1000,1000),1).save(f'{Z}{a[2]}_s.png'); return a[2],im.mode,im.size,[c.getextrema() for c in im.split()]
for r in T(4).map(f,L): print(*r)
o=Image.new('RGB',(2000,2000))
for k,n in enumerate(['al_h','al_c','ja','al_3']): o.paste(Image.open(f'{Z}{n}_s.png'),((k%2)*1000,(k//2)*1000))
o.save(Z+'cmp1.png')
o=Image.new('RGB',(2000,2000))
for k,n in enumerate(['ro','ae','al_n','ja_n']): o.paste(Image.open(f'{Z}{n}_s.png'),((k%2)*1000,(k//2)*1000))
o.save(Z+'cmp2.png')
