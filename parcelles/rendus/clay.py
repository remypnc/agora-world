import numpy as np, sys
from PIL import Image
f32 = np.float32

def V(*a): return np.array(a, dtype=f32)
def nrm(v): return v / np.linalg.norm(v)
def length(p): return np.sqrt((p * p).sum(-1))

def rbox(p, c, b, r):
    q = np.abs(p - c) - (np.asarray(b, f32) - r)
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r

def sph(p, c, r): return length(p - c) - r

def cap(p, c, h, r):  # vertical capsule from c.y to c.y+h
    q = p - c
    y = np.clip(q[:, 1], 0, h)
    q = q - np.stack([np.zeros_like(y), y, np.zeros_like(y)], -1)
    return length(q) - r

def cyl(p, c, r, h, rr=0.0):  # rounded vertical cylinder, half height h
    q = p - c
    d0 = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - (r - rr)
    d1 = np.abs(q[:, 1]) - (h - rr)
    d = np.stack([d0, d1], -1)
    return np.minimum(d.max(-1), 0) + length(np.maximum(d, 0)) - rr

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)

# material table: albedo, emissive
MAT = {0: (0.045, 0), 1: (0.92, 0), 2: (0.42, 0), 3: (1.0, 1), 4: (0.30, 0), 5: (0.08, 0)}

class Scene:
    def __init__(s): s.items = []
    def add(s, fn, mat): s.items.append((fn, mat)); return s
    def __call__(s, p, want_mat=False):
        d = None; m = None
        for fn, mat in s.items:
            di = fn(p)
            if d is None:
                d = di; m = np.full(len(p), mat, np.int8)
            else:
                if want_mat: m = np.where(di < d, mat, m)
                d = np.minimum(d, di)
        return (d, m) if want_mat else d

# ---------- building blocks ----------
def figure(sc, x, z, mat=1, dot=True, s=1.0):
    c = V(x, 0, z)
    def body(p, c=c):
        b = cap(p, c + V(0, 0.2 * s, 0), 0.26 * s, 0.17 * s)
        h = sph(p, c + V(0, 0.80 * s, 0), 0.15 * s)
        return smin(b, h, 0.06 * s)
    sc.add(body, mat)
    if dot:
        sc.add(lambda p, c=c: sph(p, c + V(0, 1.12 * s, 0), 0.055 * s), 3)

def shop(sc, x=0, z=0, k=1.0):
    o = V(x, 0, z)
    def bodyf(p):
        d = rbox(p, o + V(0, 0.75, 0) * k, V(1.1, 0.75, 0.9) * k, 0.12 * k)
        door = rbox(p, o + V(-0.42, 0.5, 0.9) * k, V(0.27, 0.52, 0.22) * k, 0.06 * k)
        win = rbox(p, o + V(0.42, 0.82, 0.9) * k, V(0.36, 0.3, 0.16) * k, 0.06 * k)
        return np.maximum(d, -np.minimum(door, win))
    sc.add(bodyf, 1)
    sc.add(lambda p: rbox(p, o + V(0, 1.6, 0) * k, V(1.24, 0.09, 1.04) * k, 0.07 * k), 1)
    sc.add(lambda p: rbox(p, o + V(0.0, 1.36, 1.12) * k, V(1.18, 0.05, 0.26) * k, 0.045 * k), 4)
    sc.add(lambda p: rbox(p, o + V(0, 1.98, 0.25) * k, V(0.6, 0.24, 0.06) * k, 0.06 * k), 1)
    sc.add(lambda p: rbox(p, o + V(0.42, 0.68, 0.84) * k, V(0.3, 0.16, 0.04) * k, 0.03 * k), 5)  # dark glass
    sc.add(lambda p: sph(p, o + V(0.62, 1.98, 0.33) * k, 0.07 * k), 3)  # status dot on sign

def tree(sc, x, z, h=0.9):
    sc.add(lambda p: cyl(p, V(x, h * 0.35, z), 0.07, h * 0.35, 0.03), 2)
    sc.add(lambda p: sph(p, V(x, h + 0.2, z), 0.42), 1)

def plot(sc, x, z, half=1.25, mat=4, stakes=True):
    sc.add(lambda p: rbox(p, V(x, 0.02, z), V(half, 0.06, half), 0.05), mat)
    if stakes:
        for sx in (-1, 1):
            for sz in (-1, 1):
                sc.add(lambda p, a=x + sx * (half - 0.12), b=z + sz * (half - 0.12): cap(p, V(a, 0.0, b), 0.28, 0.045), 1)

