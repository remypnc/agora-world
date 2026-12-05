# Rend la composition image par image (timeline GSAP positionnée à chaque image) puis encode en MP4.
# Usage : python3 render.py [sortie.mp4] [fps]      STILLS=0.5,3,10 python3 render.py  → images fixes dans out/stills/
# Aucune dépendance réseau, aucun service payant.
import base64, functools, http.server, os, pathlib, subprocess, sys, threading, time
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent
OUT = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / 'out' / 'agora-imagine-essai.mp4')
FPS = int(sys.argv[2]) if len(sys.argv) > 2 else 24
DUR = 19.0

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
H = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))  # les masques CSS ne se chargent pas en file://
threading.Thread(target=H.serve_forever, daemon=True).start()
URL = 'http://127.0.0.1:%d/index.html?render' % H.server_address[1]

def log(*a): print(*a, file=sys.stderr, flush=True)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--disable-gpu'])
    log('navigateur lancé')
    pg = b.new_page(viewport={'width': 1080, 'height': 1920}, device_scale_factor=1)
    pg.goto(URL, wait_until='domcontentloaded')
    log('page chargée')
    for _ in range(100):
        if pg.evaluate("!!(window.__timelines && window.__timelines.imagine) && [...document.images].every(i => i.complete && i.naturalWidth > 0)"): break
        time.sleep(0.1)
    time.sleep(1.5)
    log('images prêtes')
    cdp = pg.context.new_cdp_session(pg)
    def shot(t):
        pg.evaluate("t => { window.__timelines.imagine.seek(t, false); return 1 }", t)
        return base64.b64decode(cdp.send('Page.captureScreenshot', {'format': 'png'})['data'])

    if os.environ.get('STILLS'):
        d = ROOT / 'out' / 'stills'; d.mkdir(parents=True, exist_ok=True)
        for t in [float(x) for x in os.environ['STILLS'].split(',')]:
            (d / ('t%05.2f.png' % t)).write_bytes(shot(t)); log('image', t)
    else:
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'png', '-i', '-',
                               '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT],
                              stdin=subprocess.PIPE, close_fds=True)
        n = int(round(DUR * FPS))
        for f in range(n):
            ff.stdin.write(shot(f / FPS))
            if f % 48 == 0: log('image', f, '/', n)
        ff.stdin.close(); ff.wait()
        log(OUT)
    b.close()
