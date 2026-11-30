"""Copy + resize photos from the MRS Website into the app (img/cat, img/eng, icons).
Run from anywhere:  python tools/make_images.py"""
from pathlib import Path
from PIL import Image, ImageOps

APP = Path(__file__).resolve().parent.parent
SRC = APP.parent / "MRS Website" / "images"

CAT = {  # category id -> website photo
    "cabin": "cabin-group-mixed-01.jpeg", "engine": "engine-ge13-01.jpeg", "tyre": "Tyre.jpeg",
    "rim": "RIM.jpeg", "frontaxle": "front-axle-stock-01.jpeg", "rearaxle": "rear-axle-stock-01.jpeg",
    "bogie": "Bogie Set.jpeg", "spring": "spring.jpeg", "longshaft": "long-shaft-01.jpeg",
    "diffgear": "Diff Gear.jpeg", "steeringbox": "steering-box-02.jpeg", "masterpump": "Master Pump.jpeg",
    "radiator": "Radiator.jpeg", "dieseltank": "Diesel Tank.jpeg", "speedgear": "Speed_Gear.jpeg",
    "light": "headlight-pair-01.jpeg", "bumper": "bumper-01.jpeg", "laibar": "torque-rod-01.jpeg",
    "vbar": "radius-rod-01.jpeg", "trunion": "Trunion Shaft.jpeg", "door": "Cabin Door.jpeg",
    "mirror": "side-mirror-01.jpeg", "drum": "Drum.jpeg", "brakeshoe": "BreakShoe.jpeg",
    "silencer": "Silencer.jpeg", "mixerpump": "Mixer Pump.jpeg", "jackpump": "Jack Pump.jpeg",
    "camshaft": "cam-shaft-01.jpeg", "piston": "piston-01.jpeg", "steeringrod": "Steering Rod.jpeg",
    "crossshaft": "cross-shaft-01.jpeg", "clutch": "ClutchPlate.jpeg", "engineblock": "engine-block-01.jpeg",
    "turbo": "turbocharger-01.jpeg", "shockbar": "shock-absorber-01.jpeg", "steeringcolumn": "steering-column-01.jpeg",
}
ENG = {  # engine photo name -> website photo
    "ge13": "engine-ge13-01.jpeg", "gh11": "engine-gh11-01.jpeg", "gh13": "engine-gh13-01.jpeg",
    "e13c": "engine-e13c-01.jpeg", "rh8": "engine-rh8-01.jpeg", "8m20": "engine-8m20-01.jpeg",
    "k13c": "Hino_K13C.jpeg", "f20c": "engine-v8-hino-01.jpeg",
}

def save(src, dst, size):
    im = ImageOps.exif_transpose(Image.open(SRC / src)).convert("RGB")
    im.thumbnail((size, size), Image.LANCZOS)
    im.save(dst, "JPEG", quality=78, optimize=True, progressive=True)

for k, f in CAT.items(): save(f, APP / "img/cat" / f"{k}.jpg", 800)
for k, f in ENG.items(): save(f, APP / "img/eng" / f"{k}.jpg", 1400)

# app icons from the logo mark
mark = Image.open(SRC / "logo-mark-transparent.png").convert("RGBA")
for s in (192, 512):
    bg = Image.new("RGBA", (s, s), (13, 15, 18, 255))
    m = mark.copy(); m.thumbnail((int(s * .72), int(s * .72)), Image.LANCZOS)
    bg.alpha_composite(m, ((s - m.width) // 2, (s - m.height) // 2))
    bg.convert("RGB").save(APP / f"img/icon-{s}.png")
m = mark.copy(); m.thumbnail((256, 256), Image.LANCZOS); m.save(APP / "img/logo-mark.png")
print("done")