def chantier(sc, x, z):
    plot(sc, x, z, stakes=False)
    sc.add(lambda p: rbox(p, V(x - 0.15, 0.36, z + 0.05), V(0.8, 0.36, 0.7), 0.1), 1)        # ground floor built
    sc.add(lambda p: rbox(p, V(x - 0.4, 0.86, z - 0.15), V(0.45, 0.16, 0.42), 0.08), 2)      # next block, raw clay
    for (a, b) in [(-1.05, -0.95), (-1.05, 0.85)]:
        sc.add(lambda p, a=a, b=b: cap(p, V(x + a, 0.0, z + b), 1.15, 0.04), 1)
    sc.add(lambda p: rbox(p, V(x - 0.1, 1.2, z - 0.95), V(0.98, 0.035, 0.05), 0.03), 1)
    sc.add(lambda p: rbox(p, V(x - 1.05, 1.2, z - 0.05), V(0.05, 0.035, 0.92), 0.03), 1)
    sc.add(lambda p: cap(p, V(x + 0.85, 0.0, z - 0.95), 2.4, 0.075), 1)               # crane mast
    sc.add(lambda p: rbox(p, V(x + 0.3, 2.45, z - 0.95), V(0.9, 0.06, 0.07), 0.05), 1)
    sc.add(lambda p: cap(p, V(x - 0.3, 1.75, z - 0.95), 0.68, 0.015), 2)                # cable
    sc.add(lambda p: rbox(p, V(x - 0.3, 1.68, z - 0.95), V(0.16, 0.08, 0.16), 0.05), 2)  # hanging block
    for (a, b) in [(0.5, 0.95), (0.95, 0.2)]:
        sc.add(lambda p, a=a, b=b: rbox(p, V(x + a, 0.13, z + b), V(0.14, 0.07, 0.14), 0.05), 2)  # clay bricks

