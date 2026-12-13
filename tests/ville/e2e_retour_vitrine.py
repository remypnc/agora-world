"""AG-RETURN-01 : « Se connecter » depuis une vitrine privée ramène à cette même vitrine après la connexion.

Lancer : python3 tests/ville/e2e_retour_vitrine.py   (Chrome local, 390 px ; serveur de recette local ; aucune IA)
- nominal : navigateur neuf → lien privé → « Se connecter » → connexion de A → même vitrine, sans copier-coller ;
- B sur le même lien → même écran « introuvable » qu'un lien inexistant, aucune donnée de A ;
- cible mal formée (adresse externe, chemin, identifiant invalide) → paramètre retiré, ville normale, aucune sortie.
"""
import io, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'docs', 'recette', 'retour-vitrine')
SHOP = 'Boutique de retour (recette)'
VALUE = 'ateliers de couture le mercredi soir'  # valeur du brief de la parcelle réelle de A

def webp(page, name):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    shot = page.screenshot(mask=[page.locator('#accountBtn'), page.locator('#authEmail'), page.locator('#authCode')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def login_from_city(page, R, role):
    """Connexion par code depuis la ville ; la page peut quitter la ville juste après (retour vers la vitrine)."""
    page.wait_for_selector('#accountBtn'); page.click('#accountBtn'); page.wait_for_selector('#authDlg[open]')
    page.fill('#authEmail', R.accounts[role]['email'])
    R.asked = time.time(); page.click('#authSubmit'); page.wait_for_selector('#otpRow:not([hidden])')
    page.fill('#authCode', R.code(role)); page.click('#authSubmit')

def main():
    srv, R = serve(), T.Recette()
    A = R.accounts['proprietaire']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            # A construit une vitrine (préparation)
            b0, a0 = T.profile(p, 390, 844, True)
            a0.goto(app); a0.wait_for_timeout(400); T.sign_in(a0, R, 'proprietaire', 'prep')
            T.create_real(a0, SHOP, 'Projet inventé pour la recette : ' + VALUE + '.')  # « Ma boutique » n'est qu'un décor
            T.open_shop(a0, SHOP); a0.click('[data-act="buildSite"]'); a0.click('[data-act="buildSiteGo"]')
            a0.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            link = a0.get_attribute('#bOut [data-vitrine-remote]', 'href'); vid = re.search(r'remote=(srv-[0-9a-f]{8})', link).group(1)
            h = R.data()['vitrines'][vid]['htmlHash']; b0.close()

            # ---------- nominal : navigateur neuf, lien privé, connexion de A ----------
            b1, a1 = T.profile(p, 390, 844, True)
            a1.goto(link); a1.wait_for_selector('.etat[data-etat="connexion"]', timeout=10000)
            href = a1.get_attribute('[data-action="retour"]', 'href')
            check('« Se connecter » porte seulement l’identifiant de la vitrine', re.search(r'[?&]retour=' + vid + r'(&|$)', href) is not None and 'http' not in href.split('retour=')[1])
            webp(a1, '390-1-lien-sans-session')
            a1.click('[data-action="retour"]'); a1.wait_for_url(re.compile(r'/ville/app\.html'))
            login_from_city(a1, R, 'proprietaire')
            a1.wait_for_url(re.compile(r'/ville/site\.html\?.*remote=' + vid), timeout=10000); a1.wait_for_selector('iframe', timeout=10000)
            check('A est ramené à la même vitrine, sans copier-coller', a1.get_attribute('iframe', 'data-html-hash') == h and VALUE in a1.frame_locator('iframe').locator('body').inner_text())
            check('l’adresse finale est interne (même origine, page des vitrines)', a1.url.startswith(BASE + 'site.html?') and 'retour=' not in a1.url)
            a1.go_back(); a1.wait_for_timeout(600)
            check('retour arrière : pas de boucle vers la vitrine (paramètre consommé)', 'retour=' not in a1.url)
            a1.goto(link); a1.wait_for_selector('iframe')
            webp(a1, '390-2-vitrine-apres-connexion')
            check('aucune IA ni service externe', not a1.bad, str(a1.bad))
            b1.close()

            # ---------- B sur le même lien ----------
            b2, bp = T.profile(p, 390, 844, True)
            bp.goto(link); bp.wait_for_selector('.etat[data-etat="connexion"]'); bp.click('[data-action="retour"]'); bp.wait_for_url(re.compile(r'/ville/app\.html'))
            login_from_city(bp, R, 'second')
            bp.wait_for_url(re.compile(r'/ville/site\.html\?.*remote=' + vid), timeout=10000); bp.wait_for_selector('.etat')
            seen = bp.inner_html('#msg')
            bp.goto(re.sub(r'remote=srv-[0-9a-f]{8}', 'remote=srv-00000000', link)); bp.wait_for_selector('.etat'); none = bp.inner_html('#msg')
            check('B : même écran « introuvable » qu’un lien inexistant', 'data-etat="introuvable"' in seen and seen == none)
            check('B : aucune donnée de A (ni HTML, ni brief)', bp.locator('iframe').count() == 0 and VALUE not in bp.inner_text('body'))
            b2.close()

            # ---------- cibles mal formées : retour normal à la ville ----------
            b3, mp = T.profile(p, 390, 844, True)
            outside = []
            from urllib.parse import urlparse
            mp.on('request', lambda r: outside.append(r.url) if (urlparse(r.url).hostname or '').endswith('exemple.org') else None)  # hôte visé, pas le paramètre
            mp.goto(app); mp.wait_for_timeout(400); T.sign_in(mp, R, 'proprietaire', 'mal')
            for bad in ['https://exemple.org/', '//exemple.org', '/ville/site.html?remote=' + vid, vid + 'x', 'SRV-' + vid[4:], 'srv-0000000g', 'javascript:alert(1)']:
                mp.goto(app + '&retour=' + __import__('urllib.parse').parse.quote(bad, safe='')); mp.wait_for_timeout(1500)
                ok = '/ville/app.html' in mp.url and 'retour=' not in mp.url and mp.locator('#rows').count() == 1
                check(f'cible mal formée « {bad[:28]} » : ville normale, paramètre retiré', ok, mp.url)
            check('aucune requête vers une adresse externe', not outside, str(outside))
            b3.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
