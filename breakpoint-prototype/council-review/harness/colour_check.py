import warnings; warnings.filterwarnings("ignore")
import numpy as np, colorspacious as cs
def hx(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)],float)
def over(fg, a, bg): return fg*a + bg*(1-a)
def lum(c):
    c=c/255.0; c=np.where(c<=0.03928, c/12.92, ((c+0.055)/1.055)**2.4); return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]
def cr(a,b):
    la,lb=lum(a),lum(b); return (max(la,lb)+0.05)/(min(la,lb)+0.05)
bg=hx('#141729'); panel=over(hx('#0E1020'),.84,bg)
pairs=[
 ("Site number 'SITE 02' (11px mono)", '#FF7A55', bg),
 ("Muted labels: BUDGET, SEQUENCE, SCORE (10-11px)", '#A9AEC8', panel),
 ("Tool price '$500' (11px) on tool card", '#A9AEC8', hx('#181B30')),
 ("Goal chip text (12px) on panel", '#F3EEE4', panel),
 ("'BAKERY HIT' chip text (12px)", '#FF8FA8', panel),
 ("DETONATE / HOLD text on orange", '#141729', hx('#FF5B2E')),
 ("NEXT SITE / START button text on orange", '#141729', hx('#FF5B2E')),
 ("Results small labels (10-11px) on stat card", '#5B5446', hx('#E4DDCF')),
 ("Results tag 'SITE CLEARED' (11px) on sheet", '#5B5446', hx('#F1ECE2')),
 ("SLOW-MO tag text on cyan", '#0E1020', hx('#4FE3F0')),
 ("Site list stars on card", '#FFD47A', hx('#181B30')),
 ("Canvas 'DROP ZONE' label (about 6px on screen) on soil band", '#F3EEE4', hx('#7A5A42')),
 ("Charge number (about 7px on screen) on orange marker", '#141729', hx('#FF5B2E')),
 ("Kicker number on yellow marker", '#141729', hx('#FFC857')),
]
print("WCAG contrast, prototype CSS/canvas colours")
for name,f,b in pairs:
    f=hx(f) if isinstance(f,str) else f; b=hx(b) if isinstance(b,str) else b
    print(f"  {cr(f,b):5.2f}:1  {name}")
print("\nNon-text contrast (WCAG 1.4.11 asks 3:1 for graphics needed to understand the screen)")
for name,f,b in [("Empty results star #D8D0C2 on sheet #F1ECE2",'#D8D0C2','#F1ECE2'),
                 ("Charge marker #FF5B2E on max-stress column #FF2E63",'#FF5B2E','#FF2E63'),
                 ("Charge marker #FF5B2E on concrete column #C2B8A6 (stress view off)",'#FF5B2E','#C2B8A6'),
                 ("Zone fill (orange 16%) vs ground #343A5C", over(hx('#FF5B2E'),.16,hx('#343A5C')), hx('#343A5C')),
                 ("Bakery front #E9A93A vs sky disc", '#E9A93A', over(hx('#232947'),.75,bg))]:
    f=hx(f) if isinstance(f,str) else f; b=hx(b) if isinstance(b,str) else b
    print(f"  {cr(f,b):5.2f}:1  {name}")

def sim(c, kind):
    if kind=='normal': return c
    return np.clip(cs.cspace_convert(c/255.0, {"name":"sRGB1+CVD","cvd_type":kind,"severity":100}, "sRGB1"),0,1)*255
def dE(a,b,kind): return float(cs.deltaE(sim(hx(a),kind), sim(hx(b),kind), input_space="sRGB255"))
kinds=['normal','deuteranomaly','protanomaly','tritanomaly']
print("\nColour distance (CAM02-UCS delta E; under about 10 is hard to tell apart at small sizes)")
print("  "+" | ".join(f"{k[:6]:>6}" for k in kinds)+"  pair")
for a,b,name in [('#4FE3F0','#FF8A3D','stress low (cyan) vs mid (orange)'),
                 ('#FF8A3D','#FF2E63','stress mid (orange) vs max (pink-red)'),
                 ('#FF5B2E','#FF2E63','charge marker vs max-stress column it sits on'),
                 ('#FF5B2E','#FFC857','Charge (orange) vs Kicker (yellow)'),
                 ('#5FC9A8','#4FE3F0','protect (teal) vs structure/info (cyan)'),
                 ('#FF5B2E','#FFD47A','action orange vs reward yellow'),
                 ('#FFC857','#E9A93A','Kicker yellow vs bakery wall'),
                 ('#FF2E63','#FF5B2E','BAKERY HIT pink-red vs action orange')]:
    print("  "+" | ".join(f"{dE(a,b,k):6.1f}" for k in kinds)+f"  {name}")
# Parkside stress ramp: colour per floor
def mix(a,b,t): return hx(a)+(hx(b)-hx(a))*t
def heat(v): return mix('#4FE3F0','#FF8A3D',v/0.55) if v<0.55 else mix('#FF8A3D','#FF2E63',(v-0.55)/0.45)
print("\nParkside stress ramp (prototype rule: colour depends only on floor), neighbouring floors' delta E:")
vals=[(8-f)/8 for f in range(8)]
for k in kinds:
    cols=[sim(np.round(heat(v)),k) for v in vals]
    d=[float(cs.deltaE(cols[i],cols[i+1],input_space="sRGB255")) for i in range(7)]
    print(f"  {k:14s} floors 0-1..6-7: "+", ".join(f"{x:4.1f}" for x in d))