# ---------- renderer ----------
def render(scene, W, H, cam, light=nrm(V(-0.62, 1.0, 0.42)), alpha=False, bg=0.0, fogd=None, steps=150):
    ys, xs = np.mgrid[0:H, 0:W].astype(f32)
    u = (xs + 0.5 - W / 2) / H * 2; v = -(ys + 0.5 - H / 2) / H * 2
    u = u.ravel(); v = v.ravel()
    if cam['type'] == 'persp':
        eye, tgt = cam['eye'], cam['tgt']
        fwd = nrm(tgt - eye); R = nrm(np.cross(fwd, V(0, 1, 0))); U = np.cross(R, fwd)
        f = 1 / np.tan(np.radians(cam['fov']) / 2)
        rd = u[:, None] * R + v[:, None] * U + f * fwd
        rd = rd / length(rd)[:, None]
        ro = np.broadcast_to(eye, rd.shape).copy()
    else:
        D = nrm(cam['dir']); R = nrm(np.cross(D, V(0, 1, 0))); U = np.cross(R, D)
        sc = cam['scale']  # world units per half-height
        ox, oy = cam.get('off', (0, 0))
        ro = (cam['tgt'] + (u[:, None] * sc + ox) * R + (v[:, None] * sc + oy) * U - D * 40).astype(f32)
        rd = np.broadcast_to(D, ro.shape).copy()
    N = len(u)
    t = np.zeros(N, f32); hit = np.zeros(N, bool); alive = np.ones(N, bool)
    tmax = 80.0
    idx = np.arange(N)
    for i in range(steps):
        a = idx[alive]
        if len(a) == 0: break
        p = ro[a] + rd[a] * t[a, None]
        d = scene(p)
        h = d < 1e-3 * (1 + t[a])
        hit[a[h]] = True
        t[a] += d * 0.9
        dead = h | (t[a] > tmax)
        alive[a[dead]] = False
    col = np.full(N, bg, f32); A = np.zeros(N, f32)
    hi = idx[hit]
    p = ro[hi] + rd[hi] * t[hi, None]
    _, mat = scene(p, True)
    e = 1e-3
    k1, k2, k3, k4 = V(1, -1, -1), V(-1, -1, 1), V(-1, 1, -1), V(1, 1, 1)
    n = (k1 * scene(p + k1 * e)[:, None] + k2 * scene(p + k2 * e)[:, None] +
         k3 * scene(p + k3 * e)[:, None] + k4 * scene(p + k4 * e)[:, None])
    n = n / length(n)[:, None]
    q = p * 16.0
    bump = np.stack([np.sin(q[:,1]*1.3+np.sin(q[:,2]*0.7)), np.sin(q[:,2]*1.1+np.sin(q[:,0]*0.9)), np.sin(q[:,0]*1.2+np.sin(q[:,1]*0.8))], -1)
    n = n + 0.035 * bump
    n = n / length(n)[:, None]
    # soft shadow
    sh = np.ones(len(p), f32); st = np.full(len(p), 0.03, f32)
    po = p + n * 0.004
    for i in range(56):
        dd = scene(po + light * st[:, None])
        sh = np.minimum(sh, np.clip(11 * dd / st, 0, 1))
        st += np.clip(dd, 0.02, 0.35)
    sh = sh * sh * (3 - 2 * sh)
    # ao
    ao = np.zeros(len(p), f32)
    for i in range(1, 6):
        hh = 0.06 * i
        ao += (hh - scene(p + n * hh)) / (2 ** i)
    ao = np.clip(1 - 3.2 * ao, 0, 1)
    alb = np.array([MAT[m][0] for m in range(6)], f32)[mat]
    emi = np.array([MAT[m][1] for m in range(6)], f32)[mat]
    ndl = (n @ light)
    wrap = np.clip((ndl + 0.25) / 1.25, 0, 1)
    sky = 0.5 + 0.5 * n[:, 1]
    vdir = -rd[hi]
    hv = (light + vdir); hv = hv / length(hv)[:, None]
    spec = np.clip((n * hv).sum(-1), 0, 1) ** 24 * 0.09 * sh
    rim = np.clip(1 - (n * vdir).sum(-1), 0, 1) ** 3 * 0.22 * (0.4 + 0.6 * sky)
    pool = np.exp(-((p[:,0]+0.3)**2 + (p[:,2]-0.3)**2) / (cam.get('pool', 30.0)))
    lin = alb * (2.6 * wrap * sh * pool + 0.12 * sky * ao + 0.03 * ao) + spec + rim * alb
    lin = lin * (0.55 + 0.45 * ao)
    lin = np.where(emi > 0, 1.6, lin)
    if fogd is not None:
        dist = length(p - (cam['tgt'] * V(1, 0, 1)))
        fg = np.clip((dist - fogd[0]) / (fogd[1] - fogd[0]), 0, 1)
        lin = lin * (1 - fg) + bg * fg
    col[hi] = lin; A[hi] = 1
    col = col.reshape(H, W); A = A.reshape(H, W)
    return col, A

def tonemap(c):
    c = c / (1 + 0.35 * c)
    return np.clip(c, 0, 1) ** (1 / 2.2)

def finish_poster(col, W, H, seed=1, grain=0.03):
    ys, xs = np.mgrid[0:H, 0:W].astype(f32)
    r = np.sqrt(((xs - W / 2) / W) ** 2 + ((ys - H / 2) / H) ** 2)
    vig = np.clip(1.15 - 1.1 * r ** 2, 0.25, 1)
    img = tonemap(col) * vig
    rng = np.random.default_rng(seed)
    img = img + rng.normal(0, grain, img.shape).astype(f32)
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), 'L')

