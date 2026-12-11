"""Fournisseur du site : celui affiché dans la confirmation est celui envoyé, avec ou sans Wonq ; annuler n'envoie rien.
Environnement de test : l'appel agora-build est seulement noté (AgoraTestInvokes), jamais envoyé.
Lancer : python3 tests/ville/e2e_fournisseur.py
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

NAMES = {'anthropic': 'Anthropic (Claude)', 'gemini': 'Google Gemini', 'openai': 'OpenAI (ChatGPT)'}
def sent(page): return page.evaluate('(window.AgoraTestInvokes || []).map(x => x.body && x.body.provider)')
def ask(page):
    page.click('[data-act="buildSite"]'); page.wait_for_selector('[data-act="buildSiteGo"]')
    page.check('input[name="siteMode"][value="ia"]')  # en test, le modèle sans IA est coché par défaut
    return page.inner_text('[data-provider-name]')

def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        # 1. sans Wonq sur la parcelle, un seul fournisseur : Gemini
        ctx, page = new_page(b, viewport={'width': 1440, 'height': 900})
        ctx.add_init_script("window.AgoraTestProviders = [{ provider: 'gemini' }];")
        page.goto(BASE + 'app.html?env=test'); login(page, 'fournisseur-a@agora.test'); page.wait_for_timeout(300)
        dock_new(page); page.fill('#fName', 'Sans Wonq'); page.click('[data-act="build"]'); page.wait_for_timeout(300)
        page.click('#rows .row-btn:has-text("Sans Wonq")')
        check('sans Wonq : pas de sélecteur de fournisseur', page.locator('#aProv').count() == 0)
        shown = ask(page)
        check('sans Wonq : fournisseur affiché = Google Gemini', shown == NAMES['gemini'], shown)
        page.click('[data-act="buildSiteCancel"]'); page.wait_for_timeout(150)
        check('annuler : aucun appel', sent(page) == [])
        page.evaluate("() => { const b = document.createElement('button'); b.dataset.act = 'buildSiteGo'; document.body.appendChild(b); b.click(); b.remove(); }")
        page.wait_for_timeout(150)
        check('après annulation, un « Confirmer » isolé n’envoie rien', sent(page) == [], str(sent(page)))
        ask(page); page.click('[data-act="buildSiteGo"]'); page.wait_for_timeout(300)
        check('sans Wonq : fournisseur envoyé = gemini (le même que celui affiché)', sent(page) == ['gemini'], str(sent(page)))
        ctx.close()

        # 2. avec un Wonq sur la parcelle et deux fournisseurs : le choix du sélecteur est affiché ET envoyé
        ctx, page = new_page(b, viewport={'width': 1440, 'height': 900})
        ctx.add_init_script("window.AgoraTestProviders = [{ provider: 'anthropic' }, { provider: 'gemini' }];")
        page.goto(BASE + 'app.html?env=test'); login(page, 'fournisseur-b@agora.test'); page.wait_for_timeout(300)
        rows = page.locator('#rows .row-btn'); found = False
        for i in range(rows.count()):
            rows.nth(i).click(); page.wait_for_timeout(150)
            if page.locator('#aProv').count(): found = True; break
        check('une parcelle avec un Wonq existe dans la ville de départ', found)
        if found:
            page.select_option('#aProv', 'gemini')
            shown = ask(page)
            check('avec Wonq : fournisseur choisi affiché = Google Gemini', shown == NAMES['gemini'], shown)
            page.click('[data-act="buildSiteGo"]'); page.wait_for_timeout(300)
            check('avec Wonq : fournisseur envoyé = gemini', sent(page) == ['gemini'], str(sent(page)))
        check('aucune requête réseau vers Supabase, Stripe ou une IA', not page.forbidden, str(page.forbidden))
        ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
