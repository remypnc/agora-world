"""La vitrine enregistrée survit au REDÉMARRAGE du serveur de recette (même stockage), pas seulement au rechargement.

Lancer : python3 tests/ville/e2e_redemarrage.py   (Chrome local, 390 px ; serveur de recette local, dossier jetable)
- A (navigateur 1) construit une vitrine depuis un brief ; le serveur est arrêté (processus terminé) puis relancé sur
  le même dossier ;
- l'ancienne session de A est refusée (les sessions sont en mémoire) : il faut se reconnecter par code ;
- A, depuis un navigateur neuf : même boutique, même brief, même lien, vitrine rendue avec la phrase du brief ;
- B reste sans accès (même écran qu'un lien inexistant). Aucune IA, aucun service externe.
"""
import json, os, re, socket, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results, dock_new  # noqa
from playwright.sync_api import sync_playwright

SHOP = 'Atelier persistant (recette)'
PHRASE = 'réparation de vélos le dimanche matin'
BRIEF = 'Projet inventé pour la recette : ' + PHRASE + '.'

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
            a2.goto(link); a2.wait_for_selector('iframe', timeout=10000)
            body = a2.frame_locator('iframe').locator('body').inner_text()
            check('[A2] le lien ouvre la vitrine enregistrée, brief rendu', a2.get_attribute('iframe', 'data-html-hash') == h and PHRASE in body and SHOP in body)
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
            b3.close()
            check('serveur : une seule vitrine pour A, aucune pour B', [k for k, v in R.data()['vitrines'].items() if v['owner'] == A['id']] == [vid] and not any(v['owner'] == B['id'] for v in R.data()['vitrines'].values()))
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
