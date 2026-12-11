"""Recette de l'aperçu privé : Boutique → Scripteur → vrai script Claude importé → accepté après rechargement.

Deux usages :

  python3 tests/ville/recette_apercu.py --local
      Simule un aperçu : le navigateur résout « apercu-local.vercel.app » vers un serveur local.
      Vérifie que l'environnement de test est imposé (même avec ?env=prod), puis le parcours complet.
      Les étapes d'authentification Vercel sont marquées « non exécutées ».

  APERCU_URL=https://<aperçu>.vercel.app  VERCEL_SHARE_URL=<lien de partage temporaire>  python3 tests/ville/recette_apercu.py
      Sur un vrai aperçu protégé : 1) déconnecté → refus Vercel attendu ; 2) connecté par le lien de partage
      (cookie posé par Vercel) → la ville s'ouvre ; 3) le parcours. Le lien n'est jamais affiché ni écrit.

Le script Claude importé est docs/recette/boutique-scripteur/essai-reel/reponse-claude.md (brief fictif Okeysho).
Aucune donnée réelle : comptes fictifs @agora.test, stockage du navigateur de test.
"""
import io, json, os, re, sys, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, PORT, CHROME, login, dock_new, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'apercu-prive')
BRIEF = json.load(open(os.path.join(HERE, 'fixtures', 'okeysho-brief.json')))
REPLY = open(os.path.join(ROOT, 'docs', 'recette', 'boutique-scripteur', 'essai-reel', 'reponse-claude.md')).read()
LOCAL = '--local' in sys.argv
STEPS = []

def step(name, state, detail=''):
    STEPS.append({'étape': name, 'état': state, 'détail': detail})
    print(f'[{state}] {name}' + (f' — {detail}' if detail else ''))

def shot(page, name):
    os.makedirs(OUT, exist_ok=True)
    page.wait_for_timeout(250)
    page.evaluate("() => { const b = document.getElementById('scrBox'); if (b) b.scrollIntoView({ block: 'start' }); }")
    page.wait_for_timeout(150)
    from PIL import Image
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80)

def serve_tls():
    import ssl, subprocess, tempfile, threading, functools, http.server, socketserver
    d = tempfile.mkdtemp(prefix='apercu-tls-')
    subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=apercu-local.vercel.app',
                    '-keyout', d + '/k.pem', '-out', d + '/c.pem'], check=True, capture_output=True)
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    h = functools.partial(Quiet, directory=os.path.join(ROOT, 'public'))
    socketserver.TCPServer.allow_reuse_address = True
    s = socketserver.TCPServer(('127.0.0.1', 0), h)
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(d + '/c.pem', d + '/k.pem')
    s.socket = c.wrap_socket(s.socket, server_side=True)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, s.server_address[1]

def logged_out_check(base):
    req = urllib.request.Request(base + '/ville/app.html', headers={'User-Agent': 'agora-recette'})
    try:
        r = urllib.request.urlopen(req, timeout=15); code, body = r.status, r.read(4000).decode('utf8', 'ignore')
    except urllib.error.HTTPError as e:
        code, body = e.code, e.read(4000).decode('utf8', 'ignore')
    refused = code in (401, 403) or 'vercel.com/login' in body or 'Authentication Required' in body
    check('déconnecté : l’aperçu refuse l’accès', refused, f'HTTP {code}')
    step('Authentification — déconnecté', 'vérifiée' if refused else 'ÉCHEC', f'HTTP {code}')

