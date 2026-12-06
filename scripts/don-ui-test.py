# Test navigateur hors ligne de la page Don (Playwright). Aucun appel réseau : Supabase est remplacé par un faux client en mémoire.
# Usage : python3 scripts/don-ui-test.py   (sert public/ sur un port local)
import http.server, threading, functools, os, sys
from playwright.sync_api import sync_playwright
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8766), functools.partial(http.server.SimpleHTTPRequestHandler, directory=root))
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:8766/ville/'
FAKE = r"""
window.__calls = [];
(function(){
  var S = JSON.parse(localStorage.getItem('fake-db') || 'null') || { briefs: [], jobs: [], results: [], props: [] };
  var persist = function(){ localStorage.setItem('fake-db', JSON.stringify(S)); };
  var who = function(){ return localStorage.getItem('fake-user') || 'B'; };
  function ok(d){ return Promise.resolve({ data: d, error: null }); }
  function ko(m){ return Promise.resolve({ data: null, error: { message: m } }); }
  var R = {
    agora_gift_new_brief: function(a){ var v = S.briefs.filter(function(b){return b.p===a.p_project;}).length+1; var b={id:'br'+S.briefs.length,p:a.p_project,v:v,body:a.p_body,src:a.p_source}; S.briefs.push(b); return ok(b.id); },
    agora_gift_invite: function(a){ var j={id:'j'+S.jobs.length,brief:a.p_brief,title:a.p_title,status:'invited',owner:'B',donor:a.p_donor_email==='a@test.local'?'A':null,max_cost_micro_usd:null,used_cost_micro_usd:0,used_calls:0,max_calls:null,used_tokens:0,max_tokens:null}; S.jobs.push(j); return ok(j.id); },
    agora_gift_owner_jobs: function(){ return ok(S.jobs.filter(function(j){return j.owner===who();}).map(function(j){ var r=S.results.find(function(x){return x.job===j.id;}); var b=S.briefs.find(function(x){return x.id===j.brief;}); return Object.assign({},j,{brief_version:b.v,result_id:r&&r.id,decision:r&&r.decision}); })); },
    agora_gift_donor_inbox: function(){ return ok(S.jobs.filter(function(j){return j.donor===who();}).map(function(j){ return {id:j.id,title:j.title,status:j.status,max_cost_micro_usd:j.max_cost_micro_usd,used_cost_micro_usd:j.used_cost_micro_usd,max_calls:j.max_calls,used_calls:j.used_calls,max_tokens:j.max_tokens,used_tokens:j.used_tokens}; })); },
    agora_gift_consent: function(a){ var j=S.jobs.find(function(x){return x.id===a.p_job && x.donor===who();}); if(!j) return ko('consentement impossible'); if(!a.p_card||a.p_card.format!=='agora.wonq-card') return ko('fiche refusée'); Object.assign(j,{status:'consented',max_cost_micro_usd:a.p_cost_micro_usd,max_calls:a.p_calls,max_tokens:a.p_tokens}); return ok(null); },
    agora_gift_approve_payload: function(a){ var j=S.jobs.find(function(x){return x.id===a.p_job && x.owner===who();}); if(!j) return ko('non'); if(/sk-ant-|@/.test(a.p_payload)) return ko('données : retirez les e-mails, clés et secrets'); j.payload=a.p_payload; j.status='ready'; return ok(null); },
    agora_gift_result: function(a){ return ok(S.results.filter(function(r){return r.id===a.p_result && who()==='B';}).map(function(r){return {id:r.id,content:r.content};})); },
    agora_gift_decide: function(a){ var r=S.results.find(function(x){return x.id===a.p_result;}); if(r.decision && r.decision!==a.p_decision) return ko('décision déjà prise'); r.decision=a.p_decision; if(a.p_decision==='accepted' && !S.props.find(function(p){return p.result===r.id;})){ var j=S.jobs.find(function(x){return x.id===r.job;}); var b=S.briefs.find(function(x){return x.id===j.brief;}); S.props.push({id:'p'+S.props.length,result:r.id,base:b.id,body:b.body+'\n\n--- Proposition ---\n'+r.content,status:'draft'}); } return ok(null); },
    agora_gift_proposal: function(a){ return ok(S.props.filter(function(p){return p.result===a.p_result;})); },
    agora_gift_edit_proposal: function(a){ var p=S.props.find(function(x){return x.id===a.p_proposal;}); p.body=a.p_body; return ok(null); },
    agora_gift_integrate: function(a){ var p=S.props.find(function(x){return x.id===a.p_proposal;}); if(p.status!=='integrated'){ var b=S.briefs.find(function(x){return x.id===p.base;}); var v=S.briefs.filter(function(x){return x.p===b.p;}).length+1; S.briefs.push({id:'br'+S.briefs.length,p:b.p,v:v,body:p.body,src:'proposition'}); p.status='integrated'; } return ok(null); },
    agora_gift_revoke: function(a){ var j=S.jobs.find(function(x){return x.id===a.p_job;}); j.status='revoked'; return ok(null); },
    agora_gift_decline: function(a){ var j=S.jobs.find(function(x){return x.id===a.p_job;}); j.status='declined'; return ok(null); }
  };
  window.__S = S;
  window.supabase = { createClient: function(){ return {
    auth: { getSession: function(){ return Promise.resolve({ data: { session: { user: { id: who() } } } }); }, signInWithPassword: function(){ return ok({}); } },
    rpc: function(n,a){ window.__calls.push(n); var r = R[n] ? R[n](a||{}) : ko('rpc inconnue '+n); persist(); return r; },
    functions: { invoke: function(n,o){ window.__calls.push('fn:'+n); var j=S.jobs.find(function(x){return x.id===o.body.jobId;}); j.status='done'; j.used_calls=1; j.used_tokens=600; j.used_cost_micro_usd=1320; S.results.push({id:'r'+S.results.length,job:j.id,content:'## Accroche\nUne bougie qui fume avant d’être allumée.',decision:null}); persist(); return ok({status:'done'}); } }
  }; } };
})();
"""
fails = []
def check(c, label):
    print(('  OK  ' if c else '  ÉCHEC ') + label)
    if not c: fails.append(label)
