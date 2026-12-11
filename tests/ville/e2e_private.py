"""Recette rejouable du parcours privé (environnement de test, hors ligne).

Lancer :  python3 tests/ville/e2e_private.py
Prérequis : Python 3 + Playwright (pip install playwright) et un Chrome/Chromium.
  CHROME=/chemin/vers/chrome pour choisir l'exécutable (défaut : /usr/bin/google-chrome).

Chaque scénario tourne dans un profil de navigateur neuf avec des comptes fictifs (@agora.test) :
jamais sur une session réelle. Toute requête vers Supabase ou Stripe fait échouer la recette.
"""
import os, re, sys, threading, functools, http.server, socketserver
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public')
PORT = int(os.environ.get('PORT', '8765'))
BASE = f'http://127.0.0.1:{PORT}/ville/'
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
if not os.path.isfile(CHROME):  # message clair plutôt qu'une erreur Playwright ; aucun téléchargement, bac à sable inchangé
    sys.exit(f"Chrome introuvable : {CHROME}. Indiquez l'exécutable avec CHROME=/chemin/vers/chrome (aucun navigateur n'est installé par ce test).")
FORBIDDEN = re.compile(r'supabase\.co|stripe\.com')

def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=os.path.abspath(ROOT))
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.TCPServer(('127.0.0.1', PORT), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('OK   ' if cond else 'ÉCHEC') + ' ' + name + (f' — {detail}' if detail and not cond else ''))

def new_page(browser, **kw):
    ctx = browser.new_context(**kw)
    page = ctx.new_page()
    page.forbidden = []
    def on_req(r):
        if FORBIDDEN.search(r.url): page.forbidden.append(r.url)
    page.on('request', on_req)
    # la bibliothèque Supabase (CDN) n'est pas nécessaire en test : on la coupe pour rester hors ligne
    ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com'), lambda route: route.abort())
    page.on('dialog', lambda d: d.accept())
    return ctx, page

def dock_new(page):
    # sur mobile, le panneau ouvert recouvre la barre d'outils : on le referme d'abord
    if page.evaluate('!document.getElementById("app").classList.contains("closed")') and page.is_visible('#panelOpen') is False and page.viewport_size['width'] <= 820:
        page.click('#panelClose')
    page.click('#dockNew')

def login(page, email):
    page.click('#accountBtn')
    page.fill('#authEmail', email)
    page.click('#authSubmit')
    page.wait_for_selector('#testInbox code')
    code = page.inner_text('#testInbox code')
    page.fill('#authCode', code)
    page.click('#authSubmit')
    page.wait_for_function('document.getElementById("accountBtn").textContent.indexOf("Se connecter") < 0')

