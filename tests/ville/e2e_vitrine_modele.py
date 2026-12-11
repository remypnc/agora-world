"""Vitrine privée d'une parcelle par le modèle sans IA : Confirmer et construire → ouvrir → retrouver au rechargement.

Lancer : python3 tests/ville/e2e_vitrine_modele.py
Environnement de test, compte fictif, navigateur réel (Chrome via Playwright). Aucune requête vers Supabase, Stripe
ou une IA. Le stockage est celui du navigateur (localStorage, clé agora-test:agora-sites:<compte>) : la vitrine
ne vit que dans ce navigateur. Captures et liens relevés dans docs/recette/vitrine-modele/.
"""
import io, json, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'recette', 'vitrine-modele')
NAME = 'Atelier Minute'
BRIEF = ('Projet inventé pour la recette. Location d’outils de bricolage entre voisins, avec retrait près de chez soi. '
         'On emprunte l’outil, on l’utilise, on le rend.')

def webp(data, name):
    from PIL import Image
    Image.open(io.BytesIO(data)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def storage(page):
    return page.evaluate("() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }")

def open_panel(page):
    if page.viewport_size['width'] <= 820 and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)

def run(b, w, h, mob, links):
    tag = str(w)
    ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    ctx.add_init_script("window.AgoraTestProviders = [{ provider: 'anthropic' }];")  # pour vérifier que le mode IA reste à part
    page.goto(BASE + 'app.html?env=test'); login(page, f'vitrine-{tag}@agora.test'); page.wait_for_timeout(300)
    dock_new(page); page.fill('#fName', NAME); page.fill('#fBrief', BRIEF); page.click('[data-act="build"]'); page.wait_for_timeout(300)
    open_panel(page); page.click(f'#rows .row-btn:has-text("{NAME}")')

    # 1. Annuler n'écrit rien
    page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
    check(f'[{tag}] mode par défaut : modèle sans IA, annoncé comme tel', page.is_checked('input[name="siteMode"][value="modele"]') and 'sans IA' in page.inner_text('.site-modes'))
    check(f'[{tag}] mode IA présenté à part', page.locator('input[name="siteMode"][value="ia"]').count() == 1)
    # attendre que la sauvegarde différée de la ville (déclenchée par la création de la parcelle) soit faite
    page.wait_for_function("() => { try { const d = JSON.parse(localStorage.getItem('agora-test:db')); return !!(d.cities && d.cities[d.session]); } catch (e) { return false; } }", timeout=8000)
    page.wait_for_timeout(300)
    before = storage(page)
    page.click('[data-act="buildSiteCancel"]'); page.wait_for_timeout(250)
    check(f'[{tag}] Annuler : stockage identique, aucun appel', storage(page) == before and page.evaluate('(window.AgoraTestInvokes || []).length') == 0)

    # 2. Confirmer et construire (modèle) : vitrine écrite, lien affiché, aucun appel
    page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-new]')
    href = page.get_attribute('[data-vitrine-new]', 'href')
    sites = page.evaluate("() => { const db = JSON.parse(localStorage.getItem('agora-test:db')); return JSON.parse(localStorage.getItem('agora-test:agora-sites:' + db.session) || '{}'); }")
    check(f'[{tag}] vitrine écrite dans le stockage du compte (1 vitrine)', len(sites) == 1 and list(sites.values())[0]['mode'] == 'modele')
    check(f'[{tag}] aucun appel d’IA', page.evaluate('(window.AgoraTestInvokes || []).length') == 0)
    check(f'[{tag}] lien de vitrine privée', bool(re.search(r'/ville/site\.html\?env=test&local=loc-[0-9a-f]{8}&parcelle=[\w-]+$', href or '')), href)
    page.evaluate("() => document.getElementById('bOut').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150)
    webp(page.screenshot(), f'{tag}-1-construite')
    first_hash = list(sites.values())[0]['htmlHash']

    # 3. Ouvrir la vitrine (nouvel onglet)
    with page.expect_popup() as pop: page.click('[data-vitrine-new]')
    site = pop.value; site.wait_for_selector('iframe')
    frame = site.frame_locator('iframe')
    check(f'[{tag}] vitrine ouverte : nom et brief du projet', NAME in frame.locator('h1').inner_text() and 'retrait près de chez soi' in frame.locator('main').inner_text())
    check(f'[{tag}] vitrine annoncée « modèle sans IA », sans script', 'sans IA' in frame.locator('footer').inner_text() and site.get_attribute('iframe', 'sandbox') == '')
    check(f'[{tag}] aucun prix ni avis inventé', not re.search(r'\d+\s?(€|\$)|avis|étoiles|témoignage', frame.locator('body').inner_text(), re.I))
    links.append({'taille': tag, 'lien': href.replace(BASE.rsplit('/ville/', 1)[0], '<origine>')})
    webp(site.screenshot(), f'{tag}-2-vitrine')
    site.close()

    # 4. Rechargement : le lien et la vitrine sont retrouvés, à l'identique
    page.reload(); page.wait_for_timeout(400); open_panel(page); page.click(f'#rows .row-btn:has-text("{NAME}")')
    page.wait_for_selector('[data-vitrine-link]')
    check(f'[{tag}] après rechargement : « Ouvrir la vitrine privée » toujours là', page.get_attribute('[data-vitrine-link]', 'href') == href)
    with page.expect_popup() as pop: page.click('[data-vitrine-link]')
    site = pop.value; site.wait_for_selector('iframe')
    check(f'[{tag}] après rechargement : même vitrine (empreinte identique)', site.get_attribute('iframe', 'data-html-hash') == first_hash)
    site.close()
    page.evaluate("() => document.querySelector('[data-vitrine-link]').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150)
    webp(page.screenshot(), f'{tag}-3-apres-rechargement')

    # 5. Déterminisme : reconstruire donne le même lien et la même page
    page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-new]')
    again = page.evaluate("() => { const db = JSON.parse(localStorage.getItem('agora-test:db')); return Object.values(JSON.parse(localStorage.getItem('agora-test:agora-sites:' + db.session))); }")
    check(f'[{tag}] reconstruire : même lien, même page', page.get_attribute('[data-vitrine-new]', 'href') == href and len(again) == 1 and again[0]['htmlHash'] == first_hash)

    # 6. Mode IA toujours distinct : il appelle (noté, jamais envoyé) et ne touche pas la vitrine
    page.click('[data-act="buildSite"]'); page.check('input[name="siteMode"][value="ia"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_timeout(400)
    check(f'[{tag}] mode IA : un appel agora-build noté (jamais envoyé en test)', page.evaluate('(window.AgoraTestInvokes || []).map(x => x.name)') == ['agora-build'])

    # 7. Un autre compte du même navigateur ne voit pas la vitrine ; un lien de production n'est pas lu en test
    page.evaluate('window.AgoraEnv.backend.auth.signOut()'); page.reload(); login(page, f'autre-vitrine-{tag}@agora.test'); page.wait_for_timeout(300)
    page.goto(href); page.wait_for_selector('.etat')
    check(f'[{tag}] autre compte : vitrine introuvable', page.get_attribute('.etat', 'data-etat') == 'introuvable' and 'Vitrine introuvable' in page.inner_text('#msg'))
    page.goto(BASE + 'site.html?s=00000000-0000-0000-0000-000000000000'); page.wait_for_selector('#msg')
    check(f'[{tag}] en test, un site de production n’est jamais lu', 'aucune donnée de production' in page.inner_text('#msg'))
    check(f'[{tag}] aucune requête Supabase, Stripe ni IA', not page.forbidden, str(page.forbidden))
    ctx.close()

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve(); links = []
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        run(b, 1440, 900, False, links)
        run(b, 390, 844, True, links)
        b.close()
    srv.shutdown()
    json.dump({'stockage': 'localStorage du navigateur, clé agora-test:agora-sites:<compte>', 'liens': links}, open(os.path.join(OUT, 'liens.json'), 'w'), ensure_ascii=False, indent=2)
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
