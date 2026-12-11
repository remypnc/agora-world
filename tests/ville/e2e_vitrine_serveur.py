"""Vitrine du modèle sans IA conservée par un serveur ÉPHÉMÈRE LOCAL : second navigateur et contrôle propriétaire.

Lancer : python3 tests/ville/e2e_vitrine_serveur.py
- démarre server/vitrine-store/server.mjs sur 127.0.0.1 (dossier temporaire), comptes de test @agora.test ;
- navigateur 1 (compte A) construit la vitrine ; navigateur 2, distinct (profil neuf), compte A : la retrouve,
  même après rechargement et après redémarrage du serveur ; compte B : refusé (404) ;
- aucune requête vers Supabase, Stripe ou une IA. Captures et SHA dans docs/recette/vitrine-serveur/.
Rien ici n'est un service réel : c'est un contrat de persistance testé en local.
"""
import io, json, os, re, subprocess, sys, tempfile, time
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, PORT, CHROME, login, dock_new, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'vitrine-serveur')
ORIGIN = f'http://127.0.0.1:{PORT}'
STORE_PORT = 8799
NAME, BRIEF = 'Atelier Minute', 'Projet inventé pour la recette. Location d’outils de bricolage entre voisins, avec retrait près de chez soi.'
FORBID = re.compile(r'supabase\.co|stripe\.com|anthropic\.com|openai\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com')

def start_store(d):
    p = subprocess.Popen(['node', 'server/vitrine-store/server.mjs', '--origin', ORIGIN, '--port', str(STORE_PORT), '--dir', d], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    line = p.stdout.readline(); assert 'Serveur éphémère LOCAL' in line, line
    return p

def count(d):
    f = os.path.join(d, 'vitrines.json')
    return len(json.load(open(f))['vitrines']) if os.path.exists(f) else 0

def webp(data, name):
    from PIL import Image
    Image.open(io.BytesIO(data)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def browser(p):
    b = p.chromium.launch(executable_path=CHROME)  # chaque appel = un navigateur distinct, profil neuf
    ctx = b.new_context(viewport={'width': 1440, 'height': 900})
    ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    page = ctx.new_page(); page.forbidden = []
    page.on('request', lambda r: page.forbidden.append(r.url) if FORBID.search(r.url) else None)
    page.on('dialog', lambda d: d.accept())
    return b, page

def main():
    os.makedirs(OUT, exist_ok=True)
    d = tempfile.mkdtemp(prefix='agora-vitrines-')
    srv, store = serve(), start_store(d)
    store_url = f'http://127.0.0.1:{STORE_PORT}'
    sha = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    try:
        with sync_playwright() as p:
            # Navigateur 1, compte A : construire
            b1, a = browser(p)
            a.goto(BASE + 'app.html?env=test&vitrineStore=' + store_url); login(a, 'proprio@agora.test'); a.wait_for_timeout(300)
            dock_new(a); a.fill('#fName', NAME); a.fill('#fBrief', BRIEF); a.click('[data-act="build"]'); a.wait_for_timeout(300)
            a.click(f'#rows .row-btn:has-text("{NAME}")')
            a.click('[data-act="buildSite"]'); a.wait_for_selector('[data-act="buildSiteGo"]')
            a.click('[data-act="buildSiteCancel"]'); a.wait_for_timeout(300)
            check('Annuler : rien sur le serveur', count(d) == 0)
            a.click('[data-act="buildSite"]'); a.click('[data-act="buildSiteGo"]'); a.wait_for_selector('[data-vitrine-remote]')
            remote = a.get_attribute('[data-vitrine-remote]', 'href')
            check('vitrine copiée sur le serveur de recette (1 vitrine)', count(d) == 1, remote)
            check('mode local intact : la vitrine est aussi dans le navigateur 1', a.locator('[data-vitrine-link]').count() == 1 or a.evaluate("Object.keys(localStorage).some(k => k.startsWith('agora-test:agora-sites:'))"))
            a.evaluate("() => document.getElementById('bOut').scrollIntoView({ block: 'center' })"); a.wait_for_timeout(150)
            webp(a.screenshot(), '1-navigateur1-construite')
            hash1 = json.load(open(os.path.join(d, 'vitrines.json')))['vitrines'].popitem()[1]['htmlHash']
            forbidden = list(a.forbidden); b1.close()

            # Navigateur 2 (distinct), même propriétaire : retrouve la vitrine
            b2, bp = browser(p)
            bp.goto(BASE + 'app.html?env=test'); login(bp, 'proprio@agora.test'); bp.wait_for_timeout(300)
            check('navigateur 2 : aucune vitrine dans son stockage local (ce n’est pas le localStorage qui la transporte)', not bp.evaluate("Object.keys(localStorage).some(k => k.startsWith('agora-test:agora-sites:'))"))
            bp.goto(remote); bp.wait_for_selector('iframe')
            ok = NAME in bp.frame_locator('iframe').locator('h1').inner_text() and bp.get_attribute('iframe', 'data-html-hash') == hash1
            check('navigateur 2, même compte : vitrine retrouvée, identique', ok)
            webp(bp.screenshot(), '2-navigateur2-meme-compte')
            bp.reload(); bp.wait_for_selector('iframe')
            check('navigateur 2 : toujours là après rechargement', bp.get_attribute('iframe', 'data-html-hash') == hash1)
            # Redémarrage du serveur : les vitrines restent, la session est renouvelée
            store.terminate(); store.wait(); store = start_store(d)
            bp.reload(); bp.wait_for_selector('iframe')
            check('après redémarrage du serveur : vitrine conservée', bp.get_attribute('iframe', 'data-html-hash') == hash1)
            # Autre compte dans ce navigateur : refusé par le serveur
            bp.goto(BASE + 'app.html?env=test'); bp.evaluate('window.AgoraEnv.backend.auth.signOut()'); bp.reload()
            login(bp, 'autre@agora.test'); bp.wait_for_timeout(300)
            bp.goto(remote); bp.wait_for_selector('#msg:has-text("introuvable")')
            check('autre compte : refusé par le serveur (404)', bp.get_attribute('.etat', 'data-etat') == 'introuvable')
            webp(bp.screenshot(), '3-autre-compte-refuse')
            forbidden += bp.forbidden; b2.close()
            check('aucune requête Supabase, Stripe ni IA', not forbidden, str(forbidden))
    finally:
        store.terminate(); srv.shutdown()
    json.dump({'commit': sha, 'serveur': 'éphémère local 127.0.0.1:%d (dossier temporaire)' % STORE_PORT,
               'lien': remote.replace(BASE.rsplit('/ville/', 1)[0], '<origine>') if 'remote' in dir() else None},
              open(os.path.join(OUT, 'preuve.json'), 'w'), ensure_ascii=False, indent=2)
    bad = [r for r in results if not r[1]]
    print(f'\ncommit {sha} · {len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
