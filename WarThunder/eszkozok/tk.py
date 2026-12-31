import sys; sys.path.insert(0,'MUNKA')
from ld import *
o=Image.new('RGB',(2000,1020))
for k,(n,f) in enumerate([('afrika','template_su_22m4_de_wtd61/su_800l_su_17_22_25_drop_tank_camo.tga'),('syr','SYAAF_SU-17-22M4_B3237/su_800l_su_17_22_25_drop_tank_silver_c.dds'),('dzik','SU-22M4 Dzik/su_800l_su_17_22_25_drop_tank.dds'),('dzik','SU-22M4 Dzik/su_800l_su_17_22_25_drop_tank_n.dds')]):
    im=load(n,f); print(n,im.size,im.mode); im.save(Z+f'tank{k}.png'); o.paste(im.convert('RGB').resize((500,500)),(k*500,0))
