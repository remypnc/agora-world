"""AG-STARTER-01 : « Ma boutique » est un décor de départ illustratif, non compté ; la vraie première parcelle part d'un brief.

Lancer : python3 tests/ville/e2e_starter.py   (Chrome local 390 px ; serveur de recette local ; aucune IA, aucun paiement)
1. compte neuf, clic sur la tuile du décor : fiche « Décor de départ », aucun bouton de site, de commande ni d'équipe ;
   aucune vitrine ni projet enregistré ; écriture forcée d'une vitrine sur le décor → 403 ;
2. CTA « Créer ma parcelle offerte » → formulaire de la vraie parcelle → brief confirmé → construction privée → réouverture
   après rechargement ; seule cette parcelle donne accès à une vitrine ;
3. seconde parcelle bloquée (droit payé requis), le décor ne propose plus de créer.
"""
import io, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'docs', 'recette', 'starter')
DECOR, REAL = 'Ma boutique', 'Atelier Lin (recette)'
VALUE = 'retouches de vêtements en lin le jeudi'

def webp(page, name, sel=None):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    if sel: page.evaluate(f"() => document.querySelector('{sel}').scrollIntoView({{ block: 'center' }})"); page.wait_for_timeout(150)
    shot = page.screenshot(mask=[page.locator('#accountBtn')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def api(page, base, method, path, body=None):
    return page.evaluate("""async ([base, method, path, body]) => { const t = localStorage.getItem('agora-test:recette-jeton');
      const r = await fetch(base + path, { method, headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, body: await r.json().catch(() => ({})) }; }""", [base, method, path, body])

def open_row(page, name):
    if page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(250)
    page.click(f'#rows .row-btn:has-text("{name}")'); page.wait_for_timeout(250)

def main():
    srv, R = serve(), T.Recette()
    A = R.accounts['proprietaire']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            b, a = T.profile(p, 390, 844, True)
            a.goto(app); a.wait_for_timeout(400); T.sign_in(a, R, 'proprietaire', 'A'); a.wait_for_timeout(900)

            # ---------- 1. clic sur la tuile du décor ----------
            check('liste : « Ma boutique » marquée décor, compteur sans le décor', 'décor' in a.text_content(f'#rows .row-btn:has-text("{DECOR}") .status') and a.text_content('#stats').startswith('0 parcelle + décor'), a.text_content('#stats'))
            open_row(a, DECOR)
            ctx = a.inner_text('#context')
            check('fiche du décor : « Décor de départ », explication, CTA explicite', 'Décor de départ' in ctx and 'ne compte pas' in ctx and a.locator('[data-act="decorStart"]').count() == 1 and 'Créer ma parcelle offerte' in a.inner_text('[data-act="decorStart"]'))
            check('fiche du décor : ni site, ni commande, ni équipe, ni champs à enregistrer', a.locator('#context [data-act="buildSite"], #context #scrBox, #context #crewOpen, #context #pBrief, #context #pName').count() == 0)
            time.sleep(1.0)
            d = R.data()
            check('après le clic : aucune vitrine, aucun projet réel enregistré, droit offert intact',
                  not d['vitrines'] and all(x['id'] == 1 for x in d['cities'][A['id']]['data']['parcels']) and api(a, R.url, 'GET', '/quota')['body']['restantes'] == 1)
            a.evaluate("() => document.querySelector('#context .decor-note').scrollIntoView({ block: 'center' })"); a.wait_for_timeout(150)
            webp(a, '390-1-tuile-decor')
            forced = a.evaluate("""() => { const M = window.AgoraVitrineModele; const s = M.build({ id: 1, name: 'Ma boutique', brief: 'x' }, { parcels: [] });
              return { title: s.title, html: s.html, htmlHash: s.htmlHash }; }""")
            f = api(a, R.url, 'PUT', '/vitrines/by-parcel/1', forced)
            check('écriture forcée d’une vitrine sur le décor : 403, rien d’enregistré', f['status'] == 403 and f['body'].get('code') == 'parcelle' and not R.data()['vitrines'], str(f['status']))

            # ---------- 2. CTA → vrai brief → construction privée → réouverture ----------
            a.click('[data-act="decorStart"]'); a.wait_for_selector('#fName')
            check('le CTA ouvre le brief de la vraie première parcelle (« Parcelle offerte »)', 'Nouveau projet' in a.inner_text('#context') and 'Parcelle offerte' in a.inner_text('#context') and a.is_enabled('[data-act="build"]'))
            check('« Travaille avec » ne propose pas le décor', a.locator(f'#fLink option:has-text("{DECOR}")').count() == 0)
            a.fill('#fName', REAL); a.fill('#fBrief', 'Projet inventé pour la recette : ' + VALUE + '.')
            a.click('[data-act="build"]'); a.wait_for_timeout(3000)
            ok = T.wait_saved(R, A['id'], lambda dd: any(x['name'] == REAL for x in dd['parcels']), 'réelle')
            real = next(x for x in R.data()['cities'][A['id']]['data']['parcels'] if x['name'] == REAL)
            check('brief confirmé : parcelle réelle enregistrée, droit offert consommé', ok and real['id'] != 1 and api(a, R.url, 'GET', '/quota')['body']['restantes'] == 0)
            open_row(a, REAL)
            check('la parcelle réelle propose « Construire le site »', a.inner_text('[data-act="buildSite"]').strip() == 'Construire le site')
            a.click('[data-act="buildSite"]'); a.click('[data-act="buildSiteGo"]'); a.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            link = a.get_attribute('#bOut [data-vitrine-remote]', 'href'); vid = re.search(r'remote=(srv-[0-9a-f]{8})', link).group(1)
            v = R.data()['vitrines'][vid]
            check('vitrine privée construite sur la parcelle réelle seulement', list(R.data()['vitrines']) == [vid] and v['owner'] == A['id'] and v['parcelKey'] == str(real['id']) and VALUE in v['html'])
            a.reload(); a.wait_for_timeout(900); open_row(a, REAL)
            check('après rechargement : même lien proposé, « Reconstruire le site »', a.get_attribute('[data-vitrine-remote-link]', 'href') == link and 'Reconstruire' in a.inner_text('[data-act="buildSite"]'))
            webp(a, '390-2-parcelle-reelle-vitrine', '[data-vitrine-remote-link]')
            viewer = a.context.new_page(); viewer.goto(link); viewer.wait_for_selector('iframe', timeout=10000)
            check('réouverture : la vitrine privée s’affiche avec le brief', VALUE in viewer.frame_locator('iframe').locator('body').inner_text())
            viewer.close()
            open_row(a, DECOR)
            check('le décor ne donne toujours accès à aucune vitrine, et ne propose plus de créer', a.locator('#context [data-act="buildSite"], #context [data-vitrine-remote-link], [data-act="decorStart"]').count() == 0 and 'déjà utilisée' in a.inner_text('#context'))

            # ---------- 3. seconde parcelle bloquée ----------
            if a.is_visible('#panelClose'): a.click('#panelClose')
            a.click('#dockNew'); a.wait_for_selector('#fName')
            btn = a.locator('[data-act="build"]')
            check('seconde parcelle : « Droit payé requis », bouton désactivé', btn.is_disabled() and 'déjà utilisée' in btn.inner_text() and 'Droit payé requis' in a.inner_text('#context'))
            webp(a, '390-3-seconde-bloquee', '#quotaNote')
            check('aucune IA ni service externe', not a.bad and a.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(a.bad))
            b.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
