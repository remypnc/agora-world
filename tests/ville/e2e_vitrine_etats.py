"""Vitrine privée qui ne s'ouvre pas : trois états distincts, retour à la parcelle, rien de révélé à un autre compte.

Lancer : python3 tests/ville/e2e_vitrine_etats.py   (Chrome local, 1440 et 390)
- connexion : aucune session → « Se connecter », puis la parcelle se rouvre après la connexion ;
- introuvable : autre compte = même écran (au caractère près) qu'un lien inexistant ;
- reseau : session illisible (mode local) ou serveur de recette local qui ne répond pas → « Réessayer » ;
- le mode local s'ouvre toujours pour le propriétaire. Aucun Supabase, Stripe ni IA ; aucun service en ligne.
Le serveur de recette n'est démarré qu'en local (127.0.0.1) pour obtenir un vrai 404 « autre compte ».
"""
import io, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, PORT, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'vitrine-etats')
ORIGIN = f'http://127.0.0.1:{PORT}'
DEAD_PORT = 8796  # aucun serveur de recette sur ce port : état « connexion impossible »
NAME, BRIEF = 'Atelier Minute', 'Projet inventé pour la recette. Location d’outils de bricolage entre voisins.'
AI = re.compile(r'anthropic\.com|openai\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com')
def cut(route):
    resp = route.fetch()
    route.fulfill(status=200, body=resp.text() + CUT, headers={'content-type': 'application/javascript; charset=utf-8'})

CUT = "\n;(function(){ var E = window.AgoraEnv; if (E && E.backend) E.backend.auth.getUser = function () { return Promise.reject(new Error('coupure simulée')); }; })();"

def webp(page, name):
    from PIL import Image
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def etat(page):
    page.wait_for_selector('.etat, iframe', timeout=12000)
    return page.get_attribute('.etat', 'data-etat') if page.locator('.etat').count() else 'vitrine'

def layout_ok(page):
    return page.evaluate("""() => {
      const w = document.documentElement.scrollWidth <= innerWidth + 1;
      const b = [...document.querySelectorAll('.etat-a a, .etat-a button')].every(x => { const r = x.getBoundingClientRect(); return r.height >= 44 && r.right <= innerWidth && r.left >= 0; });
      const c = document.querySelector('.etat').getBoundingClientRect();
      const k = document.querySelector('.etat-k'); return w && b && c.top >= 0 && c.bottom <= innerHeight - 34 && k.getBoundingClientRect().height < 24; }""")

def sign_out(page):
    page.goto(BASE + 'app.html?env=test'); page.evaluate('window.AgoraEnv.backend.auth.signOut()'); page.reload(); page.wait_for_timeout(300)

def panel_parcel(page):
    page.wait_for_timeout(600)
    return page.evaluate("() => { const a = document.getElementById('app'); const h = document.querySelector('.ctx-head h2'); return { open: !a.classList.contains('closed'), name: h ? h.textContent : '' }; }")

