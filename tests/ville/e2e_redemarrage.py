"""La vitrine enregistrée survit au REDÉMARRAGE du serveur de recette (même stockage), pas seulement au rechargement.

Lancer : python3 tests/ville/e2e_redemarrage.py   (Chrome local, 390 px ; serveur de recette local, dossier jetable)
- A (navigateur 1) construit une vitrine depuis un brief ; le serveur est arrêté (processus terminé) puis relancé sur
  le même dossier ;
- l'ancienne session de A est refusée (les sessions sont en mémoire) : il faut se reconnecter par code ;
- A, depuis un navigateur neuf : même boutique, même brief, même lien, vitrine rendue avec la phrase du brief ;
- B reste sans accès (même écran qu'un lien inexistant). Aucune IA, aucun service externe.
- AG-RENDER-01 : le document HTML est réellement servi (réponse réseau du serveur de recette et contenu de la page)
  et contient deux valeurs propres au brief ; il est absent pour B (réponse 404 sans HTML) et illisible pour un visiteur
  qui n'a que l'URL (pas de session : écran de connexion, API en 401, page statique sans contenu de la vitrine).
"""
import io, json, os, re, socket, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results, dock_new  # noqa
from playwright.sync_api import sync_playwright

SHOP = 'Atelier persistant (recette)'
PHRASE = 'réparation de vélos le dimanche matin'   # valeur propre au brief n° 1
LIEU = 'cour pavée de la rue des Tilleuls'         # valeur propre au brief n° 2
BRIEF = 'Projet inventé pour la recette : ' + PHRASE + ', dans la ' + LIEU + '.'
VALUES = (PHRASE, LIEU)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'recette', 'rendu-local')

