"""Recette rejouable : boutique Okeysho (brief fictif) → Wonq Scripteur → rendu conservé → accepté / refusé.

Lancer :  python3 tests/ville/e2e_scripteur.py        (npm run test:scripteur)
Environnement de test, comptes fictifs @agora.test, profils de navigateur neufs, hors ligne.
Aucun vrai appel d'IA ici : le chemin « Claude Code » est testé avec un FAUX binaire dont la sortie
se déclare elle-même sortie de test ; la fixture du navigateur est affichée comme fixture.
Captures dans docs/recette/boutique-scripteur/.
"""
import io, json, os, re, subprocess, sys, tempfile
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'boutique-scripteur')
BRIEF = json.load(open(os.path.join(HERE, 'fixtures', 'okeysho-brief.json')))
FIXTURE = '\n\n'.join(['## Accroche\n[FIXTURE DE TEST] Un téléphone posé sur une table, une main qui appuie sur « enregistrer ».',
                       '## Script\n1. 0–3 s · [fixture] gros plan\n2. 3–30 s · [fixture] suite',
                       '## Texte à l’écran\n[fixture]', '## Variante\n[fixture]', '## À vérifier\nCeci est une fixture de test, pas une réponse d’IA.'])
FORBID_AI = re.compile(r'anthropic\.com|openai\.com|generativelanguage|mistral\.ai')

def shot(page, name, el=None):
    os.makedirs(OUT, exist_ok=True)
    page.wait_for_timeout(250)
    page.evaluate("() => { const b = document.getElementById('scrBox'); if (b) b.scrollIntoView({ block: 'start' }); }")
    page.wait_for_timeout(150)
    data = (page.locator(el).screenshot() if el else page.screenshot())
    try:
        from PIL import Image
        Image.open(io.BytesIO(data)).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80)
    except ImportError:
        open(os.path.join(OUT, name + '.png'), 'wb').write(data)

def open_panel(page):
    if page.viewport_size['width'] <= 820 and page.is_visible('#panelOpen'):
        page.click('#panelOpen'); page.wait_for_timeout(350)

def select_shop(page):
    open_panel(page)
    page.locator('#rows .row-btn:has-text("Okeysho")').scroll_into_view_if_needed()
    page.click('#rows .row-btn:has-text("Okeysho")')
    page.wait_for_selector('#scrBox')