def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)

        # 1. Propriétaire : ville liée à l'identité, aucun achat, projet Studio Roblox, vitrine
        ctx, page = new_page(b, viewport={'width': 1440, 'height': 900})
        page.goto(BASE + 'app.html?env=test')
        check('bandeau « environnement de test » visible', page.is_visible('#envNote'))
        login(page, 'proprietaire@agora.test')
        page.wait_for_function('document.getElementById("cityTitle").textContent === "AGORA"')
        check('ville du propriétaire importée et rattachée au compte', page.inner_text('#cityTitle') == 'AGORA')
        n0 = page.locator('#rows .row-btn').count()
        dock_new(page); page.fill('#fName', 'Parcelle en plus'); page.click('[data-act="build"]')
        page.wait_for_timeout(300)
        check('propriétaire : parcelle au-delà des gratuites construite sans paiement', page.locator('#rows .row-btn').count() == n0 + 1, f'{n0} -> {page.locator("#rows .row-btn").count()}')
        check('propriétaire : bouton sans prix', 'Payer' not in page.inner_text('#context'))
        page.click('#rows .row-btn:has-text("Studio Roblox")')
        page.click('[data-act="specTpl"]')
        check('brief structuré rempli depuis le modèle', page.input_value('#sCta') == 'Jouer sur Roblox')
        page.wait_for_selector('.checks li[data-state="ok"]:has-text("Liens Roblox")')
        check('contrôle : 9 liens Roblox au bon format', page.locator('.checks li:has-text("9 sur 9")').count() >= 1)
        page.fill('#sAud', 'Joueurs Roblox de 9 à 16 ans')
        page.press('#sAud', 'Tab')
        check('le focus reste dans le formulaire après saisie', page.evaluate('document.activeElement.id') == 'sCta')
        bank = page.inner_text('#bankSec')
        check('Banque : sources non reliées « Non connecté »', bank.count('Non connecté') == 4, bank)
        check('Banque : Robux « Non relevé », aucun montant inventé', 'Non relevé' in bank and not re.search(r'\d+\s?(R\$|\$|€)', bank), bank)
        # titre persistant
        page.click('#editCity'); page.fill('#cName', 'AGORA de test'); page.click('#cityForm [type=submit]')
        page.reload(); page.wait_for_function('document.getElementById("cityTitle").textContent === "AGORA de test"')
        check('titre de la ville persistant après rechargement', True)
        page.click('#rows .row-btn:has-text("Studio Roblox")')
        check('brief de la vitrine persistant après rechargement', page.input_value('#sAud') == 'Joueurs Roblox de 9 à 16 ans')
        page.click('a:has-text("Ouvrir la vitrine")')
        page.wait_for_selector('.card .play')
        cards = page.locator('.card')
        check('vitrine : 9 jeux publiés', cards.count() == 9, str(cards.count()))
        hrefs = page.eval_on_selector_all('.card .play', 'els => els.map(e => e.href)')
        check('vitrine : chaque « Jouer » pointe vers roblox.com/games/…', all(re.match(r'https://www\.roblox\.com/games/\d+', h) for h in hrefs), str(hrefs))
        check('vitrine : jeux non publiés sans lien', page.locator('.soon a').count() == 0 and page.locator('.soon li').count() == 3)
        page.click('[data-filter="Évolution"]')
        check('vitrine : filtre par genre', page.inner_text('#count') == '4 jeux', page.inner_text('#count'))
        page.click('.card-open >> nth=0')
        page.wait_for_selector('#sheet[open] .btn-main')
        check('vitrine : fiche avec action principale', 'Jouer sur Roblox' in page.inner_text('#sheet'))
        page.keyboard.press('Escape'); page.wait_for_timeout(300)
        check('vitrine : Échap ferme la fiche et rend le focus', not page.evaluate('document.getElementById("sheet").open') and page.evaluate('document.activeElement.classList.contains("card-open")'))
        check('propriétaire : aucune requête Supabase/Stripe', not page.forbidden, str(page.forbidden))
        ctx.close()

        # 2. Deuxième compte dans le même navigateur : il ne voit pas la ville du premier
        ctx, page = new_page(b, viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
        page.goto(BASE + 'app.html?env=test')
        login(page, 'proprietaire@agora.test')
        page.wait_for_function('document.getElementById("cityTitle").textContent === "AGORA"')
        page.evaluate('window.AgoraEnv.backend.auth.signOut()'); page.reload()
        login(page, 'invite@agora.test')
        page.wait_for_timeout(400)
        check('autre compte : ville distincte', page.inner_text('#cityTitle') == 'Ma ville', page.inner_text('#cityTitle'))
        check('autre compte : aucun projet du propriétaire', page.locator('#rows .row-btn:has-text("Studio Roblox")').count() == 0)
        # parcelles 2 et 3 gratuites, la 4e serait payante : en test, aucune redirection
        for i in range(2):
            dock_new(page); page.click('[data-act="build"]'); page.wait_for_timeout(200)
        dock_new(page); url = page.url; page.click('[data-act="build"]'); page.wait_for_timeout(300)
        check('autre compte : 4e parcelle sans redirection vers un paiement', page.url == url and 'Paiement désactivé' in page.inner_text('#live'), page.inner_text('#live'))
        page.goto(BASE + 'vitrine.html?parcel=2')
        page.wait_for_selector('.empty')
        check('vitrine d’une parcelle sans brief : message clair, pas de données', 'pas encore prête' in page.inner_text('.empty'))
        check('autre compte : aucune requête Supabase/Stripe', not page.forbidden, str(page.forbidden))
        ctx.close()
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
