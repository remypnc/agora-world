"""Captures de la vitrine et du panneau, même cadrage avant/après, à 1440, 390 et 320 px.

Lancer :  python3 tests/ville/captures.py <dossier>    (ex. avant, apres)
Sortie :  docs/recette/ville-privee/<dossier>/*.webp
Environnement de test, comptes fictifs, hors ligne. Les états intermédiaires d'animation sont figés
avec l'API Web Animations (temps exact), pas avec des délais au hasard.
"""
import os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new  # noqa
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'recette', 'ville-privee', sys.argv[1] if len(sys.argv) > 1 else 'capture')
SIZES = [('1440', 1440, 900, False), ('390', 390, 844, True), ('320', 320, 640, True)]

def freeze(page, ms):
    page.evaluate('ms => document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms; })', ms)

def shoot(page, name, full=False):
    # WebP (Pillow) pour garder le dépôt léger ; PNG si Pillow est absent
    data = page.screenshot(full_page=full)
    try:
        from PIL import Image; import io
        Image.open(io.BytesIO(data)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=78)
    except ImportError:
        open(os.path.join(OUT, name + '.png'), 'wb').write(data)

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        for tag, w, h, mobile in SIZES:
            ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1 if w > 800 else 2, is_mobile=mobile, has_touch=mobile)
            ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com|rbxcdn\.com'), lambda r: r.abort())
            page = ctx.new_page(); page.on('dialog', lambda d: d.accept())
            page.goto(BASE + 'app.html?env=test')
            login(page, 'proprietaire@agora.test')
            page.wait_for_function('document.getElementById("cityTitle").textContent === "AGORA"')
            if page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(400)
            page.locator('#rows .row-btn:has-text("Studio Roblox")').scroll_into_view_if_needed()
            page.click('#rows .row-btn:has-text("Studio Roblox")')
            if page.locator('[data-act="specTpl"]').count(): page.click('[data-act="specTpl"]')
            page.wait_for_selector('.checks li:has-text("9 sur 9")')
            page.wait_for_timeout(300)
            page.locator('.projet').scroll_into_view_if_needed()
            shoot(page, f'{tag}-ville-panneau')
            # vitrine : entrée figée à 0, 220 ms et fin
            page.goto(BASE + 'vitrine.html?parcel=' + str(page.evaluate('JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /agora-city:/.test(k)))).parcels.find(p => /Roblox/.test(p.name)).id')))
            page.wait_for_selector('.card')
            page.evaluate('document.fonts.ready')
            page.evaluate('window.scrollTo(0, document.getElementById("jeux").offsetTop - 60)')
            freeze(page, 220); shoot(page, f'{tag}-vitrine-entree-220ms')
            freeze(page, 5000); page.evaluate('window.scrollTo(0,0)'); shoot(page, f'{tag}-vitrine-haut')
            page.evaluate('window.scrollTo(0, document.getElementById("jeux").offsetTop - 60)'); shoot(page, f'{tag}-vitrine-jeux')
            page.click('[data-filter="Évolution"]'); freeze(page, 120); shoot(page, f'{tag}-vitrine-filtre-120ms')
            freeze(page, 5000)
            page.click('.card-open >> nth=0'); page.wait_for_selector('#sheet[open]')
            freeze(page, 110); shoot(page, f'{tag}-fiche-110ms')
            freeze(page, 5000); shoot(page, f'{tag}-fiche')
            page.keyboard.press('Escape'); page.wait_for_timeout(300)
            shoot(page, f'{tag}-vitrine-page', full=True)
            ctx.close()
        b.close()
    srv.shutdown()
    print('captures :', os.path.abspath(OUT))

if __name__ == '__main__':
    main()
