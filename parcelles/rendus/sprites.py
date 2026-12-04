import sys
sys.path.insert(0, '/home/claude/render')
from clay import *

SS = 2; PPU = 60
D = nrm(V(-1, -0.9, -1))
R = nrm(np.cross(D, V(0, 1, 0))); U = np.cross(R, D)
print('R', R.tolist(), 'U', U.tolist())

def go(sc, W, H, path, oy=0.0, ppu=None):
    ppu = ppu or PPU
    w, h = W * SS, H * SS
    cam = dict(type='ortho', dir=D, tgt=V(0, 0, 0), scale=h / (2 * ppu * SS), off=(0, oy), pool=1e6)
    col, A = render(sc, w, h, cam, steps=170)
    print(path, save_sprite(col, A, path, SS))

which = sys.argv[1]
if which == 'ground':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, -0.3, 0), V(3.4, 0.3, 3.4), 0.18), 0)
    go(sc, 640, 440, 'out/city-ground.png')
if which == 'shop':
    sc = Scene(); plot(sc, 0, 0, stakes=False); shop(sc, 0, 0, 0.82)
    go(sc, 300, 360, 'out/city-shop.png')
if which == 'chantier':
    sc = Scene(); chantier(sc, 0, 0)
    go(sc, 300, 360, 'out/city-chantier.png')
if which == 'figure':
    sc = Scene(); figure(sc, 0, 0, 1, dot=False, s=1.3)
    go(sc, 70, 110, 'out/city-figure.png', oy=0.45)
variants = {'dome': house_dome, 'tower': house_tower, 'atelier': house_atelier, 'studio': house_studio, 'kiosk': house_kiosk}
if which in variants:
    sc = Scene(); variants[which](sc)
    go(sc, 300, 360, 'out/city-%s.png' % which)
if which == 'tile':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, -0.35, 0), V(1.25, 0.35, 1.25), 0.1), 0)
    go(sc, 240, 190, 'out/tile-ground.png')
if which == 'road':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, -0.35, 0), V(1.25, 0.35, 1.25), 0.1), 0)
    sc.add(lambda p: rbox(p, V(0, 0.0, 0), V(0.92, 0.025, 0.92), 0.025), 1)
    go(sc, 240, 190, 'out/tile-road.png')

if which.startswith('buddy'):
    v = int(which[-1]); sc = Scene(); buddy(sc, v)
    go(sc, 100, 150, 'out/buddy-%d.png' % v, oy=0.42, ppu=120)
if which == 'ghost':
    sc = Scene(); sc.add(lambda p: rbox(p, V(0, 0.0, 0), V(1.2, 0.12, 1.2), 0.08), 1)
    go(sc, 240, 190, 'out/plot-ghost.png')