with sync_playwright() as p:
    b = p.chromium.launch()
    # 1. Sans configuration : aucune requête vers Supabase
    pg = b.new_page(); reqs = []; errs = []
    pg.on('request', lambda r: reqs.append(r.url)); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    pg.goto(BASE + 'don.html'); pg.wait_for_timeout(300)
    check(pg.is_visible('#off') and not pg.is_visible('#main'), 'sans environnement de test : page inactive')
    check(not any('supabase.co' in u for u in reqs), 'aucune requête vers Supabase (ni production ni test)')
    check(not errs, 'aucune erreur JavaScript')
    # 2. Ville : charge sans erreur, manifest valide, Scripteur proposé
    pg2 = b.new_page(); errs2 = []; pg2.on('pageerror', lambda e: errs2.append(str(e)))
    pg2.route('**/*', lambda r: r.continue_() if r.request.url.startswith(BASE) else r.abort())
    pg2.goto(BASE + 'app.html'); pg2.wait_for_timeout(500)
    check(not errs2, 'ville (app.html) : aucune erreur JavaScript')
    check(pg2.evaluate("fetch('manifest.webmanifest').then(r=>r.json()).then(m=>m.start_url==='/ville/app.html' && m.display==='standalone')"), 'manifest PWA valide')
    check(pg2.evaluate("fetch('app.js').then(r=>r.text()).then(t=>t.includes(\"'scripteur', 'Scripteur'\"))"), 'Wonq Scripteur disponible dans la ville')
    check(pg2.is_hidden('#donLink'), 'lien Don caché hors environnement de test')
    # 3. Parcours complet avec faux serveur : B puis A puis B
    ctx = b.new_context(viewport={'width': 390, 'height': 900}, service_workers='block'); pg3 = ctx.new_page(); errs3 = []  # faux serveur via les routes de la page
    pg3.on('pageerror', lambda e: errs3.append(str(e)))
    def route(r):
        u = r.request.url
        if u.endswith('don-config.js'): return r.fulfill(body="window.AGORA_TEST={url:'https://test.invalid',key:'sb_publishable_test'};", content_type='text/javascript')
        if 'supabase-js' in u: return r.fulfill(body=FAKE, content_type='text/javascript')
        return r.continue_() if u.startswith(BASE) else r.abort()
    pg3.route('**/*', route)
    pg3.goto(BASE + 'don.html'); pg3.wait_for_selector('#main:not([hidden])')
    pg3.fill('#bProject', 'boutique-test'); pg3.fill('#bBody', 'Boutique fictive de bougies en argile. Ton calme.')
    pg3.click('#bSave'); pg3.wait_for_selector('#inviteSec:not([hidden])')
    pg3.fill('#iEmail', 'a@test.local'); pg3.fill('#iTitle', 'Script d’une vidéo de 20 s'); pg3.click('#iSend'); pg3.wait_for_timeout(200)
    check('Invitation envoyée' in pg3.inner_text('#jobsB'), 'B : invitation nominative créée')
    pg3.evaluate("localStorage.setItem('fake-user','A')")
    pg3.reload(); pg3.wait_for_selector('#main:not([hidden])'); pg3.click('#tabGive'); pg3.wait_for_selector('[data-consent]')
    check('Boutique fictive' not in pg3.inner_text('#jobsA'), 'A ne voit pas le brief, seulement la phrase de demande')
    pg3.click('text=0,05 $'); pg3.click('[data-consent]'); pg3.wait_for_timeout(200)
    check(pg3.evaluate("window.__S.jobs[0].max_cost_micro_usd") == 50000, 'A prête Scripteur avec un budget de 0,05 $')
    pg3.evaluate("localStorage.setItem('fake-user','B')"); pg3.reload(); pg3.wait_for_selector('[data-approve]')
    pg3.fill('[data-payload]', 'Contact boss@exemple.fr'); pg3.once('dialog', lambda d: d.accept()); pg3.click('[data-approve]'); pg3.wait_for_timeout(200)
    check(pg3.evaluate("window.__S.jobs[0].status") == 'consented', 'données avec e-mail refusées, rien ne part')
    pg3.fill('[data-payload]', 'Bougies fictives, parfum thé fumé, vidéo verticale de 20 s.'); pg3.click('[data-approve]'); pg3.wait_for_selector('[data-run]')
    pg3.click('[data-run]'); pg3.wait_for_selector('[data-read]')
    check('0,001 $ / 0,050 $' in pg3.inner_text('#jobsB'), 'consommation affichée sous le plafond')
    pg3.click('[data-read]'); pg3.wait_for_selector('[data-accept]'); pg3.click('[data-accept]'); pg3.wait_for_selector('[data-prop]')
    pg3.click('[data-prop]'); pg3.wait_for_selector('[data-pint]')
    pg3.fill('textarea[id^="pb-"]', 'Brief révisé sur la copie avec le script retenu.'); pg3.click('[data-pint]'); pg3.wait_for_timeout(200)
    briefs = pg3.evaluate("window.__S.briefs.map(b=>[b.v,b.src,b.body])")
    check(briefs[0][2] == 'Boutique fictive de bougies en argile. Ton calme.' and briefs[-1][1] == 'proposition' and briefs[-1][0] == 2, 'brief d’origine intact, v2 intégrée par B depuis la copie')
    check(not errs3, 'parcours : aucune erreur JavaScript')
    pg3.screenshot(path='/tmp/don-mobile.png', full_page=True)
    b.close()
srv.shutdown()
print('PASS: don-ui' if not fails else 'FAIL: ' + ', '.join(fails)); sys.exit(1 if fails else 0)
