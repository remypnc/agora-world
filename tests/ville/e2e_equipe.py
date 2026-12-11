"""Fiche Boutique : équipe en rangée horizontale, ajout dans un sélecteur séparé (dialogue modal).

Lancer : python3 tests/ville/e2e_equipe.py   (Chrome local, 1440 et 390 ; puis 390 en mouvement réduit)
Fiche de recette réelle : la parcelle « Ma boutique » de la ville de départ (1 Wonq assigné, 2 libres).
Vérifie : rangée horizontale ; sélecteur hors du contenu de la fiche, modal ; focus initial, piégé, rendu ;
Échap et Annuler n'écrivent rien ; ajout persistant après rechargement ; « Engager un nouveau Wonq » ouvre
l'embauche existante ; aucun bouton « Créer » ; mouvement réduit ; aucun appel Supabase, Stripe ni IA.
"""
import io, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
from e2e_private import serve, BASE, CHROME, login, new_page, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'docs', 'recette', 'equipe-boutique')
AI = re.compile(r'anthropic\.com|openai\.com|generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com')
SHOP = 'Ma boutique'

def webp(page, name):
    from PIL import Image
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def db(page): return page.evaluate("() => localStorage.getItem('agora-test:db') + '|' + Object.keys(localStorage).filter(k => k.includes('agora-city:')).map(k => localStorage.getItem(k)).join('|')")
def chips(page): return page.locator('#context .crew-chip').count()
def active(page): return page.evaluate("() => { const a = document.activeElement; return { id: a.id, inDlg: !!a.closest('#crewDlg'), inPop: !!a.closest('#hirePop'), tag: a.tagName, type: a.type || '' }; }")

def open_shop(page):
    if page.viewport_size['width'] <= 820 and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)
    page.click(f'#rows .row-btn:has-text("{SHOP}")'); page.wait_for_selector('#crewOpen')
    page.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(200)