def parcours(page, base):
    page.goto(base + '/ville/app.html?env=prod')  # ?env=prod doit être ignoré sur un aperçu
    page.wait_for_selector('#envNote:not([hidden])')
    forced = page.evaluate('window.AgoraEnv.test && window.AgoraEnv.preview')
    check('aperçu : environnement de test imposé malgré ?env=prod', forced and 'Aperçu privé' in page.inner_text('#envNote'))
    step('Aperçu isolé de la production (test imposé)', 'vérifiée' if forced else 'ÉCHEC')
    login(page, 'okeysho-apercu@agora.test'); page.wait_for_timeout(300)
    dock_new(page); page.fill('#fName', BRIEF['shop']); page.fill('#fBrief', BRIEF['brief']); page.click('[data-act="build"]')
    page.wait_for_timeout(300); page.click('#rows .row-btn:has-text("Okeysho")'); page.wait_for_selector('#scrBox')
    ok = page.locator('#rows .row-btn:has-text("Okeysho")').count() == 1
    check('boutique créée depuis le brief', ok); step('Création de la boutique', 'vérifiée' if ok else 'ÉCHEC')
    page.fill('#jReq', BRIEF['request']); page.click('[data-act="jobNew"]'); page.wait_for_selector('.job[data-status="bloque"]')
    shot(page, '1-commande')
    page.fill('#jPaste', REPLY); page.click('[data-act="jobPaste"]'); page.wait_for_selector('.job[data-status="rendu"]')
    manual = page.locator('.job-src[data-channel="manuel"]').count() == 1 and page.locator('.job-warn').count() == 0
    check('vrai script Claude importé, provenance « passation manuelle », 5 sections', manual)
    step('Import du script rédigé dans Claude (abonnement, sans API)', 'vérifiée' if manual else 'ÉCHEC')
    shot(page, '2-script-importe')
    page.click('[data-act="jobAccept"]'); page.wait_for_selector('.job[data-status="accepte"]')
    page.reload(); page.wait_for_timeout(400); page.click('#rows .row-btn:has-text("Okeysho")'); page.wait_for_selector('#scrBox')
    kept = 'Accepté le' in page.inner_text('.job')
    check('acceptation conservée après rechargement', kept); step('Acceptation après rechargement', 'vérifiée' if kept else 'ÉCHEC')
    shot(page, '3-accepte-apres-rechargement')

def main():
    srv = None
    with sync_playwright() as p:
        if LOCAL:
            srv, port = serve_tls()  # *.vercel.app est en HSTS : https obligatoire, certificat local jetable
            base = f'https://apercu-local.vercel.app:{port}'
            b = p.chromium.launch(executable_path=CHROME, args=['--host-resolver-rules=MAP apercu-local.vercel.app 127.0.0.1', '--no-proxy-server'])
            ctx = b.new_context(viewport={'width': 1440, 'height': 900}, ignore_https_errors=True)
            step('Authentification — déconnecté', 'non exécutée', 'simulation locale : pas de protection Vercel')
            step('Authentification — connecté', 'non exécutée', 'simulation locale')
        else:
            base = os.environ['APERCU_URL'].rstrip('/')
            share = os.environ.get('VERCEL_SHARE_URL')
            logged_out_check(base)
            b = p.chromium.launch(executable_path=CHROME)
            ctx = b.new_context(viewport={'width': 1440, 'height': 900})
            if not share:
                step('Authentification — connecté', 'non exécutée', 'VERCEL_SHARE_URL absent'); return finish(b, srv)
            page = ctx.new_page(); page.goto(share)  # Vercel pose le cookie puis redirige
            page.goto(base + '/ville/app.html'); ok = page.locator('#accountBtn').count() == 1
            check('connecté : la ville s’ouvre', ok); step('Authentification — connecté', 'vérifiée' if ok else 'ÉCHEC')
            page.close()
        ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
        page = ctx.new_page(); page.on('dialog', lambda d: d.accept())
        bad = []
        page.on('request', lambda r: bad.append(r.url) if re.search(r'supabase\.co|stripe\.com|anthropic\.com|openai\.com', r.url) else None)
        parcours(page, base)
        check('aucune requête Supabase, Stripe ni API d’IA', not bad, str(bad))
        finish(b, srv)

def finish(b, srv):
    b.close()
    if srv: srv.shutdown()
    os.makedirs(OUT, exist_ok=True)
    json.dump({'mode': 'local' if LOCAL else 'aperçu', 'étapes': STEPS}, open(os.path.join(OUT, 'etat-recette.json'), 'w'), ensure_ascii=False, indent=2)
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
