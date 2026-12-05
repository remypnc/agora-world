# Rendus clay haute définition pour la bande-annonce (même caméra isométrique que les sprites de la ville).
import sys, os, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../../parcelles/rendus'))
from clay import *

D = nrm(V(-1, -0.9, -1))
def go(sc, W, H, path, ppu, oy=0.0, ss=1):
    w, h = W * ss, H * ss
    cam = dict(type='ortho', dir=D, tgt=V(0, 0, 0), scale=h / (2 * ppu * ss), off=(0, oy), pool=1e6)
    t = time.time(); col, A = render(sc, w, h, cam, steps=320)
    save_sprite(col, A, path, ss); print(path, round(time.time() - t, 1), 's', flush=True)
    return col, A

K = 0.82; o = V(0, 0, 0)
def p_slab(sc): plot(sc, 0, 0, stakes=False)
def p_body(sc):
    k = K
    def bodyf(p):
        d = rbox(p, o + V(0, 0.75, 0) * k, V(1.1, 0.75, 0.9) * k, 0.12 * k)
        door = rbox(p, o + V(-0.42, 0.5, 0.9) * k, V(0.27, 0.52, 0.22) * k, 0.06 * k)
        win = rbox(p, o + V(0.42, 0.82, 0.9) * k, V(0.36, 0.3, 0.16) * k, 0.06 * k)
        return np.maximum(d, -np.minimum(door, win))
    sc.add(bodyf, 1)
    sc.add(lambda p: rbox(p, o + V(0.42, 0.68, 0.84) * k, V(0.3, 0.16, 0.04) * k, 0.03 * k), 5)
def p_roof(sc): sc.add(lambda p: rbox(p, o + V(0, 1.6, 0) * K, V(1.24, 0.09, 1.04) * K, 0.07 * K), 1)
def p_awning(sc): sc.add(lambda p: rbox(p, o + V(0.0, 1.36, 1.12) * K, V(1.18, 0.05, 0.26) * K, 0.045 * K), 4)
def p_sign(sc):
    sc.add(lambda p: rbox(p, o + V(0, 1.98, 0.25) * K, V(0.6, 0.24, 0.06) * K, 0.06 * K), 1)
    sc.add(lambda p: sph(p, o + V(0.62, 1.98, 0.33) * K, 0.07 * K), 3)

PARTS = {'slab': [p_slab], 'body': [p_body], 'roof': [p_roof], 'awning': [p_awning], 'sign': [p_sign],
         'full': [p_slab, p_body, p_roof, p_awning, p_sign]}

which = sys.argv[1]; ss = int(sys.argv[2]) if len(sys.argv) > 2 else 1
if which in PARTS:
    sc = Scene(); [f(sc) for f in PARTS[which]]
    go(sc, 900, 1080, 'out/shop-%s.png' % which, ppu=180, ss=ss)

# ---- Wonqs en gros plan (même modèle que buddy(), sans accessoire inventé sauf objets de métier) ----
def wonq_body(sc, head=True, body=True):
    f = nrm(V(1, 0, 1)); r = nrm(V(1, 0, -1))
    if body:
        def b(p):
            d = cap(p, V(0, 0.27, 0), 0.22, 0.17)
            for sgn in (-1, 1):
                d = smin(d, cap(p, r * 0.08 * sgn + V(0, 0.04, 0), 0.2, 0.06), 0.04)
                d = smin(d, cap(p, r * 0.21 * sgn + V(0, 0.3, 0), 0.16, 0.055), 0.03)
            return d
        sc.add(b, 1)
    if head:
        sc.add(lambda p: sph(p, V(0, 0.8, 0), 0.2), 1)
        for sgn in (-1, 1):
            sc.add(lambda p, sgn=sgn: sph(p, V(0, 0.86, 0) + f * 0.168 + r * 0.062 * sgn, 0.027), 5)
HR, HY = 0.255, 0.80
FW = nrm(V(1.8, 0, 0.35))            # regard vers la droite de l'image, comme les sprites de marche
RW = nrm(V(FW[2], 0, -FW[0]))
def wbody(p):
    r = RW; d = cap(p, V(0, 0.24, 0), 0.24, 0.135)
    for sgn in (-1, 1):
        d = smin(d, cap(p, r * 0.07 * sgn + V(0, 0.04, 0), 0.17, 0.058), 0.04)
        d = smin(d, cap(p, r * 0.15 * sgn + V(0, 0.25, 0), 0.15, 0.048), 0.05)
    return d
def full_wonq(sc, body=True, head=True):
    if body and head: sc.add(lambda p: smin(wbody(p), sph(p, V(0, HY, 0), HR), 0.04), 1)
    elif body: sc.add(wbody, 1)
    elif head: sc.add(lambda p: sph(p, V(0, HY, 0), HR), 1)
    if head:
        for sgn in (-1, 1):
            sc.add(lambda p, sgn=sgn: sph(p, V(0, HY + 0.04, 0) + FW * (HR - 0.03) + RW * 0.085 * sgn, 0.032), 5)
if which == 'wonq':
    sc = Scene(); full_wonq(sc); go(sc, 600, 900, 'out/wonq.png', ppu=660, oy=0.45, ss=ss)
    sc = Scene(); full_wonq(sc, head=False); go(sc, 600, 900, 'out/wonq-bodyonly.png', ppu=660, oy=0.45, ss=ss)
    sc = Scene(); full_wonq(sc, body=False); go(sc, 600, 900, 'out/wonq-headonly.png', ppu=660, oy=0.45, ss=ss)
if which == 'sheet':   # feuille de script en argile : plaque claire, trois sillons
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, 0, 0), V(0.42, 0.03, 0.56), 0.03), 1)
    for z in (-0.25, 0.0, 0.25):
        sc.add(lambda p, z=z: rbox(p, V(-0.04, 0.035, z), V(0.3, 0.012, 0.035), 0.01), 5)
    go(sc, 400, 400, 'out/sheet.png', ppu=230, ss=ss)
if which == 'reel':    # bobine de film en argile pour le monteur
    def reel(p):
        d = cyl(p[:, [0, 2, 1]] * V(1, 1, 1), V(0, 0, 0), 0.5, 0.07, 0.04)
        for a in range(5):
            ang = a * 2 * np.pi / 5
            d = np.maximum(d, -cyl(p[:, [0, 2, 1]], V(0.28 * np.cos(ang), 0, 0.28 * np.sin(ang)), 0.1, 0.2))
        return np.maximum(d, -cyl(p[:, [0, 2, 1]], V(0, 0, 0), 0.06, 0.2))
    sc = Scene(); sc.add(reel, 1); go(sc, 400, 400, 'out/reel.png', ppu=320, ss=ss)
for name, fn in {'studio': house_studio, 'atelier': house_atelier, 'kiosk': house_kiosk, 'dome': house_dome, 'tower': house_tower}.items():
    if which == name:
        sc = Scene(); fn(sc); go(sc, 900, 1080, 'out/%s.png' % name, ppu=180, ss=ss)
if which == 'chantier':
    sc = Scene(); chantier(sc, 0, 0); go(sc, 900, 1080, 'out/chantier.png', ppu=180, ss=ss)

if which == 'sheetblank':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, 0, 0), V(0.42, 0.03, 0.56), 0.03), 1)
    go(sc, 400, 400, 'out/sheet-blank.png', ppu=230, ss=ss)
if which == 'tile':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, -0.35, 0), V(1.25, 0.35, 1.25), 0.1), 0)
    go(sc, 720, 570, 'out/tile.png', ppu=180, ss=ss)
