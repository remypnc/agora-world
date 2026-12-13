"""Parcours privé de bout en bout, deux comptes de recette séparés, connexion réelle par code.

Lancer : python3 tests/ville/e2e_parcours_recette.py
- démarre server/recette/server.mjs (127.0.0.1, dossier temporaire HORS du dépôt) : comptes « proprietaire » (A) et
  « second » (B) générés au démarrage, codes à 6 chiffres déposés dans la boîte locale du serveur ;
- chaque connexion passe par le vrai formulaire de la ville : adresse → code demandé → code lu dans la boîte
  (comme on lirait un e-mail) → vérifié par le serveur. Le code n'est jamais affiché, imprimé ni capturé ;
- A (profil 1) : crée une boutique, lui affecte un Wonq, construit la vitrine du modèle sans IA ;
- A (profil 2, navigateur neuf) : retrouve la boutique, le Wonq et la vitrine, aussi après rechargement ;
- A (profil 1, suite) : modifie une phrase du brief et reconstruit : même lien (serveur et local), nouveau contenu
  après rechargement, ancienne version absente, aucun doublon, lecture serveur en no-store ;
- B (profil 3) : sa propre boutique fonctionne (Wonq, vitrine) et il ne voit ni la boutique ni la vitrine de A.
Aucun Supabase, Stripe, OAuth ni IA ; aucun service en ligne.
"""
import io, json, os, re, subprocess, sys, tempfile, time
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, PORT, CHROME, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'parcours-recette')
ORIGIN = f'http://127.0.0.1:{PORT}'
RPORT = 8790
SHOP_A = 'Atelier A (recette)'
FX = json.load(open(os.path.join(HERE, '..', 'fixtures', 'scripteur-recette.json')))  # rendu de test local, jamais une IA
REQ_A, REQ_PENDING = 'Script de 30 s pour présenter l’atelier du samedi matin.', 'Script court pour annoncer la boutique.'
OLD, NEW = 'location d’outils entre voisins', 'ateliers de réparation le samedi matin'  # phrase du brief avant / après reprise
FORBID = re.compile(r'supabase\.co|stripe\.com|anthropic\.com|openai\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com|accounts\.google\.com/o/oauth')

