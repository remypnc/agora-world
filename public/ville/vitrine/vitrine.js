/* AGORA — vitrine navigable générée depuis le brief structuré d'une parcelle.
   Lit la ville du compte connecté (ou une ville visitée avec ?ville=), jamais une autre ville privée.
   ?modele=studio-roblox affiche l'aperçu du modèle sans ville. */
(function () {
  'use strict';
  var ENV = window.AgoraEnv || { test: false, storePrefix: '' }, PJ = window.AgoraProjet;
  var SUPA_URL = 'https://kkcbmbfxuwzpptsgqjin.supabase.co', SUPA_KEY = 'sb_publishable_mhRZm1xU_qgXjvEZfKuPJA_Y5svfBsX';
  var supa = ENV.test ? ENV.backend : (window.supabase ? window.supabase.createClient(SUPA_URL, SUPA_KEY) : null);
  var QS = new URLSearchParams(location.search), parcelId = Number(QS.get('parcel')), villeId = QS.get('ville'), modele = QS.get('modele');
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>',
    ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  var state = { games: [], filter: 'Tous', spec: null, catalog: null, parcel: null };

  function say(t) { $('live').textContent = t; }
  function fail(title, text) {
    $('root').setAttribute('aria-busy', 'false');
    $('root').innerHTML = '<section class="empty"><h1>' + esc(title) + '</h1><p>' + esc(text) + '</p><a class="btn" href="app.html">Retour à ma ville</a></section>';
  }

  /* ---------- données ---------- */
  function localCity(uid) { try { return JSON.parse(localStorage.getItem(ENV.storePrefix + 'agora-city' + (uid ? ':' + uid : ''))); } catch (e) { return null; } }
  function getCity() {
    if (modele) return Promise.resolve({ city: null });
    if (!supa) return Promise.resolve({ city: localCity(null) });
    if (villeId) return supa.from('agora_cities').select('data').eq('owner', villeId).maybeSingle().then(function (r) { return { city: r.data && r.data.data, visit: true }; });
    return supa.auth.getUser().then(function (r) {
      var u = r.data && r.data.user;
      if (!u) return { city: localCity(null) };
      return supa.from('agora_cities').select('data').eq('owner', u.id).maybeSingle().then(function (q) { return { city: (q.data && q.data.data) || localCity(u.id) }; });
    });
  }
  function boot() {
    if (!PJ) return fail('Vitrine indisponible', 'Un fichier de la ville manque.');
    getCity().then(function (res) {
      var spec, name;
      if (modele) {
        spec = PJ.templateFor({ name: 'Studio Roblox' }); name = 'Studio Roblox';
        $('mode').textContent = 'Aperçu du modèle';
      } else {
        var p = res.city && (res.city.parcels || []).find(function (x) { return x.id === parcelId; });
        if (!p) return fail('Vitrine introuvable', 'Cette parcelle n’existe pas dans votre ville, ou la ville est privée.');
        if (!p.spec || !PJ.specComplete(p.spec)) return fail('Vitrine pas encore prête', 'Remplissez l’objectif, le public et l’action principale de « ' + p.name + ' » dans votre ville.');
        spec = p.spec; name = p.name; state.parcel = p;
        $('mode').textContent = res.visit ? 'Ville visitée' : 'Aperçu privé';
      }
      state.spec = spec; document.title = name + ' — Vitrine AGORA';
      if (!spec.catalog || !PJ.CATALOGS[spec.catalog]) return renderPlain(name, spec);
      return fetch(PJ.CATALOGS[spec.catalog].file, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
        .then(function (cat) { state.catalog = cat; render(name, spec, cat); }, function () { fail('Catalogue non connecté', 'Le catalogue relié à cette vitrine n’a pas pu être lu.'); });
    }, function () { fail('Vitrine indisponible', 'La ville n’a pas pu être chargée.'); });
  }

  /* ---------- rendu ---------- */
  // Couleur : cycle sur l'ordre du catalogue (deux voisins ne se ressemblent pas). Motif : selon le genre.
  var TONES = ['tomato', 'cobalt', 'sun', 'mint', 'lilac'];
  var PATTERN = { 'Party': 'studs', 'Évolution': 'stripes', 'Simulator': 'grid', 'Collection': 'confetti', 'Clicker': 'rings' };
  function tone(g, i) {
    var idx = state.catalog ? state.catalog.games.indexOf(g) : i;
    return 't-' + TONES[(idx < 0 ? i : idx) % TONES.length] + ' p-' + (PATTERN[(g.genres || [])[0]] || 'studs');
  }
  function cover(g, big) {
    return '<div class="cover ' + tone(g, 0) + (big ? ' big' : '') + '" aria-hidden="true">' +
      '<span class="title"><b>' + esc(g.name) + '</b></span>' +
      (g.thumb ? '<img alt="" loading="lazy" src="' + esc(g.thumb) + '" onerror="this.remove()">' : '') + '</div>';
  }
  function genresOf(games) {
    var seen = {}; games.forEach(function (g) { (g.genres || []).forEach(function (x) { seen[x] = (seen[x] || 0) + 1; }); });
    return Object.keys(seen).sort(function (a, b) { return seen[b] - seen[a]; });
  }
  function render(name, spec, cat) {
    var live = cat.games.filter(function (g) { return g.status === 'publie' && PJ.robloxLinkOk(g.url); });
    var soon = cat.games.filter(function (g) { return g.status === 'teste'; });
    state.games = live;
    var gs = genresOf(live);
    $('root').innerHTML =
      '<section class="hero">' +
        '<p class="kicker">' + esc(cat.studio) + '</p>' +
        '<h1>' + live.length + ' jeux Roblox <span class="hl">à&nbsp;lancer</span> tout de suite.</h1>' +
        // le brief (objectif, public) reste interne : la page parle aux joueurs
        '<p class="goal">Choisissez un jeu : il s’ouvre directement dans Roblox.</p>' +
        '<div class="hero-cta"><a class="btn btn-main" href="#jeux">' + ICON.play + '<span>Voir les jeux</span></a></div>' +
        '<div class="hero-stack" aria-hidden="true">' + live.slice(0, 3).map(function (g, i) { return '<span class="hs hs' + i + ' ' + tone(g, i) + '"><b>' + esc(g.name) + '</b></span>'; }).join('') + '</div>' +
      '</section>' +
      '<section id="jeux" class="games" aria-labelledby="jeuxTitle">' +
        '<div class="games-head"><h2 id="jeuxTitle">Les jeux</h2><p id="count" class="count"></p></div>' +
        '<div class="filters" role="toolbar" aria-label="Filtrer par genre">' + ['Tous'].concat(gs).map(function (g) { return '<button type="button" class="chip" data-filter="' + esc(g) + '" aria-pressed="' + (g === 'Tous') + '">' + esc(g) + '</button>'; }).join('') + '</div>' +
        '<ul id="grid" class="grid"></ul>' +
      '</section>' +
      (soon.length ? '<section class="soon" aria-labelledby="soonTitle"><h2 id="soonTitle">Bientôt sur Roblox</h2><p class="soon-lead">Testés dans Roblox Studio, pas encore publiés : pas de lien pour l’instant.</p><ul>' +
        soon.map(function (g, i) { return '<li class="' + tone(g, i) + '"><span class="dot"></span><b>' + esc(g.name) + '</b><span>' + esc(g.pitch) + '</span></li>'; }).join('') + '</ul></section>' : '') +
      '<footer class="foot"><p>Jeux et liens : <a href="' + esc(cat.source.url) + '" target="_blank" rel="noopener">' + esc(cat.source.label) + '</a>, relevé du ' + PJ.frDate(cat.source.lastReading) + '.</p><p>Vitrine générée dans AGORA · © OKEYSHO</p></footer>';
    $('root').setAttribute('aria-busy', 'false');
    drawGrid(true);
  }
  function renderPlain(name, spec) {
    $('root').setAttribute('aria-busy', 'false');
    $('root').innerHTML = '<section class="hero"><p class="kicker">' + esc(name) + '</p><h1><span>' + esc(spec.goal) + '</span></h1><p class="goal">' + esc(spec.audience) + '</p></section><section class="empty"><p>Aucun catalogue relié : cette vitrine n’a encore rien à montrer.</p></section>';
  }
  function drawGrid(first) {
    var list = state.games.filter(function (g) { return state.filter === 'Tous' || (g.genres || []).indexOf(state.filter) >= 0; });
    $('count').textContent = list.length + (list.length > 1 ? ' jeux' : ' jeu');
    $('grid').innerHTML = list.map(function (g, i) {
      return '<li class="card' + (first ? ' enter' : ' swap') + '" style="--i:' + i + ';--r:' + (i % 3 === 0 ? -1.2 : i % 3 === 1 ? .8 : -.4) + 'deg">' +
        '<button type="button" class="card-open" data-game="' + esc(g.id) + '" aria-haspopup="dialog">' + cover(g) +
        '<span class="card-body"><b class="sr">' + esc(g.name) + ', </b><span class="num">' + String(i + 1).padStart(2, '0') + '</span><span class="tags">' + (g.genres || []).map(esc).join(' · ') + '</span><span class="more">Voir la fiche</span></span></button>' +
        '<a class="play ' + tone(g, i) + '" href="' + esc(g.url) + '" target="_blank" rel="noopener" aria-label="' + esc(state.spec.cta) + ' : ' + esc(g.name) + ' (nouvel onglet)">' + ICON.play + '<span>Jouer</span></a></li>';
    }).join('');
    if (!first) say(list.length + ' jeux affichés');
  }
  function openSheet(id, opener) {
    var g = state.games.find(function (x) { return x.id === id; }); if (!g) return;
    var d = $('sheet');
    d.innerHTML = '<div class="sheet-in ' + tone(g, 0) + '">' + cover(g, true) +
      '<button type="button" class="x" data-close aria-label="Fermer">' + ICON.close + '</button>' +
      '<div class="sheet-body"><p class="kicker">' + (g.genres || []).map(esc).join(' · ') + (g.version ? ' · ' + esc(g.version) : '') + '</p>' +
      '<h2 id="sheetTitle">' + esc(g.name) + '</h2><p class="pitch">' + esc(g.pitch) + '</p>' +
      '<a class="btn btn-main wide" href="' + esc(g.url) + '" target="_blank" rel="noopener">' + ICON.play + '<span>' + esc(state.spec.cta) + '</span>' + ICON.ext + '</a>' +
      '<p class="src">Lien relevé dans le catalogue Notion le ' + PJ.frDate(state.catalog.source.lastReading) + ' · s’ouvre dans un nouvel onglet</p></div></div>';
    d._opener = opener;
    d.showModal(); d.classList.remove('closing');
  }
  function closeSheet() {
    var d = $('sheet'); if (!d.open) return;
    var done = function () { d.close(); d.classList.remove('closing'); if (d._opener) d._opener.focus(); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return done();
    d.classList.add('closing'); setTimeout(done, 180);
  }

  /* ---------- interactions ---------- */
  document.addEventListener('click', function (e) {
    var f = e.target.closest('[data-filter]');
    if (f) { state.filter = f.dataset.filter; [].forEach.call(document.querySelectorAll('[data-filter]'), function (b) { b.setAttribute('aria-pressed', b === f); }); drawGrid(false); return; }
    var o = e.target.closest('[data-game]'); if (o) { openSheet(o.dataset.game, o); return; }
    if (e.target.closest('[data-close]') || e.target === $('sheet')) closeSheet();
  });
  $('sheet').addEventListener('cancel', function (e) { e.preventDefault(); closeSheet(); });
  if (ENV.test) document.documentElement.classList.add('env-test');
  boot();
})();
