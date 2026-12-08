"""Essai réel, passation manuelle par Claude (abonnement), sur la boutique Okeysho — environnement de test.

Deux phases, dans un profil de navigateur de test persistant (jamais une session réelle) :
  python3 tests/ville/essai_reel_claude.py commande   # crée la boutique, passe la commande, exporte la commande
  (la commande est collée dans Claude ; sa réponse est enregistrée telle quelle dans reponse-claude.md)
  python3 tests/ville/essai_reel_claude.py import     # importe la réponse, accepte, recharge, vérifie, capture

Dossier : docs/recette/boutique-scripteur/essai-reel/
"""
import io, json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, dock_new, check, results  # noqa
from playwright.sync_api import sync_playwright
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'boutique-scripteur', 'essai-reel')
PROFILE = os.environ.get('AGORA_ESSAI_PROFILE', '/tmp/agora-essai-profil-test')
BRIEF = json.load(open(os.path.join(HERE, 'fixtures', 'okeysho-brief.json')))
EMAIL = 'okeysho-essai@agora.test'

def shot(page, name):
    page.wait_for_timeout(250)
    page.evaluate("() => { const b = document.getElementById('scrBox'); if (b) b.scrollIntoView({ block: 'start' }); }")
    page.wait_for_timeout(150)
    from PIL import Image
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=80)

def select_shop(page):
    page.click('#rows .row-btn:has-text("Okeysho")'); page.wait_for_selector('#scrBox')

def main(phase):
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    with sync_playwright() as p:
        ctx = p.chromium.launch_persistent_context(PROFILE, executable_path=CHROME, viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        ctx.route(re.compile(r'cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com'), lambda r: r.abort())
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        forbidden = []
        page.on('request', lambda r: forbidden.append(r.url) if re.search(r'supabase\.co|stripe\.com|anthropic\.com|openai\.com', r.url) else None)
        page.on('dialog', lambda d: d.accept())
        page.goto(BASE + 'app.html?env=test')
        if phase == 'commande':
            page.evaluate("() => { localStorage.clear(); }"); page.reload()
            login(page, EMAIL); page.wait_for_timeout(300)
            dock_new(page); page.fill('#fName', BRIEF['shop']); page.fill('#fBrief', BRIEF['brief']); page.click('[data-act="build"]')
            page.wait_for_timeout(300); select_shop(page)
            page.fill('#jReq', BRIEF['request']); page.click('[data-act="jobNew"]')
            page.wait_for_selector('.job[data-status="bloque"]')
            with page.expect_download() as dl: page.click('[data-act="jobExport"]')
            dl.value.save_as(os.path.join(OUT, 'commande.json'))
            cmd = json.load(open(os.path.join(OUT, 'commande.json')))
            open(os.path.join(OUT, 'commande-pour-claude.txt'), 'w').write(cmd['pourClaude'] + '\n')
            check('commande exportée en JSON avec le texte à coller dans Claude', 'pourClaude' in cmd and cmd['jobId'] in cmd['pourClaude'])
            shot(page, '1-commande-en-attente')
        else:
            reply = open(os.path.join(OUT, 'reponse-claude.md')).read()
            page.wait_for_function('document.getElementById("accountBtn").textContent.indexOf("Se connecter") < 0')
            select_shop(page)
            page.fill('#jPaste', reply); page.click('[data-act="jobPaste"]')
            page.wait_for_selector('.job[data-status="rendu"]')
            check('réponse importée sur la boutique', 'Atelier Reels' in page.inner_text('.job-out') or len(page.inner_text('.job-out')) > 200)
            check('provenance explicite : passation manuelle, rédigé dans Claude', page.locator('.job-src[data-channel="manuel"]').count() == 1 and 'Rédigé dans Claude' in page.inner_text('.job-src'))
            check('les 5 sections sont présentes', page.locator('.job-warn').count() == 0)
            shot(page, '2-reponse-a-relire')
            page.click('[data-act="jobAccept"]'); page.wait_for_selector('.job[data-status="accepte"]')
            page.reload(); page.wait_for_timeout(400); select_shop(page)
            check('acceptation conservée après rechargement', 'Accepté le' in page.inner_text('.job') and page.locator('.job-src[data-channel="manuel"]').count() == 1)
            state = page.evaluate("""() => { const db = JSON.parse(localStorage.getItem('agora-test:db')); const c = db.cities[db.session].data;
              const p = c.parcels.find(x => /Okeysho/.test(x.name)); const j = p.jobs[p.jobs.length - 1];
              return { status: j.status, source: j.output.source, channel: j.output.channel, declaredBy: j.output.declaredBy === db.session, decision: j.decision.verdict }; }""")
            json.dump(state, open(os.path.join(OUT, 'etat-apres-rechargement.json'), 'w'), ensure_ascii=False, indent=2)
            check('stockage du compte : accepté, source claude-ai-manuel, déclarée par le propriétaire', state == {'status': 'accepte', 'source': 'claude-ai-manuel', 'channel': 'manuel', 'declaredBy': True, 'decision': 'accepte'}, str(state))
            shot(page, '3-accepte-apres-rechargement')
        check('aucune requête Supabase, Stripe ni API d’IA', not forbidden, str(forbidden))
        ctx.close()
    srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'commande')