def run(p, w, h, mob):
    tag = str(w)
    b = p.chromium.launch(executable_path=CHROME)
    ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    ai = []; page.on('request', lambda r: ai.append(r.url) if AI.search(r.url) else None)

    # Propriétaire : une parcelle, une vitrine du modèle (mode local par défaut) ; copie sur le serveur local à part
    page.goto(BASE + 'app.html?env=test'); login(page, f'proprio-{tag}@agora.test'); page.wait_for_timeout(300)
    dock_new(page); page.fill('#fName', NAME); page.fill('#fBrief', BRIEF); page.click('[data-act="build"]'); page.wait_for_timeout(300)
    if page.evaluate('document.getElementById("app").classList.contains("closed")'): page.click('#panelOpen')
    page.click(f'#rows .row-btn:has-text("{NAME}")')
    page.click('[data-act="buildSite"]'); page.click('[data-act="buildSiteGo"]'); page.wait_for_selector('[data-vitrine-new]')
    local_url = page.get_attribute('[data-vitrine-new]', 'href') if page.locator('[data-vitrine-new]').count() else page.get_attribute('[data-vitrine-link]', 'href')
    pid = re.search(r'parcelle=([\w-]+)', local_url).group(1)
    check(f'[{tag}] les liens de vitrine portent la parcelle', 'parcelle=' in local_url)

    # Mode local préservé : le propriétaire ouvre la vitrine
    page.goto(local_url)
    check(f'[{tag}] mode local : la vitrine s’ouvre pour le propriétaire', etat(page) == 'vitrine')

    # Connexion impossible (mode local) : session illisible → Réessayer, puis retour à la parcelle
    page.route('**/ville/env.js', cut)
    page.goto(local_url)
    check(f'[{tag}] session illisible : « Connexion impossible »', etat(page) == 'reseau' and 'Réessayer' in page.inner_text('.etat'))
    check(f'[{tag}] mise en page de l’état (pas de débordement, boutons ≥ 44 px)', layout_ok(page))
    webp(page, f'{tag}-reseau')
    page.unroute('**/ville/env.js')
    page.click('[data-action="reessayer"]')
    check(f'[{tag}] Réessayer : la vitrine s’ouvre une fois la session lisible', etat(page) == 'vitrine')
    page.route('**/ville/env.js', cut)
    page.goto(local_url); etat(page); page.unroute('**/ville/env.js')
    page.click('[data-action="retour"]'); page.wait_for_url(re.compile(r'app\.html'))
    st = panel_parcel(page)
    check(f'[{tag}] « Retour à la parcelle » rouvre la parcelle', st['open'] and NAME in st['name'], str(st))
    check(f'[{tag}] le paramètre parcelle est retiré après usage', 'parcelle=' not in page.url)
    webp(page, f'{tag}-retour-parcelle')

    # Connexion impossible (serveur de recette local arrêté)
    # serveur de recette arrêté, avec une session de recette (jeton factice) : la lecture échoue
    page.evaluate("localStorage.setItem('agora-test:recette-jeton', '0'.repeat(64))")
    page.goto(BASE + f'site.html?env=test&recette=http%3A%2F%2F127.0.0.1%3A{DEAD_PORT}&remote=srv-00000000&parcelle={pid}')
    check(f'[{tag}] serveur de recette arrêté : « Connexion impossible »', etat(page) == 'reseau')
    page.evaluate("() => { sessionStorage.removeItem('agora-recette'); localStorage.removeItem('agora-test:recette-jeton'); }")  # retour au mode local

    # Non connecté : Se connecter, puis la parcelle se rouvre après la connexion
    sign_out(page)
    page.goto(local_url)
    check(f'[{tag}] sans session : « Connectez-vous »', etat(page) == 'connexion' and 'Se connecter' in page.inner_text('.etat'))
    check(f'[{tag}] mise en page « connexion »', layout_ok(page))
    webp(page, f'{tag}-connexion')
    page.click('[data-action="retour"]'); page.wait_for_url(re.compile(r'app\.html'))
    login(page, f'proprio-{tag}@agora.test')
    st = panel_parcel(page)
    check(f'[{tag}] après connexion, la parcelle s’ouvre', st['open'] and NAME in st['name'], str(st))

    # Autre compte : même écran qu'un lien inexistant (local et serveur local)
    sign_out(page); login(page, f'autre-{tag}@agora.test'); page.wait_for_timeout(300)
    page.goto(local_url); etat(page); a = page.inner_html('#msg'); ta = page.title()
    page.goto(re.sub(r'local=loc-[0-9a-f]{8}', 'local=loc-00000000', local_url)); etat(page); b_ = page.inner_html('#msg'); tb = page.title()
    check(f'[{tag}] autre compte (local) : « Vitrine introuvable »', 'data-etat="introuvable"' in a)
    check(f'[{tag}] autre compte (local) : écran identique à un lien inexistant', a == b_ and ta == tb)
    webp(page, f'{tag}-introuvable')
    # le cas « autre compte » côté serveur (vrai 404) est couvert par e2e_parcours_recette.py, avec connexion réelle
    page.click('[data-action="retour"]'); page.wait_for_url(re.compile(r'app\.html'))
    st = panel_parcel(page)
    check(f'[{tag}] retour pour l’autre compte : rien de la parcelle d’autrui', NAME not in st['name'] and NAME not in page.inner_text('body'), str(st))

    check(f'[{tag}] aucune requête Supabase, Stripe ni IA', not page.forbidden and not ai, str(page.forbidden + ai))
    b.close()

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    try:
        with sync_playwright() as p:
            for w, h, mob in [(1440, 900, False), (390, 844, True)]:
                run(p, w, h, mob)
    finally:
        srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
