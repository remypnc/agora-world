"""Reconstruction d'une vitrine privée quand sa sauvegarde sur le serveur de recette échoue un moment.

Lancer : python3 tests/ville/e2e_vitrine_echec.py   (Chrome local, 390 px ; serveur de recette local ; aucune IA)
Échecs contrôlés de PUT /vitrines/by-parcel/… (le reste du serveur répond) : HTTP 503 (JSON), coupure réseau,
HTTP 502 sans JSON. Vérifie : pas de faux succès ; la vitrine précédente et son lien restent ouvrables, y compris
depuis la ville enregistrée ; le brief est gardé et « Reconstruire le site » reste disponible ; au retour du service,
le réessai met à jour le même lien, sans doublon.
"""
import json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results  # noqa
from playwright.sync_api import sync_playwright

SHOP = 'Ma boutique'
OLD, NEW = 'premiers produits', 'atelier de réparation le samedi matin'
PUT = re.compile(r'127\.0\.0\.1:\d+/vitrines/by-parcel/')

def city(R, uid): return R.data()['cities'].get(uid, {}).get('data', {})
def shop_rec(R, uid): return next(p for p in city(R, uid).get('parcels', []) if p['name'] == SHOP)
def owned(R, uid): return [k for k, v in R.data()['vitrines'].items() if v['owner'] == uid]

def frame_text(page, url):
    page.goto(url); page.wait_for_selector('iframe', timeout=10000)
    return page.frame_locator('iframe').locator('body').inner_text(), page.get_attribute('iframe', 'data-html-hash')

def main():
    srv, R = serve(), T.Recette()
    A = R.accounts['proprietaire']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            b, page = T.profile(p, 390, 844, True)
            viewer = page.context.new_page()  # même profil, autre onglet : pour ouvrir le lien sans quitter la fiche
            page.goto(app); page.wait_for_timeout(400); T.sign_in(page, R, 'proprietaire', '390')
            T.open_shop(page, SHOP)
            page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-remote]', timeout=10000)
            link = page.get_attribute('[data-vitrine-remote]', 'href'); vid = re.search(r'remote=(srv-[0-9a-f]{8})', link).group(1)
            T.wait_saved(R, A['id'], lambda d: any((x.get('vitrine') or {}).get('remoteUrl') == link for x in d['parcels']), 'v1')
            h1 = R.data()['vitrines'][vid]['htmlHash']
            check('départ : vitrine 1 enregistrée, lien serveur dans la fiche et dans la ville', page.locator('[data-vitrine-remote-link]').get_attribute('href') == link and shop_rec(R, A['id'])['vitrine']['remoteUrl'] == link)

            page.fill('#pBrief', 'Vendre en ligne : ' + NEW + '.'); page.dispatch_event('#pBrief', 'change'); page.wait_for_timeout(300)
            cases = [('HTTP 503', lambda r: r.fulfill(status=503, content_type='application/json', body=json.dumps({'error': 'Service temporairement indisponible'}))),
                     ('coupure réseau', lambda r: r.abort('connectionrefused')),
                     ('HTTP 502 sans JSON', lambda r: r.fulfill(status=502, content_type='text/html', body='<html>Bad Gateway</html>'))]
            for name, handler in cases:
                def fail(route, request=None, h=handler):
                    h(route) if route.request.method == 'PUT' else route.continue_()
                page.route(PUT, fail)
                page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
                page.click('[data-act="buildSiteGo"]')
                page.wait_for_selector('#bOut [role="alert"]', timeout=10000); page.wait_for_timeout(500)
                msg = page.inner_text('#bOut')
                check(f'[{name}] pas de faux succès : alerte, rien d’annoncé comme copié', 'copiée' not in msg and page.locator('#bOut [role="status"], #bOut [data-vitrine-remote]').count() == 0, msg)
                check(f'[{name}] message lisible (pas d’erreur technique brute)', not re.search(r'Unexpected token|JSON|SyntaxError|Failed to fetch|TypeError', msg), msg)
                check(f'[{name}] la fiche garde le lien de la vitrine précédente', page.locator('[data-vitrine-remote-link]').count() == 1 and page.get_attribute('[data-vitrine-remote-link]', 'href') == link)
                T.wait_saved(R, A['id'], lambda d: True, '')
                time.sleep(1.0)  # laisse partir la sauvegarde différée de la ville
                check(f'[{name}] la ville enregistrée garde ce lien (autre navigateur du compte)', (shop_rec(R, A['id']).get('vitrine') or {}).get('remoteUrl') == link, str(shop_rec(R, A['id']).get('vitrine')))
                check(f'[{name}] serveur : vitrine précédente intacte, pas de doublon', R.data()['vitrines'][vid]['htmlHash'] == h1 and owned(R, A['id']) == [vid])
                t, h = frame_text(viewer, link)
                check(f'[{name}] le lien ouvre toujours la vitrine précédente', h == h1 and OLD in t and NEW not in t)
                check(f'[{name}] brief gardé, « Reconstruire le site » disponible', NEW in page.input_value('#pBrief') and page.is_enabled('[data-act="buildSite"]') and 'Reconstruire' in page.inner_text('[data-act="buildSite"]'))
                page.unroute(PUT, fail)

            # Service revenu : le réessai met à jour le même lien
            page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]')
            page.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            check('réessai : succès annoncé seulement maintenant, même lien', 'copiée' in page.inner_text('#bOut') and page.get_attribute('#bOut [data-vitrine-remote]', 'href') == link)
            v = R.data()['vitrines'][vid]
            check('réessai : même vitrine mise à jour, sans doublon', v['htmlHash'] != h1 and NEW in v['html'] and owned(R, A['id']) == [vid])
            t, h = frame_text(viewer, link); viewer.reload(); viewer.wait_for_selector('iframe')
            t2 = viewer.frame_locator('iframe').locator('body').inner_text()
            check('réessai : le lien montre la nouvelle version, aussi après rechargement', NEW in t and NEW in t2 and OLD not in t2 and h == v['htmlHash'])
            check('aucune IA ni service externe', not page.bad and page.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(page.bad))
            b.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
