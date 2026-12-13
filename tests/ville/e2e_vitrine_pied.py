"""AG-VITRINE-MOBILE-01 : bandeau du bas de la vitrine privée, en largeur étroite et texte agrandi.

Lancer : python3 tests/ville/e2e_vitrine_pied.py   (Chrome local ; serveur de recette local ; aucune IA)
Pages : vitrine servie à A (bandeau « Vitrine privée du modèle AGORA, sans IA… ») et la même URL pour un visiteur
(écran « Connectez-vous », bandeau « Aperçu privé AGORA · environnement de test »).
Largeurs : 320, 390, 390 avec texte à 200 % (taille de police du navigateur), et l'équivalent d'un zoom à 200 %
(390 → 195 px CSS, 320 → 160 px CSS). Vérifie : texte entièrement dans le bandeau, phrase continue (le lien « AGORA »
fait partie de la phrase), aucun chevauchement avec la page, aucun défilement horizontal, liens distincts et
atteignables au clavier avec un focus visible, statut « privé, sans IA » lisible.
"""
import io, os, re, sys
sys.path.insert(0, os.path.dirname(__file__))
import e2e_parcours_recette as T
from e2e_private import serve, BASE, check, results  # noqa
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'docs', 'recette', 'vitrine-mobile')
CASES = [(320, 1, '320'), (390, 1, '390'), (390, 2, '390 texte 200 %'), (195, 1, 'zoom 200 % (390)'), (160, 1, 'zoom 200 % (320)')]

MEASURE = """() => {
  const b = document.getElementById('bar'), br = b.getBoundingClientRect(), a = b.querySelector('a');
  const rg = document.createRange(); rg.selectNodeContents(b); const rects = [...rg.getClientRects()].filter(r => r.width > 0);
  const after = a && a.nextSibling; let cont = true;
  if (after && after.nodeType === 3 && after.textContent.trim()) {
    const r2 = document.createRange(); r2.setStart(after, 0); r2.setEnd(after, 1);
    const c = r2.getClientRects()[0], l = a.getClientRects()[a.getClientRects().length - 1];
    cont = !!c && Math.abs(c.top - l.top) < 3 && c.left - l.right < 3;   // « , sans IA » suit « AGORA » sur la même ligne
  }
  const f = document.querySelector('iframe'), card = document.querySelector('.etat');
  return { font: parseFloat(getComputedStyle(b).fontSize), inside: rects.every(r => r.top >= br.top - 1 && r.bottom <= br.bottom + 1 && r.left >= -1 && r.right <= innerWidth + 1),
    cont, hscroll: document.documentElement.scrollWidth > innerWidth + 1, barTop: br.top,
    frameOverlap: f ? f.getBoundingClientRect().bottom > br.top + 1 : false,
    cardBottom: card ? card.getBoundingClientRect().bottom : null, text: b.textContent.replace(/\\s+/g, ' ').trim() }; }"""

def webp(page, name):
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    Image.open(io.BytesIO(page.screenshot())).convert('RGB').save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=82)

def focus_link(page, selector):
    """Tabulation depuis le début jusqu'au lien ; renvoie le style de focus observé (ou None si jamais atteint)."""
    page.evaluate('() => document.activeElement && document.activeElement.blur()')
    for _ in range(12):
        page.keyboard.press('Tab')
        if page.evaluate(f"() => document.activeElement && document.activeElement.matches('{selector}')"):
            return page.evaluate("() => { const s = getComputedStyle(document.activeElement); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; }")
    return None

def run_case(page, url, who, w, scale, label, shots):
    page.set_viewport_size({'width': w, 'height': 700}); page.goto(url)
    page.wait_for_selector('iframe' if who == 'A' else '.etat', timeout=10000)
    if scale == 2: page.add_style_tag(content='html{font-size:200%}')
    page.wait_for_timeout(250)
    if who == 'visiteur': page.evaluate('() => window.scrollTo(0, document.documentElement.scrollHeight)'); page.wait_for_timeout(100)
    m = page.evaluate(MEASURE)
    tag = f'[{who} · {label}]'
    check(f'{tag} texte entièrement dans le bandeau', m['inside'], str(m))
    check(f'{tag} phrase continue autour de « AGORA »', m['cont'])
    check(f'{tag} aucun défilement horizontal', not m['hscroll'])
    if who == 'A': check(f'{tag} la page ne passe pas sous le bandeau', not m['frameOverlap'])
    else: check(f'{tag} la carte reste au-dessus du bandeau (après défilement)', m['cardBottom'] is not None and m['cardBottom'] <= m['barTop'] + 1, str(m['cardBottom']) + ' / ' + str(m['barTop']))
    if scale == 2: check(f'{tag} le texte du bandeau grandit avec la taille de police', m['font'] >= 20, str(m['font']))
    st = 'privée' in m['text'] and 'sans IA' in m['text'] if who == 'A' else 'privé' in m['text'] and 'test' in m['text']
    check(f'{tag} statut lisible ({m["text"][:60]})', st)
    fo = focus_link(page, '#bar a')
    check(f'{tag} lien « AGORA » atteint au clavier, focus visible', fo is not None and fo['style'] != 'none' and fo['width'] >= 2, str(fo))
    if who == 'visiteur':
        distinct = page.evaluate("() => { const a = document.querySelector('#bar a'), s = document.querySelector('[data-action=\"retour\"]'); return !!(a && s && a !== s && a.textContent.trim() !== s.textContent.trim()); }")
        check(f'{tag} « Se connecter » et « AGORA » sont deux liens distincts', distinct and focus_link(page, '[data-action="retour"]') is not None)
    if (w, scale) in shots: webp(page, shots[(w, scale)])

def main():
    srv, R = serve(), T.Recette()
    app = BASE + 'app.html?env=test&recette=' + R.url
    try:
        with sync_playwright() as p:
            b, a = T.profile(p, 390, 844, True)
            a.goto(app); a.wait_for_timeout(400); T.sign_in(a, R, 'proprietaire', 'A')
            T.create_real(a, 'Boutique du pied (recette)', 'Projet inventé pour la recette du bandeau.')  # le décor ne reçoit pas de vitrine
            T.open_shop(a, 'Boutique du pied (recette)'); a.click('[data-act="buildSite"]'); a.click('[data-act="buildSiteGo"]')
            a.wait_for_selector('#bOut [data-vitrine-remote]', timeout=10000)
            link = a.get_attribute('#bOut [data-vitrine-remote]', 'href')
            for w, scale, label in CASES: run_case(a, link, 'A', w, scale, label, {(390, 1): '390-vitrine', (390, 2): '390-vitrine-texte-200'})
            b.close()
            b2, v = T.profile(p, 390, 844, True)
            for w, scale, label in CASES: run_case(v, link, 'visiteur', w, scale, label, {})
            b2.close()
    finally:
        R.stop(); srv.shutdown()
    bad = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(bad)}/{len(results)} vérifications réussies')
    sys.exit(1 if bad else 0)

if __name__ == '__main__':
    main()