def run(b, w, h, mobile, tag):
    ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile, accept_downloads=True)
    ai_calls = []
    page.on('request', lambda r: ai_calls.append(r.url) if FORBID_AI.search(r.url) else None)
    page.goto(BASE + 'app.html?env=test')
    login(page, 'okeysho-%s@agora.test' % tag)
    page.wait_for_timeout(300)

    # 1. Créer la boutique depuis le brief
    dock_new(page)
    page.fill('#fName', BRIEF['shop']); page.fill('#fBrief', BRIEF['brief']); page.click('[data-act="build"]')
    page.wait_for_timeout(300)
    select_shop(page)
    check(f'[{tag}] boutique créée depuis le brief', page.locator('#rows .row-btn:has-text("Okeysho")').count() == 1)

    # 2. Brief contenant un e-mail : refusé, rien d'enregistré
    page.fill('#pBrief', BRIEF['brief'] + ' Contact : test@exemple.fr'); page.press('#pBrief', 'Tab'); page.wait_for_timeout(150)
    page.wait_for_selector('#scrBox'); page.click('[data-act="jobNew"]'); page.wait_for_timeout(150)
    check(f'[{tag}] e-mail dans le brief : commande refusée', 'e-mail' in page.inner_text('#live') and page.locator('.job').count() == 0, page.inner_text('#live'))
    page.fill('#pBrief', BRIEF['brief']); page.press('#pBrief', 'Tab'); page.wait_for_timeout(150)

    # 3. Commande sans IA autorisée : bloquée, avec la raison exacte
    page.wait_for_selector('#scrBox'); page.fill('#jReq', BRIEF['request']); page.click('[data-act="jobNew"]')
    page.wait_for_selector('.job[data-status="bloque"]')
    check(f'[{tag}] sans accès IA : commande conservée « En attente d’une IA »', 'Aucune connexion automatique' in page.inner_text('.job'))
    check(f'[{tag}] aucun rendu inventé', page.locator('.job-out').count() == 0)
    shot(page, f'{tag}-1-commande-bloquee')

    # 4. Télécharger la commande → script local (FAUX binaire claude) → importer le rendu
    with page.expect_download() as dl: page.click('[data-act="jobExport"]')
    tmp = tempfile.mkdtemp(prefix='scr-e2e-'); cmd = os.path.join(tmp, dl.value.suggested_filename); dl.value.save_as(cmd)
    order = json.load(open(cmd))
    check(f'[{tag}] commande exportée sans compte ni e-mail', 'owner' not in order and '@' not in json.dumps(order))
    apercu = subprocess.run(['node', 'scripts/scripteur.mjs', cmd, '--apercu'], cwd=ROOT, capture_output=True, text=True)
    check(f'[{tag}] aperçu du prompt : brief Okeysho transmis', apercu.returncode == 0 and 'Atelier Reels' in apercu.stdout)
    env = {'PATH': os.environ['PATH'], 'AGORA_CLAUDE_BIN': os.path.join(HERE, 'fake-claude.mjs')}
    guard = subprocess.run(['node', 'scripts/scripteur.mjs', cmd, '--claude-code'], cwd=ROOT, capture_output=True, text=True, env={**env, 'ANTHROPIC_API_KEY': 'factice'})
    check(f'[{tag}] script local refusé si une clé API ferait facturer', guard.returncode == 3)
    r = subprocess.run(['node', 'scripts/scripteur.mjs', cmd, '--claude-code'], cwd=ROOT, capture_output=True, text=True, env=env)
    rendu = cmd.replace('commande-', 'rendu-')
    check(f'[{tag}] script local : rendu écrit', r.returncode == 0 and os.path.exists(rendu), r.stderr)
    page.set_input_files('#jFile', rendu)
    page.wait_for_selector('.job[data-status="rendu"]')
    check(f'[{tag}] rendu importé, source affichée', 'Claude Code du propriétaire' in page.inner_text('.job-src') and 'SORTIE DE TEST' in page.inner_text('.job-out'))

    # 5. Refuser explicitement, avec un motif → persistant
    page.fill('#jNote', 'Sortie de test, pas un vrai script'); page.click('[data-act="jobRefuse"]')
    page.wait_for_selector('.job[data-status="refuse"]')
    page.reload(); page.wait_for_timeout(300); select_shop(page)
    page.wait_for_selector('.job[data-status="refuse"]', timeout=5000)  # la fiche du Scripteur se charge après le panneau
    check(f'[{tag}] refus conservé après rechargement', 'Refusé le' in page.inner_text('.job') and 'Sortie de test' in page.inner_text('.job'))
    check(f'[{tag}] après décision : plus de bouton Accepter/Refuser', page.locator('[data-act="jobAccept"]').count() == 0)

    # 6. Nouvelle commande, rendu par la fixture du navigateur (affichée comme fixture) → accepter
    page.evaluate('fx => { window.AgoraTestFixture = { text: fx }; }', FIXTURE)
    page.click('[data-act="jobNew"]'); page.wait_for_selector('.job[data-status="rendu"]')
    check(f'[{tag}] fixture affichée comme fixture, jamais comme IA', page.locator('.job-src[data-ai="0"]').count() == 1 and 'pas une réponse d’IA' in page.inner_text('.job-src'))
    shot(page, f'{tag}-2-rendu-a-relire')
    page.click('[data-act="jobAccept"]'); page.wait_for_selector('.job[data-status="accepte"]')
    page.evaluate('() => { delete window.AgoraTestFixture; }')
    page.reload(); page.wait_for_timeout(300); select_shop(page)
    check(f'[{tag}] acceptation conservée après rechargement', 'Accepté le' in page.inner_text('.job'))
    check(f'[{tag}] historique : 1 commande précédente conservée', '1 commande précédente' in page.inner_text('#scrBox'))
    shot(page, f'{tag}-3-accepte')

    # 7. Isolation : un autre compte du même navigateur ne voit ni la boutique ni les commandes
    page.evaluate('window.AgoraEnv.backend.auth.signOut()'); page.reload()
    login(page, 'autre-%s@agora.test' % tag); page.wait_for_timeout(300)
    open_panel(page)
    check(f'[{tag}] autre compte : aucune boutique Okeysho', page.locator('#rows .row-btn:has-text("Okeysho")').count() == 0)
    leak = page.evaluate("""() => { const db = JSON.parse(localStorage.getItem('agora-test:db')); const me = db.session;
      const mine = (localStorage.getItem('agora-test:agora-city:' + me) || '') + JSON.stringify(db.cities[me] || {});
      return /cmd-|Okeysho/.test(mine); }""")
    check(f'[{tag}] autre compte : aucune commande dans son stockage', not leak)
    check(f'[{tag}] aucune requête Supabase, Stripe ni fournisseur d’IA', not page.forbidden and not ai_calls, str(page.forbidden + ai_calls))
    ctx.close()

def main():
    srv = serve()
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME)
        run(b, 1440, 900, False, '1440')
        run(b, 390, 844, True, '390')
        b.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