def save_sprite(col, A, path, ss=1):
    g = tonemap(col)
    rgba = np.dstack([g, g, g, A])
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA')
    if ss > 1:
        im = im.resize((im.width // ss, im.height // ss), Image.LANCZOS)
    bb = im.getbbox()
    im.save(path)
    return bb

def house_dome(sc, x=0, z=0):
    plot(sc, x, z, stakes=False)
    sc.add(lambda p: rbox(p, V(x, 0.5, z), V(0.75, 0.5, 0.7), 0.1), 1)
    sc.add(lambda p: np.maximum(sph(p, V(x, 1.0, z), 0.62), -(p[:, 1] - 1.0)), 1)
    sc.add(lambda p: cyl(p, V(x, 1.7, z), 0.09, 0.1, 0.04), 1)
    sc.add(lambda p: rbox(p, V(x + 0.3, 0.32, z + 0.7), V(0.18, 0.3, 0.05), 0.04), 5)

def house_tower(sc, x=0, z=0):
    plot(sc, x, z, stakes=False)
    sc.add(lambda p: cyl(p, V(x - 0.1, 1.05, z - 0.1), 0.55, 1.05, 0.12), 1)
    for y in (0.7, 1.4):
        sc.add(lambda p, y=y: cyl(p, V(x - 0.1, y, z - 0.1), 0.62, 0.05, 0.04), 2)
    sc.add(lambda p: sph(p, V(x - 0.1, 2.25, z - 0.1), 0.22), 1)
    sc.add(lambda p: rbox(p, V(x + 0.75, 0.25, z + 0.6), V(0.3, 0.25, 0.3), 0.08), 1)

def house_atelier(sc, x=0, z=0):
    plot(sc, x, z, stakes=False)
    sc.add(lambda p: rbox(p, V(x, 0.42, z), V(1.0, 0.42, 0.8), 0.1), 1)
    sc.add(lambda p: rbox(p, V(x, 0.9, z), V(1.08, 0.07, 0.88), 0.05), 4)
    sc.add(lambda p: cyl(p, V(x - 0.55, 1.25, z - 0.4), 0.14, 0.35, 0.05), 1)
    for k in (-0.5, 0.0, 0.5):
        sc.add(lambda p, k=k: rbox(p, V(x + k, 0.45, z + 0.8), V(0.17, 0.22, 0.04), 0.03), 5)

def house_studio(sc, x=0, z=0):
    plot(sc, x, z, stakes=False)
    def body(p):
        d = rbox(p, V(x, 0.8, z), V(0.75, 0.8, 0.7), 0.14)
        return np.maximum(d, -sph(p, V(x + 0.05, 0.95, z + 0.95), 0.45))
    sc.add(body, 1)
    sc.add(lambda p: sph(p, V(x + 0.05, 0.95, z + 0.55), 0.12), 3)
    sc.add(lambda p: rbox(p, V(x + 0.8, 0.2, z - 0.3), V(0.25, 0.2, 0.25), 0.07), 2)

def house_kiosk(sc, x=0, z=0):
    plot(sc, x, z, stakes=False)
    sc.add(lambda p: rbox(p, V(x - 0.35, 0.4, z - 0.3), V(0.55, 0.4, 0.5), 0.1), 1)
    sc.add(lambda p: cap(p, V(x + 0.55, 0.0, z + 0.45), 1.25, 0.05), 1)
    sc.add(lambda p: cyl(p, V(x + 0.55, 1.3, z + 0.45), 0.75, 0.06, 0.05), 1)
    sc.add(lambda p: rbox(p, V(x - 0.35, 0.86, z - 0.3), V(0.6, 0.06, 0.55), 0.05), 4)
    sc.add(lambda p: sph(p, V(x + 0.2, 0.18, z + 0.7), 0.16), 2)

def buddy(sc, variant=0):
    f = nrm(V(1, 0, 1)); r = nrm(V(1, 0, -1))
    def body(p):
        d = cap(p, V(0, 0.27, 0), 0.22, 0.17)
        for sgn in (-1, 1):
            d = smin(d, cap(p, r * 0.08 * sgn + V(0, 0.04, 0), 0.2, 0.06), 0.04)
            d = smin(d, cap(p, r * 0.21 * sgn + V(0, 0.3, 0), 0.16, 0.055), 0.03)
        d = smin(d, sph(p, V(0, 0.8, 0), 0.2), 0.05)
        return d
    sc.add(body, 1)
    for sgn in (-1, 1):
        sc.add(lambda p, sgn=sgn: sph(p, V(0, 0.86, 0) + f * 0.168 + r * 0.062 * sgn, 0.027), 5)
    if variant == 1:  # dark cap
        sc.add(lambda p: np.maximum(sph(p, V(0, 0.84, 0), 0.215), -(p[:, 1] - 0.97)), 5)
        sc.add(lambda p: rbox(p, V(0, 0.965, 0) + f * 0.14, V(0.11, 0.014, 0.11), 0.01), 5)
    if variant == 2:  # backpack
        sc.add(lambda p: rbox(p, V(0, 0.42, 0) - f * 0.2, V(0.12, 0.12, 0.07), 0.05), 2)
    if variant == 3:  # scarf
        sc.add(lambda p: cyl(p, V(0, 0.6, 0), 0.17, 0.04, 0.035), 5)