def run(p, w, h, mob, reduced=False):
    tag = f'{w}' + ('-reduit' if reduced else '')
    b = p.chromium.launch(executable_path=CHROME)
    ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1,
                         reduced_motion='reduce' if reduced else 'no-preference')
    ai = []; page.on('request', lambda r: ai.append(r.url) if AI.search(r.url) else None)
    page.goto(BASE + 'app.html?env=test'); login(page, f'equipe-{tag}@agora.test'); page.wait_for_timeout(400)
    open_shop(page)

    if reduced:
        page.click('#crewOpen'); page.wait_for_selector('#crewDlg[open]')
        anim = page.evaluate("getComputedStyle(document.getElementById('crewDlg')).animationName")
        check(f'[{tag}] mouvement réduit : aucune animation d’ouverture', anim == 'none', anim)
        page.keyboard.press('Escape'); b.close(); return

    # Rangée horizontale des Wonqs assignés, dans la fiche
    row = page.evaluate("""() => { const r = document.querySelector('#context .crew-row'); const cs = getComputedStyle(r);
      const tops = [...r.querySelectorAll('.crew-chip')].map(c => Math.round(c.getBoundingClientRect().top));
      return { flex: cs.display === 'flex' && cs.flexDirection === 'row', scroll: cs.overflowX, oneLine: new Set(tops).size === 1, n: tops.length }; }""")
    check(f'[{tag}] équipe affichée en rangée horizontale (défilable)', row['flex'] and row['scroll'] == 'auto' and row['oneLine'] and row['n'] == 1, str(row))
    check(f'[{tag}] action « Ajouter un Wonq » dans la fiche, sans bouton « Créer »', page.inner_text('#crewOpen') == 'Ajouter un Wonq' and page.locator('#context button:has-text("Créer"), #crewDlg button:has-text("Créer")').count() == 0)
    webp(page, f'{w}-1-fiche')

    # Ouverture : sélecteur séparé, modal, focus sur le premier choix
    card = page.inner_html('#context'); before = db(page)
    page.click('#crewOpen'); page.wait_for_selector('#crewDlg[open]')
    st = page.evaluate("() => { const d = document.getElementById('crewDlg'); return { modal: d.matches(':modal'), outside: !document.getElementById('context').contains(d), opts: d.querySelectorAll('input[name=crew]').length, anim: getComputedStyle(d).animationName }; }")
    check(f'[{tag}] sélecteur séparé du contenu de la fiche, modal', st['modal'] and st['outside'] and page.inner_html('#context') == card, str(st))
    check(f'[{tag}] il liste les 2 Wonqs libres de la ville', st['opts'] == 2, str(st))
    a = active(page)
    check(f'[{tag}] focus initial sur le premier choix', a['inDlg'] and a['type'] == 'checkbox', str(a))
    check(f'[{tag}] animation d’ouverture présente sans mouvement réduit', st['anim'] == 'crewin', st['anim'])
    trapped = True
    for _ in range(8):
        page.keyboard.press('Tab'); a = active(page)
        if not a['inDlg'] and a['tag'] != 'BODY': trapped = False
    check(f'[{tag}] Tab ne sort pas vers la fiche (focus piégé)', trapped)
    if mob:
        page.wait_for_timeout(350)  # fin de l'animation d'ouverture
        box = page.evaluate("() => { const r = document.getElementById('crewDlg').getBoundingClientRect(); return [r.left, r.right, r.bottom]; }")
        check(f'[{tag}] mobile : feuille en bas, pleine largeur', abs(box[0]) < 1 and abs(box[1] - w) < 1 and abs(box[2] - h) < 2, str(box))
    page.focus('#crewList input'); page.keyboard.press('Space')
    page.wait_for_timeout(150); webp(page, f'{w}-2-selecteur')

    # Échap : ferme, rien n'est écrit, focus rendu au bouton
    page.keyboard.press('Escape'); page.wait_for_selector('#crewDlg:not([open])', state='attached'); page.wait_for_timeout(150)
    check(f'[{tag}] Échap ferme sans rien écrire', db(page) == before and chips(page) == 1)
    check(f'[{tag}] focus rendu à « Ajouter un Wonq »', active(page)['id'] == 'crewOpen')
    # Annuler : idem
    page.click('#crewOpen'); page.click('#crewList .crew-opt >> nth=0'); page.click('#crewCancel'); page.wait_for_timeout(150)
    check(f'[{tag}] Annuler ferme sans rien écrire', db(page) == before and chips(page) == 1 and active(page)['id'] == 'crewOpen')

    # Ajout de deux Wonqs (clavier + souris), persistant
    page.click('#crewOpen'); page.wait_for_selector('#crewDlg[open]')
    check(f'[{tag}] rouvert sans sélection, bouton Ajouter inactif', page.is_disabled('#crewOk') and page.locator('#crewList input:checked').count() == 0)
    page.keyboard.press('Space'); page.click('#crewList .crew-opt >> nth=1')
    check(f'[{tag}] libellé « Ajouter 2 Wonqs »', page.inner_text('#crewOk') == 'Ajouter 2 Wonqs')
    page.click('#crewOk'); page.wait_for_selector('#crewDlg:not([open])', state='attached'); page.wait_for_timeout(200)
    check(f'[{tag}] 3 Wonqs dans la rangée après ajout', chips(page) == 3)
    check(f'[{tag}] focus rendu après ajout', active(page)['id'] == 'crewOpen')
    oneline = page.evaluate("() => new Set([...document.querySelectorAll('#context .crew-chip')].map(c => Math.round(c.getBoundingClientRect().top))).size === 1")
    nowrap = page.evaluate("() => document.documentElement.scrollWidth <= innerWidth + 1")
    check(f'[{tag}] toujours une seule rangée, sans débordement de page', oneline and nowrap)
    page.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150)
    webp(page, f'{w}-3-apres-ajout')
    page.reload(); page.wait_for_timeout(600); open_shop(page)
    check(f'[{tag}] équipe conservée après rechargement', chips(page) == 3)

    # Tous assignés : le sélecteur le dit, et propose l'embauche existante
    page.click('#crewOpen'); page.wait_for_selector('#crewDlg[open]')
    check(f'[{tag}] plus aucun Wonq libre : message clair, focus sur « Engager »', 'travaillent déjà ici' in page.inner_text('#crewList') and active(page)['id'] == 'crewHire')
    page.click('#crewHire'); page.wait_for_selector('#hirePop:not([hidden])')
    page.wait_for_timeout(100)
    pop_txt, a = page.text_content('#hirePop'), active(page)
    check(f'[{tag}] « Engager un nouveau Wonq » ouvre l’embauche existante pour cette boutique', f'pour « {SHOP} »' in pop_txt and a['inPop'], pop_txt[:80] + ' ' + str(a))
    page.click('#hirePop [data-hire] >> nth=0'); page.wait_for_timeout(300)
    hired = page.evaluate("() => { const k = Object.keys(localStorage).find(k => k.includes('agora-city:')); return k ? JSON.parse(localStorage.getItem(k)).residents.filter(r => r.parcel === 1).length : -1; }")
    check(f'[{tag}] le Wonq engagé rejoint la boutique (parcours réel)', hired == 4, str(hired))
    check(f'[{tag}] aucun appel d’IA ni requête Supabase/Stripe', not ai and not page.forbidden and page.evaluate('(window.AgoraTestInvokes || []).length') == 0, str(ai + page.forbidden))
    b.close()

def team(page, shop):
    page.click(f'#rows .row-btn:has-text("{shop}")'); page.wait_for_selector('#crewOpen'); page.wait_for_timeout(150)
    return [t.split('\n')[0] for t in page.locator('#context .crew-chip').all_inner_texts()]