def webp(page, name):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    shot = page.screenshot(mask=[page.locator('#accountBtn')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def api_get(page, base, vid, with_token):
    # requête faite depuis la page : avec le jeton de SA session (jamais affiché), ou sans aucun jeton
    return page.evaluate("""async ([base, vid, withToken]) => {
      const h = {}; const t = localStorage.getItem('agora-test:recette-jeton');
      if (withToken && t) h.authorization = 'Bearer ' + t;
      const r = await fetch(base + '/vitrines/' + vid, { headers: h });
      return { status: r.status, text: await r.text(), cache: r.headers.get('cache-control') };
    }""", [base, vid, with_token])

def port_closed(port):
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) != 0

def main():
    srv, R = serve(), T.Recette()
    A, B = R.accounts['proprietaire'], R.accounts['second']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            # ---------- A, navigateur 1 : construire depuis un brief ----------
            b1, a1 = T.profile(p, 390, 844, True)
            a1.goto(app); a1.wait_for_timeout(400); T.sign_in(a1, R, 'proprietaire', 'A1')
            dock_new(a1); a1.fill('#fName', SHOP); a1.fill('#fBrief', BRIEF); a1.click('[data-act="build"]'); a1.wait_for_timeout(3000)
            T.open_shop(a1, SHOP)
            a1.click('[data-act="buildSite"]'); a1.click('[data-act="buildSiteGo"]'); a1.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            link = a1.get_attribute('#bOut [data-vitrine-remote]', 'href'); vid = re.search(r'remote=(srv-[0-9a-f]{8})', link).group(1)
            T.wait_saved(R, A['id'], lambda d: any(x['name'] == SHOP and x.get('brief') == BRIEF and (x.get('vitrine') or {}).get('remoteUrl') == link for x in d['parcels']), 'avant')
            h = R.data()['vitrines'][vid]['htmlHash']
            check('avant arrêt : vitrine et ville enregistrées pour A, avec la phrase du brief', PHRASE in R.data()['vitrines'][vid]['html'])

            # ---------- arrêt puis relance du serveur sur le même stockage ----------
            accounts_before = open(os.path.join(R.dir, 'comptes.json')).read()
            R.stop(); time.sleep(0.3)
            check('serveur arrêté (processus terminé, port fermé)', R.p.returncode is not None and port_closed(T.RPORT))
            R.start()
            check('serveur relancé sur le même dossier, mêmes comptes', open(os.path.join(R.dir, 'comptes.json')).read() == accounts_before)

            a1.reload()
            try: a1.wait_for_function("document.getElementById('accountBtn').textContent.indexOf('Se connecter') >= 0", timeout=8000)
            except Exception: pass  # le contrôle ci-dessous rapporte l'état réel
            st = a1.evaluate("() => ({ btn: document.getElementById('accountBtn').textContent.trim(), token: !!localStorage.getItem('agora-test:recette-jeton'), shop: document.body.innerText.indexOf('Atelier persistant') >= 0 })")
            check('[A1] ancienne session refusée après redémarrage : reconnexion demandée', 'Se connecter' in st['btn'] and not st['token'], str(st))
            b1.close()

            # ---------- A, navigateur neuf : tout est là ----------
            b2, a2 = T.profile(p, 390, 844, True)
            a2.goto(app); a2.wait_for_timeout(400); T.sign_in(a2, R, 'proprietaire', 'A2')
            T.open_shop(a2, SHOP)
            check('[A2] même boutique, même brief', a2.input_value('#pBrief') == BRIEF)
            check('[A2] même lien de vitrine proposé', a2.get_attribute('[data-vitrine-remote-link]', 'href') == link)
            check('[A2] « Reconstruire le site » (vitrine ouvrable depuis ce navigateur)', 'Reconstruire' in a2.inner_text('[data-act="buildSite"]'))
            served = []
            a2.on('response', lambda r: served.append(r) if re.search(r'/vitrines/srv-[0-9a-f]{8}$', r.url) and r.request.method == 'GET' else None)
            a2.goto(link); a2.wait_for_selector('iframe', timeout=10000)
            body = a2.frame_locator('iframe').locator('body').inner_text()
            check('[A2] le lien ouvre la vitrine enregistrée, brief rendu', a2.get_attribute('iframe', 'data-html-hash') == h and PHRASE in body and SHOP in body)
            # AG-RENDER-01 : le HTML est réellement servi par le serveur de recette, puis affiché
            r0 = served[-1] if served else None
            payload = r0.json() if r0 and r0.ok else {}
            html = payload.get('html', '')
            check('[A2] HTML servi par le serveur (réponse 200, no-store), document complet', r0 is not None and r0.status == 200 and r0.headers.get('cache-control') == 'no-store' and html.lower().startswith('<!doctype html') and '</html>' in html.lower())
            check('[A2] le HTML servi contient les deux valeurs propres au brief', all(v in html for v in VALUES))
            check('[A2] le HTML servi s’annonce sans IA (modèle AGORA)', 'sans IA' in html and payload.get('mode') == 'modele')
            srcdoc = a2.get_attribute('iframe', 'srcdoc') or ''
            check('[A2] la page affiche ce même HTML (deux valeurs visibles)', srcdoc == html and all(v in body for v in VALUES))
            webp(a2, '390-A-vitrine-servie')
            a2.reload(); a2.wait_for_selector('iframe')
            check('[A2] toujours la même après rechargement', a2.get_attribute('iframe', 'data-html-hash') == h)
            check('[A2] aucune IA ni service externe', not a2.bad, str(a2.bad))
            b2.close()

            # ---------- B : toujours sans accès ----------
            b3, bp = T.profile(p, 390, 844, True)
            bp.goto(app); bp.wait_for_timeout(400); T.sign_in(bp, R, 'second', 'B')
            check('[B] sa ville ne contient pas la boutique de A', SHOP not in bp.inner_text('#rows'))
            bp.goto(link); bp.wait_for_selector('.etat'); seen = bp.inner_html('#msg')
            bp.goto(re.sub(r'remote=srv-[0-9a-f]{8}', 'remote=srv-00000000', link)); bp.wait_for_selector('.etat'); none = bp.inner_html('#msg')
            check('[B] vitrine de A introuvable après redémarrage, même écran qu’un lien inexistant', 'data-etat="introuvable"' in seen and seen == none)
            rb = api_get(bp, R.url, vid, True)
            check('[B] avec sa propre session : 404, aucun HTML ni valeur du brief de A', rb['status'] == 404 and '<html' not in rb['text'].lower() and not any(v in rb['text'] for v in VALUES), str(rb['status']))
            check('[B] aucune valeur du brief de A à l’écran', not any(v in bp.inner_text('body') for v in VALUES))
            b3.close()

            # ---------- Visiteur : seulement l'URL, aucune session ----------
            b4, vp = T.profile(p, 390, 844, True)
            vp.goto(link); vp.wait_for_selector('.etat', timeout=10000)
            check('[visiteur] écran « Connectez-vous », aucune vitrine affichée', vp.get_attribute('.etat', 'data-etat') == 'connexion' and vp.locator('iframe').count() == 0)
            check('[visiteur] aucune valeur du brief à l’écran', not any(v in vp.inner_text('body') for v in VALUES))
            rv = api_get(vp, R.url, vid, False)
            check('[visiteur] l’API refuse sans session (401), aucun HTML', rv['status'] == 401 and '<html' not in rv['text'].lower() and not any(v in rv['text'] for v in VALUES), str(rv['status']))
            raw = vp.request.get(link).text()
            check('[visiteur] la page de l’URL ne contient pas la vitrine (coquille statique)', not any(v in raw for v in VALUES) and SHOP not in raw)
            webp(vp, '390-visiteur-refuse')
            b4.close()
            check('serveur : une seule vitrine pour A, aucune pour B', [k for k, v in R.data()['vitrines'].items() if v['owner'] == A['id']] == [vid] and not any(v['owner'] == B['id'] for v in R.data()['vitrines'].values()))
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
