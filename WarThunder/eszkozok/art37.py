exec(open('art2.py').read().split('# ---------- 24-es')[0])
V_='#a8402e'
G3='M9 27V17L18 8H38L47 17V42L40 49L47 57V83L38 92H18L9 83V73M24 49H40'; G7='M9 14H48V27L25 93'
szam=lambda x,y:f'<g transform="translate({x} {y}) scale(.46 .56)" fill="none" stroke="{V_}" stroke-width="15" stroke-linejoin="miter"><path d="{G3}"/><path d="{G7}" transform="translate(56 0)"/></g>'
def csill(x,y,r): return f'<polygon transform="translate({x} {y})" points="{" ".join(f"{(r if i%2==0 else r*.382)*math.sin(math.pi*i/5):.2f},{-(r if i%2==0 else r*.382)*math.cos(math.pi*i/5):.2f}" for i in range(10))}" fill="{V_}"/>'
cs=csill(1206,336,36)
open('dec37.svg','w').write(ketoldal(szam(238,500)+cs,cs,szam(1400-238-49,500)))
open('camo37.svg','w').write(f'<svg {Sx}><rect width="1400" height="1400" fill="#000"/>{tips}{tipsP}</svg>')