def run_move(p, w, h, mob):
    """Réaffecter un Wonq qui travaille dans une autre boutique."""
    tag = f'{w}-deplacement'
    b = p.chromium.launch(executable_path=CHROME)
    ctx, page = new_page(b, viewport={'width': w, 'height': h}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
    dialogs = []; page.on('dialog', lambda d: dialogs.append(d.message))
    page.goto(BASE + 'app.html?env=test'); login(page, f'deplace-{w}@agora.test'); page.wait_for_timeout(400)
    from e2e_private import dock_new
    dock_new(page); page.fill('#fName', 'Atelier Minute'); page.fill('#fBrief', 'Projet inventé : location d’outils entre voisins.'); page.click('[data-act="build"]'); page.wait_for_timeout(400)
    if mob and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)
    check(f'[{tag}] départ : Cap dans « {SHOP} », « Atelier Minute » vide', team(page, SHOP) == ['Cap'] and team(page, 'Atelier Minute') == [])
    # attendre la sauvegarde différée de la ville après la création de la parcelle, pour comparer un état stable
    page.wait_for_function("() => { try { const d = JSON.parse(localStorage.getItem('agora-test:db')); return !!(d.cities && d.cities[d.session]) && d.cities[d.session].data.parcels.every(p => p.status !== 'chantier'); } catch (e) { return false; } }", timeout=10000)
    page.wait_for_timeout(300)  # parcelle sortie du chantier (minuterie existante de 2,6 s) et sauvegardée
    before = db(page)
    page.click('#crewOpen'); page.wait_for_selector('#crewDlg[open]')
    opt = page.locator('#crewList .crew-opt:has-text("Cap")')
    check(f'[{tag}] l’option dit d’où vient le Wonq', f'Dans l’équipe de « {SHOP} »' in opt.inner_text())
    check(f'[{tag}] rien d’annoncé tant que rien n’est choisi', page.is_hidden('#crewMove'))
    opt.click(); page.wait_for_timeout(150)
    check(f'[{tag}] avant confirmation : « Cap quittera l’équipe de « {SHOP} » »', page.is_visible('#crewMove') and page.inner_text('#crewMove') == f'Cap quittera l’équipe de « {SHOP} ».')
    check(f'[{tag}] bouton explicite « Déplacer ici »', page.inner_text('#crewOk') == 'Déplacer ici')
    page.click('#crewList .crew-opt:has-text("Plume")'); page.wait_for_timeout(100)
    check(f'[{tag}] choix mixte : « Ajouter 2 et déplacer »', page.inner_text('#crewOk') == 'Ajouter 2 et déplacer')
    page.click('#crewList .crew-opt:has-text("Plume")'); page.wait_for_timeout(100)
    if mob: page.wait_for_timeout(250); webp(page, f'{w}-4-deplacement')
    page.click('#crewCancel'); page.wait_for_timeout(200)
    after = db(page)
    check(f'[{tag}] Annuler : stockage inchangé', after == before)
    check(f'[{tag}] Annuler : les deux équipes intactes', team(page, 'Atelier Minute') == [] and team(page, SHOP) == ['Cap'])
    team(page, 'Atelier Minute')
    page.click('#crewOpen'); page.click('#crewList .crew-opt:has-text("Cap")'); page.click('#crewOk')
    page.wait_for_selector('#crewDlg:not([open])', state='attached'); page.wait_for_timeout(250)
    check(f'[{tag}] une seule confirmation (aucune fenêtre en plus)', not dialogs and page.locator('dialog[open]').count() == 0)
    check(f'[{tag}] annonce : rejoint « Atelier Minute » et quitte « {SHOP} »', page.text_content('#live') == f'Cap rejoint « Atelier Minute ». Cap quitte « {SHOP} ».', page.text_content('#live'))
    if mob: page.evaluate("() => document.querySelector('#context .crew').scrollIntoView({ block: 'center' })"); page.wait_for_timeout(150); webp(page, f'{w}-5-apres-deplacement')
    a, s_ = team(page, 'Atelier Minute'), team(page, SHOP)
    check(f'[{tag}] les deux équipes à jour', a == ['Cap'] and s_ == [], f'{a} {s_}')
    kv = page.evaluate("() => [...document.querySelectorAll('#context .kv div')].find(d => d.textContent.indexOf('Équipe') >= 0).querySelector('b').textContent")
    check(f'[{tag}] compteur « Équipe » de « {SHOP} » à 0', kv == '0', kv)
    page.reload(); page.wait_for_timeout(600)
    if mob and page.is_visible('#panelOpen'): page.click('#panelOpen'); page.wait_for_timeout(300)
    check(f'[{tag}] conservé après rechargement', team(page, 'Atelier Minute') == ['Cap'] and team(page, SHOP) == [])
    b.close()

def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve()
    try:
        with sync_playwright() as p:
            run(p, 1440, 900, False); run(p, 390, 844, True); run(p, 390, 844, True, reduced=True)
            run_move(p, 1440, 900, False); run_move(p, 390, 844, True)
    finally:
        srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
