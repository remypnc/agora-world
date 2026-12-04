import sys, time
sys.path.insert(0, '/home/claude/render')
from clay import *

def hero_scene():
    sc = Scene()
    sc.add(lambda p: cyl(p, V(0, -0.3, 0), 7.5, 0.3, 0.14), 0)   # graphite slab, top y=0
    shop(sc, 0, 0)
    for (x, z) in [(-3.4, -1.6), (3.5, -1.0), (0.4, -3.6)]:
        plot(sc, x, z)                                          # 3 future chantiers
    figure(sc, 1.75, 1.75, 1)
    figure(sc, -1.55, 2.05, 2)
    figure(sc, 0.45, 2.75, 1, s=0.95)
    figure(sc, 2.9, -0.2, 1, dot=False, s=0.9)                 # walking toward a plot
    tree(sc, -2.6, 0.6, 0.8); tree(sc, 2.7, 1.5, 0.6)
    return sc

if __name__ == '__main__':
    which, W, H = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
    sc = hero_scene()
    t0 = time.time()
    if which == 'land':
        cam = dict(type='persp', eye=V(8.6, 5.0, 10.4), tgt=V(0.35, 0.55, 0), fov=31)
    else:
        cam = dict(type='persp', eye=V(6.4, 9.5, 11.5), tgt=V(0.2, -1.6, 1.25), fov=42)
    col, A = render(sc, W, H, cam, bg=0.0, fogd=(5.5, 9.5))
    finish_poster(col, W, H).save(sys.argv[4], quality=90)
    print('done', time.time() - t0)
