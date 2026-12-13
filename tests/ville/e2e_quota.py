"""AG-QUOTA-01 : une parcelle offerte par compte, décidée par le serveur de recette (Chrome 390 px).

Lancer : python3 tests/ville/e2e_quota.py   (serveur de recette local, comptes A et B ; aucun paiement, aucune IA)
- nominal : compte neuf = aucune parcelle réelle (« Ma boutique » seule, droit offert intact) → première création offerte ;
- refus : seconde création refusée (bouton désactivé, message ; écriture forcée vers le serveur → 402), aussi après rechargement ;
- concurrence : B confirme une création dans deux onglets en même temps → une seule parcelle enregistrée, l'onglet refusé
  reprend la ville enregistrée ; B a son propre droit, indépendant de A.
"""
import io, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results, dock_new  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'docs', 'recette', 'quota')
REFUS = 'Une seule parcelle offerte par compte'

def webp(page, name):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    shot = page.screenshot(mask=[page.locator('#accountBtn')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def reals(R, uid):
    c = R.data()['cities'].get(uid)
    return [p for p in (c['data']['parcels'] if c else []) if p['id'] != 1]

def quota(page, base):
    return page.evaluate("""async (base) => { const t = localStorage.getItem('agora-test:recette-jeton');
      const r = await fetch(base + '/quota', { headers: { authorization: 'Bearer ' + t } }); return r.json(); }""", base)

def forced_put(page, base, uid):
    # écriture forcée depuis la page : la ville enregistrée + une parcelle de plus, et des crédits inventés
    return page.evaluate("""async ([base, uid]) => { const t = localStorage.getItem('agora-test:recette-jeton'), h = { authorization: 'Bearer ' + t, 'content-type': 'application/json' };
      const c = await (await fetch(base + '/cities/me', { headers: h })).json();
      c.data.parcels.push({ id: 99, cid: 'force', name: 'Forcée', i: 9, j: 9 });
      const r = await fetch(base + '/cities/me', { method: 'PUT', headers: h, body: JSON.stringify({ owner: uid, data: c.data, credits: 50 }) });
      return { status: r.status, body: await r.json() }; }""", [base, uid])

def new_form(page, name):
    dock_new(page); page.wait_for_selector('#fName')
    page.fill('#fName', name); page.fill('#fBrief', 'Projet inventé pour la recette du quota.')

def main():
    srv, R = serve(), T.Recette()
    A, B = R.accounts['proprietaire'], R.accounts['second']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            # ---------- A : nominal puis refus ----------
            b1, a = T.profile(p, 390, 844, True)
            held = []
            a.route(re.compile(r'127\.0\.0\.1:\d+/quota$'), lambda r: held.append(r))  # quota retenu sur le réseau
            a.goto(app); a.wait_for_timeout(400); T.sign_in(a, R, 'proprietaire', 'A'); a.wait_for_timeout(500)
            new_form(a, 'Saisi pendant la vérification')
            check('[A] quota encore inconnu : « Vérification… », jamais « déjà utilisée »', 'Vérification' in a.inner_text('[data-act="build"]') and a.is_disabled('[data-act="build"]') and 'déjà utilisée' not in a.inner_text('#context'))
            for r in held: r.continue_()
            a.unroute(re.compile(r'127\.0\.0\.1:\d+/quota$')); a.wait_for_timeout(600)
            check('[A] quota arrivé : saisie conservée, bouton actif', a.input_value('#fName') == 'Saisi pendant la vérification' and a.is_enabled('[data-act="build"]'))
            if a.is_visible('#panelClose') and a.viewport_size['width'] <= 820: a.click('#panelClose')
            q0 = quota(a, R.url)
            check('[A] compte neuf : aucune parcelle réelle, « Ma boutique » seule', reals(R, A['id']) == [] and a.locator('#rows .row-btn').count() == 1)
            check('[A] droit offert intact (Ma boutique n’a rien consommé)', q0 == {'offertes': 1, 'offerteUtilisee': False, 'droitsPayes': 0, 'restantes': 1}, str(q0))
            new_form(a, 'Projet A')
            check('[A] formulaire : « Parcelle offerte », bouton actif', 'Parcelle offerte' in a.inner_text('#context') and a.is_enabled('[data-act="build"]') and 'offerte' in a.inner_text('[data-act="build"]'))
            a.evaluate("() => document.getElementById('quotaNote').scrollIntoView({ block: 'end' })"); a.wait_for_timeout(150)
            webp(a, '390-1-parcelle-offerte')
            a.click('[data-act="build"]')
            ok = T.wait_saved(R, A['id'], lambda d: len([x for x in d['parcels'] if x['id'] != 1]) == 1, 'A')
            check('[A] première création enregistrée par le serveur', ok and reals(R, A['id'])[0]['name'] == 'Projet A')
            a.wait_for_timeout(800)
            check('[A] droit offert consommé', quota(a, R.url)['restantes'] == 0)
            new_form(a, 'Projet A bis')
            btn = a.locator('[data-act="build"]')
            check('[A] seconde création : bouton désactivé « Parcelle offerte déjà utilisée », message clair', btn.is_disabled() and 'déjà utilisée' in btn.inner_text() and REFUS in a.inner_text('#context') and 'Droit payé requis' in a.inner_text('#context'))
            check('[A] aucun lien de paiement proposé', a.locator('#context a[href*="stripe"], #context [data-act="pay"]').count() == 0)
            a.evaluate("() => document.getElementById('quotaNote').scrollIntoView({ block: 'end' })"); a.wait_for_timeout(150)
            webp(a, '390-2-seconde-refusee')
            f = forced_put(a, R.url, A['id'])
            check('[A] écriture forcée (parcelle de plus + crédits inventés) : 402 côté serveur', f['status'] == 402 and f['body'].get('code') == 'quota' and len(reals(R, A['id'])) == 1, str(f['status']))
            a.reload(); a.wait_for_timeout(900)
            new_form(a, 'Projet A ter')
            check('[A] après rechargement : 1 parcelle réelle, seconde toujours refusée', a.locator('#rows .row-btn').count() == 2 and a.locator('[data-act="build"]').is_disabled())
            check('[A] aucune IA ni service externe', not a.bad, str(a.bad))
            b1.close()

            # ---------- B : deux onglets confirment en même temps ----------
            b2, t1 = T.profile(p, 390, 844, True)
            t1.goto(app); t1.wait_for_timeout(400); T.sign_in(t1, R, 'second', 'B'); t1.wait_for_timeout(800)
            check('[B] droit propre, intact malgré A', quota(t1, R.url)['restantes'] == 1 and reals(R, B['id']) == [])
            t2 = t1.context.new_page(); t2.goto(app); t2.wait_for_timeout(1200)
            new_form(t1, 'Onglet 1'); new_form(t2, 'Onglet 2')
            t1.click('[data-act="build"]'); t2.click('[data-act="build"]')
            time.sleep(4)
            kept = reals(R, B['id'])
            check('[B] confirmations concurrentes : une seule parcelle enregistrée', len(kept) == 1 and kept[0]['name'] in ('Onglet 1', 'Onglet 2'), str([k['name'] for k in kept]))
            msgs = [t.text_content('#live') or '' for t in (t1, t2)]
            check('[B] l’onglet refusé l’annonce', sum(REFUS in m for m in msgs) == 1, str(msgs))
            loser = t1 if REFUS in msgs[0] else t2
            check('[B] l’onglet refusé reprend la ville enregistrée (sans sa parcelle)', loser.locator('#rows .row-btn').count() == 2 and kept[0]['name'] in loser.inner_text('#rows'))
            check('[B] droit consommé une seule fois', quota(t1, R.url)['restantes'] == 0)
            for t in (t1, t2): t.reload()
            t1.wait_for_timeout(1000)
            same = [t.inner_text('#rows') for t in (t1, t2)]
            check('[B] après rechargement : les deux onglets montrent la même unique parcelle', all(kept[0]['name'] in x for x in same) and all(t.locator('#rows .row-btn').count() == 2 for t in (t1, t2)))
            check('[A] non touché par B', len(reals(R, A['id'])) == 1 and reals(R, A['id'])[0]['name'] == 'Projet A')
            check('[B] aucune IA ni service externe', not t1.bad, str(t1.bad))
            b2.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
