/* AGORA — Ma ville. Vanilla JS, Supabase pour les comptes, Stripe Payment Links pour les parcelles payantes. */
(function () {
  'use strict';

  var SUPA_URL = 'https://kkcbmbfxuwzpptsgqjin.supabase.co';
  var SUPA_KEY = 'sb_publishable_mhRZm1xU_qgXjvEZfKuPJA_Y5svfBsX';
  // Parcelle de rang k (k >= 4) : k - 3 dollars. Un lien de paiement par montant.
  var PAY_LINKS = {
    1: 'https://buy.stripe.com/fZu5kv9dXgCV0Xc4z19fW02',
    2: 'https://buy.stripe.com/eVq9ALbm50DXfS6d5x9fW03',
    3: 'https://buy.stripe.com/cNi6ozcq95Yh49o3uX9fW04',
    4: 'https://buy.stripe.com/aFa28j2Pz72l8pEe9B9fW05',
    5: 'https://buy.stripe.com/fZu8wH89T86p35k5D59fW06'
  };
  var FREE = 3;
  var A = 'assets/';
  var SRC = {
    ground: A + 'tile-ground.webp', road: A + 'tile-road.webp', ghost: A + 'plot-ghost.webp',
    shop: A + 'city-shop.webp', chantier: A + 'city-chantier.webp', dome: A + 'city-dome.webp',
    tower: A + 'city-tower.webp', atelier: A + 'city-atelier.webp', studio: A + 'city-studio.webp', kiosk: A + 'city-kiosk.webp'
  };
  var KINDS = ['dome', 'studio', 'atelier', 'tower', 'kiosk', 'shop'];
  var BUD = [A + 'buddy-0.webp', A + 'buddy-1.webp', A + 'buddy-2.webp', A + 'buddy-3.webp'];
  var NAMES = ['Lou', 'Sam', 'Noa', 'Eli', 'Tim', 'Ana', 'Kai', 'Mia', 'Rio', 'Zoé'];

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var supa = window.supabase ? window.supabase.createClient(SUPA_URL, SUPA_KEY) : null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var key = function (i, j) { return i + ',' + j; };
  var pos = function (x, y) { return { x: (x - y) * 106.066, y: (x + y) * 56.945 }; };

  /* ---------- state ---------- */
  var S = {
    city: null, user: null, admin: false, credits: 0,
    selected: null, hover: null, mode: 'idle', movingId: null,
    pan: { x: 0, y: 10 }, zoom: 1, people: [], fresh: {}
  };

  function starter() {
    return {
      v: 1, nextId: 2,
      island: [key(0, 0), key(1, 0), key(0, 1), key(1, 1)], roads: [],
      parcels: [{ id: 1, i: 0, j: 0, name: 'Ma boutique', brief: 'Vendre en ligne les premiers produits.', kind: 'shop', status: 'ouvert', links: [] }],
      residents: [{ name: 'Lou', v: 0 }, { name: 'Sam', v: 1 }, { name: 'Noa', v: 3 }]
    };
  }
  function sets() { return { island: new Set(S.city.island), roads: new Set(S.city.roads) }; }
  function parcelAt(k) { return S.city.parcels.find(function (p) { return key(p.i, p.j) === k; }); }
  function byId(id) { return S.city.parcels.find(function (p) { return p.id === id; }); }
  function rank() { return S.city.parcels.length + 1; }
  function priceOf(k) { return (S.admin || k <= FREE) ? 0 : k - FREE; }
  function canBuild() { return S.admin || S.city.parcels.length < FREE + S.credits; }

  /* ---------- persistence ---------- */
  var saveT = null;
  function save() {
    try { localStorage.setItem('agora-city', JSON.stringify(S.city)); } catch (e) {}
    if (!S.user || !supa) return;
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      supa.from('agora_cities').upsert({ owner: S.user.id, data: S.city }).then(function (r) {
        if (r.error) say('Sauvegarde impossible : ' + r.error.message);
      });
    }, 600);
  }
  function loadLocal() {
    try { var c = JSON.parse(localStorage.getItem('agora-city')); if (c && c.parcels && c.parcels.length) return c; } catch (e) {}
    return null;
  }

  /* ---------- geometry helpers ---------- */
  function grow(island, i, j) { for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) island.add(key(i + a, j + b)); }
  function route(i, j, selfId) {
    var g = sets(); var occ = new Set();
    S.city.parcels.forEach(function (p) { if (p.id !== selfId) occ.add(key(p.i, p.j)); });
    if (!occ.size) return;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var adj = function (a, b) { return dirs.some(function (d) { return occ.has(key(a + d[0], b + d[1])); }); };
    if (adj(i, j)) return;
    var start = key(i, j), prev = {}; prev[start] = null; var q = [[i, j]], goal = null;
    while (q.length) {
      var c = q.shift(), k = key(c[0], c[1]);
      if (k !== start && (g.roads.has(k) || adj(c[0], c[1]))) { goal = k; break; }
      dirs.forEach(function (d) { var n = key(c[0] + d[0], c[1] + d[1]); if (g.island.has(n) && !occ.has(n) && !(n in prev)) { prev[n] = k; q.push([c[0] + d[0], c[1] + d[1]]); } });
    }
    for (var k2 = goal; k2 && k2 !== start; k2 = prev[k2]) g.roads.add(k2);
    S.city.roads = Array.from(g.roads);
  }

  /* ---------- rendering ---------- */
  var world = $('world'), stage = $('stage');
  var layer = {};
  ['tiles', 'links', 'hits', 'fx', 'blds', 'people', 'top'].forEach(function (n) {
    var d = document.createElement('div'); d.className = 'layer-' + n; world.appendChild(d); layer[n] = d;
  });
  function applyView() { world.style.transform = 'translate(' + S.pan.x + 'px,' + S.pan.y + 'px) scale(' + S.zoom + ')'; }

  function render() {
    var g = sets();
    var cells = Array.from(g.island).map(function (k) { var a = k.split(',').map(Number); return { k: k, i: a[0], j: a[1] }; })
      .sort(function (a, b) { return (a.i + a.j) - (b.i + b.j); });
    var h = '';
    cells.forEach(function (c) {
      var p = pos(c.i, c.j);
      h += '<img class="tile" alt="" src="' + (g.roads.has(c.k) ? SRC.road : SRC.ground) + '" style="left:' + (p.x - 120) + 'px;top:' + (p.y - 95) + 'px;width:240px;height:190px;z-index:' + (c.i + c.j + 100) + '">';
    });
    layer.tiles.innerHTML = h;

    h = '';
    cells.forEach(function (c) {
      if (parcelAt(c.k) || g.roads.has(c.k)) return;
      var p = pos(c.i, c.j);
      h += '<button class="hit" type="button" data-k="' + c.k + '" aria-label="Case libre : créer la parcelle ' + rank() + '" style="left:' + (p.x - 106) + 'px;top:' + (p.y - 57) + 'px;z-index:200"></button>';
    });
    layer.hits.innerHTML = h;

    h = '';
    S.city.parcels.forEach(function (pc) {
      (pc.links || []).forEach(function (lid) {
        var o = byId(lid); if (!o) return;
        var a = pos(pc.i, pc.j), b = pos(o.i, o.j), dx = b.x - a.x, dy = b.y - a.y;
        h += '<span class="link-line" style="left:' + a.x + 'px;top:' + a.y + 'px;width:' + Math.hypot(dx, dy) + 'px;transform:rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg);z-index:205"></span>';
      });
    });
    layer.links.innerHTML = h;

    h = '';
    S.city.parcels.slice().sort(function (a, b) { return (a.i + a.j) - (b.i + b.j); }).forEach(function (pc) {
      var p = pos(pc.i, pc.j), z = 300 + (pc.i + pc.j + 60) * 4;
      var src = pc.status === 'chantier' ? SRC.chantier : SRC[pc.kind] || SRC.dome;
      var cls = 'bld' + (pc.status === 'pause' ? ' pause' : '') + (S.fresh[pc.id] ? ' new' : '');
      h += '<button class="' + cls + '" type="button" data-k="' + key(pc.i, pc.j) + '" aria-label="' + esc(pc.name) + '" style="left:' + (p.x - 70) + 'px;top:' + (p.y - 150) + 'px;z-index:' + z + '"><img alt="" src="' + src + '"></button>';
      h += '<span class="bdot' + (pc.status === 'ouvert' ? '' : ' ring') + '" style="left:' + (p.x - 6) + 'px;top:' + (p.y - 138) + 'px;z-index:9000"></span>';
    });
    layer.blds.innerHTML = h;
    S.fresh = {};
    renderFx();
    renderPanel();
  }

  function renderFx() {
    var h = '', g = sets();
    if (S.selected) h += diamond(S.selected, 'solid');
    var hov = S.hover;
    var hovP = hov && parcelAt(hov);
    if (hov && hov !== S.selected) h += diamond(hov, hovP ? 'solid' : 'dash');
    var gk = S.mode === 'move' ? null : (hov && !hovP && !g.roads.has(hov) ? hov : (S.selected && !parcelAt(S.selected) ? S.selected : null));
    var top = '';
    if (gk) {
      var a = gk.split(',').map(Number), p = pos(a[0], a[1]), k = rank(), pr = priceOf(k);
      h += '<img class="ghost" alt="" src="' + SRC.ghost + '" style="left:' + (p.x - 120) + 'px;top:' + (p.y - 113) + 'px;width:240px;height:190px;z-index:250">';
      top += '<div class="plus" style="left:' + p.x + 'px;top:' + (p.y - 132) + 'px"><button type="button" data-plus="' + gk + '" aria-label="Créer un projet ici"><svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><span>' + (pr ? 'Parcelle ' + k + ' · ' + pr + ' $' : 'Parcelle ' + k + ' · offerte') + '</span></div>';
    }
    if (hovP) { var q = pos(hovP.i, hovP.j); top += '<span class="tag" style="left:' + q.x + 'px;top:' + (q.y - 214) + 'px">' + esc(hovP.name) + '</span>'; }
    if (S.mode === 'move' && hov && !hovP) { var m = hov.split(',').map(Number), mp = pos(m[0], m[1]); top += '<span class="tag" style="left:' + mp.x + 'px;top:' + (mp.y - 96) + 'px">Déplacer ici</span>'; }
    layer.fx.innerHTML = h;
    layer.top.innerHTML = top;
  }
  function diamond(k, style) {
    var a = k.split(',').map(Number), p = pos(a[0], a[1]);
    return '<svg class="hl" viewBox="0 0 212 114" style="left:' + (p.x - 106) + 'px;top:' + (p.y - 57) + 'px;z-index:210"><polygon points="106,3 209,57 106,111 3,57" fill="rgba(255,255,255,.22)" stroke="#111" stroke-width="' + (style === 'solid' ? 3 : 2.5) + '"' + (style === 'dash' ? ' stroke-dasharray="8 6"' : '') + '/></svg>';
  }

  /* ---------- panel ---------- */
  var ICO = {
    pin: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    link: '<svg class="ico" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    move: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>',
    user: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-3.8 3.8-5.5 7-5.5s6 1.7 7 5.5"/></svg>',
    build: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/></svg>',
    card: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>',
    spark: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3c.6 4 2 5.4 6 6-4 .6-5.4 2-6 6-.6-4-2-5.4-6-6 4-.6 5.4-2 6-6z"/></svg>'
  };
  function renderPanel() {
    var c = S.city, k = rank(), pr = priceOf(k);
    $('stats').textContent = c.parcels.length + (c.parcels.length > 1 ? ' parcelles' : ' parcelle') + ' · ' + c.residents.length + ' habitants · ' + c.roads.length + (c.roads.length > 1 ? ' routes' : ' route');
    var sel = S.selected && parcelAt(S.selected), h = '';
    if (S.mode === 'move') {
      var mv = byId(S.movingId);
      h = '<div class="ctx-head"><h2>Déplacer « ' + esc(mv && mv.name) + ' »</h2></div><p class="ctx-text">Cliquez sur une case libre de l’île. Les habitants traceront une nouvelle route.</p><div class="btn-row"><button class="btn-ghost" type="button" data-act="cancelMove">Annuler</button></div>';
    } else if (sel) {
      var links = (sel.links || []).map(function (id) { var o = byId(id); return o ? esc(o.name) : ''; }).filter(Boolean);
      var opts = c.parcels.filter(function (p) { return p.id !== sel.id && (sel.links || []).indexOf(p.id) < 0; });
      h = '<div class="ctx-head"><div><h2>' + esc(sel.name) + '</h2><p class="mono muted" style="margin:6px 0 0">Parcelle ' + (c.parcels.indexOf(sel) + 1) + '</p></div><span class="status">' + (sel.status === 'ouvert' ? 'Ouverte' : sel.status === 'pause' ? 'En pause' : 'Chantier') + '</span></div>' +
        '<p class="ctx-text">' + esc(sel.brief) + '</p>' +
        '<p class="note">' + (links.length ? 'Travaille avec : ' + links.join(', ') : 'Ne travaille encore avec aucune parcelle.') + '</p>' +
        '<div class="btn-row"><button class="btn-ghost" type="button" data-act="person">' + ICO.user + 'Installer un habitant</button><button class="btn-ghost" type="button" data-act="move">' + ICO.move + 'Déplacer</button></div>' +
        (opts.length ? '<label class="field">Relier à une autre parcelle<select id="linkSel"><option value="">Choisir une parcelle</option>' + opts.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label><button class="btn-ghost" type="button" data-act="link">' + ICO.link + 'Relier</button>' : '');
    } else if (S.selected) {
      var needPay = !canBuild();
      h = '<div class="ctx-head"><h2>Nouveau projet</h2><span class="price">' + (pr ? 'Parcelle ' + k + ' · ' + pr + ' $' : 'Parcelle ' + k + ' · offerte') + '</span></div>' +
        '<label class="field">Nom du projet<input id="fName" maxlength="60" placeholder="Projet ' + k + '"></label>' +
        '<label class="field">Brief, ce que la parcelle doit faire<textarea id="fBrief" maxlength="600" placeholder="Ex. faire des vidéos courtes pour ma boutique"></textarea></label>' +
        (c.parcels.length ? '<label class="field">Travaille avec<select id="fLink"><option value="">Aucune parcelle pour l’instant</option>' + c.parcels.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label>' : '') +
        '<button class="btn-primary" type="button" data-act="build">' + (needPay ? ICO.card + 'Payer ' + pr + ' $ et construire' : ICO.build + (S.admin && k > FREE ? 'Construire (admin)' : 'Construire, offerte')) + '</button>' +
        '<p class="note">Les 3 premières parcelles sont offertes, puis chacune coûte 1 $ de plus que la précédente.</p>';
    } else {
      h = '<h2 class="sec-title">' + ICO.spark + 'Bienvenue</h2><p class="ctx-text">Survolez l’île : une parcelle flotte au-dessus de chaque case libre. Cliquez sur le bouton + pour y lancer un nouveau projet.</p>' +
        (S.admin ? '<button class="btn-ghost" type="button" data-act="import">' + ICO.build + 'Importer notre AGORA</button>' : '');
    }
    $('context').innerHTML = h;

    $('rows').innerHTML = c.parcels.map(function (p, idx) {
      var cur = key(p.i, p.j) === S.selected;
      return '<button class="row-btn" type="button" data-row="' + key(p.i, p.j) + '" aria-current="' + cur + '"><span class="dot' + (p.status === 'ouvert' ? '' : p.status === 'pause' ? ' pause' : ' ring') + '"></span><span class="row-main"><b>' + esc(p.name) + '</b><span>' + esc(p.brief) + '</span></span><span class="status">' + (idx + 1) + '</span></button>';
    }).join('');
    $('peopleList').textContent = c.residents.map(function (r) { return r.name; }).join(' · ');

    var acc = $('accountBtn');
    acc.innerHTML = S.user ? ICO.user + '<span>' + esc(S.user.email.split('@')[0]) + '</span>' + (S.admin ? '<span class="badge">Admin</span>' : '') : ICO.user + '<span>Se connecter</span>';
  }

  /* ---------- people (walk on tile borders, talk) ---------- */
  function corners() {
    var out = [];
    S.city.island.forEach(function (k) { var a = k.split(',').map(Number); out.push([a[0] + 0.5, a[1] + 0.5], [a[0] - 0.5, a[1] + 0.5], [a[0] + 0.5, a[1] - 0.5]); });
    var g = sets();
    return out.filter(function (c) { return g.island.has(key(Math.round(c[0] - 0.5), Math.round(c[1] - 0.5))) || g.island.has(key(Math.round(c[0] + 0.5), Math.round(c[1] + 0.5))); });
  }
  function spawnPeople() {
    layer.people.innerHTML = '';
    var cs = corners();
    S.people = S.city.residents.map(function (r, n) {
      var c = cs[(n * 7) % cs.length] || [0.5, 0.5];
      var el = document.createElement('div'); el.className = 'person';
      el.innerHTML = '<img alt="" src="' + BUD[r.v % 4] + '">';
      layer.people.appendChild(el);
      return { el: el, img: el.firstChild, x: c[0], y: c[1], path: [], face: 1, talk: 0, next: performance.now() + 600 + n * 900 + Math.random() * 2500, bubble: null, partner: null };
    });
  }
  function say(t) { $('live').textContent = t; }
  function startTalk(a, b, now) {
    var dur = 2600 + Math.random() * 2600;
    [a, b].forEach(function (p) {
      p.talk = now + dur; p.path = [];
    });
    a.face = (pos(b.x, b.y).x >= pos(a.x, a.y).x) ? 1 : -1; b.face = -a.face;
    var bb = document.createElement('span'); bb.className = 'bubble'; bb.innerHTML = '<i></i><i></i><i></i>';
    a.el.appendChild(bb); a.bubble = bb;
    setTimeout(function () {
      if (bb.parentNode) bb.parentNode.removeChild(bb);
      var rb = document.createElement('span'); rb.className = 'bubble'; rb.innerHTML = '<i></i><i></i><i></i>';
      if (b.talk > performance.now()) { b.el.appendChild(rb); b.bubble = rb; }
    }, dur / 2);
  }
  function plan(p, tx, ty) {
    // L-shaped walk along tile borders (half-integer lines)
    p.path = [[tx, p.y], [tx, ty]];
  }
  var last = performance.now();
  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    S.people.forEach(function (p) {
      if (p.talk) {
        if (now > p.talk) { p.talk = 0; if (p.bubble && p.bubble.parentNode) p.bubble.parentNode.removeChild(p.bubble); p.bubble = null; p.next = now + 1500 + Math.random() * 4000; }
      } else if (p.path.length) {
        var t = p.path[0], dx = t[0] - p.x, dy = t[1] - p.y, d = Math.hypot(dx, dy), sp = 0.75 * dt;
        if (d <= sp) {
          p.x = t[0]; p.y = t[1]; p.path.shift();
          if (!p.path.length) {
            if (p.partner && !p.partner.talk && !p.partner.path.length) startTalk(p, p.partner, now);
            else p.next = now + 1200 + Math.random() * 4500;
            p.partner = null;
          }
        } else {
          p.x += dx / d * sp; p.y += dy / d * sp;
          var sx = (dx - dy);
          if (Math.abs(sx) > 0.001) p.face = sx > 0 ? 1 : -1;
        }
      } else if (now > p.next && !reduced) {
        var r = Math.random();
        if (r < 0.3 && S.people.length > 1) {
          var others = S.people.filter(function (o) { return o !== p && !o.talk; });
          var o = others[Math.floor(Math.random() * others.length)];
          if (o) { p.partner = o; o.path = []; o.next = now + 9000; plan(p, o.x + 0.28, o.y); }
        } else if (r < 0.8) {
          var cs = corners(), c = cs[Math.floor(Math.random() * cs.length)];
          if (c) plan(p, c[0], c[1]);
        } else {
          p.face = -p.face; p.next = now + 1500 + Math.random() * 3500;
        }
      }
      var s = pos(p.x, p.y), walking = p.path.length > 0;
      var bob = walking ? -Math.abs(Math.sin(now / 95)) * 4 : 0;
      p.el.style.transform = 'translate(' + (s.x - 25) + 'px,' + (s.y - 63 + bob) + 'px)';
      p.el.style.zIndex = Math.round(302 + (p.x + p.y + 60) * 4);
      p.img.style.transform = 'scaleX(' + p.face + ')' + (walking ? ' rotate(' + (Math.sin(now / 95) * 3) + 'deg)' : '');
    });
    requestAnimationFrame(tick);
  }

  /* ---------- actions ---------- */
  function select(k) {
    if (S.mode === 'move') {
      if (parcelAt(k) || S.city.roads.indexOf(k) >= 0) return;
      var p = byId(S.movingId), a = k.split(',').map(Number);
      p.i = a[0]; p.j = a[1];
      var g = sets(); grow(g.island, a[0], a[1]); S.city.island = Array.from(g.island);
      route(a[0], a[1], p.id);
      S.mode = 'idle'; S.movingId = null; S.selected = k;
      save(); render(); say(p.name + ' déplacée.');
      return;
    }
    S.selected = k; openPanel(true); render();
  }
  function build() {
    var k = rank(), pr = priceOf(k);
    var a = S.selected.split(',').map(Number);
    var name = ($('fName').value || '').trim() || ('Projet ' + k);
    var brief = ($('fBrief').value || '').trim() || 'Brief à préciser.';
    var link = $('fLink') ? Number($('fLink').value) || null : null;
    if (!canBuild()) {
      if (!S.user) { openAuth('Connectez-vous pour acheter la parcelle ' + k + '.'); return; }
      var url = PAY_LINKS[pr];
      if (!url) { say('Cette parcelle n’est pas encore en vente en ligne.'); alertBox('Cette parcelle n’est pas encore en vente en ligne.'); return; }
      try { localStorage.setItem('agora-pending', JSON.stringify({ i: a[0], j: a[1], name: name, brief: brief, link: link })); } catch (e) {}
      location.href = url + '?client_reference_id=' + encodeURIComponent(S.user.id) + (S.user.email ? '&prefilled_email=' + encodeURIComponent(S.user.email) : '');
      return;
    }
    place(a[0], a[1], name, brief, link);
  }
  function place(i, j, name, brief, link) {
    var c = S.city, id = c.nextId++;
    var p = { id: id, i: i, j: j, name: name.slice(0, 60), brief: brief.slice(0, 600), kind: KINDS[(id - 2) % KINDS.length], status: 'chantier', links: link ? [link] : [] };
    c.parcels.push(p);
    var g = sets(); grow(g.island, i, j); c.island = Array.from(g.island);
    route(i, j, id);
    var nm = NAMES[(c.residents.length) % NAMES.length];
    c.residents.push({ name: nm, v: c.residents.length % 4 });
    S.fresh[id] = 1; S.selected = key(i, j); S.hover = null;
    save(); render(); addPerson(c.residents[c.residents.length - 1], i + 0.5, j + 0.5);
    say('Chantier lancé : ' + p.name);
    setTimeout(function () { p.status = 'ouvert'; S.fresh[id] = 1; save(); render(); say(p.name + ' est ouverte.'); }, reduced ? 300 : 2600);
  }
  function addPerson(r, x, y) {
    var el = document.createElement('div'); el.className = 'person'; el.innerHTML = '<img alt="" src="' + BUD[r.v % 4] + '">';
    layer.people.appendChild(el);
    S.people.push({ el: el, img: el.firstChild, x: x, y: y, path: [], face: 1, talk: 0, next: performance.now() + 1200, bubble: null, partner: null });
  }
  function alertBox(t) { $('context').insertAdjacentHTML('beforeend', '<p class="note" role="alert">' + esc(t) + '</p>'); }

  /* ---------- admin import of our AGORA ---------- */
  function importAgora() {
    fetch('agora-world.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (w) {
      var agents = (w.view && w.view.agents) || [];
      var founders = agents.filter(function (a) { return a.kind === 'fondateur'; });
      var crew = agents.filter(function (a) { return a.kind !== 'fondateur'; });
      var cells = [];
      for (var i = -9; i <= 9; i++) for (var j = -9; j <= 9; j++) {
        var mi = ((i % 3) + 3) % 3, mj = ((j % 3) + 3) % 3;
        if (mi !== 2 && mj !== 2) cells.push([i, j]);
      }
      cells.sort(function (a, b) { return Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])) || (Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])); });
      var parcels = founders.map(function (f, n) {
        var c = cells[n]; var biz = String(f.business || '').split(' — ');
        return { id: n + 1, i: c[0], j: c[1], name: f.name, brief: biz[1] || biz[0] || '', kind: KINDS[n % KINDS.length], status: f.status === 'sommeil' ? 'pause' : 'ouvert', links: [] };
      });
      var island = new Set(), roads = new Set(), mi0 = 99, ma0 = -99, mi1 = 99, ma1 = -99;
      parcels.forEach(function (p) { mi0 = Math.min(mi0, p.i); ma0 = Math.max(ma0, p.i); mi1 = Math.min(mi1, p.j); ma1 = Math.max(ma1, p.j); });
      for (var a = mi0 - 1; a <= ma0 + 1; a++) for (var b = mi1 - 1; b <= ma1 + 1; b++) {
        island.add(key(a, b));
        var ra = ((a % 3) + 3) % 3, rb = ((b % 3) + 3) % 3;
        if ((ra === 2 || rb === 2) && a >= mi0 && a <= ma0 && b >= mi1 && b <= ma1) roads.add(key(a, b));
      }
      S.city = { v: 1, nextId: parcels.length + 1, island: Array.from(island), roads: Array.from(roads), parcels: parcels,
        residents: crew.map(function (a, n) { return { name: a.name, v: n % 4 }; }) };
      S.selected = null; S.zoom = 0.55; S.pan = { x: 0, y: 0 }; applyView();
      save(); render(); spawnPeople(); say('AGORA importée : ' + parcels.length + ' projets et ' + crew.length + ' habitants.');
    }).catch(function () { alertBox('Import impossible : world.json introuvable.'); });
  }

  /* ---------- auth ---------- */
  function openAuth(msg) { $('authMsg').textContent = msg || ''; $('authDlg').showModal(); }
  function refreshAccount() {
    if (!supa) return Promise.resolve();
    return supa.auth.getUser().then(function (r) {
      S.user = r.data && r.data.user || null;
      if (!S.user) { S.admin = false; S.credits = 0; return; }
      return Promise.all([
        supa.rpc('agora_is_admin'),
        supa.from('agora_cities').select('data,credits').eq('owner', S.user.id).maybeSingle()
      ]).then(function (res) {
        S.admin = !!res[0].data;
        var row = res[1].data;
        S.credits = row ? row.credits : 0;
        if (row && row.data && row.data.parcels && row.data.parcels.length) { S.city = row.data; }
        else { save(); }
      });
    });
  }
  function resumePending() {
    var p = null; try { p = JSON.parse(localStorage.getItem('agora-pending')); } catch (e) {}
    if (!p || !S.user) return;
    var tries = 0;
    (function wait() {
      supa.from('agora_cities').select('credits').eq('owner', S.user.id).maybeSingle().then(function (r) {
        S.credits = r.data ? r.data.credits : 0;
        if (canBuild()) {
          localStorage.removeItem('agora-pending');
          if (!parcelAt(key(p.i, p.j))) place(p.i, p.j, p.name, p.brief, p.link);
        } else if (++tries < 10) setTimeout(wait, 2000);
        else say('Paiement reçu ? Le crédit n’est pas encore arrivé, réessayez dans un instant.');
      });
    })();
  }
  $('authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var mode = e.submitter && e.submitter.value, email = $('authEmail').value.trim(), pass = $('authPass').value;
    var p = mode === 'signup'
      ? supa.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: location.origin + '/ville/app.html' } })
      : supa.auth.signInWithPassword({ email: email, password: pass });
    $('authMsg').textContent = '…';
    p.then(function (r) {
      if (r.error) { $('authMsg').textContent = r.error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : r.error.message; return; }
      if (mode === 'signup' && !r.data.session) { $('authMsg').textContent = 'Compte créé. Confirmez votre e-mail avec le lien reçu, puis connectez-vous ici.'; return; }
      $('authDlg').close();
      refreshAccount().then(function () { render(); spawnPeople(); resumePending(); });
    });
  });
  $('authCancel').addEventListener('click', function () { $('authDlg').close(); });
  $('accountBtn').addEventListener('click', function () {
    if (S.user) { if (confirm('Se déconnecter ?')) supa.auth.signOut().then(function () { S.user = null; S.admin = false; S.credits = 0; render(); }); }
    else openAuth();
  });

  /* ---------- events ---------- */
  function openPanel(v) {
    document.getElementById('app').classList.toggle('closed', !v);
    $('panelOpen').hidden = v;
  }
  $('panelClose').addEventListener('click', function () { openPanel(false); });
  $('panelOpen').addEventListener('click', function () { openPanel(true); });
  $('zoomIn').addEventListener('click', function () { S.zoom = Math.min(1.8, S.zoom * 1.2); applyView(); });
  $('zoomOut').addEventListener('click', function () { S.zoom = Math.max(0.3, S.zoom / 1.2); applyView(); });
  $('recenter').addEventListener('click', function () { S.zoom = S.city.parcels.length > 8 ? 0.55 : 1; S.pan = { x: 0, y: 10 }; applyView(); });
  $('dockNew').addEventListener('click', function () {
    var g = sets(), free = S.city.island.filter(function (k) { return !parcelAt(k) && !g.roads.has(k); });
    if (free.length) { S.selected = free[0]; openPanel(true); render(); }
  });
  $('dockPerson').addEventListener('click', function () {
    var c = S.city, nm = NAMES[c.residents.length % NAMES.length];
    c.residents.push({ name: nm, v: c.residents.length % 4 });
    var sel = S.selected && parcelAt(S.selected) || c.parcels[0];
    addPerson(c.residents[c.residents.length - 1], sel.i + 0.5, sel.j + 0.5);
    save(); renderPanel(); say(nm + ' s’installe à ' + sel.name);
  });

  var drag = null, moved = false, pinch = null, pts = new Map();
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.dock,.topright,.brand,.plus')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { var v = Array.from(pts.values()); pinch = { d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), z: S.zoom }; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, px: S.pan.x, py: S.pan.y }; moved = false;
  });
  stage.addEventListener('pointermove', function (e) {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { var v = Array.from(pts.values()); S.zoom = Math.max(0.3, Math.min(1.8, pinch.z * Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) / pinch.d)); applyView(); return; }
    if (!drag) return;
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    moved = true; stage.classList.add('dragging');
    S.pan.x = drag.px + dx; S.pan.y = drag.py + dy; applyView();
  });
  function endPtr(e) { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; drag = null; stage.classList.remove('dragging'); }
  stage.addEventListener('pointerup', endPtr);
  stage.addEventListener('pointercancel', endPtr);
  stage.addEventListener('pointerleave', function (e) { endPtr(e); if (S.hover) { S.hover = null; renderFx(); } });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); S.zoom = Math.max(0.3, Math.min(1.8, S.zoom * Math.exp(-e.deltaY * 0.0015))); applyView(); }, { passive: false });
  world.addEventListener('click', function (e) {
    if (moved) return;
    var plus = e.target.closest('[data-plus]');
    if (plus) { S.selected = plus.getAttribute('data-plus'); openPanel(true); render(); var f = $('fName'); if (f) f.focus(); return; }
    var t = e.target.closest('[data-k]'); if (t) select(t.getAttribute('data-k'));
  });
  world.addEventListener('pointerover', function (e) {
    var t = e.target.closest('[data-k]');
    if (t) { var k = t.getAttribute('data-k'); if (k !== S.hover) { S.hover = k; renderFx(); } }
  });
  $('panel').addEventListener('click', function (e) {
    var row = e.target.closest('[data-row]');
    if (row) { var k = row.getAttribute('data-row'), a = k.split(',').map(Number), p = pos(a[0], a[1]); S.selected = k; S.mode = 'idle'; S.pan = { x: -p.x * S.zoom, y: -p.y * S.zoom + 40 }; applyView(); render(); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.getAttribute('data-act'), sel = S.selected && parcelAt(S.selected);
    if (act === 'build') build();
    else if (act === 'import') { if (confirm('Remplacer votre ville par notre AGORA (tous les projets et habitants) ?')) importAgora(); }
    else if (act === 'cancelMove') { S.mode = 'idle'; S.movingId = null; render(); }
    else if (act === 'move' && sel) { S.mode = 'move'; S.movingId = sel.id; render(); }
    else if (act === 'person' && sel) { $('dockPerson').click(); }
    else if (act === 'link' && sel) { var v = Number($('linkSel').value); if (v) { sel.links = (sel.links || []).concat([v]); save(); render(); say(sel.name + ' travaille maintenant avec ' + byId(v).name); } }
  });

  /* ---------- boot ---------- */
  S.city = loadLocal() || starter();
  applyView(); render(); spawnPeople(); requestAnimationFrame(tick);
  if (!supa && location.hash === '#nouveau') $('dockNew').click();
  if (supa) {
    refreshAccount().then(function () {
      if (S.city.parcels.length > 8) { S.zoom = 0.55; applyView(); }
      render(); spawnPeople();
      if (location.hash === '#nouveau') $('dockNew').click();
      if (/[?&]paid=/.test(location.search)) { history.replaceState(null, '', location.pathname); resumePending(); }
    });
  }
})();
