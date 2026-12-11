/* AGORA — vitrine d'une parcelle par le MODÈLE sans IA (déterministe).
   Mêmes entrées → même page, octet pour octet. Le modèle ne fait qu'assembler ce que le propriétaire a écrit
   (nom, brief, objectif, public, action, projets reliés, script accepté) : aucun prix, avis ou chiffre inventé,
   aucun lien inventé. La page porte la mention « modèle sans IA ».
   Stockage : navigateur du propriétaire, clé « <préfixe>agora-sites:<compte> », jamais publiée.
   Utilisé par app.js, site.html et les tests. */
(function (root) {
  'use strict';
  var PALETTE = ['#2f5d50', '#7a3b2e', '#2c4a7a', '#6b4f1d', '#4b3a6e', '#1f5f6b'];
  function hash(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clean(s, n) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n); }
  function para(t) { return esc(t).split(/\n{2,}/).map(function (b) { return '<p>' + b.replace(/\n/g, '<br>') + '</p>'; }).join(''); }
  function scriptHtml(t) {
    return esc(t).split(/\n{2,}/).map(function (b) {
      var m = /^##\s+(.+)$/m.exec(b);
      if (m && b.trim().indexOf('##') === 0) { var rest = b.replace(/^##\s+.+\n?/, ''); return '<h3>' + m[1] + '</h3>' + (rest ? '<p>' + rest.replace(/\n/g, '<br>') + '</p>' : ''); }
      return '<p>' + b.replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  /** Entrées retenues, normalisées : c'est leur empreinte qui identifie une version de la vitrine. */
  function inputsOf(parcel, city) {
    var spec = parcel.spec || {};
    var job = (parcel.jobs || []).filter(function (j) { return j.status === 'accepte' && j.output; }).slice(-1)[0];
    var links = (parcel.links || []).map(function (id) { var p = (city && city.parcels || []).find(function (x) { return x.id === id; }); return p ? clean(p.name, 60) : null; }).filter(Boolean).sort();
    return {
      name: clean(parcel.name, 80), brief: String(parcel.brief || '').trim().slice(0, 1500),
      goal: clean(spec.goal, 160), audience: clean(spec.audience, 160), cta: clean(spec.cta, 40),
      url: /^https:\/\/[^\s"'<>]+$/.test(parcel.url || '') && String(parcel.url).indexOf('/ville/site.html') < 0 ? parcel.url : '',
      links: links, script: job ? String(job.output.text).slice(0, 6000) : '', color: parcel.color || ''
    };
  }

  function render(inp) {
    var accent = /^#[0-9a-f]{6}$/i.test(inp.color) ? inp.color : PALETTE[parseInt(hash(inp.name), 16) % PALETTE.length];
    var lead = inp.goal || inp.brief.split(/(?<=[.!?])\s/)[0] || '';
    var cta = inp.cta ? (inp.url ? '<a class="cta" href="' + esc(inp.url) + '" rel="noopener">' + esc(inp.cta) + '</a>' : '<p class="cta-text">' + esc(inp.cta) + '</p>') : '';
    return '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<meta name="robots" content="noindex"><title>' + esc(inp.name) + '</title><style>' +
      ':root{--a:' + accent + ';--ink:#151515;--mute:#5c5c58;--paper:#faf9f6}' +
      '*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}' +
      'header{padding:56px 24px 40px;background:var(--a);color:#fff}main,header>div,footer{max-width:760px;margin:0 auto}' +
      'h1{margin:0 0 12px;font-size:clamp(34px,7vw,56px);line-height:1.05;letter-spacing:-.02em}header p{margin:0;font-size:20px;opacity:.92}' +
      'main{padding:16px 24px 48px}section{padding:28px 0;border-bottom:1px solid #e3e1dc}section:last-child{border-bottom:0}' +
      'h2{margin:0 0 10px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:var(--a)}h3{margin:18px 0 4px;font-size:15px}' +
      'ul{margin:0;padding-left:20px}.cta{display:inline-block;margin-top:8px;padding:14px 22px;border-radius:999px;background:var(--a);color:#fff;text-decoration:none;font-weight:600}' +
      '.cta-text{display:inline-block;margin:8px 0 0;padding:12px 18px;border-radius:12px;border:2px solid var(--a);font-weight:600}' +
      'footer{padding:20px 24px 40px;font-size:13px;color:var(--mute)}' +
      '</style></head><body>' +
      '<header><div><h1>' + esc(inp.name) + '</h1>' + (lead ? '<p>' + esc(lead) + '</p>' : '') + '</div></header><main>' +
      '<section><h2>Le projet</h2>' + para(inp.brief || 'Brief à préciser.') + cta + '</section>' +
      (inp.audience ? '<section><h2>Pour qui</h2><p>' + esc(inp.audience) + '</p></section>' : '') +
      (inp.script ? '<section><h2>Script du Reel (accepté)</h2>' + scriptHtml(inp.script) + '</section>' : '') +
      (inp.links.length ? '<section><h2>Projets reliés</h2><ul>' + inp.links.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></section>' : '') +
      '</main><footer>Vitrine assemblée par le modèle AGORA, sans IA, à partir du brief du projet. Aperçu privé, non publié.</footer></body></html>';
  }

  function build(parcel, city) {
    var inp = inputsOf(parcel, city), html = render(inp);
    return { title: inp.name, html: html, inputsHash: hash(JSON.stringify(inp)), htmlHash: hash(html), mode: 'modele' };
  }

  /* ---------- stockage local du propriétaire ---------- */
  function storeKey(prefix, owner) { return prefix + 'agora-sites:' + owner; }
  function readAll(storage, prefix, owner) { try { return JSON.parse(storage.getItem(storeKey(prefix, owner))) || {}; } catch (e) { return {}; } }
  function save(storage, prefix, owner, parcelId, site, nowIso) {
    if (!owner) throw new Error('Connectez-vous : la vitrine appartient à un compte.');
    var all = readAll(storage, prefix, owner), id = 'loc-' + hash(owner + ':' + parcelId);
    all[id] = { id: id, parcelId: parcelId, mode: site.mode, title: site.title, html: site.html, inputsHash: site.inputsHash, htmlHash: site.htmlHash, builtAt: nowIso || new Date().toISOString() };
    storage.setItem(storeKey(prefix, owner), JSON.stringify(all));
    return all[id];
  }
  function load(storage, prefix, owner, id) { return /^loc-[0-9a-f]{8}$/.test(id || '') ? readAll(storage, prefix, owner)[id] || null : null; }

  var api = { build: build, inputsOf: inputsOf, render: render, save: save, load: load, storeKey: storeKey, hash: hash };
  root.AgoraVitrineModele = api;
})(typeof window !== 'undefined' ? window : globalThis);
