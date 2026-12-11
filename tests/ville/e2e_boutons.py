"""Boutons « Confirmer et construire » / « Annuler » : même largeur et même hauteur, côte à côte ou empilés
pleine largeur, à 320, 390 et 1440 px. Captures dans docs/recette/boutons-confirmation/.
Lancer : python3 tests/ville/e2e_boutons.py
"""
import io, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'recette', 'boutons-confirmation')

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        for w, h, mob in ((320, 640, True), (390, 844, True), (1440, 900, False)):
            ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
            ctx.add_init_script("window.AgoraTestProviders = [{ provider: 'anthropic' }];")
            page.goto(BASE + 'app.html?env=test'); login(page, f'boutons-{w}@agora.test'); page.wait_for_timeout(300)
            dock_new(page); page.fill('#fName', 'Boutique test'); page.click('[data-act="build"]'); page.wait_for_timeout(300)
            if mob and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)
            page.click('#rows .row-btn:has-text("Boutique test")'); page.click('[data-act="buildSite"]')
            page.wait_for_selector('[data-act="buildSiteGo"]')
            page.evaluate("() => document.querySelector('.confirm-ai').scrollIntoView({ block: 'end' })"); page.wait_for_timeout(200)
            go, no = page.locator('[data-act="buildSiteGo"]').bounding_box(), page.locator('[data-act="buildSiteCancel"]').bounding_box()
            box = page.locator('.confirm-actions').bounding_box()
            same = abs(go['width'] - no['width']) < 0.5 and abs(go['height'] - no['height']) < 0.5
            side = abs(go['y'] - no['y']) < 0.5
            stacked = abs(go['x'] - no['x']) < 0.5 and abs(go['width'] - box['width']) < 0.5
            check(f'[{w}] même largeur et même hauteur ({go["width"]:.0f}×{go["height"]:.0f} / {no["width"]:.0f}×{no["height"]:.0f})', same)
            check(f'[{w}] ' + ('côte à côte' if side else 'empilés pleine largeur'), side or stacked)
            fits = page.evaluate("() => [...document.querySelectorAll('.confirm-actions > button')].every(b => b.scrollWidth <= b.clientWidth)")
            check(f'[{w}] libellés entiers, rien de coupé', fits)
            from PIL import Image
            Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, f'{w}.webp'), 'WEBP', quality=82)
            ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
