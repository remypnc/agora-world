"""Reconstruction d'une vitrine privée quand sa sauvegarde sur le serveur de recette échoue un moment.

Lancer : python3 tests/ville/e2e_vitrine_echec.py   (Chrome local, 390 px ; serveur de recette local ; aucune IA)
Échecs contrôlés de PUT /vitrines/by-parcel/… (le reste du serveur répond) : HTTP 503 (JSON), coupure réseau,
HTTP 502 sans JSON. Vérifie : pas de faux succès ; la vitrine précédente et son lien restent ouvrables, y compris
depuis la ville enregistrée ; le brief est gardé et « Reconstruire le site » reste disponible ; au retour du service,
le réessai met à jour le même lien, sans doublon.
Puis PREMIÈRE sauvegarde en échec (compte B, sa parcelle offerte, aucune version ni lien distant) : aucun faux lien
enregistré, brief et aperçu local accessibles ; le réessai crée une seule vitrine, ouvrable par B, introuvable pour A.
(« Ma boutique » est un décor : chaque compte construit sur sa parcelle réelle.)
"""
import json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results, dock_new  # noqa
from playwright.sync_api import sync_playwright

SHOP = 'Atelier échec (recette)'  # parcelle réelle de A (« Ma boutique » n'est qu'un décor)
FIRST, FIRST_BRIEF = 'Atelier neuf (recette)', 'Projet inventé pour la recette : réparation de vélos le dimanche.'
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
    A, B = R.accounts['proprietaire'], R.accounts['second']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            b, page = T.profile(p, 390, 844, True)
            viewer = page.context.new_page()  # même profil, autre onglet : pour ouvrir le lien sans quitter la fiche
            page.goto(app); page.wait_for_timeout(400); T.sign_in(page, R, 'proprietaire', '390')
            T.create_real(page, SHOP, 'Vendre en ligne les ' + OLD + '.')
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

            check('aucune IA ni service externe (A)', not page.bad and page.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(page.bad))

            # ---------- Première sauvegarde en échec (compte B : sa parcelle offerte, aucune version ni lien distant) ----------
            b2, bp = T.profile(p, 390, 844, True)
            vb = bp.context.new_page()
            bp.goto(app); bp.wait_for_timeout(400); T.sign_in(bp, R, 'second', 'B')
            T.create_real(bp, FIRST, FIRST_BRIEF)
            T.open_shop(bp, FIRST)
            before = set(owned(R, B['id']))
            def fail503(route, request=None):
                (route.fulfill(status=503, content_type='application/json', body=json.dumps({'error': 'Service temporairement indisponible'}))
                 if route.request.method == 'PUT' else route.continue_())
            bp.route(PUT, fail503)
            bp.click('[data-act="buildSite"]'); bp.wait_for_selector('[data-act="buildSiteGo"]')
            check('[1re] confirmation de première construction', f'Construire le site de « {FIRST} »' in bp.inner_text('#bOut'))
            bp.click('[data-act="buildSiteGo"]'); bp.wait_for_selector('#bOut [role="alert"]', timeout=10000); bp.wait_for_timeout(500)
            msg = bp.inner_text('#bOut')
            check('[1re] pas de faux succès ni de faux lien : aucun lien serveur dans le message ni la fiche', 'copiée' not in msg and bp.locator('[data-vitrine-remote], [data-vitrine-remote-link]').count() == 0, msg)
            check('[1re] message : seulement dans ce navigateur, réessayer ; aucune « version précédente »', 'que dans ce navigateur' in msg and 'Réessayez' in msg and 'précédente' not in msg, msg)
            time.sleep(1.0)  # sauvegarde différée de la ville
            fr = next(x for x in city(R, B['id'])['parcels'] if x['name'] == FIRST)
            check('[1re] ville enregistrée sans lien distant inventé', fr.get('vitrine') and not fr['vitrine'].get('remoteUrl') and not fr['vitrine'].get('remoteId'), str(fr.get('vitrine')))
            check('[1re] serveur : aucune vitrine créée', set(owned(R, B['id'])) == before)
            check('[1re] brief gardé, bouton disponible pour réessayer', bp.input_value('#pBrief') == FIRST_BRIEF and bp.is_enabled('[data-act="buildSite"]'))
            local = bp.get_attribute('[data-vitrine-link]', 'href')
            t, _ = frame_text(vb, local)
            check('[1re] aperçu local ouvrable dans ce navigateur, avec le brief', FIRST in t and 'réparation de vélos' in t)
            bp.unroute(PUT, fail503)
            bp.click('[data-act="buildSite"]'); bp.click('[data-act="buildSiteGo"]'); bp.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            first_link = bp.get_attribute('#bOut [data-vitrine-remote]', 'href'); fid = re.search(r'remote=(srv-[0-9a-f]{8})', first_link).group(1)
            new = set(owned(R, B['id'])) - before
            check('[1re] réessai : une seule vitrine créée, au nom de B', new == {fid} and R.data()['vitrines'][fid]['owner'] == B['id'])
            T.wait_saved(R, B['id'], lambda d: any(x['name'] == FIRST and (x.get('vitrine') or {}).get('remoteUrl') == first_link for x in d['parcels']), 'lien 1re')
            check('[1re] réessai : le lien est enregistré avec la ville et dans la fiche', bp.get_attribute('[data-vitrine-remote-link]', 'href') == first_link)
            t, h = frame_text(vb, first_link)
            check('[1re] B ouvre sa vitrine', FIRST in t and h == R.data()['vitrines'][fid]['htmlHash'])
            check('aucune IA ni service externe (B)', not bp.bad and bp.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(bp.bad))
            b2.close()

            # ---------- A : la vitrine de B lui reste introuvable ----------
            page.goto(first_link); page.wait_for_selector('.etat'); seen = page.inner_html('#msg')
            page.goto(re.sub(r'remote=srv-[0-9a-f]{8}', 'remote=srv-00000000', first_link)); page.wait_for_selector('.etat'); none = page.inner_html('#msg')
            check('[A] la vitrine de B est introuvable, même écran qu’un lien inexistant', 'data-etat="introuvable"' in seen and seen == none)
            b.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
