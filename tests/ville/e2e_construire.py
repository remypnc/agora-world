"""Recette : « construire une parcelle » et « construire le site » ne se mélangent plus, et l'IA n'est appelée
qu'après confirmation. Environnement de test : l'appel à l'Edge Function est seulement noté, jamais envoyé.

Lancer : python3 tests/ville/e2e_construire.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

def invokes(page): return page.evaluate('(window.AgoraTestInvokes || []).map(x => x.name)')
def parcels(page): return page.locator('#rows .row-btn').count()

def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        for w, h, mob in ((1440, 900, False), (390, 844, True)):
            tag = str(w)
            ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob)
            # un fournisseur fictif déclaré (sans clé) pour que le bouton « Construire le site » soit actif
            ctx.add_init_script("window.AgoraTestProviders = [{ provider: 'anthropic' }];")
            page.goto(BASE + 'app.html?env=test')
            login(page, f'construire-{tag}@agora.test'); page.wait_for_timeout(300)
            n0 = parcels(page) if page.is_visible('#rows') else None
            # 1. construire une parcelle : jamais d'appel à l'IA
            dock_new(page); page.fill('#fName', 'Boutique test'); page.fill('#fBrief', 'Brief fictif'); page.click('[data-act="build"]')
            page.wait_for_timeout(300)
            if mob and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)
            n1 = parcels(page)
            check(f'[{tag}] parcelle construite', n0 is None or n1 == n0 + 1, f'{n0} -> {n1}')
            check(f'[{tag}] construire une parcelle n’appelle aucune IA', invokes(page) == [], str(invokes(page)))
            # 2. construire le site : demande de confirmation d'abord, aucune parcelle en plus
            page.click('#rows .row-btn:has-text("Boutique test")'); page.wait_for_selector('[data-act="buildSite"]')
            page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
            check(f'[{tag}] « Construire le site » demande une confirmation', 'peut facturer' in page.inner_text('#bOut') and page.is_checked('input[name="siteMode"][value="modele"]'))
            out = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'recette', 'collision-construire'); os.makedirs(out, exist_ok=True)
            page.evaluate("() => document.getElementById('bOut').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150)
            import io
            from PIL import Image
            Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(out, f'{tag}-confirmation.webp'), 'WEBP', quality=80)
            check(f'[{tag}] avant confirmation : aucun appel, aucune parcelle en plus', invokes(page) == [] and parcels(page) == n1)
            page.click('[data-act="buildSiteCancel"]'); page.wait_for_timeout(150)
            check(f'[{tag}] annuler : rien n’est envoyé', invokes(page) == [] and 'Rien n’a été envoyé' in page.inner_text('#bOut'))
            # 3. confirmer : un seul appel agora-build (noté par le backend de test, jamais envoyé)
            page.click('[data-act="buildSite"]'); page.check('input[name="siteMode"][value="ia"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_timeout(400)
            check(f'[{tag}] confirmer : un seul appel agora-build, aucune parcelle en plus', invokes(page) == ['agora-build'] and parcels(page) == n1, str(invokes(page)))
            check(f'[{tag}] en test : l’appel est refusé et l’écran le dit', 'environnement de test' in page.inner_text('#bOut'))
            check(f'[{tag}] aucune requête réseau vers Supabase, Stripe ou une IA', not page.forbidden, str(page.forbidden))
            ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
