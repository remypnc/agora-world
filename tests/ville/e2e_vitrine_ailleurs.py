"""Première sauvegarde d'une vitrine en échec, puis même compte dans un autre navigateur.

Lancer : python3 tests/ville/e2e_vitrine_ailleurs.py   (Chrome local, 390 px ; serveur de recette local ; aucune IA)
- A, navigateur 1 : la toute première sauvegarde échoue (PUT en 503) ; l'aperçu local reste ouvrable ici ;
- A, navigateur 2 : rien n'y fait croire à une vitrine ouvrable (« Construire le site », explication claire) ;
  il construit et la vitrine est enregistrée ;
- les deux navigateurs de A ouvrent alors le même lien ; B (autre compte) ne le voit pas.
"""
import io, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'vitrine-ailleurs')
SHOP = 'Atelier ailleurs (recette)'  # parcelle réelle de A (« Ma boutique » n'est qu'un décor)
PUT = re.compile(r'127\.0\.0\.1:\d+/vitrines/by-parcel/')

def webp(page, name):
    from PIL import Image
    shot = page.screenshot(mask=[page.locator('#accountBtn')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def label(page): return page.inner_text('[data-act="buildSite"]').strip()
def links(page): return page.locator('[data-vitrine-link], [data-vitrine-remote-link]').count()
def owned(R, uid): return [k for k, v in R.data()['vitrines'].items() if v['owner'] == uid]
def shop_rec(R, uid): return next(p for p in R.data()['cities'][uid]['data']['parcels'] if p['name'] == SHOP)

def opened(page, url):
    page.goto(url); page.wait_for_selector('iframe, .etat', timeout=10000)
    return page.get_attribute('iframe', 'data-html-hash') if page.locator('iframe').count() else None

def main():
    os.makedirs(OUT, exist_ok=True)
    srv, R = serve(), T.Recette()
    A = R.accounts['proprietaire']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            # ---------- A, navigateur 1 : première sauvegarde en échec ----------
            b1, a1 = T.profile(p, 390, 844, True)
            a1.goto(app); a1.wait_for_timeout(400); T.sign_in(a1, R, 'proprietaire', 'A1')
            T.create_real(a1, SHOP, 'Projet inventé pour la recette : vitrine construite ailleurs.')
            T.open_shop(a1, SHOP)
            def fail(route, request=None):
                (route.fulfill(status=503, content_type='application/json', body=json.dumps({'error': 'Service temporairement indisponible'}))
                 if route.request.method == 'PUT' else route.continue_())
            a1.route(PUT, fail)
            a1.click('[data-act="buildSite"]'); a1.click('[data-act="buildSiteGo"]'); a1.wait_for_selector('#bOut [role="alert"]', timeout=10000)
            a1.unroute(PUT, fail)
            T.wait_saved(R, A['id'], lambda d: any(x['name'] == SHOP and x.get('vitrine') for x in d['parcels']), 'ville')
            time.sleep(0.8)
            check('[A1] serveur : aucune vitrine, la ville note une vitrine sans lien distant', owned(R, A['id']) == [] and not shop_rec(R, A['id'])['vitrine'].get('remoteUrl'))
            local = a1.get_attribute('[data-vitrine-link]', 'href')
            check('[A1] navigateur initial : aperçu local proposé, « Reconstruire le site »', local and label(a1) == 'Reconstruire le site')
            viewer1 = a1.context.new_page()
            check('[A1] l’aperçu local s’ouvre ici', opened(viewer1, local) is not None)

            # ---------- A, navigateur 2 : comprendre l'état, puis construire ----------
            b2, a2 = T.profile(p, 390, 844, True)
            a2.goto(app); a2.wait_for_timeout(400); T.sign_in(a2, R, 'proprietaire', 'A2')
            T.open_shop(a2, SHOP)
            check('[A2] aucun lien de vitrine proposé ici', links(a2) == 0)
            check('[A2] libellé « Construire le site » (rien à reconstruire ici)', label(a2) == 'Construire le site', label(a2))
            note = a2.inner_text('.vitrine-ailleurs') if a2.locator('.vitrine-ailleurs').count() else ''
            check('[A2] explication : construite dans un autre navigateur, non enregistrée, pas disponible ici', 'autre navigateur' in note and 'pas disponible ici' in note, note)
            a2.evaluate("() => document.querySelector('[data-act=\"buildSite\"]').scrollIntoView({ block: 'center' })"); a2.wait_for_timeout(200)
            webp(a2, '390-autre-navigateur')
            a2.click('[data-act="buildSite"]'); a2.wait_for_selector('[data-act="buildSiteGo"]')
            check('[A2] confirmation cohérente : « Construire le site de … »', f'Construire le site de « {SHOP} »' in a2.inner_text('#bOut'))
            a2.click('[data-act="buildSiteGo"]'); a2.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            link = a2.get_attribute('#bOut [data-vitrine-remote]', 'href'); vid = re.search(r'remote=(srv-[0-9a-f]{8})', link).group(1)
            check('[A2] une seule vitrine enregistrée, au nom de A', owned(R, A['id']) == [vid])
            T.wait_saved(R, A['id'], lambda d: any(x['name'] == SHOP and (x.get('vitrine') or {}).get('remoteUrl') == link for x in d['parcels']), 'lien')
            check('[A2] après réussite : note retirée, « Reconstruire le site »', a2.locator('.vitrine-ailleurs').count() == 0 and label(a2) == 'Reconstruire le site')
            h = R.data()['vitrines'][vid]['htmlHash']
            viewer2 = a2.context.new_page()
            check('[A2] ouvre le lien', opened(viewer2, link) == h)

            # ---------- A, navigateur 1 : retrouve le même lien, garde son aperçu local ----------
            a1.reload(); a1.wait_for_timeout(800); T.open_shop(a1, SHOP)
            check('[A1] même lien proposé, aperçu local toujours là', a1.get_attribute('[data-vitrine-remote-link]', 'href') == link and a1.locator('[data-vitrine-link]').count() == 1)
            check('[A1] ouvre le même lien', opened(viewer1, link) == h)
            check('aucune IA ni service externe', not a1.bad and not a2.bad, str(a1.bad + a2.bad))
            b1.close(); b2.close()

            # ---------- B : ne voit pas la vitrine de A ----------
            b3, bp = T.profile(p, 390, 844, True)
            bp.goto(app); bp.wait_for_timeout(400); T.sign_in(bp, R, 'second', 'B')
            bp.goto(link); bp.wait_for_selector('.etat'); seen = bp.inner_html('#msg')
            bp.goto(re.sub(r'remote=srv-[0-9a-f]{8}', 'remote=srv-00000000', link)); bp.wait_for_selector('.etat'); none = bp.inner_html('#msg')
            check('[B] vitrine de A introuvable, même écran qu’un lien inexistant', 'data-etat="introuvable"' in seen and seen == none)
            b3.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
