"""Scripteur : la demande en cours de saisie survit à un nouveau rendu de la fiche, sur la même boutique seulement.

Lancer : python3 tests/ville/e2e_brouillon_scripteur.py   (Chrome local, 390 px, mode local de test ; aucune IA)
Nouveau rendu forcé pendant la saisie de deux façons réelles : la fiche du Scripteur arrive en retard (réseau retenu),
puis le brief est modifié pendant que la demande est en cours. Le brouillon reste en mémoire de la page : il n'est ni
enregistré avec la ville, ni montré sur une autre boutique, ni conservé au rechargement.
"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

SHOP_A, SHOP_B = 'Atelier Minute', 'Ma boutique'
REQ_A = 'Brouillon A : trois plans sur l’établi du samedi matin.'
REQ_B = 'Brouillon B : annonce courte des nouveaux produits.'
DEFAULT = 'Script d’un Reel vertical de 30 s pour présenter la boutique.'

def open_shop(page, name):
    if page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(200)
    page.click(f'#rows .row-btn:has-text("{name}")'); page.wait_for_timeout(150)

def req(page): return page.input_value('#jReq')

def type_req(page, text):
    page.fill('#jReq', ''); page.click('#jReq'); page.keyboard.type(text, delay=2)

def main():
    srv = serve()
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(executable_path=CHROME)
            ctx, page = new_page(b, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
            held = []
            page.route('**/wonqs/scripteur.json', lambda r: held.append(r))  # la fiche du Scripteur est retenue
            page.goto(BASE + 'app.html?env=test'); login(page, 'brouillon@agora.test'); page.wait_for_timeout(300)
            dock_new(page); page.fill('#fName', SHOP_A); page.fill('#fBrief', 'Projet inventé pour la recette : atelier de réparation.'); page.click('[data-act="build"]')
            page.wait_for_timeout(3000)
            open_shop(page, SHOP_A); page.wait_for_selector('#jReq')

            # 1. Saisie pendant que la fiche du Scripteur charge, puis elle arrive (nouveau rendu)
            type_req(page, REQ_A)
            page.wait_for_timeout(100)
            check('le chargement de la fiche est bien en attente pendant la saisie', len(held) >= 1)
            for r in held: r.continue_()  # la fiche arrive maintenant : nouveau rendu de la fiche
            page.unroute('**/wonqs/scripteur.json')
            page.wait_for_timeout(500)
            check('[rendu 1 : fiche du Scripteur arrivée] texte saisi conservé', req(page) == REQ_A, req(page))
            page.keyboard.type(' (suite)', delay=2)  # on continue de taper sans recliquer
            check('[rendu 1] la saisie continue au même endroit (focus et curseur gardés)', req(page) == REQ_A + ' (suite)', req(page))
            for _ in range(len(' (suite)')): page.keyboard.press('Backspace')

            # 2. Brief modifié pendant que la demande est en cours (nouveau rendu de la fiche)
            page.fill('#pBrief', 'Projet inventé pour la recette : atelier de réparation, samedi matin.'); page.dispatch_event('#pBrief', 'change'); page.wait_for_timeout(300)
            check('[rendu 2 : brief modifié] texte saisi conservé', req(page) == REQ_A, req(page))

            # 3. Isolation entre deux boutiques
            open_shop(page, SHOP_B); page.wait_for_selector('#jReq')
            check('autre boutique : texte par défaut, rien de la boutique A', req(page) == DEFAULT, req(page))
            type_req(page, REQ_B)
            open_shop(page, SHOP_A); page.wait_for_selector('#jReq')
            check('retour à A : son brouillon', req(page) == REQ_A, req(page))
            open_shop(page, SHOP_B); page.wait_for_selector('#jReq')
            check('retour à B : son brouillon, pas celui de A', req(page) == REQ_B, req(page))

            # 4. Brouillons en mémoire de la page seulement
            stored = page.evaluate("() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\\n')")
            check('brouillons absents du stockage (ville, comptes) : mémoire de la page seulement', 'Brouillon A' not in stored and 'Brouillon B' not in stored)

            # 5. Envoi : la commande porte le texte saisi ; persistance des commandes inchangée ; brouillon vidé
            open_shop(page, SHOP_A); page.wait_for_selector('#jReq'); page.click('[data-act="jobNew"]'); page.wait_for_selector('.job[data-status="bloque"]')
            check('commande envoyée avec la demande saisie', REQ_A in page.inner_text('#scrBox'))
            stored = page.evaluate("() => Object.keys(localStorage).map(k => localStorage.getItem(k)).join('\\n')")
            check('la commande envoyée est enregistrée avec la ville, comme avant', 'Brouillon A' in stored and 'Brouillon B' not in stored)
            open_shop(page, SHOP_B); page.wait_for_selector('#jReq')
            check('après l’envoi en A, B garde son propre brouillon', req(page) == REQ_B, req(page))

            # 6. Rechargement : la mémoire de la page repart de zéro
            page.reload(); page.wait_for_timeout(700); open_shop(page, SHOP_B); page.wait_for_selector('#jReq')
            check('après rechargement : brouillon non conservé, texte par défaut', req(page) == DEFAULT, req(page))
            check('aucune IA ni service externe', not page.forbidden and page.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(page.forbidden))
            b.close()
    finally:
        srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
