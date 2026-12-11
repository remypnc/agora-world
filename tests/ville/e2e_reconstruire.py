"""Fiche boutique : « Construire le site » avant la première vitrine, « Reconstruire le site » ensuite (même après
rechargement). Annuler n'écrit rien, le lien de la vitrine ne change pas. Chrome local, 390 px, puis 320 px.

Lancer : python3 tests/ville/e2e_reconstruire.py   (mode local de test, modèle sans IA ; aucun service, aucune IA)
"""
import io, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'reconstruire')
NAME = 'Atelier Minute'

def webp(page, name):
    from PIL import Image
    shot = page.screenshot(mask=[page.locator('#accountBtn')], mask_color='#111')  # aucun identifiant sur les captures
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def store(page): return page.evaluate("() => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]))")
def label(page): return page.inner_text('[data-act="buildSite"]').strip()
def link(page): return page.get_attribute('[data-vitrine-link]', 'href') if page.locator('[data-vitrine-link]').count() else None

def open_shop(page):
    if page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(250)
    page.click(f'#rows .row-btn:has-text("{NAME}")'); page.wait_for_selector('[data-act="buildSite"]')

def focus_build(page):
    page.evaluate("() => document.querySelector('[data-act=\"buildSite\"]').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(200)

def settled(page):
    # la parcelle sort du chantier (minuterie existante) et la ville est sauvegardée : on compare ensuite un état stable
    page.wait_for_function("() => { try { const d = JSON.parse(localStorage.getItem('agora-test:db')); return d.cities && d.cities[d.session] && d.cities[d.session].data.parcels.every(p => p.status !== 'chantier'); } catch (e) { return false; } }", timeout=10000)
    page.wait_for_timeout(300)

def fits(page):
    return page.evaluate("""() => { const b = document.querySelector('[data-act="buildSite"]'), t = b.querySelector('span:last-child');
      const r = b.getBoundingClientRect(), lines = Math.round(t.getBoundingClientRect().height / parseFloat(getComputedStyle(t).lineHeight || 20));
      return { inside: r.left >= 0 && r.right <= innerWidth, noClip: b.scrollWidth <= b.clientWidth + 1, oneLine: t.getClientRects().length === 1,
               page: document.documentElement.scrollWidth <= innerWidth + 1, panel: document.getElementById('app').scrollWidth <= innerWidth + 1 }; }""")

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME)
            ctx, page = new_page(b, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
            page.goto(BASE + 'app.html?env=test'); login(page, 'reconstruire@agora.test'); page.wait_for_timeout(300)
            build_txt = None
            dock_new(page); build_txt = page.inner_text('[data-act="build"]').strip()
            page.fill('#fName', NAME); page.fill('#fBrief', 'Projet inventé pour la recette : location d’outils entre voisins.'); page.click('[data-act="build"]')
            settled(page); open_shop(page)

            # 1. Aucune vitrine : « Construire le site »
            check('[390] avant la première vitrine : « Construire le site »', label(page) == 'Construire le site' and link(page) is None, label(page))
            focus_build(page); webp(page, '390-1-construire')
            before = store(page)
            page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
            check('[390] confirmation : « Construire le site de … »', f'Construire le site de « {NAME} »' in page.inner_text('#bOut'))
            page.click('[data-act="buildSiteCancel"]'); page.wait_for_timeout(250)
            check('[390] Annuler (sans vitrine) : rien d’écrit, libellé inchangé', store(page) == before and label(page) == 'Construire le site')

            # 2. Première vitrine (modèle sans IA, mécanisme inchangé) → « Reconstruire le site »
            page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-new]')
            page.wait_for_timeout(300); l1 = link(page)
            check('[390] après la première vitrine : « Reconstruire le site »', label(page) == 'Reconstruire le site' and l1 and 'local=loc-' in l1, label(page))

            # 3. Après rechargement : toujours « Reconstruire le site », même lien
            page.reload(); page.wait_for_timeout(700); open_shop(page)
            check('[390] après rechargement : « Reconstruire le site », même lien', label(page) == 'Reconstruire le site' and link(page) == l1)
            focus_build(page); webp(page, '390-2-reconstruire')

            # 4. Annuler une reconstruction : rien d’écrit, lien et libellé conservés
            settled(page); before = store(page)
            page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
            check('[390] confirmation : « Reconstruire le site de … »', f'Reconstruire le site de « {NAME} »' in page.inner_text('#bOut'))
            page.click('[data-act="buildSiteCancel"]'); page.wait_for_timeout(250)
            check('[390] Annuler (vitrine existante) : rien d’écrit, même lien, même libellé', store(page) == before and link(page) == l1 and label(page) == 'Reconstruire le site')

            # 5. Reconstruire : même action, même lien
            page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-new]'); page.wait_for_timeout(300)
            check('[390] reconstruction : même lien de vitrine', link(page) == l1 and label(page) == 'Reconstruire le site')
            check('[390] mise en page à 390 px', all(fits(page).values()), str(fits(page)))

            # 6. 320 px : texte clair, sur une ligne, sans élargir la fiche
            page.set_viewport_size({'width': 320, 'height': 700}); page.wait_for_timeout(300); focus_build(page)
            f = fits(page)
            check('[320] « Reconstruire le site » sur une ligne, sans débordement de la fiche ni de la page', all(f.values()), str(f))

            # 7. Bouton de création de parcelle inchangé
            page.set_viewport_size({'width': 390, 'height': 844}); page.wait_for_timeout(200)
            if page.is_visible('#panelClose'): page.click('#panelClose'); page.wait_for_timeout(200)
            page.click('#dockNew'); page.wait_for_selector('[data-act="build"]')
            check('bouton de création de parcelle inchangé', page.inner_text('[data-act="build"]').strip() == build_txt, build_txt)
            check('aucune IA ni service externe', not page.forbidden and page.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(page.forbidden))
            b.close()
    finally:
        srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