class Recette:
    def __init__(self):
        self.dir = tempfile.mkdtemp(prefix='agora-recette-')
        assert not os.path.abspath(self.dir).startswith(ROOT)
        self.start()
        self.accounts = {a['role']: a for a in json.load(open(os.path.join(self.dir, 'comptes.json')))}
        self.url = f'http://127.0.0.1:{RPORT}'
    def start(self):
        self.p = subprocess.Popen(['node', 'server/recette/server.mjs', '--origin', ORIGIN, '--port', str(RPORT), '--dir', self.dir], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.banner = self.p.stdout.readline() + self.p.stdout.readline()
        assert 'Serveur de recette LOCAL' in self.banner
    def code(self, role):
        f = os.path.join(self.dir, 'boite', role + '.code')
        for _ in range(50):
            if os.path.exists(f) and os.path.getmtime(f) >= self.asked - 1: return open(f).read().strip()
            time.sleep(0.1)
        raise RuntimeError('aucun code reçu')
    def data(self):
        f = os.path.join(self.dir, 'donnees.json')
        return json.load(open(f)) if os.path.exists(f) else {'cities': {}, 'vitrines': {}}
    def stop(self):
        self.p.terminate(); self.p.wait()

def webp(page, name):
    from PIL import Image
    # l'adresse de recette (bouton de compte, champs de connexion) est masquée sur toutes les captures
    shot = page.screenshot(mask=[page.locator('#accountBtn'), page.locator('#authEmail'), page.locator('#authCode')], mask_color='#111')
    Image.open(io.BytesIO(shot)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def profile(p, w=1440, h=900, mob=False):
    b = p.chromium.launch(executable_path=CHROME)  # chaque appel : un navigateur et un profil neufs
    ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
    page = ctx.new_page(); page.bad = []
    page.on('request', lambda r: page.bad.append(r.url) if FORBID.search(r.url) else None)
    return b, page

def sign_in(page, R, role, tag):
    email = R.accounts[role]['email']
    page.click('#accountBtn'); page.wait_for_selector('#authDlg[open]')
    page.fill('#authEmail', email)
    R.asked = time.time(); page.click('#authSubmit'); page.wait_for_selector('#otpRow:not([hidden])')
    code = R.code(role)
    shown = code in page.inner_text('body') or not page.is_hidden('#testInbox')
    page.fill('#authCode', code); page.click('#authSubmit')
    page.wait_for_function('document.getElementById("accountBtn").textContent.indexOf("Se connecter") < 0', timeout=10000)
    check(f'[{tag}] connexion par code vérifié côté serveur, code jamais affiché', not shown and page.locator('#authDlg[open]').count() == 0)
    page.wait_for_timeout(500)

def open_shop(page, name):
    if page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(250)
    page.click(f'#rows .row-btn:has-text("{name}")'); page.wait_for_selector('#crewOpen')

def create_real(page, name, brief):
    """Crée la parcelle réelle (offerte) du compte par le formulaire normal ; « Ma boutique » n'est qu'un décor."""
    if page.viewport_size['width'] <= 820 and page.evaluate('!document.getElementById("app").classList.contains("closed")') and page.is_visible('#panelClose'):
        page.click('#panelClose')
    page.click('#dockNew'); page.wait_for_selector('#fName')
    page.fill('#fName', name); page.fill('#fBrief', brief)
    page.wait_for_selector('[data-act="build"]:not([disabled])'); page.click('[data-act="build"]')
    page.wait_for_timeout(3000)  # chantier → ouverte (minuterie existante)

def team(page): return [t.split('\n')[0] for t in page.locator('#context .crew-chip').all_inner_texts()]

def ask_scripteur(page, text):
    """Remplit la demande une fois la fiche du Scripteur chargée (un nouveau rendu du panneau remet le texte par défaut)."""
    page.wait_for_selector('#scrBox [data-act="jobNew"]'); page.wait_for_load_state('networkidle'); page.wait_for_timeout(200)
    for _ in range(5):
        page.fill('#jReq', text); page.wait_for_timeout(150)
        if page.input_value('#jReq') == text: break
    page.click('[data-act="jobNew"]')

def wait_saved(R, uid, pred, what):
    for _ in range(60):
        c = R.data()['cities'].get(uid)
        if c and pred(c['data']): return True
        time.sleep(0.2)
    return False

def main():
    os.makedirs(OUT, exist_ok=True)
    srv, R = serve(), Recette()
    A, B = R.accounts['proprietaire'], R.accounts['second']
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            # ---------- A, profil 1 : créer une boutique, affecter un Wonq, construire la vitrine ----------
            b1, a1 = profile(p)
            a1.goto(app); a1.wait_for_timeout(400)
            check('[A1] mode recette : l’ancien code à l’écran est désactivé', a1.evaluate('!!(window.AgoraEnv.recette && window.AgoraEnv.backend.recette)'))
            sign_in(a1, R, 'proprietaire', 'A1')
            if a1.evaluate('!document.getElementById("app").classList.contains("closed")') and a1.viewport_size['width'] <= 820: a1.click('#panelClose')
            a1.click('#dockNew'); a1.fill('#fName', SHOP_A); a1.fill('#fBrief', 'Projet inventé pour la recette : ' + OLD + '.'); a1.click('[data-act="build"]')
            a1.wait_for_timeout(3000)  # chantier → ouverte (minuterie existante)
            open_shop(a1, SHOP_A)
            a1.click('#crewOpen'); a1.click('#crewList .crew-opt:has-text("Plume")'); a1.click('#crewOk'); a1.wait_for_timeout(300)
            check('[A1] Wonq affecté à la boutique', team(a1) == ['Plume'], str(team(a1)))
            a1.click('[data-act="buildSite"]'); a1.wait_for_selector('[data-act="buildSiteGo"]')
            check('[A1] mode par défaut : modèle sans IA', a1.is_checked('input[name="siteMode"][value="modele"]'))
            a1.click('[data-act="buildSiteGo"]'); a1.wait_for_selector('[data-vitrine-remote]', timeout=10000)
            remote = a1.get_attribute('[data-vitrine-remote]', 'href')
            ok = wait_saved(R, A['id'], lambda d: any(p_['name'] == SHOP_A and (p_.get('vitrine') or {}).get('remoteId') for p_ in d['parcels'])
                            and any(r['name'] == 'Plume' and r['parcel'] == next(p_['id'] for p_ in d['parcels'] if p_['name'] == SHOP_A) for r in d['residents']), 'ville A')
            check('[A1] ville, Wonq et vitrine enregistrés sur le serveur pour A', ok)
            vid = re.search(r'remote=(srv-[0-9a-f]{8})', remote).group(1)
            vhash = R.data()['vitrines'][vid]['htmlHash']
            check('[A1] vitrine du serveur appartient à A', R.data()['vitrines'][vid]['owner'] == A['id'])
            a1.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); a1.wait_for_timeout(200)
            webp(a1, 'A1-boutique-equipe')
            a1.evaluate("() => document.querySelector('[data-vitrine-remote]').scrollIntoView({ block: 'center' })"); a1.wait_for_timeout(200)
            webp(a1, 'A1-vitrine-construite')

            # ---------- A, profil 1 : reprise d'une vitrine déjà construite (brief modifié, même vitrine) ----------
            local1 = a1.get_attribute('[data-vitrine-link]', 'href')
            check('[A1] première vitrine : ancienne phrase présente', OLD in R.data()['vitrines'][vid]['html'])
            a1.fill('#pBrief', 'Projet inventé pour la recette : ' + NEW + '.'); a1.dispatch_event('#pBrief', 'change'); a1.wait_for_timeout(300)
            a1.click('[data-act="buildSite"]'); a1.wait_for_selector('[data-act="buildSiteGo"]')
            check('[A1] reprise : toujours le modèle sans IA par défaut', a1.is_checked('input[name="siteMode"][value="modele"]'))
            a1.click('[data-act="buildSiteGo"]')
            for _ in range(50):
                if R.data()['vitrines'][vid]['htmlHash'] != vhash: break
                time.sleep(0.2)
            a1.wait_for_selector('[data-vitrine-remote]', timeout=10000)
            v2 = R.data()['vitrines'][vid]
            check('[A1] reprise : même vitrine réécrite, pas de doublon', v2['htmlHash'] != vhash and [k for k, v in R.data()['vitrines'].items() if v['owner'] == A['id']] == [vid])
            check('[A1] reprise : même lien serveur et même lien local', a1.get_attribute('[data-vitrine-remote]', 'href') == remote and a1.get_attribute('[data-vitrine-link]', 'href') == local1)
            check('[A1] reprise : nouvelle phrase enregistrée, ancienne disparue', NEW in v2['html'] and OLD not in v2['html'])
            vhash = v2['htmlHash']
            caches = []
            a1.on('response', lambda r: caches.append(r.headers.get('cache-control')) if '/vitrines/' in r.url and r.request.method == 'GET' else None)
            for label, url in (('lien serveur', remote), ('lien local', local1)):
                a1.goto(url); a1.wait_for_selector('iframe', timeout=10000)
                t1 = a1.frame_locator('iframe').locator('body').inner_text()
                a1.reload(); a1.wait_for_selector('iframe')
                t2 = a1.frame_locator('iframe').locator('body').inner_text()
                check(f'[A1] reprise ({label}) : nouveau contenu après rechargement, ancien absent', all(NEW in t and OLD not in t for t in (t1, t2)) and a1.get_attribute('iframe', 'data-html-hash') == vhash)
            check('[A1] le serveur interdit la mise en cache de la vitrine (no-store)', caches and all(c == 'no-store' for c in caches), str(caches))

            # ---------- A, profil 1 : commandes Scripteur, puis la ville est fermée ----------
            a1.goto(app); a1.wait_for_timeout(600); open_shop(a1, SHOP_A)
            a1.evaluate('fx => { window.AgoraTestFixture = { text: fx }; }', FX['text'])  # canal test, affiché comme fixture
            ask_scripteur(a1, REQ_A); a1.wait_for_selector('.job[data-status="rendu"]')
            a1.evaluate('() => { delete window.AgoraTestFixture; }')
            check('[A1] rendu de test étiqueté, affiché comme fixture et jamais comme IA', FX['label'] in a1.inner_text('#scrBox') and a1.locator('.job-src[data-ai="0"]').count() == 1 and 'pas une réponse d’IA' in a1.inner_text('.job-src'))
            def jobs_of(d, name): return next(p_ for p_ in d['parcels'] if p_['name'] == name).get('jobs') or []
            saved = wait_saved(R, A['id'], lambda d: len(jobs_of(d, SHOP_A)) == 1, 'commandes')
            d0 = R.data()['cities'][A['id']]['data']
            job0 = jobs_of(d0, SHOP_A)[0]
            check('[A1] commande enregistrée sur le serveur (rendu de test)', saved and job0['status'] == 'rendu' and job0['output']['source'] == 'fixture-test' and job0['output']['ai'] is False)
            check('[A1] la commande porte le brief de reprise et la demande saisie', NEW in job0['brief'] and job0['request'] == REQ_A, job0['request'][:60])
            check('[A1] aucune IA ni service externe', not a1.bad and a1.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(a1.bad))
            b1.close()

            # ---------- A, profil 2 (navigateur neuf) : tout est retrouvé ----------
            b2, a2 = profile(p, 390, 844, True)
            a2.goto(app); a2.wait_for_timeout(500)
            check('[A2] profil neuf, non connecté : la boutique de A n’apparaît pas', SHOP_A not in a2.inner_text('body'))
            check('[A2] rien dans le stockage local du navigateur au départ', not a2.evaluate("Object.keys(localStorage).some(k => k.indexOf('agora-sites') >= 0)"))
            sign_in(a2, R, 'proprietaire', 'A2')
            open_shop(a2, SHOP_A)
            check('[A2] même boutique, même Wonq', team(a2) == ['Plume'])
            check('[A2] lien vers la vitrine conservée par le serveur', a2.locator('[data-vitrine-remote-link]').count() == 1)
            a2.reload(); a2.wait_for_timeout(800); open_shop(a2, SHOP_A)
            check('[A2] toujours là après rechargement', team(a2) == ['Plume'] and a2.locator('[data-vitrine-remote-link]').count() == 1)
            a2.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); a2.wait_for_timeout(200)
            webp(a2, 'A2-390-boutique-retrouvee')

            # ---------- A, profil 2 : la commande Scripteur repart de ce qui a été sauvegardé ----------
            a2.evaluate("() => document.getElementById('scrBox').scrollIntoView({ block: 'center' })")
            check('[A2] brief retrouvé à l’identique', a2.input_value('#pBrief') == next(p_ for p_ in R.data()['cities'][A['id']]['data']['parcels'] if p_['name'] == SHOP_A)['brief'] and NEW in a2.input_value('#pBrief'))
            check('[A2] Wonq assigné retrouvé', team(a2) == ['Plume'])
            box = a2.inner_text('#scrBox')
            check('[A2] rendu de test retrouvé : même état, même demande, même texte, toujours étiqueté fixture', a2.locator('.job[data-status="rendu"]').count() == 1 and REQ_A in box and FX['label'] in box and a2.locator('.job-src[data-ai="0"]').count() == 1)
            check('[A2] aucun travail rejoué : aucune fixture dans ce navigateur, rien d’envoyé', a2.evaluate('typeof window.AgoraTestFixture === "undefined" && (window.AgoraTestInvokes || []).length === 0'))
            a2.click('[data-act="jobAccept"]'); a2.wait_for_selector('.job[data-status="accepte"]')
            ok = wait_saved(R, A['id'], lambda d: jobs_of(d, SHOP_A) and jobs_of(d, SHOP_A)[-1]['status'] == 'accepte', 'décision')
            j2 = jobs_of(R.data()['cities'][A['id']]['data'], SHOP_A)
            same = len(j2) == 1 and j2[0]['id'] == job0['id'] and j2[0]['output'] == job0['output'] and j2[0]['briefHash'] == job0['briefHash']
            check('[A2] décision prise sur le rendu sauvegardé : même commande, même rendu, pas de doublon', ok and same and j2[0]['decision']['by'] == A['id'])
            a2.reload(); a2.wait_for_timeout(800); open_shop(a2, SHOP_A)
            check('[A2] après rechargement : script accepté, rendu inchangé', a2.locator('.job[data-status="accepte"]').count() == 1 and FX['label'] in a2.inner_text('#scrBox'))
            # commande suivante laissée en attente (sur la parcelle réelle : « Ma boutique » n'est qu'un décor)
            ask_scripteur(a2, REQ_PENDING); a2.wait_for_selector('.job[data-status="bloque"]')
            saved = wait_saved(R, A['id'], lambda d: len(jobs_of(d, SHOP_A)) == 2 and jobs_of(d, SHOP_A)[-1]['status'] == 'bloque', 'en attente')
            pend0 = jobs_of(R.data()['cities'][A['id']]['data'], SHOP_A)[-1]
            check('[A2] commande en attente enregistrée (sans rendu)', saved and pend0['output'] is None and pend0['request'] == REQ_PENDING)
            a2.goto(remote); a2.wait_for_selector('iframe', timeout=10000)
            body = a2.frame_locator('iframe').locator('body').inner_text()
            check('[A2] vitrine ouverte, version reprise (nouvelle phrase, ancienne absente)', a2.get_attribute('iframe', 'data-html-hash') == vhash and SHOP_A in a2.frame_locator('iframe').locator('h1').inner_text() and NEW in body and OLD not in body)
            a2.reload(); a2.wait_for_selector('iframe')
            body = a2.frame_locator('iframe').locator('body').inner_text()
            check('[A2] après rechargement : toujours la version reprise', a2.get_attribute('iframe', 'data-html-hash') == vhash and NEW in body and OLD not in body)
            webp(a2, 'A2-390-vitrine')
            check('[A2] aucune IA ni service externe', not a2.bad, str(a2.bad))
            b2.close()

            # ---------- B, profil 3 : sa boutique fonctionne, celle de A reste invisible ----------
            # ---------- A, troisième navigateur neuf : la commande en attente est retrouvée telle quelle ----------
            b4, a3 = profile(p, 390, 844, True)
            a3.goto(app); a3.wait_for_timeout(400); sign_in(a3, R, 'proprietaire', 'A3'); open_shop(a3, SHOP_A)
            check('[A3] commande en attente retrouvée telle quelle (en attente d’une IA, même demande, sans rendu)', a3.locator('.job[data-status="bloque"]').count() == 1 and REQ_PENDING in a3.inner_text('#scrBox') and jobs_of(R.data()['cities'][A['id']]['data'], SHOP_A)[-1] == pend0)
            b4.close()

            b3, bp = profile(p)
            bp.goto(app); bp.wait_for_timeout(400)
            sign_in(bp, R, 'second', 'B')
            check('[B] ville de B sans la boutique de A', SHOP_A not in bp.inner_text('#rows'))
            check('[B] aucune commande Scripteur de A dans la ville de B', not any(p_.get('jobs') for p_ in R.data()['cities'].get(B['id'], {'data': {'parcels': []}})['data']['parcels']) and REQ_PENDING not in bp.inner_text('body'))
            create_real(bp, 'Boutique B (recette)', 'Projet inventé pour la recette du compte B.')
            open_shop(bp, 'Boutique B (recette)')
            bp.click('#crewOpen'); bp.click('#crewList .crew-opt:has-text("Encre")'); bp.click('#crewOk'); bp.wait_for_timeout(300)
            check('[B] Wonq affecté à sa boutique', 'Encre' in team(bp), str(team(bp)))
            bp.click('[data-act="buildSite"]'); bp.click('[data-act="buildSiteGo"]'); bp.wait_for_selector('[data-vitrine-remote]', timeout=10000)
            b_remote = bp.get_attribute('[data-vitrine-remote]', 'href')
            check('[B] sa vitrine est construite et enregistrée à son nom', R.data()['vitrines'][re.search(r'remote=(srv-[0-9a-f]{8})', b_remote).group(1)]['owner'] == B['id'])
            ok_b = wait_saved(R, B['id'], lambda d: any(r['name'] == 'Encre' and r['parcel'] for r in d['residents']), 'ville B')
            check('[B] ville de B enregistrée à part', ok_b and A['id'] != B['id'] and SHOP_A not in json.dumps(R.data()['cities'][B['id']]))
            bp.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); bp.wait_for_timeout(200)
            webp(bp, 'B-sa-boutique')
            bp.goto(remote); bp.wait_for_selector('.etat'); seen = bp.inner_html('#msg')
            bp.goto(re.sub(r'remote=srv-[0-9a-f]{8}', 'remote=srv-00000000', remote)); bp.wait_for_selector('.etat'); none = bp.inner_html('#msg')
            check('[B] la vitrine de A est introuvable, même écran qu’un lien inexistant', 'data-etat="introuvable"' in seen and seen == none)
            webp(bp, 'B-vitrine-de-A-introuvable')
            check('[B] aucune IA ni service externe', not bp.bad and bp.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(bp.bad))
            b3.close()
    finally:
        out = R.p.stdout.read() if R.p.poll() is not None else ''
        R.stop(); srv.shutdown()

    # ---------- rien de sensible dans la sortie ni dans le dépôt ----------
    secrets = [A['email'], B['email'], A['id'], B['id']]
    check('sortie du serveur sans adresse ni identifiant', not any(s in R.banner + out for s in secrets))
    # les adresses réellement générées pour cette exécution (aléatoires), dans les fichiers suivis par Git
    tracked = subprocess.run(['git', 'grep', '-n', '-I', '-F', '-e', A['email'], '-e', B['email']], cwd=ROOT, capture_output=True, text=True).stdout
    untracked = subprocess.run(['grep', '-rIl', '-e', A['email'], '-e', B['email'], 'docs', 'tests', 'public', 'server'], cwd=ROOT, capture_output=True, text=True).stdout
    check('aucune adresse de recette dans le dépôt ni les preuves', not tracked.strip() and not untracked.strip(), tracked + untracked)
    json.dump({'serveur': 'recette LOCAL 127.0.0.1:%d, dossier temporaire hors dépôt' % RPORT, 'comptes': ['proprietaire (A)', 'second (B)'],
               'connexion': 'code à 6 chiffres vérifié côté serveur, 10 min, 5 essais, usage unique ; jeton 32 octets, 12 h'},
              open(os.path.join(OUT, 'preuve.json'), 'w'), ensure_ascii=False, indent=2)
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
