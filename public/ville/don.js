/* AGORA — don de travail (V1 texte). Ne parle qu'au projet Supabase de TEST défini dans don-config.js. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var CFG = window.AGORA_TEST;
  if (!CFG || !CFG.url || !CFG.key || /service_role/.test(CFG.key) || !window.supabase) { $('off').hidden = false; return; }
  var supa = window.supabase.createClient(CFG.url, CFG.key);
  var BUDGETS = [
    { id: 'petit', label: 'Petit', price: '0,02 $', cost: 20000, calls: 1, tokens: 4000, seconds: 60 },
    { id: 'standard', label: 'Standard', price: '0,05 $', cost: 50000, calls: 2, tokens: 8000, seconds: 120 },
    { id: 'large', label: 'Large', price: '0,20 $', cost: 200000, calls: 3, tokens: 16000, seconds: 240 }
  ];
  var STATUS = { invited: 'Invitation envoyée', declined: 'Refusée', consented: 'Acceptée par l’ami — à vous d’approuver les données', ready: 'Prête à lancer', running: 'En cours', done: 'Terminée', failed: 'Arrêtée', revoked: 'Révoquée', expired: 'Expirée' };
  var source = 'texte', lastBrief = null, card = null;
  fetch('amis/fiches/scripteur.json').then(function (r) { return r.json(); }).then(function (c) { card = c; });
  if (window.AgoraDictee) AgoraDictee.attach($('bBody'), function (s) { source = s; });

  function rpc(name, args) { return supa.rpc(name, args || {}).then(function (r) { if (r.error) throw new Error(r.error.message); return r.data; }); }
  function say(el, msg) { $(el).textContent = msg; }
  function money(micro) { return (micro / 1e6).toLocaleString('fr-FR', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' $'; }
  function usage(j) {
    var pct = j.max_cost_micro_usd ? Math.min(100, Math.round(100 * j.used_cost_micro_usd / j.max_cost_micro_usd)) : 0;
    return j.max_cost_micro_usd ? '<div class="bar" aria-label="Budget utilisé ' + pct + ' %"><i style="width:' + pct + '%"></i></div><div class="meta"><span class="chip">' + money(j.used_cost_micro_usd) + ' / ' + money(j.max_cost_micro_usd) + '</span><span class="chip">' + j.used_calls + ' / ' + j.max_calls + ' appels</span><span class="chip">' + j.used_tokens + ' / ' + j.max_tokens + ' jetons</span></div>' : '';
  }

  // ---------- session ----------
  supa.auth.getSession().then(function (r) { r.data.session ? start() : ($('login').hidden = false); });
  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    supa.auth.signInWithPassword({ email: $('lEmail').value.trim(), password: $('lPass').value }).then(function (r) {
      if (r.error) return say('loginMsg', 'Connexion impossible : ' + r.error.message);
      $('login').hidden = true; start();
    });
  });
  function start() {
    $('main').hidden = false; refresh();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  function tab(give) { $('tabAsk').setAttribute('aria-selected', !give); $('tabGive').setAttribute('aria-selected', give); $('ask').hidden = give; $('give').hidden = !give; }
  $('tabAsk').onclick = function () { tab(false); }; $('tabGive').onclick = function () { tab(true); };

  // ---------- B : brief, invitation, approbation, décision ----------
  $('bBody').addEventListener('input', function (e) { if (!e.isTrusted) return; if (source !== 'voix') source = 'texte'; });
  $('bSave').onclick = function () {
    var p = $('bProject').value.trim(), b = $('bBody').value.trim();
    if (!p || !b) return say('bMsg', 'Indiquez le projet et le brief.');
    rpc('agora_gift_new_brief', { p_project: p, p_body: b, p_source: source }).then(function (id) {
      lastBrief = id; $('inviteSec').hidden = false; say('bMsg', 'Version enregistrée. Les versions précédentes restent intactes.');
    }).catch(function (e) { say('bMsg', e.message); });
  };
  $('iSend').onclick = function () {
    if (!lastBrief) return;
    rpc('agora_gift_invite', { p_brief: lastBrief, p_donor_email: $('iEmail').value, p_title: $('iTitle').value.trim() })
      .then(function () { $('iEmail').value = ''; refresh(); }).catch(function (e) { alert(e.message); });
  };

  function renderB(jobs) {
    $('jobsB').innerHTML = jobs.length ? jobs.map(function (j) {
      var act = '';
      if (j.status === 'consented') act = '<label class="field">Données remises au Wonq (copie, à réduire au minimum)<textarea data-payload="' + j.id + '" maxlength="6000" rows="4">' + esc($('bBody').value) + '</textarea></label><button class="btn-primary" type="button" data-approve="' + j.id + '">Approuver ces données</button>';
      if (j.status === 'ready') act = '<button class="btn-primary" type="button" data-run="' + j.id + '">Lancer la tâche</button>';
      if (j.result_id && !j.decision) act = '<button class="btn-ghost" type="button" data-read="' + j.result_id + '">Lire le résultat</button><div id="res-' + j.result_id + '"></div>';
      if (j.decision === 'refused') act = '<p class="note">Résultat refusé. Rien n’a été modifié.</p>';
      if (j.decision === 'accepted') act = '<p class="note">Résultat accepté : une proposition existe sur une copie du brief. Le brief d’origine reste intact.</p><button class="btn-ghost" type="button" data-prop="' + j.result_id + '">Revoir la proposition</button><div id="prop-' + j.result_id + '"></div>';
      var rev = ['invited', 'consented', 'ready', 'running'].indexOf(j.status) >= 0 ? '<button class="btn-ghost danger" type="button" data-revoke="' + j.id + '">Annuler</button>' : '';
      return '<div class="job"><h3>' + esc(j.title) + '</h3><div class="meta"><span class="chip on">' + esc(STATUS[j.status] || j.status) + '</span><span class="chip">Brief v' + j.brief_version + '</span>' + (j.error_code ? '<span class="chip">' + esc(j.error_code) + '</span>' : '') + '</div>' + usage(j) + act + rev + '</div>';
    }).join('') : '<p class="note">Aucune tâche pour l’instant.</p>';
  }
  // ---------- A : consentement avec budget, refus, révocation ----------
  function renderA(jobs) {
    $('jobsA').innerHTML = jobs.length ? jobs.map(function (j) {
      var act = '';
      if (j.status === 'invited') act = '<div class="budgets" role="radiogroup" aria-label="Budget maximum">' + BUDGETS.map(function (b, n) {
        return '<label><input type="radio" name="bud-' + j.id + '" value="' + b.id + '"' + (n === 0 ? ' checked' : '') + '><b>' + b.price + '</b><span>' + b.label + ' · ' + b.calls + ' appel' + (b.calls > 1 ? 's' : '') + '</span></label>';
      }).join('') + '</div><div class="grid2"><button class="btn-primary" type="button" data-consent="' + j.id + '">Prêter Scripteur</button><button class="btn-ghost" type="button" data-decline="' + j.id + '">Refuser</button></div>';
      if (['consented', 'ready', 'running'].indexOf(j.status) >= 0) act = '<button class="btn-ghost danger" type="button" data-revoke="' + j.id + '">Révoquer mon don</button>';
      return '<div class="job"><h3>' + esc(j.title) + '</h3><div class="meta"><span class="chip on">' + esc(STATUS[j.status] || j.status) + '</span><span class="chip">Wonq demandé : Scripteur</span></div>' + usage(j) + act + '</div>';
    }).join('') : '<p class="note">Aucune invitation.</p>';
  }
  function refresh() {
    rpc('agora_gift_owner_jobs').then(renderB).catch(function (e) { $('jobsB').innerHTML = '<p class="note">' + esc(e.message) + '</p>'; });
    rpc('agora_gift_donor_inbox').then(renderA).catch(function (e) { $('jobsA').innerHTML = '<p class="note">' + esc(e.message) + '</p>'; });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest('button'); if (!t) return; var d = t.dataset;
    var done = function () { refresh(); }, fail = function (err) { alert(err.message); };
    if (d.approve) rpc('agora_gift_approve_payload', { p_job: d.approve, p_payload: document.querySelector('[data-payload="' + d.approve + '"]').value.trim() }).then(done, fail);
    if (d.run) { t.disabled = true; supa.functions.invoke('agora-gift-run', { body: { jobId: d.run } }).then(function (r) { if (r.error) alert(r.error.message); refresh(); }); }
    if (d.revoke) rpc('agora_gift_revoke', { p_job: d.revoke }).then(done, fail);
    if (d.decline) rpc('agora_gift_decline', { p_job: d.decline }).then(done, fail);
    if (d.consent) {
      if (!card) return alert('Fiche Scripteur non chargée.');
      var b = BUDGETS.find(function (x) { return x.id === (document.querySelector('input[name="bud-' + d.consent + '"]:checked') || {}).value; }) || BUDGETS[0];
      rpc('agora_gift_consent', { p_job: d.consent, p_card: card, p_cost_micro_usd: b.cost, p_seconds: b.seconds, p_calls: b.calls, p_tokens: b.tokens, p_days: 2 }).then(done, fail);
    }
    if (d.read) rpc('agora_gift_result', { p_result: d.read }).then(function (rows) {
      var r = rows && rows[0]; if (!r) return;
      $('res-' + d.read).innerHTML = '<div class="out">' + esc(r.content) + '</div><div class="grid2" style="margin-top:10px"><button class="btn-primary" type="button" data-accept="' + r.id + '">Accepter</button><button class="btn-ghost" type="button" data-refuse="' + r.id + '">Refuser</button></div>';
    }, fail);
    if (d.prop) rpc('agora_gift_proposal', { p_result: d.prop }).then(function (rows) {
      var p = rows && rows[0]; if (!p) return;
      $('prop-' + d.prop).innerHTML = p.status === 'integrated' ? '<p class="note">Intégrée comme nouvelle version du brief.</p>'
        : '<label class="field">Proposition (copie modifiable)<textarea id="pb-' + p.id + '" maxlength="8000" rows="8">' + esc(p.body) + '</textarea></label><div class="grid2"><button class="btn-ghost" type="button" data-psave="' + p.id + '">Enregistrer la copie</button><button class="btn-primary" type="button" data-pint="' + p.id + '">Intégrer comme nouvelle version</button></div>';
    }, fail);
    if (d.psave) rpc('agora_gift_edit_proposal', { p_proposal: d.psave, p_body: $('pb-' + d.psave).value }).then(function () { t.textContent = 'Copie enregistrée'; }, fail);
    if (d.pint) rpc('agora_gift_edit_proposal', { p_proposal: d.pint, p_body: $('pb-' + d.pint).value }).then(function () { return rpc('agora_gift_integrate', { p_proposal: d.pint }); }).then(function () { refresh(); }, fail);
    if (d.accept) rpc('agora_gift_decide', { p_result: d.accept, p_decision: 'accepted' }).then(done, fail);
    if (d.refuse) rpc('agora_gift_decide', { p_result: d.refuse, p_decision: 'refused' }).then(done, fail);
  });
})();
