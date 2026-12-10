import warnings; warnings.filterwarnings("ignore")
import sys, numpy as np, colorspacious as cs
from PIL import Image, ImageDraw, ImageFont
def simulate(img, kind):
    a = np.asarray(img.convert('RGB'), float) / 255.0
    return Image.fromarray((np.clip(cs.cspace_convert(a, {"name": "sRGB1+CVD", "cvd_type": kind, "severity": 100}, "sRGB1"), 0, 1) * 255).astype(np.uint8))
def panel(src, out, crop=None, scale=0.5):
    img = Image.open(src).convert('RGB')
    if crop: img = img.crop(crop)
    views = [("Typical colour vision", img), ("Deuteranopia (simulated)", simulate(img, 'deuteranomaly')),
             ("Protanopia (simulated)", simulate(img, 'protanomaly')), ("Tritanopia (simulated)", simulate(img, 'tritanomaly'))]
    w, h = int(img.width * scale), int(img.height * scale)
    sheet = Image.new('RGB', (w * 4 + 50, h + 44), (11, 13, 26)); d = ImageDraw.Draw(sheet)
    try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
    except Exception: font = ImageFont.load_default()
    for i, (label, v) in enumerate(views):
        sheet.paste(v.resize((w, h), Image.LANCZOS), (10 + i * (w + 10), 34)); d.text((10 + i * (w + 10), 8), label, fill=(243, 238, 228), font=font)
    sheet.save(out); print(out, sheet.size)
from pathlib import Path
HERE = Path(__file__).resolve()
R, OUT = HERE.parents[2] / 'docs', HERE.parents[1] / 'evidence'
panel(R / 'design/02-plan-the-blast.png', OUT / 'cvd-design-plan.png', crop=(0, 340, 780, 1330), scale=0.5)
panel(R / 'screens/02-plan-stress-view.png', OUT / 'cvd-prototype-stress.png', crop=(0, 620, 780, 1340), scale=0.5)
