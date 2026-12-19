/* AGORA — Ma ville (v2). Vanilla JS. Comptes Supabase, paiements Stripe, agents via l'Edge Function agora-agent. */
(function () {
  'use strict';

  var SUPA_URL = 'https://kkcbmbfxuwzpptsgqjin.supabase.co';
  var SUPA_KEY = 'sb_publishable_mhRZm1xU_qgXjvEZfKuPJA_Y5svfBsX';
  var PAY_LINKS = {
    1: 'https://buy.stripe.com/fZu5kv9dXgCV0Xc4z19fW02', 2: 'https://buy.stripe.com/eVq9ALbm50DXfS6d5x9fW03',
    3: 'https://buy.stripe.com/cNi6ozcq95Yh49o3uX9fW04', 4: 'https://buy.stripe.com/aFa28j2Pz72l8pEe9B9fW05',
    5: 'https://buy.stripe.com/fZu8wH89T86p35k5D59fW06', 6: 'https://buy.stripe.com/28EcMX9dX5Yh6hw9Tl9fW07',
    7: 'https://buy.stripe.com/bJe7sD0HraexfS62qT9fW08', 8: 'https://buy.stripe.com/00w4gr1LvcmFaxM1mP9fW09'
  };
  var PLAZA_LINKS = ['https://buy.stripe.com/3cI14f2PzeuNeO22qT9fW0a', 'https://buy.stripe.com/bJe6ozeyhdqJbBQ9Tl9fW0b', 'https://buy.stripe.com/eVq6oz3TD86p7lA1mP9fW0c'];
  var VIS = { private: 'Privée', friends: 'Amis', public: 'Publique' };
  var FREE = 3, A = 'assets/';
  var SRC = {
    ground: A + 'tile-ground.webp', road: A + 'tile-road.webp', ghost: A + 'plot-ghost.webp',
    shop: A + 'city-shop.webp', chantier: A + 'city-chantier.webp', dome: A + 'city-dome.webp',
    tower: A + 'city-tower.webp', atelier: A + 'city-atelier.webp', studio: A + 'city-studio.webp', kiosk: A + 'city-kiosk.webp'
  };
  var KINDS = ['dome', 'studio', 'atelier', 'tower', 'kiosk', 'shop'];
  var PASTEL = ['#F4B6C2', '#B5D8EB', '#C9E4C5', '#FFE3A3', '#D7C6F0', '#FFCBA4', '#BDE3DC', '#F2C4DE'];
  var TINTS = [null, '#F4B6C2', '#B5D8EB', '#C9E4C5', '#FFE3A3', '#D7C6F0', '#FFCBA4'];
  var NAMES = ['Lou', 'Sam', 'Noa', 'Eli', 'Tim', 'Ana', 'Kai', 'Mia', 'Rio', 'Zoé', 'Léo', 'Ines', 'Yan', 'Ava', 'Hugo', 'Lina', 'Nils', 'Jade'];
  var ROLES = [
    ['chefprojet', 'Chef de projet', 'Découpe le projet et répartit le travail.'],
    ['realisateur', 'Réalisateur', 'Écrit et découpe films, pubs et vidéos courtes.'],
    ['monteur', 'Monteur vidéo', 'Monte, rythme et finalise les vidéos.'],
    ['motion', 'Motion designer', 'Anime logos, interfaces et typographies.'],
    ['son', 'Sound designer', 'Identité sonore, voix et musiques.'],
    ['community', 'Community manager', 'Calendrier, posts et croissance de l’audience.'],
    ['graphiste', 'Graphiste', 'Identités, logos, affiches et visuels.'],
    ['dev', 'Développeur', 'Sites, applis et automatisations.'],
    ['copy', 'Copywriter', 'Textes qui vendent : pages, pubs, e-mails.'],
    ['analyste', 'Analyste marché', 'Concurrence, demande et prix.'],
    ['prospection', 'Commercial', 'Trouve des clients et prépare les appels.'],
    ['ux', 'Designer UX/UI', 'Parcours simples et interfaces claires.']
  ];
  var ROLE = {}; ROLES.forEach(function (r) { ROLE[r[0]] = r; });
  // Modèles de Wonqs, inspirés des agents de notre AGORA : [id, prénom, métier, ce qu'il fait, consigne de base, précision ajoutée à chaque demande]
  var TPL = [
    ['plume', 'Plume', 'Rédacteur', 'Réécrit textes et titres. Propose plusieurs versions : vous choisissez, ou il recommence.', 'copy', 'Propose 3 versions vraiment différentes, numérotées, puis dis laquelle tu recommandes et pourquoi.'],
    ['encre', 'Encre', 'Graphiste et créateur de noms', 'Trouve des noms, logos et visuels, en plusieurs pistes.', 'graphiste', 'Donne au moins 3 pistes distinctes.'],
    ['ocre', 'Ocre', 'Directeur artistique', 'Fixe la direction visuelle propre à chaque projet.', 'graphiste', ''],
    ['trame', 'Trame', 'Designer UX/UI', 'Parcours et écrans clairs, pensés pour le mobile.', 'ux', ''],
    ['verre', 'Verre', 'Designer UI mobile', 'Interfaces iOS et Android soignées.', 'ux', ''],
    ['flux', 'Flux', 'Développeur front', 'Intègre les interfaces web au pixel près.', 'dev', ''],
    ['forge', 'Forge', 'Développeur full-stack', 'Du site à l’appli, base de données comprise.', 'dev', ''],
    ['socle', 'Socle', 'Développeur back-end', 'API, données et paiements.', 'dev', ''],
    ['garde', 'Garde', 'Sécurité et cybersécurité', 'Cherche les failles et protège comptes et données.', '', 'Reste strictement défensif.'],
    ['data', 'Bit', 'Data engineer', 'Collecte, nettoie et analyse les données.', '', ''],
    ['assistant', 'Écho', 'Assistant IA', 'Organise, résume et prépare vos réponses.', '', ''],
    ['admin', 'Racine', 'Administrateur système', 'Serveurs, domaines et mises en ligne.', 'dev', ''],
    ['monta', 'Monta', 'Monteur vidéo', 'Formats courts rythmés et sous-titrés.', 'monteur', ''],
    ['clip', 'Clip', 'Vidéaste', 'Imagine et découpe les vidéos plan par plan.', 'realisateur', ''],
    ['motion', 'Onde', 'Motion designer', 'Anime logos, interfaces et textes.', 'motion', ''],
    ['console', 'Console', 'Ingénieur du son', 'Mixe et masterise pour un son propre.', 'son', ''],
    ['partition', 'Partition', 'Compositeur', 'Transforme une idée de mélodie en musique.', 'son', ''],
    ['timbre', 'Timbre', 'Parolier', 'Écrit les paroles et dirige les voix.', 'son', ''],
    ['nova', 'Nova', 'Influenceuse YouTube et TikTok', 'Imagine des contenus qui font venir du monde.', 'community', ''],
    ['social', 'Relais', 'Community manager', 'Calendrier, posts et réponses aux commentaires.', 'community', ''],
    ['radar', 'Radar', 'Analyste marché', 'Concurrence, demande et prix.', 'analyste', ''],
    ['veille', 'Veille', 'Veille des outils', 'Repère les nouveaux outils utiles au bon moment.', 'analyste', ''],
    ['quai', 'Quai', 'Publication sur les stores', 'Prépare les fiches App Store et Google Play.', 'dev', ''],
    ['ludo', 'Ludo', 'Développeur de jeux', 'Mécaniques, niveaux et équilibrage.', 'dev', ''],
    ['ecrivain', 'Lettre', 'Écrivain', 'Histoires, livres et scénarios.', 'copy', ''],
    ['prospect', 'Pacte', 'Commercial', 'Trouve des clients et prépare les appels.', 'prospection', ''],
    ['chef', 'Cap', 'Chef de projet', 'Découpe le projet et répartit le travail.', 'chefprojet', '']
  ];
  var TPLM = {}; TPL.forEach(function (t) { TPLM[t[0]] = t; });
  var PROVIDERS = [['openai', 'OpenAI (ChatGPT)'], ['anthropic', 'Anthropic (Claude)'], ['gemini', 'Google Gemini'], ['mistral', 'Mistral'], ['openrouter', 'OpenRouter'], ['huggingface', 'Hugging Face'], ['deepseek', 'DeepSeek']];

  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var supa = window.supabase ? window.supabase.createClient(SUPA_URL, SUPA_KEY) : null;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var key = function (i, j) { return i + ',' + j; };
  var pos = function (x, y) { return { x: (x - y) * 106.066, y: (x + y) * 56.945 }; };
  var pick = function (a) { return a[Math.floor(Math.random() * a.length)]; };
  var QS = new URLSearchParams(location.search), viewerId = QS.get('ville'), placeMode = QS.get('place') === '1';

  var S = { city: null, user: null, admin: false, credits: 0, readOnly: !!viewerId || placeMode, place: placeMode, friends: [], loans: [], code: '', plazaSold: 0, selected: null, selRes: null, hover: null, mode: 'idle', movingId: null, pan: { x: 0, y: 10 }, zoom: 1, people: [], fresh: {}, providers: [], works: {} };

  // Disposition temporaire : la carte réelle et les données restent inchangées.
  var QUARTIERS=[['apps','Applications'],['sites','Sites web'],['outils','Outils'],['restaurants','Restaurants'],['tech','Tech'],['other','À classer']];
  var quartierView={filter:'all', assigned:new Map(), grouped:false, camera:null, plan:null, fit:false};
  function searchText(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();}
  function quartier(p) {
    if(quartierView.assigned.has(p.id))return quartierView.assigned.get(p.id);
    var k=searchText(p.projectCategory||p.category||p.sector), names={'technologie':'tech','restauration':'restaurants','sites web':'sites','applications':'apps'};
    k=names[k]||k;
    if(QUARTIERS.some(function(q){return q[0]===k;}))return k;
    var rules=[['restaurants',/\b(restaurants?|pizzerias?|brasseries?|bistrots?|traiteurs?|restauration)\b/],['apps',/\b(applications?|app mobile|appli|android|ios)\b/],['sites',/\b(site(s)? (web|vitrine|internet)|refonte (du|de) site)\b/],['outils',/\b(outils?|analyseur|convertisseur|generateur|logiciel|clipdraft)\b/],['tech',/\b(technologies?|robotique|intelligence artificielle|mcp|api|connecteurs?)\b/]];
    return (rules.find(function(x){return x[1].test(searchText(p.name));})||rules.find(function(x){return x[1].test(searchText(p.brief));})||['other'])[0];
  }
  function quartierEnabled(){return !S.readOnly;}
  function quartierSelect(p){
    if(!quartierEnabled())return '';
    return '<label class="field quartier-field">Quartier d’affichage<select id="pQuartier">'+QUARTIERS.map(function(q){return '<option value="'+q[0]+'"'+(quartier(p)===q[0]?' selected':'')+'>'+q[1]+'</option>';}).join('')+'</select><small>Correction pour cette session ; le plan d’origine reste intact.</small></label>';
  }
  function quartierHighlight(){
    var active=!quartierView.grouped&&quartierEnabled()&&quartierView.filter!=='all';
    var dim=new Set(S.city.parcels.filter(function(p){return active&&quartier(p)!==quartierView.filter&&key(p.i,p.j)!==S.selected;}).map(function(p){return key(p.i,p.j);}));
    layer.blds.querySelectorAll('[data-i][data-j]').forEach(function(el){el.classList.toggle('quartier-muted',dim.has(key(el.dataset.i,el.dataset.j)));});
  }
  function renderParcelIndex(){
    var c=S.city,rows=$('rows'),panel=$('neighborhoodPanel'),filters=$('neighborhoodFilters'),enabled=quartierEnabled();
    panel.hidden=!enabled;
    var row=function(p){
      var idx=c.parcels.indexOf(p), fav=c.favs.indexOf(p.id)>=0;
      return '<button class="row-btn" type="button" data-row="'+key(p.i,p.j)+'" aria-current="'+(key(p.i,p.j)===S.selected)+'"><span class="swdot" style="background:'+(p.color||'#f2f2ef')+'"></span><span class="row-main"><b>'+esc(p.name)+'</b><span>'+esc(p.brief)+'</span></span>'+(fav?'<span class="pin">'+I.pin+'</span>':'')+'<span class="status">'+(idx+1)+'</span></button>';
    };
    var html='';
    if(enabled){
      var focus=document.activeElement,oldFilter=focus&&focus.dataset&&focus.dataset.quartier;
      var qn=searchText($('projectSearch').value.trim());
      var hits=c.parcels.filter(function(p){return !qn||searchText(p.name+' '+p.brief).includes(qn);});
      var groups=QUARTIERS.map(function(q){return [q[0],q[1],hits.filter(function(p){return quartier(p)===q[0];})];});
      filters.innerHTML=[['all','Toutes',hits]].concat(groups).map(function(q){return '<button type="button" data-quartier="'+q[0]+'" aria-pressed="'+(quartierView.filter===q[0])+'">'+q[1]+' <span>'+q[2].length+'</span></button>';}).join('');
      if(oldFilter&&focus!==document.activeElement){var f=filters.querySelector('[data-quartier="'+oldFilter+'"]');if(f)f.focus({preventScroll:true});}
      var shown=0;
      groups.forEach(function(q){if((quartierView.filter==='all'||quartierView.filter===q[0])&&q[2].length){shown+=q[2].length;html+='<h3 class="quartier-section">'+q[1]+' · '+q[2].length+'</h3>'+q[2].map(row).join('');}});
      var sel=S.selected&&parcelAt(S.selected),outside=sel&&quartierView.filter!=='all'&&quartier(sel)!==quartierView.filter;
      $('neighborhoodCount').textContent=shown+' / '+c.parcels.length+' parcelles'+(outside?' · sélection hors filtre':'');
      if(!shown)html='<p class="note">'+(qn?'Aucun projet correspondant.':'Aucune parcelle dans ce quartier. Choisissez « Toutes » pour retrouver le reste de la ville.')+'</p>';
    }else html=c.parcels.map(row).join('');
    rows.innerHTML=html+(!S.readOnly&&c.parcels.length<2&&!c.tutoDone?'<div class="tuto"><b>Pour commencer</b><span>Touchez « Ma boutique » pour décrire votre premier projet. Utilisez « Nouveau » pour en ajouter un autre.</span><button type="button" class="link" data-act="tuto">J’ai compris</button></div>':'');
    quartierHighlight();
  }

  function projectMatches(p){
    var needle=searchText($('projectSearch').value.trim());
    return !needle||searchText(p.name+' '+p.brief).includes(needle);
  }
  function groupPlan(){
    var qs=QUARTIERS.map(function(q){return [q[0],q[1],S.city.parcels.filter(function(p){return quartier(p)===q[0]&&projectMatches(p);}).sort(function(a,b){return String(a.name).localeCompare(String(b.name),'fr');})];})
      .filter(function(q){return q[2].length&&(quartierView.filter==='all'||quartierView.filter===q[0]);});
    var plan={points:new Map(),tiles:[],labels:[]}, stride=qs.reduce(function(x,q){return Math.max(x,Math.ceil(Math.sqrt(q[2].length)));},1)+4;
    qs.forEach(function(q,n){
      var x=n%2*stride,y=Math.floor(n/2)*stride,w=Math.ceil(Math.sqrt(q[2].length)),h=Math.ceil(q[2].length/w);
      plan.labels.push({id:q[0],name:q[1],n:q[2].length,i:x,j:y});
      for(var i=0;i<w;i++)for(var j=0;j<h;j++)plan.tiles.push({i:x+i,j:y+j});
      q[2].forEach(function(p,k){plan.points.set(key(p.i,p.j),{i:x+k%w,j:y+Math.floor(k/w),p:p});});
    });
    return plan;
  }
  function showGrouped(on,fit){
    on=!!on&&quartierEnabled();
    if(on&&!quartierView.grouped){
      quartierView.camera={pan:Object.assign({},S.pan),zoom:S.zoom};
      if(S.mode==='move'){S.mode='idle';S.movingId=null;}
      if(S.selected&&!parcelAt(S.selected))S.selected=null;
    }
    if(!on&&quartierView.grouped&&quartierView.camera){
      S.pan=quartierView.camera.pan;S.zoom=quartierView.camera.zoom;quartierView.camera=null;
    }
    quartierView.grouped=on;quartierView.fit=!!fit;S.hover=null;render();
  }
  function fitGrouped(plan){
    if(!plan.tiles.length)return;
    var xs=[],ys=[];
    plan.tiles.forEach(function(cell){var p=pos(cell.i,cell.j);xs.push(p.x-128,p.x+128);ys.push(p.y-220,p.y+102);});
    var x0=Math.min.apply(null,xs),x1=Math.max.apply(null,xs),y0=Math.min.apply(null,ys),y1=Math.max.apply(null,ys);
    var r=stage.getBoundingClientRect(), mobile=window.matchMedia('(max-width:820px)').matches&&!$('app').classList.contains('closed');
    var head=96, foot=mobile?r.height*.64:78, space=Math.max(64,r.height-head-foot);
    S.zoom=Math.max(.06,Math.min(.85,(r.width-25)/(x1-x0),space/(y1-y0)));
    S.pan={x:-(x0+x1)*.5*S.zoom,y:-(y0+y1)*.5*S.zoom+(head-foot)*.5};
  }
  function renderGrouped(){
    var plan=groupPlan();quartierView.plan=plan;
    if(quartierView.fit){fitGrouped(plan);quartierView.fit=false;}
    layer.tiles.innerHTML=plan.tiles.map(function(t){var p=pos(t.i,t.j);
      return '<img class="tile" alt="" src="'+SRC.ground+'" style="left:'+(p.x-120)+'px;top:'+(p.y-95)+'px;width:240px;height:190px;z-index:'+(t.i+t.j+100)+'">';
    }).join('');
    layer.hits.innerHTML='';layer.links.innerHTML='';
    layer.blds.innerHTML=Array.from(plan.points).sort(function(a,b){return a[1].i+a[1].j-b[1].i-b[1].j;}).map(function(e){
      var t=e[1],pc=t.p,p=pos(t.i,t.j),src=pc.status==='chantier'?SRC.chantier:SRC[pc.kind]||SRC.dome;
      return '<button type="button" class="bld grouped-building'+(pc.status==='pause'?' pause':'')+'" data-k="'+e[0]+'" data-display-i="'+t.i+'" data-display-j="'+t.j+'" data-group="'+quartier(pc)+'" aria-label="'+esc(pc.name)+'" style="left:'+(p.x-70)+'px;top:'+(p.y-150)+'px;z-index:'+(300+(t.i+t.j+60)*4)+'"><img alt="" src="'+src+'" style="'+tintCss(pc.color)+'"></button>';
    }).join('');
    $('group-status').textContent=plan.points.size?plan.points.size+' projet'+(plan.points.size>1?'s':'')+' · '+plan.labels.length+' îlot'+(plan.labels.length>1?'s':''):'Aucun projet correspondant';
    lastFocus=null;applyView();renderFx();renderPanel();
  }
  function groupedFx(){
    var plan=quartierView.plan;if(!plan)return;
    var chosen=plan.points.get(S.selected), hover=plan.points.get(S.hover);
    layer.fx.innerHTML=chosen?diamond(key(chosen.i,chosen.j),'solid'):'';
    var labels=plan.labels.map(function(q){var p=pos(q.i,q.j);return '<span class="group-label" data-island="'+q.id+'" style="left:'+p.x+'px;top:'+(p.y-205)+'px">'+esc(q.name)+' <small>'+q.n+'</small></span>';}).join('');
    if(hover){var p=pos(hover.i,hover.j);labels+='<span class="tag" style="left:'+p.x+'px;top:'+(p.y-153)+'px">'+esc(hover.p.name)+'</span>';}
    layer.top.innerHTML=labels;
  }

  /* ---------- data ---------- */
  function newResident(key, n, custom) {
    var t = TPLM[key], col = PASTEL[n % PASTEL.length], id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    if (custom) return { id: id, name: NAMES[n % NAMES.length], roleId: 'custom', role: custom.slice(0, 50), desc: 'Wonq formé au métier de ' + custom.slice(0, 50).toLowerCase() + '.', hint: '', color: col, parcel: null };
    if (t) {
      var taken = S.city && S.city.residents.some(function (x) { return x.name === t[1]; });
      return { id: id, name: taken ? t[1] + ' ' + (n + 1) : t[1], roleId: t[4] || 'custom', role: t[2], desc: t[3], hint: t[5], color: col, parcel: null };
    }
    var r = ROLE[key] || ROLES[0];
    return { id: id, name: NAMES[n % NAMES.length], roleId: r[0], role: r[1], desc: r[2], hint: '', color: col, parcel: null };
  }
  function starter() {
    var c = { v: 2, name: 'Ma ville', description: '', nextId: 2, island: [key(0, 0), key(1, 0), key(0, 1), key(1, 1)], roads: [], favs: [],
      parcels: [{ id: 1, i: 0, j: 0, name: 'Ma boutique', brief: 'Vendre en ligne les premiers produits.', kind: 'shop', status: 'ouvert', links: [], color: null, url: '', revenue: 0 }], residents: [] };
    c.residents = [newResident('chef', 0), newResident('plume', 1), newResident('encre', 2)];
    c.residents[0].parcel = 1;
    return c;
  }
  function migrate(c) {
    c.v = 2; c.name = c.name || 'Ma ville'; c.description = c.description || ''; c.favs = c.favs || [];
    c.parcels.forEach(function (p) { p.links = p.links || []; if (p.revenue == null) p.revenue = 0; if (p.url == null) p.url = ''; });
    c.residents = (c.residents || []).map(function (r, n) {
      if (r.id) return r;
      var x = newResident('chefprojet', n); x.name = r.name || x.name; return x;
    });
    return c;
  }
  function sets() { return { island: new Set(S.city.island), roads: new Set(S.city.roads) }; }
  function parcelAt(k) { return S.city.parcels.find(function (p) { return key(p.i, p.j) === k; }); }
  function byId(id) { return S.city.parcels.find(function (p) { return p.id === id; }); }
  function resById(id) { return S.city.residents.find(function (r) { return r.id === id; }); }
  function rank() { return S.city.parcels.length + 1; }
  function priceOf(k) { return (S.admin || k <= FREE) ? 0 : k - FREE; }
  function priceText(k) { var p = priceOf(k); return p ? p + ' $' : 'gratuite'; }
  function canBuild() { return S.admin || S.city.parcels.length < FREE + S.credits; }

  var saveT = null;
  function save() {
    if (S.readOnly) return;
    var vis = S.city.visibility || (S.city.public ? 'public' : 'private');
    S.city.public = vis === 'public';
    var owner = S.user && S.user.id;
    var data = Object.assign({}, S.city, { residents: S.city.residents.filter(function (r) { return !r.loan; }) });
    if (!S.user) try { localStorage.setItem('agora-guest-city-v2', JSON.stringify(data)); } catch (e) {}
    if (!S.user || !supa) return;
    clearTimeout(saveT);
    saveT = setTimeout(function () {
      if (!S.user || S.user.id !== owner) return;
      supa.from('agora_cities').upsert({ owner: owner, data: data, title: data.name, public: vis === 'public', visibility: vis }).then(function (r) { if (r.error) say('Sauvegarde impossible : ' + r.error.message); });
    }, 600);
  }
  function loadLocal() { try { var c = JSON.parse(localStorage.getItem('agora-guest-city-v2')); if (c && c.parcels && c.parcels.length) return migrate(c); } catch (e) {} return null; }

  /* ---------- geometry ---------- */
  function grow(island, i, j) { for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) island.add(key(i + a, j + b)); }
  function route(i, j, selfId) {
    var g = sets(), occ = new Set();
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

  /* ---------- view ---------- */
  var world = $('world'), stage = $('stage'), layer = {};
  ['tiles', 'links', 'hits', 'fx', 'blds', 'people', 'top'].forEach(function (n) { var d = document.createElement('div'); world.appendChild(d); layer[n] = d; });
  function viewCenter() { var x = -S.pan.x / S.zoom, y = -S.pan.y / S.zoom; var u = x / 106.066, v = y / 56.945; return { i: (u + v) / 2, j: (v - u) / 2 }; }
  var lastFocus = null;
  function applyView(glide) {
    world.classList.toggle('glide', !!glide);
    world.style.transform = 'translate(' + S.pan.x + 'px,' + S.pan.y + 'px) scale(' + S.zoom + ')';
    var c = viewCenter(), f = Math.round(c.i) + ',' + Math.round(c.j) + ',' + Math.round(S.zoom * 4);
    if (f !== lastFocus) { lastFocus = f; focusPass(); }
  }
  function focusR() { return Math.max(2, Math.round(2.2 / S.zoom)); }
  function focusPass() {
    var c = viewCenter(), R = focusR(), cull = R + 6;
    world.querySelectorAll('[data-i]').forEach(function (el) {
      var d = Math.max(Math.abs(+el.dataset.i - c.i), Math.abs(+el.dataset.j - c.j));
      el.style.display = d > cull ? 'none' : '';
      el.classList.toggle('far', d > R + 0.5);
    });
  }
  function teleport(i, j) { if(quartierView.grouped){var pt=quartierView.plan&&quartierView.plan.points.get(key(i,j));if(!pt)return;i=pt.i;j=pt.j;} var p = pos(i, j); S.pan = { x: -p.x * S.zoom, y: -p.y * S.zoom + 60 }; applyView(true); }

  function tintCss(c) { if (!c) return ''; var h = { '#F4B6C2': 330, '#B5D8EB': 200, '#C9E4C5': 105, '#FFE3A3': 45, '#D7C6F0': 265, '#FFCBA4': 25 }[c]; return 'filter:sepia(.55) saturate(2.2) hue-rotate(' + ((h || 0) - 40) + 'deg) brightness(1.02);'; }
  function render() {
    stage.classList.toggle('grouped-map',quartierView.grouped);
    $('group-mode').hidden=!quartierEnabled();
    $('group-mode').setAttribute('aria-pressed',String(quartierView.grouped));
    $('group-mode').textContent=quartierView.grouped?'Plan d’origine':'Vue par îlots';
    $('group-status').hidden=!quartierView.grouped;
    if(quartierView.grouped)return renderGrouped();
    var g = sets();
    var cells = Array.from(g.island).map(function (k) { var a = k.split(',').map(Number); return { k: k, i: a[0], j: a[1] }; }).sort(function (a, b) { return (a.i + a.j) - (b.i + b.j); });
    var h = '';
    cells.forEach(function (c) { var p = pos(c.i, c.j); h += '<img class="tile" data-i="' + c.i + '" data-j="' + c.j + '" alt="" src="' + (g.roads.has(c.k) ? SRC.road : SRC.ground) + '" style="left:' + (p.x - 120) + 'px;top:' + (p.y - 95) + 'px;width:240px;height:190px;z-index:' + (c.i + c.j + 100) + '">'; });
    layer.tiles.innerHTML = h;
    h = '';
    if (!S.readOnly || S.place) cells.forEach(function (c) {
      if (parcelAt(c.k) || g.roads.has(c.k)) return;
      var p = pos(c.i, c.j);
      h += '<button class="hit" type="button" data-k="' + c.k + '" data-i="' + c.i + '" data-j="' + c.j + '" aria-label="Case libre : créer la parcelle ' + rank() + '" style="left:' + (p.x - 106) + 'px;top:' + (p.y - 57) + 'px;z-index:200"></button>';
    });
    layer.hits.innerHTML = h;
    h = '';
    S.city.parcels.forEach(function (pc) {
      (pc.links || []).forEach(function (lid) {
        var o = byId(lid); if (!o) return;
        var a = pos(pc.i, pc.j), b = pos(o.i, o.j), dx = b.x - a.x, dy = b.y - a.y;
        h += '<span class="link-line" data-i="' + pc.i + '" data-j="' + pc.j + '" style="left:' + a.x + 'px;top:' + a.y + 'px;width:' + Math.hypot(dx, dy) + 'px;transform:rotate(' + (Math.atan2(dy, dx) * 180 / Math.PI) + 'deg);z-index:205"></span>';
      });
    });
    layer.links.innerHTML = h;
    h = '';
    S.city.parcels.slice().sort(function (a, b) { return (a.i + a.j) - (b.i + b.j); }).forEach(function (pc) {
      var p = pos(pc.i, pc.j), z = 300 + (pc.i + pc.j + 60) * 4;
      var src = pc.status === 'chantier' ? SRC.chantier : SRC[pc.kind] || SRC.dome;
      var cls = 'bld' + (pc.status === 'pause' ? ' pause' : '') + (S.fresh[pc.id] ? ' new' : '');
      h += '<button class="' + cls + '" type="button" data-k="' + key(pc.i, pc.j) + '" data-i="' + pc.i + '" data-j="' + pc.j + '" aria-label="' + esc(pc.name) + '" style="left:' + (p.x - 70) + 'px;top:' + (p.y - 150) + 'px;z-index:' + z + '"><img alt="" src="' + src + '" style="' + tintCss(pc.color) + '"></button>';
      h += '<span class="bdot' + (pc.status === 'ouvert' ? '' : ' ring') + '" data-i="' + pc.i + '" data-j="' + pc.j + '" style="left:' + (p.x - 6) + 'px;top:' + (p.y - 138) + 'px;z-index:9000"></span>';
      if (pc.status !== 'chantier') h += '<span class="sign" data-i="' + pc.i + '" data-j="' + pc.j + '" style="left:' + p.x + 'px;top:' + (p.y + 38) + 'px">' + esc(pc.name) + '</span>';
      if (S.city.favs.indexOf(pc.id) >= 0) h += '<span class="star" data-i="' + pc.i + '" data-j="' + pc.j + '" style="left:' + (p.x + 14) + 'px;top:' + (p.y - 146) + 'px;z-index:9000"><svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/></svg></span>';
    });
    layer.blds.innerHTML = h;
    S.fresh = {};
    lastFocus = null; applyView();
    renderFx(); renderPanel();
  }
  function renderFx() {
    if(quartierView.grouped)return groupedFx();
    var h = '', top = '', g = sets();
    if (S.selected) h += diamond(S.selected, 'solid');
    var hov = S.hover, hovP = hov && parcelAt(hov);
    if (hov && hov !== S.selected) h += diamond(hov, hovP ? 'solid' : 'dash');
    var gk = (S.readOnly && !S.place) || S.mode === 'move' ? null : (hov && !hovP && !g.roads.has(hov) ? hov : (S.selected && !parcelAt(S.selected) ? S.selected : null));
    if (gk) {
      var a = gk.split(',').map(Number), p = pos(a[0], a[1]), k = rank();
      h += '<img class="ghost" alt="" src="' + SRC.ghost + '" style="left:' + (p.x - 120) + 'px;top:' + (p.y - 113) + 'px;width:240px;height:190px;z-index:250">';
      top += '<div class="plus" style="left:' + p.x + 'px;top:' + (p.y - 132) + 'px"><button type="button" data-plus="' + gk + '" aria-label="Créer un projet ici"><svg class="ico" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></button><span>Parcelle ' + k + ' · ' + priceText(k) + '</span></div>';
    }
    if (hovP) { var q = pos(hovP.i, hovP.j); top += '<span class="tag" style="left:' + q.x + 'px;top:' + (q.y - 214) + 'px">' + esc(hovP.name) + '</span>'; }
    if (S.mode === 'move' && hov && !hovP) { var m = hov.split(',').map(Number), mp = pos(m[0], m[1]); top += '<span class="tag" style="left:' + mp.x + 'px;top:' + (mp.y - 96) + 'px">Déplacer ici</span>'; }
    layer.fx.innerHTML = h; layer.top.innerHTML = top;
  }
  function diamond(k, style) {
    var a = k.split(',').map(Number), p = pos(a[0], a[1]);
    return '<svg class="hl" viewBox="0 0 212 114" style="left:' + (p.x - 106) + 'px;top:' + (p.y - 57) + 'px;z-index:210"><polygon points="106,3 209,57 106,111 3,57" fill="rgba(255,255,255,.22)" stroke="#111" stroke-width="' + (style === 'solid' ? 3 : 2.5) + '"' + (style === 'dash' ? ' stroke-dasharray="8 6"' : '') + '/></svg>';
  }

  /* ---------- panel ---------- */
  var I = {
    pin: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    link: '<svg class="ico" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
    move: '<svg class="ico" viewBox="0 0 24 24"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>',
    build: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/></svg>',
    card: '<svg class="ico" viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/></svg>',
    send: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 12l16-8-6 16-2.5-6.5z"/></svg>',
    copy: '<svg class="ico" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
    trash: '<svg class="ico" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    ext: '<svg class="ico" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    key: '<svg class="ico" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/></svg>',
    people: '<svg class="ico" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c.8-3.4 3.2-5 6-5s5.2 1.6 6 5M15 15.2c2.6-.3 4.8 1 5.6 4"/></svg>'
  };
  function avatar(color) { return '<span class="avatar" style="background:' + color + '"><i></i><b></b></span>'; }
  var projectTab='project', projectId=null, projectFull=false, projectReturn=null, projectListScroll=0;
  var projectTabs=[['project','Projet'],['wonks','Wonks'],['tasks','Tâches'],['history','Historique'],['results','Résultats'],['settings','Réglages']];
  function projectNav(){
    return '<div class="project-tabs" role="tablist" aria-label="Fiche projet">'+projectTabs.filter(function(t){
      return !S.readOnly || (t[0]!=='tasks'&&t[0]!=='settings');
    }).map(function(t){
      return '<button type="button" role="tab" id="project-tab-'+t[0]+'" aria-controls="projectContent" aria-selected="'+(projectTab===t[0])+'" tabindex="'+(projectTab===t[0]?'0':'-1')+'" data-project-tab="'+t[0]+'">'+t[1]+'</button>';
    }).join('')+'</div>';
  }
  function projectLinks(sel){
    return '<div class="project-links">'+[['Site',sel.url],['GitHub',sel.githubUrl||sel.github_url||sel.repoUrl],['Vercel',sel.vercelUrl||sel.vercel_url]].map(function(pair){
      if(!/^https:\/\//i.test(pair[1]||''))return '';
      return '<a class="btn-ghost" href="'+esc(pair[1])+'" target="_blank" rel="noopener noreferrer">'+I.ext+pair[0]+'</a>';
    }).join('')+'</div>';
  }
  function projectCrew(sel,crew){
    var html=crew.map(function(r){return '<div class="row-btn">'+avatar(r.color)+'<span class="row-main"><b>'+esc(r.name)+'</b><span><i>'+esc(r.role)+'</i>'+ (r.level!=null?' · Niveau '+esc(r.level):'')+(r.rank!=null?' · Rang '+esc(r.rank):'')+'</span></span></div>';}).join('') || '<p class="note">Aucun Wonk assigné.</p>';
    var free=S.city.residents.filter(function(r){return !r.loan && !r.parcel;});
    if(S.user && !S.readOnly && free.length)html+='<label class="field">Choisir un Wonk disponible<select id="sheetWonk">'+free.map(function(r){return '<option value="'+esc(r.id)+'">'+esc(r.name+' · '+r.role)+'</option>';}).join('')+'</select></label><button type="button" class="btn-ghost" data-act="sheetAssign">Assigner</button>';
    return html;
  }
  function projectWork(sel,detail){
    var works=S.works[sel.id]||[];
    var busy=S.projectRunning&&S.projectRunning[sel.id];
    var error=S.taskErrors&&S.taskErrors[sel.id];
    return (error?'<p class="note" role="alert">'+esc(error)+'</p>':'')+(busy?'<p class="note" role="status">Tâche en cours…</p>':'')+(works.length?'<div class="works">'+works.map(function(x){
      return '<details><summary>'+esc(x.role||'Wonk')+' · '+esc(String(x.request||'').slice(0,100))+'</summary><div class="out">'+esc(detail?x.output: x.created_at ? new Date(x.created_at).toLocaleString('fr-FR') : 'Date non renseignée')+'</div></details>';
    }).join('')+'</div>':'<p class="note">'+(S.readOnly?'Aucun historique public.':'Aucune exécution enregistrée.')+'</p>');
  }
  function setProjectFull(on){
    projectFull=!!on;
    $('panel').classList.toggle('project-full',projectFull);
    $('projectSize').setAttribute('aria-expanded',String(projectFull));
    $('projectSize').setAttribute('aria-label',projectFull?'Réduire la fiche':'Agrandir la fiche');
  }

  function renderPanel() {
    var c = S.city, k = rank();
    $('cityTitle').textContent = c.name || 'Ma ville';
    $('cityDesc').textContent = c.description || (S.readOnly ? '' : 'Ajoutez une description pour présenter votre ville.');
    $('cityDesc').classList.toggle('muted', !c.description);
    $('editCity').hidden = S.readOnly;
    $('stats').textContent = c.parcels.length + (c.parcels.length > 1 ? ' parcelles' : ' parcelle') + ' · ' + c.residents.length + ' Wonqs';
    var vis = c.visibility || (c.public ? 'public' : 'private');
    $('visBadge').innerHTML = '<span class="vdot"></span>' + VIS[vis]; $('visBadge').setAttribute('aria-pressed', vis !== 'private'); $('visBadge').hidden = S.readOnly;
    var sel = S.selected && parcelAt(S.selected), res = S.selRes && resById(S.selRes), h = '';
    if (S.mode === 'move') {
      var mv = byId(S.movingId);
      h = '<div class="ctx-head"><h2>Déplacer « ' + esc(mv && mv.name) + ' »</h2></div><p class="ctx-text">Cliquez sur une case libre de l’île. Les Wonqs traceront une nouvelle route.</p><button class="btn-ghost" type="button" data-act="cancelMove">Annuler</button>';
    } else if (res) {
      var at = res.parcel && byId(res.parcel);
      h = '<div class="ctx-head"><div style="display:flex;gap:12px;align-items:center">' + avatar(res.color) + '<div><h2>' + esc(res.name) + '</h2><p class="mono muted" style="margin:4px 0 0">' + esc(res.role) + '</p></div></div><button class="icon-btn sm" type="button" data-act="closeRes" aria-label="Fermer">×</button></div>' +
        '<p class="ctx-text">' + esc(res.desc || (ROLE[res.roleId] || [0, 0, 'Spécialiste de la ville.'])[2]) + '</p>' + (S.readOnly ? '' : '<label class="field">Métier<input id="rRole" maxlength="50" value="' + esc(res.role) + '"></label>') +
        '<p class="note">' + (at ? 'Travaille à « ' + esc(at.name) + ' ».' : 'Libre : discute avec les autres Wonqs en attendant une mission.') + '</p>' +
        (S.readOnly ? '' :
        (res.loan ? '' : '<label class="field">Nom<input id="rName" maxlength="30" value="' + esc(res.name) + '"></label>') +
        '<label class="field">Travaille à<select id="rParcel"><option value="">Libre</option>' + c.parcels.map(function (p) { return '<option value="' + p.id + '"' + (p.id === res.parcel ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
        '<div class="field">Couleur<div class="swatches">' + PASTEL.map(function (col) { return '<button type="button" class="sw" data-rcolor="' + col + '" aria-label="Couleur" aria-pressed="' + (col === res.color) + '" style="background:' + col + '"></button>'; }).join('') + '</div></div>' +
        (res.loan ? '<p class="note">Prêté par « ' + esc(res.from || 'un ami') + ' » : il travaille avec l’IA de son propriétaire.</p>' :
        '<div class="grid2"><button class="btn-ghost" type="button" data-act="cloneRes">' + I.copy + 'Dupliquer</button><button class="btn-ghost danger" type="button" data-act="delRes">' + I.trash + 'Retirer</button></div>' + lendBox(res)));
    } else if (sel) {
      if (projectId !== sel.id) { projectId=sel.id; projectTab='project'; }
      var links = (sel.links || []).map(function (id) { var o = byId(id); return o ? esc(o.name) : ''; }).filter(Boolean);
      var crew = c.residents.filter(function (r) { return r.parcel === sel.id; });
      var fav = c.favs.indexOf(sel.id) >= 0;
      h = '<div class="ctx-head"><div><h2>' + esc(sel.name) + '</h2><p class="mono muted" style="margin:6px 0 0">Parcelle ' + (c.parcels.indexOf(sel) + 1) + '</p></div><span class="status">' + (sel.status === 'ouvert' ? 'Ouverte' : sel.status === 'pause' ? 'En pause' : 'Chantier') + '</span></div>' +
        projectNav() + '<div class="project-content" id="projectContent" role="tabpanel" aria-labelledby="project-tab-' + projectTab + '">' +
        (projectTab === 'project' ? '<p class="ctx-text">' + esc(sel.brief || 'Aucune description.') + '</p>' + projectLinks(sel) + (S.readOnly ? '<button class="btn-primary" type="button" data-act="copyProj">' + I.copy + 'Recopier dans ma ville</button>' : '') :
        projectTab === 'wonks' ? projectCrew(sel,crew) :
        projectTab === 'tasks' ? agentBox(sel,crew) :
        projectTab === 'history' ? projectWork(sel,false) :
        projectTab === 'results' ? projectLinks(sel) + projectWork(sel,true) :
                '<label class="field">Nom du projet<input id="pName" maxlength="60" value="' + esc(sel.name) + '"></label>' +
        '<label class="field">Ce qu’elle fait<textarea id="pBrief" maxlength="600">' + esc(sel.brief) + '</textarea></label>' +
        '<label class="field">Lien du site ou de l’appli<input id="pUrl" type="url" maxlength="300" placeholder="https://" value="' + esc(sel.url || '') + '"></label>' +
        '<label class="field">Dépôt GitHub<input id="pGithub" type="url" maxlength="300" placeholder="https://github.com/…" value="' + esc(sel.githubUrl || '') + '"></label>'+
        '<label class="field">Déploiement Vercel<input id="pVercel" type="url" maxlength="300" placeholder="https://…" value="' + esc(sel.vercelUrl || '') + '"></label>'+ quartierSelect(sel) +
        '<div class="field">Couleur du bâtiment<div class="swatches">' + TINTS.map(function (col) { return '<button type="button" class="sw" data-pcolor="' + (col || '') + '" aria-label="' + (col ? 'Couleur' : 'Argile blanche') + '" aria-pressed="' + ((col || null) === (sel.color || null)) + '" style="background:' + (col || '#f2f2ef') + '"></button>'; }).join('') + '</div></div>' +
        '<div class="grid2"><button class="btn-ghost" type="button" data-act="fav">' + I.pin + (fav ? 'Retirer le point' : 'Ajouter un point') + '</button><button class="btn-ghost" type="button" data-act="move">' + I.move + 'Déplacer</button></div>' +
        linkPicker(sel)) + '</div>';
    } else if (S.selected && S.place) {
      var pp = plazaPrice(S.plazaSold);
      h = '<div class="ctx-head"><h2>Exposer sur la Grande Place</h2><span class="price">' + (S.admin ? 'admin' : pp + ' $') + '</span></div>' +
        '<label class="field">Nom du projet<input id="fName" maxlength="60" placeholder="Mon projet"></label>' +
        '<label class="field">Ce qu’il propose<textarea id="fBrief" maxlength="400"></textarea></label>' +
        '<label class="field">Lien<input id="fUrl" type="url" maxlength="300" placeholder="https://"></label>' +
        '<button class="btn-primary" type="button" data-act="buyPlaza">' + (S.admin ? I.build + 'Placer (admin)' : I.card + 'Payer ' + pp + ' $ et exposer') + '</button>' +
        '<p class="note">100 $ la première parcelle, puis 10 $ de plus à chaque vente. Au-delà de 1 000 $, 100 $ de plus à chaque vente.</p>';
    } else if (S.selected && !S.readOnly) {
      var need = !canBuild(), pr = priceOf(k);
      h = '<div class="ctx-head"><h2>Nouveau projet</h2><span class="price">Parcelle ' + k + ' · ' + priceText(k) + '</span></div>' +
        '<label class="field">Nom du projet<input id="fName" maxlength="60" placeholder="Projet ' + k + '"></label>' +
        '<label class="field">Ce que la parcelle doit faire<textarea id="fBrief" maxlength="600" placeholder="Ex. faire des vidéos courtes pour ma boutique"></textarea></label>' +
        (c.parcels.length ? '<label class="field">Travaille avec<select id="fLink"><option value="">Aucune parcelle pour l’instant</option>' + c.parcels.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('') + '</select></label>' : '') +
        '<button class="btn-primary" type="button" data-act="build">' + (need ? I.card + 'Payer ' + pr + ' $ et construire' : I.build + 'Construire (' + (S.admin && k > FREE ? 'admin' : 'gratuit') + ')') + '</button>' +
        '<p class="note">Les 3 premières parcelles sont gratuites, puis chacune coûte 1 $ de plus que la précédente.</p>';
    } else {
      h = S.place ? '<p class="ctx-text">La carte publique commune. Cliquez sur un bâtiment pour le visiter, ou sur une case libre pour y exposer votre projet.</p>' : S.readOnly ? '<p class="ctx-text">Cliquez sur un bâtiment pour voir le projet.</p>' : '';
    }
    $('context').innerHTML = h; $('context').hidden = !h;

    var showingProject=!!sel && S.mode!=='move';
    $('panel').classList.toggle('project-open',showingProject);
    $('projectBar').hidden=!showingProject;
    if(!showingProject) setProjectFull(false);
    renderParcelIndex();
    $('people').innerHTML = c.residents.map(function (r) {
      var at = r.parcel && byId(r.parcel);
      return '<div class="row-wrap"><button class="row-btn" type="button" data-res="' + r.id + '" aria-current="' + (r.id === S.selRes) + '">' + avatar(r.color) + '<span class="row-main"><b>' + esc(r.name) + '</b><span>' + esc(r.role) + (at ? ' · ' + esc(at.name) : ' · libre') + '</span></span></button>' +
        (S.readOnly || r.loan ? '' : '<button class="row-del" type="button" data-delres="' + r.id + '" aria-label="Retirer ' + esc(r.name) + '">' + I.trash + '</button>') + '</div>';
    }).join('') || '<p class="note">Aucun Wonq. Utilisez le bouton Wonq en bas.</p>';
    renderAi(); renderFriends();
    var acc = $('accountBtn');
    acc.innerHTML = '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-3.8 3.8-5.5 7-5.5s6 1.7 7 5.5"/></svg><span>' + (S.user ? esc(S.user.email.split('@')[0]) : 'Se connecter') + '</span>' + (S.admin ? '<span class="badge">Admin</span>' : '');
    acc.hidden = S.readOnly;
  }
  function plazaPrice(n) { return n <= 90 ? 100 + 10 * n : 1000 + 100 * (n - 90); }
  function lendBox(res) {
    var fr = S.friends.filter(function (f) { return f.status === 'accepted'; });
    var lent = S.loans.find(function (l) { return l.mine && l.resident && l.resident.id === res.id; });
    if (lent) return '<p class="note">Prêté à « ' + esc(lent.other_title) + ' ».</p><button class="btn-ghost" type="button" data-act="endLoan" data-loan="' + lent.id + '">Reprendre ' + esc(res.name) + '</button>';
    if (!fr.length) return S.user ? '<p class="note">Ajoutez un ami (section Amis) pour lui prêter ce Wonq.</p>' : '';
    return '<div class="grid2"><select id="lendTo" class="btn-ghost" style="padding:0 12px">' + fr.map(function (f) { return '<option value="' + f.other + '">' + esc(f.title) + '</option>'; }).join('') + '</select><button class="btn-ghost" type="button" data-act="lend">Prêter</button></div>';
  }
  function renderFriends() {
    var box = $('friendSec');
    if (S.readOnly || !S.user) { box.hidden = true; return; }
    box.hidden = false;
    var rows = S.friends.map(function (f) {
      var act = f.status === 'accepted' ? '<a class="btn-ghost sm" href="app.html?ville=' + f.other + '">Visiter</a><button class="row-del" type="button" data-unfriend="' + f.other + '" aria-label="Retirer cet ami">' + I.trash + '</button>'
        : f.incoming ? '<button class="btn-ghost sm" type="button" data-accept="' + f.other + '">Accepter</button><button class="row-del" type="button" data-unfriend="' + f.other + '" aria-label="Refuser">' + I.trash + '</button>'
        : '<span class="mono muted">En attente</span>';
      return '<div class="friend"><span class="row-main"><b>' + esc(f.status === 'accepted' ? f.title : 'Demande d’ami') + '</b><span>' + (f.status === 'accepted' ? VIS[f.visibility] || '' : f.incoming ? 'Veut vous ajouter' : 'Envoyée') + '</span></span>' + act + '</div>';
    }).join('');
    box.innerHTML = '<h2 class="sec-title">' + I.people + 'Amis</h2>' +
      '<p class="note">Votre code ami : <b class="code">' + esc(S.code || '…') + '</b></p>' +
      '<div class="grid2"><input id="friendCode" class="btn-ghost" style="padding:0 14px" maxlength="12" placeholder="Code d’un ami" autocomplete="off"><button class="btn-ghost" type="button" data-act="addFriend">Ajouter</button></div>' +
      (rows ? '<div class="rows">' + rows + '</div>' : '');
  }
  function loadSocial() {
    if (!S.user || !supa || S.readOnly) return;
    Promise.all([supa.rpc('agora_my_profile'), supa.rpc('agora_friends_list'), supa.rpc('agora_loans_list')]).then(function (r) {
      S.code = (r[0].data && r[0].data[0] && r[0].data[0].code) || '';
      S.friends = r[1].data || []; S.loans = r[2].data || [];
      S.city.residents = S.city.residents.filter(function (x) { return !x.loan; });
      S.people.filter(function (p) { return p.r.loan; }).forEach(function (p) { p.el.remove(); });
      S.people = S.people.filter(function (p) { return !p.r.loan; });
      S.loans.filter(function (l) { return !l.mine; }).forEach(function (l) {
        var r = Object.assign({}, l.resident, { id: 'loan-' + l.id, loan: l.id, from: l.other_title, parcel: l.parcel_id && byId(l.parcel_id) ? l.parcel_id : null });
        S.city.residents.push(r);
        var c = corners(r.parcel)[0] || [0.5, 0.5]; S.people.push(makePerson(r, c[0], c[1]));
      });
      renderPanel();
    });
  }
  function rpcSay(name, args, ok) {
    return supa.rpc(name, args).then(function (r) { if (r.error) { say('Action impossible : ' + r.error.message); return; } if (ok) say(ok); loadSocial(); return r.data; });
  }
  function removeResident(res) {
    if (!res || S.readOnly) return;
    if (!confirm('Retirer ' + res.name + ' de la ville ?')) return;
    S.city.residents = S.city.residents.filter(function (x) { return x !== res; });
    var p3 = S.people.find(function (x) { return x.r === res; });
    if (p3) { p3.el.remove(); S.people = S.people.filter(function (x) { return x !== p3; }); }
    if (S.selRes === res.id) S.selRes = null;
    save(); render();
  }
  function linkPicker(sel) {
    var opts = S.city.parcels.filter(function (p) { return p.id !== sel.id && (sel.links || []).indexOf(p.id) < 0; });
    var cur = (sel.links || []).map(function (id) { var o = byId(id); return o ? esc(o.name) : ''; }).filter(Boolean);
    return '<p class="note">' + (cur.length ? 'Travaille avec : ' + cur.join(', ') : 'Ne travaille encore avec aucune parcelle.') + '</p>' +
      (opts.length ? '<div class="grid2"><select id="linkSel" class="btn-ghost" style="padding:0 12px"><option value="">Relier à…</option>' + opts.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('') + '</select><button class="btn-ghost" type="button" data-act="link">' + I.link + 'Relier</button></div>' : '');
  }
  function agentBox(sel, crew) {
    if (!crew.length) return buildBox(sel) + '<p class="note">Glissez un Wonq sur ce bâtiment pour lui confier une tâche.</p>';
    var prov = S.providers.length ? '<select id="aProv">' + S.providers.map(function (p) { return '<option value="' + p.provider + '">' + esc((PROVIDERS.find(function (x) { return x[0] === p.provider; }) || [0, p.provider])[1]) + '</option>'; }).join('') + '</select>' : '';
    return '<h2 class="sec-title" style="margin-top:6px">' + I.send + 'Demander à l’équipe</h2>' +
      '<label class="field">Wonq<select id="aRes">' + crew.map(function (r) { return '<option value="' + r.id + '">' + esc(r.name + ' · ' + r.role) + '</option>'; }).join('') + '</select></label>' +
      (prov ? '<label class="field">Avec mon IA' + prov + '</label>' : '<p class="note">' + (S.user ? 'Connectez votre IA dans « Mes IA », depuis la ville.' : 'Connectez-vous puis votre IA pour faire travailler l’équipe.') + '</p>') +
      '<label class="field">Demande<textarea id="aReq" maxlength="4000" placeholder="Ex. écris 5 accroches pour la pub de lancement"></textarea></label>' +
      '<button class="btn-primary" type="button" data-act="ask"' + ((prov || crew.some(function (r) { return r.loan; })) && !(S.projectRunning&&S.projectRunning[sel.id]) ? '' : ' disabled') + '><span class="spin"></span>' + I.send + '<span>Envoyer</span></button>' +
      '<div id="aOut" role="status">'+(S.projectRunning&&S.projectRunning[sel.id]?'Le Wonk travaille…':'')+'</div>' +
      buildBox(sel);
  }
  function buildBox(sel) {
    if (S.readOnly) return '';
    var can = S.user && S.providers.length;
    return '<h2 class="sec-title" style="margin-top:6px">' + I.send + 'Construire le site</h2>' +
      '<p class="note">' + (can ? 'Votre IA fabrique le site de ce projet à partir du brief et du travail des parcelles reliées, puis le publie. Le lien s’ajoute au bâtiment.' : (S.user ? 'Connectez votre IA dans « Mes IA », depuis la ville.' : 'Connectez-vous puis votre IA pour construire le site.')) + '</p>' +
      '<button class="btn-primary" type="button" data-act="buildSite"' + (can ? '' : ' disabled') + '><span class="spin"></span>' + I.send + '<span>' + (sel.url && sel.url.indexOf('/ville/site.html') >= 0 ? 'Reconstruire le site' : 'Construire le site') + '</span></button>' +
      '<div id="bOut"></div>';
  }
  function buildSite(btn) {
    var sel = parcelAt(S.selected); if (!sel || !S.user) return;
    btn.classList.add('busy'); btn.disabled = true;
    var buildOut=$('bOut'); if(!buildOut) return;
    buildOut.innerHTML = '<p class="note">Le Wonq Développeur construit le site… (30 s à 2 min)</p>';
    var vis = S.city.visibility || (S.city.public ? 'public' : 'private');
    var data = Object.assign({}, S.city, { residents: S.city.residents.filter(function (r) { return !r.loan; }) });
    clearTimeout(saveT);
    supa.from('agora_cities').upsert({ owner: S.user.id, data: data, title: S.city.name, public: vis === 'public', visibility: vis }).then(function (saved) {
      if(saved.error) throw saved.error;
      return supa.functions.invoke('agora-build', { body: { parcelId: sel.id, provider: $('aProv') ? $('aProv').value : '', request: $('aReq') ? $('aReq').value.trim() : '' } });
    }).then(function (r) {
      btn.classList.remove('busy'); btn.disabled = false;
      var id = r.data && r.data.siteId, err = (r.data && r.data.error) || (r.error && r.error.message);
      if (!id) { if(buildOut.isConnected) buildOut.innerHTML = '<p class="note" role="alert">' + esc(err || 'Construction impossible.') + '</p>'; return; }
      sel.url = location.origin + '/ville/site.html?s=' + id; save(); renderPanel();
      var out = $('bOut'); if (out && projectId===sel.id) out.innerHTML = '<p class="note">Site publié. <a href="' + esc(sel.url) + '" target="_blank" rel="noopener">Ouvrir le site</a></p>';
      loadWorks(sel.id);
    }).catch(function () {
      btn.classList.remove('busy'); btn.disabled = false;
      if(buildOut.isConnected) buildOut.textContent='Impossible de terminer la construction. Vérifiez la connexion.';
    });
  }
  function renderAi() {
    var box = $('aiSec');
    if (S.readOnly || !S.user) { box.hidden = true; return; }
    box.hidden = false;
    var on = {}; S.providers.forEach(function (p) { on[p.provider] = p; });
    box.innerHTML = '<h2 class="sec-title">' + I.key + 'Mes IA</h2><p class="note">Vos Wonqs travaillent avec votre propre IA : votre clé reste chiffrée côté serveur et n’est jamais renvoyée au navigateur.</p>' +
      PROVIDERS.map(function (p) { return '<div class="prov"><b>' + p[1] + '</b>' + (on[p[0]] ? '<span class="ok">Connectée</span><button class="btn-ghost" style="height:40px" type="button" data-aidel="' + p[0] + '">Retirer</button>' : '<button class="btn-ghost" style="height:40px" type="button" data-aiadd="' + p[0] + '">Connecter</button>') + '</div>'; }).join('');
  }

  /* ---------- residents on the map ---------- */
  var FR = 9, FW = 50;
  function makePerson(r, x, y) {
    var el = document.createElement('div'); el.className = 'person'; el.dataset.res = r.id;
    el.innerHTML = '<div class="spr"></div><div class="tint"></div>';
    layer.people.appendChild(el);
    var p = { r: r, el: el, spr: el.children[0], tint: el.children[1], x: x, y: y, path: [], face: 1, back: false, talk: 0, next: performance.now() + 500 + Math.random() * 3000, bubble: null, partner: null, phase: Math.random() * 8, label: null };
    paintPerson(p);
    return p;
  }
  function paintPerson(p) {
    var dir = p.back ? 'back' : 'front';
    p.spr.style.backgroundImage = 'url(' + A + 'walk-' + dir + '.webp)';
    p.tint.style.backgroundColor = p.r.color;
    p.tint.style.webkitMaskImage = p.tint.style.maskImage = 'url(' + A + 'walk-' + dir + '-mask.webp)';
    p.el.style.transform = '';
    p.dir = dir;
  }
  function corners(onlyParcel) {
    var out = [], g = sets();
    if (onlyParcel) { var pc = byId(onlyParcel); if (pc) return [[pc.i + 0.5, pc.j + 0.5], [pc.i - 0.5, pc.j + 0.5], [pc.i + 0.5, pc.j - 0.5]].filter(function (c) { return g.island.has(key(Math.round(c[0] - 0.5), Math.round(c[1] - 0.5))) || g.island.has(key(Math.round(c[0] + 0.5), Math.round(c[1] + 0.5))); }); }
    S.city.island.forEach(function (k) { var a = k.split(',').map(Number); out.push([a[0] + 0.5, a[1] + 0.5]); });
    return out;
  }
  function spawnPeople() {
    layer.people.innerHTML = ''; S.people = [];
    S.city.residents.forEach(function (r, n) {
      var cs = corners(r.parcel), c = cs[n % cs.length] || [0.5, 0.5];
      S.people.push(makePerson(r, c[0], c[1]));
    });
  }
  function say(t) { $('live').textContent = t; }
  function startTalk(a, b, now) {
    var dur = 2800 + Math.random() * 2600;
    a.talk = b.talk = now + dur; a.path = []; b.path = [];
    var sa = pos(a.x, a.y), sb = pos(b.x, b.y);
    a.face = sb.x >= sa.x ? 1 : -1; b.face = -a.face; a.back = sb.y < sa.y; b.back = !a.back; paintPerson(a); paintPerson(b);
    bubble(a);
    setTimeout(function () { unbubble(a); if (b.talk > performance.now()) bubble(b); }, dur / 2);
  }
  function bubble(p) { unbubble(p); var b = document.createElement('span'); b.className = 'bubble'; b.innerHTML = '<i></i><i></i><i></i>'; p.el.appendChild(b); p.bubble = b; }
  function unbubble(p) { if (p.bubble && p.bubble.parentNode) p.bubble.parentNode.removeChild(p.bubble); p.bubble = null; }
  function plan(p, tx, ty) { p.path = []; if (Math.abs(tx - p.x) > 0.01) p.path.push([tx, p.y]); if (Math.abs(ty - p.y) > 0.01) p.path.push([tx, ty]); }
  var last = performance.now(), dragP = null;
  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    S.people.forEach(function (p) {
      if (p === dragP) return;
      var walking = false;
      if (p.talk) {
        if (now > p.talk) { p.talk = 0; unbubble(p); p.next = now + 1500 + Math.random() * 4000; }
      } else if (p.path.length) {
        var t = p.path[0], dx = t[0] - p.x, dy = t[1] - p.y, d = Math.hypot(dx, dy), sp = 0.62 * dt;
        walking = true;
        var nb = dx - dy, sy = dx + dy, back = sy < -0.001, face = nb >= 0 ? 1 : -1;
        if (back) face = nb >= 0 ? 1 : -1;
        if (back !== p.back) { p.back = back; paintPerson(p); }
        p.face = back ? (nb >= 0 ? 1 : -1) : (nb >= 0 ? 1 : -1);
        if (d <= sp) {
          p.x = t[0]; p.y = t[1]; p.path.shift();
          if (!p.path.length) {
            if (p.partner && !p.partner.talk && !p.partner.path.length) startTalk(p, p.partner, now);
            else p.next = now + 1500 + Math.random() * 5000;
            p.partner = null;
          }
        } else { p.x += dx / d * sp; p.y += dy / d * sp; }
      } else if (now > p.next && !reduced && !S.readOnly) {
        var rr = Math.random();
        if (rr < 0.3 && S.people.length > 1 && !p.r.parcel) {
          var others = S.people.filter(function (o) { return o !== p && !o.talk && o !== dragP; }), o = others[Math.floor(Math.random() * others.length)];
          if (o) { p.partner = o; o.path = []; o.next = now + 12000; plan(p, o.x + 0.3, o.y); }
        } else if (rr < 0.8) { var c = pick(corners(p.r.parcel)); if (c) plan(p, c[0] + (Math.random() - 0.5) * 0.3, c[1] + (Math.random() - 0.5) * 0.3); }
        else { p.face = -p.face; p.next = now + 1500 + Math.random() * 3500; }
      }
      if (walking) p.phase = (p.phase + dt * 9.5) % 8;
      var frame = walking ? Math.floor(p.phase) : 8;
      var bx = -frame * FW + 'px 0';
      p.spr.style.backgroundPosition = bx; p.tint.style.backgroundPosition = bx;
      p.tint.style.webkitMaskPosition = p.tint.style.maskPosition = bx;
      var s = pos(p.x, p.y);
      p.el.style.transform = 'translate(' + (s.x - 25) + 'px,' + (s.y - 63) + 'px)';
      p.spr.style.transform = p.tint.style.transform = 'scaleX(' + (p.back ? -p.face : p.face) + ')';
      p.el.style.zIndex = Math.round(302 + (p.x + p.y + 60) * 4);
      p.el.classList.toggle('sel', p.r.id === S.selRes);
    });
    requestAnimationFrame(tick);
  }
  function showName(p, on) {
    if (on && !p.label) { p.label = document.createElement('span'); p.label.className = 'pname'; p.label.textContent = p.r.name + ' · ' + p.r.role; p.el.appendChild(p.label); }
    if (!on && p.label) { p.label.remove(); p.label = null; }
  }

  /* ---------- actions ---------- */
  function select(k) {
    if (S.readOnly) { if (parcelAt(k) || S.place) { S.selected = k; S.selRes = null; openPanel(true); renderFx(); renderPanel(); } return; }
    if (S.mode === 'move') {
      if (parcelAt(k) || S.city.roads.indexOf(k) >= 0) return;
      var p = byId(S.movingId), a = k.split(',').map(Number);
      p.i = a[0]; p.j = a[1];
      var g = sets(); grow(g.island, a[0], a[1]); S.city.island = Array.from(g.island);
      route(a[0], a[1], p.id);
      S.mode = 'idle'; S.movingId = null; S.selected = k;
      save(); render(); say(p.name + ' déplacée.'); return;
    }
    S.selected = k; S.selRes = null; openPanel(true); render();
    var sel = parcelAt(k); if (sel) { $('panel').scrollTop=0; loadWorks(sel.id); }
  }
  function build() {
    var k = rank(), pr = priceOf(k), a = S.selected.split(',').map(Number);
    var name = ($('fName').value || '').trim() || ('Projet ' + k), brief = ($('fBrief').value || '').trim() || 'Brief à préciser.';
    var link = $('fLink') ? Number($('fLink').value) || null : null;
    if (!canBuild()) {
      if (!S.user) { openAuth('signup', 'Créez votre compte pour acheter la parcelle ' + k + '.'); return; }
      var url = PAY_LINKS[pr];
      if (!url) { say('Cette parcelle sera bientôt en vente.'); return; }
      try { localStorage.setItem('agora-pending', JSON.stringify({ i: a[0], j: a[1], name: name, brief: brief, link: link })); } catch (e) {}
      location.href = url + '?client_reference_id=' + encodeURIComponent(S.user.id) + '&prefilled_email=' + encodeURIComponent(S.user.email || '');
      return;
    }
    place(a[0], a[1], name, brief, link);
  }
  function place(i, j, name, brief, link) {
    var c = S.city, id = c.nextId++;
    var p = { id: id, i: i, j: j, name: name.slice(0, 60), brief: brief.slice(0, 600), kind: KINDS[(id - 2) % KINDS.length], status: 'chantier', links: link ? [link] : [], color: null, url: '', revenue: 0 };
    c.parcels.push(p);
    var g = sets(); grow(g.island, i, j); c.island = Array.from(g.island);
    route(i, j, id);
    S.fresh[id] = 1; S.selected = key(i, j); S.hover = null;
    save(); render(); spawnPeople();
    say('Chantier lancé : ' + p.name);
    setTimeout(function () { p.status = 'ouvert'; S.fresh[id] = 1; save(); render(); say(p.name + ' est ouverte.'); }, reduced ? 300 : 2600);
  }
  function hire(key, custom) {
    var r = newResident(key, S.city.residents.length, custom);
    var sel = S.selected && parcelAt(S.selected);
    if (sel) r.parcel = sel.id;
    S.city.residents.push(r);
    var cs = corners(r.parcel), c = cs[0] || [0.5, 0.5];
    S.people.push(makePerson(r, c[0], c[1]));
    S.selRes = r.id; save(); renderPanel(); openPanel(true);
    say(r.name + ', ' + r.role + ', s’installe.');
  }
  function loadWorks(pid) {
    if (!S.user || !supa) return;
    supa.from('agora_works').select('role,request,output,created_at').eq('parcel_id', pid).order('created_at', { ascending: false }).limit(5).then(function (r) {
      if (!r.error) { S.works[pid] = r.data || []; if (S.selected && parcelAt(S.selected) && parcelAt(S.selected).id === pid && (projectTab === 'history' || projectTab === 'results')) renderPanel(); }
    });
  }
  function ask(btn) {
    var sel=parcelAt(S.selected), input=$('aReq'), host=$('aOut'), choice=$('aRes');
    if(!sel || !input || !host || !choice || !S.user || S.readOnly)return;
    var req=input.value.trim();
    if(!req){host.textContent='Écrivez d’abord une demande.';return;}
    S.projectRunning=S.projectRunning||{};
    S.taskErrors=S.taskErrors||{};
    if(S.projectRunning[sel.id])return;
    S.projectRunning[sel.id]=true; delete S.taskErrors[sel.id];
    btn.classList.add('busy');btn.disabled=true;host.textContent='Le Wonk travaille…';
    var wonk=resById(choice.value), full=req+(wonk&&wonk.hint?'\n\n'+wonk.hint:'');
    var body=wonk&&wonk.loan?{parcelId:sel.id,loanId:wonk.loan,request:full}:{parcelId:sel.id,residentId:choice.value,request:full,provider:$('aProv')?$('aProv').value:''};
    supa.functions.invoke('agora-agent',{body:body}).then(function(r){
      if(!r.data || !r.data.output)throw Error((r.data&&r.data.error)||(r.error&&r.error.message)||'Aucun résultat reçu.');
      delete S.projectRunning[sel.id];
      if (host.isConnected) host.textContent='Tâche terminée. Consultez « Résultats ».';
      if (btn.isConnected) {btn.classList.remove('busy');btn.disabled=false;}
      loadWorks(sel.id);
    }).catch(function(error){
      delete S.projectRunning[sel.id];S.taskErrors[sel.id]=error.message||'L’exécution a échoué.';
      if(host.isConnected)host.textContent=S.taskErrors[sel.id];
      if(btn.isConnected){btn.classList.remove('busy');btn.disabled=false;}
      if(projectId===sel.id&&(projectTab==='history'||projectTab==='results'))renderPanel();
    });
  }

  /* ---------- auth ---------- */
  var authMode = 'login';
  function setAuthMode(m) {
    $('authForgot').hidden = m !== 'login';
    authMode = m;
    $('tabLogin').setAttribute('aria-selected', m === 'login'); $('tabSignup').setAttribute('aria-selected', m === 'signup');
    $('authLead').textContent = m === 'login' ? 'Connectez-vous pour retrouver votre ville.' : 'Créez votre compte : votre ville et vos 3 parcelles gratuites sont sauvegardées.';
    $('authSubmit').querySelector('.lbl').textContent = m === 'login' ? 'Se connecter' : 'Créer mon compte';
    $('authPass').setAttribute('autocomplete', m === 'login' ? 'current-password' : 'new-password');
    $('authMsg').textContent = '';
  }
  function openAuth(m, msg) { setAuthMode(m || 'login'); if (msg) $('authMsg').textContent = msg; $('authDlg').showModal(); }
  $('tabLogin').addEventListener('click', function () { setAuthMode('login'); });
  $('tabSignup').addEventListener('click', function () { setAuthMode('signup'); });
  $('authCancel').addEventListener('click', function () { $('authDlg').close(); });
  $('authForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = $('authSubmit'), email = $('authEmail').value.trim(), pass = $('authPass').value;
    btn.classList.add('busy'); btn.disabled = true; $('authMsg').textContent = '';
    var p = authMode === 'signup'
      ? supa.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: location.origin + '/ville/app.html' } })
      : supa.auth.signInWithPassword({ email: email, password: pass });
    p.then(function (r) {
      btn.classList.remove('busy'); btn.disabled = false;
      if (r.error) {
        var m = r.error.message;
        $('authMsg').textContent = /Invalid login/.test(m) ? 'E-mail ou mot de passe incorrect.' : /not confirmed/i.test(m) ? 'Confirmez d’abord votre e-mail avec le lien reçu.' : /already registered/i.test(m) ? 'Ce compte existe déjà : choisissez « J’ai déjà un compte ».' : m;
        return;
      }
      if (authMode === 'signup' && !r.data.session) { setAuthMode('login'); $('authMsg').textContent = 'Compte créé. Ouvrez le lien reçu par e-mail, puis connectez-vous ici.'; return; }
      $('authDlg').close();
      boot();
    });
  });
  $('accountBtn').addEventListener('click', function () {
    if (S.user) { if (confirm('Se déconnecter ?')) supa.auth.signOut().then(function () { location.reload(); }); }
    else openAuth('login');
  });

  /* ---------- admin import ---------- */
  var EXTRA = [
    ['GMO TV', 'Plateforme de streaming pour le Burkina Faso.'], ['Appli EHPAD', 'Application pour les résidents et familles d’EHPAD.'],
    ['The Muse', 'Site du café The Muse.'], ['Zoloto Studio', 'Livres et e-books à publier sur Amazon KDP.'],
    ['Kadra', 'Outil de clips courts, design et rebranding.'], ['HUMPERFECTION', 'Court-métrage original.'],
    ['AdsCube', 'Refonte one-page en cube de cases.'], ['Les Lieux retrouvés', 'Atlas-globe de prospection patrimoine.'],
    ['Plafond', 'Limiter les dépenses dans les jeux mobiles.'], ['Kit Freelance', 'Modèle Notion devis, factures et relances.'],
    // GIVRO by OKEYSHO : « plan B sans neige » pour les loueurs en station, fait par 5 parcelles reliées (nom, brief, adresse, parcelles reliées)
    ['GIVRO · Accueil loueurs', 'Reçoit le brief du loueur (logement, public, langues, bonnes adresses) et en fait une fiche.', 'https://agora-world-live.vercel.app/givro/', ['GIVRO · Veilleur', 'GIVRO · Scripteur']],
    ['GIVRO · Veilleur', 'Liste les activités autour du logement depuis les sources officielles, avec la source et la date de chaque ligne.', '', ['GIVRO · Scripteur']],
    ['GIVRO · Scripteur', 'Écrit les plans neige / sans neige / pluie et le message aux clients, en français, espagnol et catalan.', '', ['GIVRO · Page séjour', 'GIVRO · Atelier affiche']],
    ['GIVRO · Page séjour', 'La page vivante du logement, hébergée par GIVRO et mise à jour pendant la saison.', 'https://agora-world-live.vercel.app/givro/s/?c=exemple-les-angles', []],
    ['GIVRO · Atelier affiche', 'Visuels d\'annonce et fiche QR à poser dans le logement.', '', ['GIVRO · Page séjour']]
  ];
  function roleFromText(t) {
    t = String(t || '').toLowerCase();
    var map = [['ux', 'ux'], ['ui', 'ux'], ['graphiste', 'graphiste'], ['directeur artistique', 'graphiste'], ['front', 'dev'], ['back', 'dev'], ['full-stack', 'dev'], ['mobile', 'dev'], ['jeux', 'dev'], ['sécurité', 'dev'], ['stores', 'dev'], ['monteur', 'monteur'], ['vidéaste', 'realisateur'], ['copywriter', 'copy'], ['rédacteur', 'copy'], ['analyste', 'analyste'], ['influence', 'community'], ['voix', 'son'], ['mixage', 'son'], ['composition', 'son'], ['direction', 'chefprojet'], ['veille', 'analyste'], ['réparation', 'chefprojet']];
    for (var n = 0; n < map.length; n++) if (t.indexOf(map[n][0]) >= 0) return map[n][1];
    return 'chefprojet';
  }
  function importAgora() {
    return fetch('agora-world.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (w) {
      var agents = (w.view && w.view.agents) || [], sites = (w.view && w.view.sites) || {};
      var founders = agents.filter(function (a) { return a.kind === 'fondateur'; });
      var crew = agents.filter(function (a) { return a.kind !== 'fondateur'; });
      var list = founders.map(function (f) { var b = String(f.business || '').split(' — '); return { name: f.name, brief: b[1] || b[0] || '', status: f.status === 'sommeil' ? 'pause' : 'ouvert', url: sites[f.id] || '', revenue: f.revenueUsd || 0, aid: f.id }; })
        .concat(EXTRA.map(function (e) { return { name: e[0], brief: e[1], status: 'ouvert', url: e[2] || '', revenue: 0, linkNames: e[3] || [] }; }));
      var cells = [];
      for (var i = -12; i <= 12; i++) for (var j = -12; j <= 12; j++) { var mi = ((i % 3) + 3) % 3, mj = ((j % 3) + 3) % 3; if (mi !== 2 && mj !== 2) cells.push([i, j]); }
      cells.sort(function (a, b) { return Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])) || (Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])); });
      var idByAgent = {};
      var parcels = list.map(function (f, n) { var c = cells[n]; if (f.aid) idByAgent[f.aid] = n + 1; return { id: n + 1, i: c[0], j: c[1], name: f.name, brief: f.brief, kind: KINDS[n % KINDS.length], status: f.status, links: [], color: null, url: f.url, revenue: f.revenue }; });
      list.forEach(function (f, n) { (f.linkNames || []).forEach(function (nm) { for (var t = 0; t < list.length; t++) if (list[t].name === nm) parcels[n].links.push(t + 1); }); });
      var island = new Set(), roads = new Set(), b0 = [99, -99, 99, -99];
      parcels.forEach(function (p) { b0 = [Math.min(b0[0], p.i), Math.max(b0[1], p.i), Math.min(b0[2], p.j), Math.max(b0[3], p.j)]; });
      for (var a = b0[0] - 1; a <= b0[1] + 1; a++) for (var b = b0[2] - 1; b <= b0[3] + 1; b++) {
        island.add(key(a, b));
        var ra = ((a % 3) + 3) % 3, rb = ((b % 3) + 3) % 3;
        if ((ra === 2 || rb === 2) && a >= b0[0] && a <= b0[1] && b >= b0[2] && b <= b0[3]) roads.add(key(a, b));
      }
      var residents = crew.map(function (x, n) {
        var rid = roleFromText(x.role || x.business);
        var home = x.company && idByAgent[x.company] ? idByAgent[x.company] : null;
        return { id: 'r' + x.id, name: x.name, roleId: rid, role: String(x.role || ROLE[rid][1]).replace(/^Guilde : /, ''), color: PASTEL[n % PASTEL.length], parcel: home };
      });
      S.city = { v: 2, name: 'AGORA', description: 'Notre ville : tous nos projets et les agents qui les font avancer.', public: false, nextId: parcels.length + 1, island: Array.from(island), roads: Array.from(roads), parcels: parcels, residents: residents, favs: [] };
      S.selected = null; S.zoom = 0.6; S.pan = { x: 0, y: 0 };
      save(); render(); spawnPeople(); say('AGORA importée : ' + parcels.length + ' projets et ' + residents.length + ' Wonqs.');
    });
  }

  /* ---------- events ---------- */
  function openPanel(v) { $('app').classList.toggle('closed', !v); $('panelOpen').hidden = v; if(!v&&quartierView.grouped){quartierView.fit=true;render();} }
  $('panelClose').addEventListener('click', function () { openPanel(false); });
  $('panelOpen').addEventListener('click', function () { openPanel(true); });
  function backFromProject(close){
    var focus=projectReturn;
    S.selected=null; S.selRes=null; S.mode='idle'; projectId=null; projectTab='project';
    setProjectFull(false); render();
    if(close) {openPanel(false);$('panelOpen').focus({preventScroll:true});}
    else {
      openPanel(true); $('panel').scrollTop=projectListScroll;
      var row=focus && $('rows').querySelector('[data-row="'+focus+'"]');
      (row || $('cityTitle')).focus({preventScroll:true});
    }
    projectReturn=null;projectListScroll=0;
  }
  $('projectBack').addEventListener('click',function(){backFromProject(false);});
  $('projectClose').addEventListener('click',function(){backFromProject(true);});
  var sizeButton=$('projectSize'), swipeY=null, skipClick=false;
  sizeButton.addEventListener('click',function(){
    if(skipClick){skipClick=false;return;}
    setProjectFull(!projectFull);
  });
  sizeButton.addEventListener('pointerdown',function(e){swipeY=e.clientY;skipClick=false;sizeButton.setPointerCapture(e.pointerId);});
  sizeButton.addEventListener('pointerup',function(e){
    if(swipeY!==null && Math.abs(e.clientY-swipeY)>28){
      skipClick=true; setProjectFull(e.clientY<swipeY); setTimeout(function(){skipClick=false;},350);
    } swipeY=null;
  });
  sizeButton.addEventListener('pointercancel',function(){swipeY=null;});
  $('panel').addEventListener('keydown',function(e){
    var current=e.target.closest('[data-project-tab]');if(!current)return;
    var tabs=Array.from($('context').querySelectorAll('[data-project-tab]')), idx=tabs.indexOf(current);
    var next=e.key==='ArrowRight'?tabs[(idx+1)%tabs.length]:e.key==='ArrowLeft'?tabs[(idx+tabs.length-1)%tabs.length]:e.key==='Home'?tabs[0]:e.key==='End'?tabs[tabs.length-1]:null;
    if(next){e.preventDefault();next.click();}
  });

  $('zoomIn').addEventListener('click', function () { S.zoom = Math.min(1.8, S.zoom * 1.2); applyView(true); });
  $('zoomOut').addEventListener('click', function () { S.zoom = Math.max(quartierView.grouped ? .06 : .3, S.zoom / 1.2); applyView(true); });
  function closePops() { $('pointsPop').hidden = true; $('hirePop').hidden = true; $('dockPoints').setAttribute('aria-expanded', false); $('dockHire').setAttribute('aria-expanded', false); }
  $('dockPoints').addEventListener('click', function () {
    var open = $('pointsPop').hidden; closePops(); if (!open) return;
    var favs = S.city.favs.map(byId).filter(Boolean);
    $('pointsPop').innerHTML = '<h3>Points de téléportation</h3>' + (favs.length ? favs.map(function (p) { return '<button class="pop-item" type="button" data-tp="' + p.id + '">' + I.pin + '<span><b>' + esc(p.name) + '</b><small>' + esc(p.brief) + '</small></span></button>'; }).join('') : '<p class="note" style="padding:0 4px">Ouvrez un bâtiment puis « Ajouter un point » pour pouvoir vous y téléporter.</p>') +
      (S.readOnly ? '' : '<button class="btn-ghost" type="button" data-addpt style="margin:4px 0 6px">+ Ajouter un point</button>') + '<h3 style="margin-top:8px">Toutes les parcelles</h3>' + S.city.parcels.map(function (p) { return '<button class="pop-item" type="button" data-tp="' + p.id + '"><span class="swdot" style="background:' + (p.color || '#f2f2ef') + '"></span><span><b>' + esc(p.name) + '</b></span></button>'; }).join('');
    $('pointsPop').hidden = false; $('dockPoints').setAttribute('aria-expanded', true);
  });
  $('dockHire').addEventListener('click', function () {
    if (S.readOnly) return;
    var open = $('hirePop').hidden; closePops(); if (!open) return;
    var sel = S.selected && parcelAt(S.selected);
    $('hirePop').innerHTML = '<h3>Engager un Wonq' + (sel ? ' pour « ' + esc(sel.name) + ' »' : '') + '</h3>' +
      '<form id="customRole" class="custom-role"><input id="customRoleIn" maxlength="50" placeholder="Un autre métier ? Ex. data engineer" aria-label="Autre métier"><button class="btn-primary" type="submit">Engager</button></form>' +
      TPL.map(function (t, n) { return '<button class="pop-item" type="button" data-hire="' + t[0] + '">' + avatar(PASTEL[n % PASTEL.length]) + '<span><b>' + t[1] + ' · ' + t[2] + '</b><small>' + t[3] + '</small></span></button>'; }).join('') +
      '<p class="note" style="padding:4px">Et bien d’autres : écrivez le métier dont vous avez besoin.</p>';
    $('customRole').addEventListener('submit', function (ev) { ev.preventDefault(); var v = $('customRoleIn').value.trim(); if (v) { closePops(); hire(null, v); } });
    $('hirePop').hidden = false; $('dockHire').setAttribute('aria-expanded', true);
  });
  document.addEventListener('click', function (e) {
    var tp = e.target.closest('[data-tp]'); if (tp) { var p = byId(+tp.dataset.tp); closePops(); teleport(p.i, p.j); S.selected = key(p.i, p.j); S.selRes = null; render(); loadWorks(p.id); return; }
    if (e.target.closest('[data-addpt]')) { closePops(); openPointPicker(); return; }
    var hb = e.target.closest('[data-hire]'); if (hb) { closePops(); hire(hb.dataset.hire); return; }
    if (!e.target.closest('.pop,.dock')) closePops();
  });
  $('dockNew').addEventListener('click', function () {
    if (S.readOnly) return;
    if(quartierView.grouped)showGrouped(false,false);
    var g = sets(), c = viewCenter();
    var free = S.city.island.filter(function (k) { return !parcelAt(k) && !g.roads.has(k); }).sort(function (a, b) { var x = a.split(',').map(Number), y = b.split(',').map(Number); return Math.hypot(x[0] - c.i, x[1] - c.j) - Math.hypot(y[0] - c.i, y[1] - c.j); });
    if (free.length) { S.selected = free[0]; S.selRes = null; openPanel(true); render(); var f = $('fName'); if (f) f.focus(); }
  });
  $('editCity').addEventListener('click', function () {
    $('cName').value = S.city.name || ''; $('cDesc').value = S.city.description || '';
    $('cityDlg').showModal();
  });
  $('cityCancel').addEventListener('click', function () { $('cityDlg').close(); });
  $('cityForm').addEventListener('submit', function (e) {
    e.preventDefault();
    S.city.name = $('cName').value.trim() || 'Ma ville'; S.city.description = $('cDesc').value.trim();
    $('cityDlg').close();
    save(); renderPanel();
  });

  $('visBadge').addEventListener('click', function () {
    if (S.readOnly) return;
    if (!S.user) { openAuth('signup', 'Créez un compte pour partager votre ville.'); return; }
    var cur = S.city.visibility || (S.city.public ? 'public' : 'private');
    [].forEach.call(document.querySelectorAll('input[name=vis]'), function (x) { x.checked = x.value === cur; });
    $('visDlg').showModal();
  });
  $('visCancel').addEventListener('click', function () { $('visDlg').close(); });
  $('visForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = (document.querySelector('input[name=vis]:checked') || {}).value || 'private';
    if (v === 'public' && !confirm('Êtes-vous sûr ? Tout le monde pourra visiter votre ville, sans rien pouvoir modifier.')) return;
    S.city.visibility = v; $('visDlg').close(); save(); renderPanel(); say('Ville : ' + VIS[v] + '.');
  });
  function openPointPicker() {
    $('pointList').innerHTML = S.city.parcels.map(function (p) { var on = S.city.favs.indexOf(p.id) >= 0; return '<button class="row-btn" type="button" data-pickpt="' + p.id + '" aria-pressed="' + on + '"><span class="swdot" style="background:' + (p.color || '#f2f2ef') + '"></span><span class="row-main"><b>' + esc(p.name) + '</b><span>' + (on ? 'Point déjà ajouté' : esc(p.brief)) + '</span></span></button>'; }).join('');
    $('pointDlg').showModal();
  }
  $('pointCancel').addEventListener('click', function () { $('pointDlg').close(); });
  $('pointList').addEventListener('click', function (e) {
    var b = e.target.closest('[data-pickpt]'); if (!b) return;
    var id = +b.dataset.pickpt; if (S.city.favs.indexOf(id) < 0) S.city.favs.push(id);
    $('pointDlg').close(); save(); render(); var p = byId(id); say('Point ajouté : ' + p.name);
  });

  var drag = null, moved = false, pinch = null, pts = new Map();
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('.dock,.topright,.brand,.plus,.pop,#group-mode')) return;
    var per = e.target.closest('.person');
    if (per && !S.readOnly) {
      dragP = S.people.find(function (p) { return p.el === per; });
      if (dragP) { dragP.path = []; dragP.talk = 0; unbubble(dragP); dragP.el.classList.add('dragging'); showName(dragP, true); moved = false; per.setPointerCapture(e.pointerId); return; }
    }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { var v = Array.from(pts.values()); pinch = { d: Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y), z: S.zoom }; drag = null; return; }
    drag = { x: e.clientX, y: e.clientY, px: S.pan.x, py: S.pan.y }; moved = false;
  });
  function toWorld(cx, cy) {
    var r = stage.getBoundingClientRect(), x = (cx - r.left - r.width / 2 - S.pan.x) / S.zoom, y = (cy - r.top - r.height / 2 - S.pan.y) / S.zoom;
    var u = x / 106.066, v = y / 56.945; return { x: (u + v) / 2, y: (v - u) / 2 };
  }
  var dropKey = null;
  stage.addEventListener('pointermove', function (e) {
    if (dragP) {
      moved = true; var w = toWorld(e.clientX, e.clientY + 40); dragP.x = w.x; dragP.y = w.y;
      var s = pos(w.x, w.y); dragP.el.style.transform = 'translate(' + (s.x - 25) + 'px,' + (s.y - 63) + 'px)'; dragP.el.style.zIndex = 9500;
      var k = key(Math.round(w.x), Math.round(w.y)), pc = parcelAt(k);
      if (k !== dropKey) { dropKey = k; S.hover = pc ? k : null; renderFx(); }
      return;
    }
    if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { var v = Array.from(pts.values()); S.zoom = Math.max(quartierView.grouped ? .06 : .3, Math.min(1.8, pinch.z * Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) / pinch.d)); applyView(); return; }
    if (!drag) {
      var per = e.target.closest('.person');
      S.people.forEach(function (p) { showName(p, p.el === per || p.r.id === S.selRes); });
      return;
    }
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    moved = true; stage.classList.add('dragging');
    S.pan.x = drag.px + dx; S.pan.y = drag.py + dy; applyView();
  });
  function endPtr(e) {
    if (dragP) {
      var p = dragP; dragP = null; p.el.classList.remove('dragging');
      if (!moved) { S.selRes = p.r.id; S.selected = null; openPanel(true); render(); }
      else {
        var pc = parcelAt(key(Math.round(p.x), Math.round(p.y)));
        if (pc) { p.r.parcel = pc.id; say(p.r.name + ' travaille maintenant à ' + pc.name + '.'); } else p.r.parcel = null;
        if (p.r.loan) supa.rpc('agora_loan_place', { p_loan: p.r.loan, p_parcel: p.r.parcel });
        var c = corners(p.r.parcel)[0]; if (c) plan(p, c[0], c[1]);
        S.hover = null; dropKey = null; save(); renderFx(); renderPanel();
      }
      showName(p, p.r.id === S.selRes); return;
    }
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null; drag = null; stage.classList.remove('dragging');
  }
  stage.addEventListener('pointerup', endPtr);
  stage.addEventListener('pointercancel', endPtr);
  stage.addEventListener('pointerleave', function (e) { if (!dragP) { endPtr(e); if (S.hover) { S.hover = null; renderFx(); } } });
  stage.addEventListener('wheel', function (e) { e.preventDefault(); S.zoom = Math.max(quartierView.grouped ? .06 : .3, Math.min(1.8, S.zoom * Math.exp(-e.deltaY * 0.0015))); applyView(); }, { passive: false });
  world.addEventListener('click', function (e) {
    if (moved) return;
    var plus = e.target.closest('[data-plus]');
    if (plus) { S.selected = plus.getAttribute('data-plus'); S.selRes = null; openPanel(true); render(); var f = $('fName'); if (f) f.focus(); return; }
    var t = e.target.closest('[data-k]'); if (t) select(t.getAttribute('data-k'));
  });
  world.addEventListener('pointerover', function (e) { if (dragP) return; var t = e.target.closest('[data-k]'); if (t) { var k = t.getAttribute('data-k'); if (k !== S.hover) { S.hover = k; renderFx(); } } });

  $('projectSearch').addEventListener('input',function(){showGrouped(true,true);});
  $('group-mode').addEventListener('click',function(){showGrouped(!quartierView.grouped,true);});
  $('group-panel-open').addEventListener('click',function(){openPanel(false);showGrouped(true,true);$('group-mode').focus({preventScroll:true});});
  $('panel').addEventListener('change', function (e) {
    var sel = S.selected && parcelAt(S.selected), res = S.selRes && resById(S.selRes), id = e.target.id;
    if (sel && id==='pQuartier' && quartierEnabled() && QUARTIERS.some(function(q){return q[0]===e.target.value;})) {quartierView.assigned.set(sel.id,e.target.value);if(quartierView.grouped){quartierView.fit=true;render();}else renderParcelIndex();return;}
    if (sel && (id === 'pGithub' || id === 'pVercel') && S.user && !S.readOnly) {
      var value=e.target.value.trim(), field=id==='pGithub'?'githubUrl':'vercelUrl', valid=!value;
      try{var ref=new URL(value);valid=ref.protocol==='https:' && (id==='pGithub'?ref.hostname==='github.com':(/\.vercel\.app$/.test(ref.hostname)||ref.hostname==='vercel.com'));}catch(_){}
      if(!valid){say('Entrez un lien '+(id==='pGithub'?'GitHub':'Vercel')+' valide.');e.target.value=sel[field]||'';return;}
      sel[field]=value;save();return;
    }
    if (sel && id === 'pName') { sel.name = e.target.value.trim() || sel.name; save(); render(); }
    if (sel && id === 'pBrief') { sel.brief = e.target.value.trim(); save(); renderPanel(); }
    if (sel && id === 'pUrl') { var u = e.target.value.trim(); sel.url = /^https:\/\//.test(u) ? u : ''; save(); renderPanel(); }
    if (res && id === 'rRole') { var v2 = e.target.value.trim(); if (v2 && v2 !== res.role) { res.role = v2; res.roleId = 'custom'; res.desc = 'Wonq formé au métier de ' + v2.toLowerCase() + '.'; save(); renderPanel(); } }
    if (res && id === 'rName') { res.name = e.target.value.trim() || res.name; save(); renderPanel(); }
    if (res && id === 'rParcel') { res.parcel = Number(e.target.value) || null; if (res.loan) supa.rpc('agora_loan_place', { p_loan: res.loan, p_parcel: res.parcel }); var p = S.people.find(function (x) { return x.r === res; }); var c = corners(res.parcel)[0]; if (p && c) plan(p, c[0], c[1]); save(); renderPanel(); }
  });
  $('panel').addEventListener('click', function (e) {
    var tab=e.target.closest('[data-project-tab]');
    if(tab && projectTab!==tab.dataset.projectTab) { projectTab=tab.dataset.projectTab; renderPanel(); $('project-tab-'+projectTab)?.focus({preventScroll:true}); return; }
    var filter=e.target.closest('[data-quartier]'); if(filter && quartierEnabled()){quartierView.filter=filter.dataset.quartier;showGrouped(true,true);return;}
    var row = e.target.closest('[data-row]');
    if (row) { projectReturn = row.dataset.row; projectListScroll = $('panel').scrollTop; var k = row.dataset.row, a = k.split(',').map(Number); S.selected = k; S.selRes = null; S.mode = 'idle'; teleport(a[0], a[1]); render(); $('panel').scrollTop=0; $('projectBack').focus({preventScroll:true}); loadWorks(parcelAt(k).id); return; }
    var db = e.target.closest('[data-delres]');
    if (db) { removeResident(resById(db.dataset.delres)); return; }
    var rb = e.target.closest('[data-res]');
    if (rb) { var r = resById(rb.dataset.res), p = S.people.find(function (x) { return x.r === r; }); S.selRes = r.id; S.selected = null; if (p) teleport(p.x, p.y); render(); return; }
    var pc = e.target.closest('[data-pcolor]'); if (pc) { var s = parcelAt(S.selected); s.color = pc.dataset.pcolor || null; save(); render(); return; }
    var rc = e.target.closest('[data-rcolor]'); if (rc) { var rr = resById(S.selRes); rr.color = rc.dataset.rcolor; S.people.forEach(function (x) { if (x.r === rr) paintPerson(x); }); save(); renderPanel(); return; }
    var ad = e.target.closest('[data-aiadd]'); if (ad) { connectAi(ad.dataset.aiadd); return; }
    var dl = e.target.closest('[data-aidel]'); if (dl) { supa.rpc('agora_del_ai_key', { p_provider: dl.dataset.aidel }).then(loadProviders); return; }
    var acc = e.target.closest('[data-accept]'); if (acc) { rpcSay('agora_accept_friend', { p_other: acc.dataset.accept }, 'Ami ajouté.'); return; }
    var uf = e.target.closest('[data-unfriend]'); if (uf) { if (confirm('Retirer cet ami ? Les Wonqs prêtés entre vous reviennent à leur propriétaire.')) rpcSay('agora_remove_friend', { p_other: uf.dataset.unfriend }, 'Ami retiré.'); return; }
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act, sel = S.selected && parcelAt(S.selected), res = S.selRes && resById(S.selRes);
    if (act === 'build') build();
    else if (act === 'ask') ask(b);
    else if (act === 'sheetAssign' && sel && !S.readOnly && S.user && $('sheetWonk')) {
      var hire=resById($('sheetWonk').value);
      if(hire && !hire.loan && !hire.parcel) {hire.parcel=sel.id;save();spawnPeople();renderPanel();}
    }
    else if (act === 'buildSite') buildSite(b);
    else if (act === 'ask-again') ask(document.querySelector('[data-act="ask"]'));
    else if (act === 'ask-clear') { $('aOut').innerHTML = ''; }
    else if (act === 'cancelMove') { S.mode = 'idle'; S.movingId = null; render(); }
    else if (act === 'move' && sel) { if(quartierView.grouped)showGrouped(false,false); S.mode = 'move'; S.movingId = sel.id; render(); }
    else if (act === 'fav' && sel) { var i = S.city.favs.indexOf(sel.id); if (i >= 0) S.city.favs.splice(i, 1); else S.city.favs.push(sel.id); save(); render(); }
    else if (act === 'link' && sel) { var v = Number($('linkSel').value); if (v) { sel.links = (sel.links || []).concat([v]); save(); render(); } }
    else if (act === 'tuto') { S.city.tutoDone = true; save(); renderPanel(); }
    else if (act === 'closeRes') { S.selRes = null; renderPanel(); }
    else if (act === 'cloneRes' && res) { var cl = JSON.parse(JSON.stringify(res)); cl.id = 'r' + Date.now().toString(36); cl.name = res.name + ' 2'; S.city.residents.push(cl); var p2 = S.people.find(function (x) { return x.r === res; }); S.people.push(makePerson(cl, (p2 ? p2.x : 0.5) + 0.3, p2 ? p2.y : 0.5)); S.selRes = cl.id; save(); renderPanel(); }
    else if (act === 'delRes' && res) removeResident(res);
    else if (act === 'buyPlaza') buyPlaza();
    else if (act === 'copyProj' && sel) { try { localStorage.setItem('agora-copy', JSON.stringify({ name: sel.name, brief: sel.brief })); } catch (x) {} location.href = 'app.html'; }
    else if (act === 'addFriend') { var code = ($('friendCode').value || '').trim(); if (!code) return; supa.rpc('agora_add_friend', { p_code: code }).then(function (r) { var m = r.error ? r.error.message : r.data; say(m === 'sent' ? 'Demande envoyée.' : m === 'self' ? 'C’est votre propre code.' : m === 'unknown' ? 'Code inconnu.' : 'Action impossible : ' + m); loadSocial(); }); }
    else if (act === 'lend' && res) { var to = $('lendTo').value; var copy = { id: res.id, name: res.name, roleId: res.roleId, role: res.role, desc: res.desc, hint: res.hint, color: res.color }; rpcSay('agora_lend', { p_friend: to, p_resident: copy }, res.name + ' est prêté.'); }
    else if (act === 'endLoan') { rpcSay('agora_loan_end', { p_loan: b.dataset.loan }, 'Le Wonq est revenu.'); }
  });
  function connectAi(provider) {
    var label = (PROVIDERS.find(function (x) { return x[0] === provider; }) || [0, provider])[1];
    var k = prompt('Collez votre clé API ' + label + ' (elle sera chiffrée et jamais réaffichée) :');
    if (!k) return;
    var model = prompt('Modèle à utiliser (laisser vide pour le modèle par défaut) :') || null;
    supa.rpc('agora_set_ai_key', { p_provider: provider, p_key: k.trim(), p_model: model }).then(function (r) { if (r.error) alert('Clé refusée : ' + r.error.message); loadProviders(); });
  }
  function loadProviders() {
    if (!S.user || !supa) return Promise.resolve();
    return supa.rpc('agora_ai_providers').then(function (r) { S.providers = r.data || []; renderPanel(); });
  }

  /* ---------- boot ---------- */
  function resumePending() {
    var p = null; try { p = JSON.parse(localStorage.getItem('agora-pending')); } catch (e) {}
    if (!p || !S.user) return;
    var tries = 0;
    (function wait() {
      supa.from('agora_cities').select('credits').eq('owner', S.user.id).maybeSingle().then(function (r) {
        S.credits = r.data ? r.data.credits : 0;
        if (canBuild()) { localStorage.removeItem('agora-pending'); if (!parcelAt(key(p.i, p.j))) place(p.i, p.j, p.name, p.brief, p.link); }
        else if (++tries < 10) setTimeout(wait, 2000);
      });
    })();
  }
  function fitZoom() { if (S.city.parcels.length > 8) { S.zoom = 0.6; } }
  function boot() {
    if (!supa) return;
    if (placeMode) return loadPlaza();
    if (viewerId) {
      supa.from('agora_cities').select('data,title,visibility').eq('owner', viewerId).maybeSingle().then(function (r) {
        if (!r.data) { $('viewerNote').hidden = false; $('viewerNote').textContent = 'Cette ville est privée ou n’existe pas.'; return; }
        S.city = migrate(r.data.data); $('viewerNote').hidden = false; $('viewerNote').textContent = 'Visite de « ' + (S.city.name || '') + ' »';
        document.querySelector('.dock').hidden = true; fitZoom(); render(); spawnPeople();
      });
      return;
    }
    supa.auth.getUser().then(async function (r) {
      var identity = r.data && r.data.user;
      if (!identity) { renderPanel(); return; }
      var queryCity = function () { return supa.from('agora_cities').select('data,credits,public,visibility').eq('owner', identity.id).maybeSingle(); };
      var res = await Promise.all([supa.rpc('agora_is_admin'), queryCity()]);
      if (res[0].error || res[1].error) throw Error('Impossible de charger la ville');
      var admin = res[0].data === true;
      var row = res[1].data, initial = null;
      if (!row && !admin) {
        initial = starter();
        initial.parcels[0].brief = 'Décrivez votre premier projet pour commencer.';
        initial.visibility = 'private';
        var created = await supa.from('agora_cities').upsert({
          owner: identity.id, data: initial, title: initial.name, public: false, visibility: 'private'
        }, { onConflict: 'owner', ignoreDuplicates: true });
        if (created.error) throw Error('Impossible de créer la ville');
        var current = await queryCity();
        if (current.error || !current.data) throw Error('Impossible de retrouver la ville');
        row = current.data;
      }
      if (row && !(row.data && Array.isArray(row.data.parcels) && row.data.parcels.length)) throw Error('Ville indisponible');
      S.user = identity; S.admin = admin; S.credits = row ? row.credits : 0;
      if (row) {
        S.city = migrate(row.data); S.city.public = !!row.public;
        S.city.visibility = row.visibility || (row.public ? 'public' : 'private');
        if (initial && !S.city.tutoDone) openPanel(true);
        fitZoom(); render(); spawnPeople();
      } else if (admin) { await importAgora(); }
      loadProviders(); loadSocial();
      if (location.hash === '#nouveau') $('dockNew').click();
      if (/[?&]paid=/.test(location.search)) { history.replaceState(null, '', location.pathname); resumePending(); }
    }).catch(function () {
      $('viewerNote').hidden = false;
      $('viewerNote').textContent = 'La ville n’a pas pu être chargée. Rechargez la page pour réessayer.';
    });
  }
  function loadPlaza() {
    supa.auth.getUser().then(function (u) {
      S.user = u.data && u.data.user || null;
      return Promise.all([supa.from('agora_plaza').select('slot,i,j,project,owner').order('slot'), S.user ? supa.rpc('agora_is_admin') : Promise.resolve({ data: false })]);
    }).then(function (res) {
      var rows = res[0].data || []; S.admin = !!res[1].data; S.plazaSold = rows.length;
      var island = new Set();
      for (var a = -3; a <= 3; a++) for (var b = -3; b <= 3; b++) island.add(key(a, b));
      var parcels = rows.map(function (r, n) {
        var pr = r.project || {}; grow(island, r.i, r.j);
        return { id: n + 1, i: r.i, j: r.j, name: String(pr.name || 'Projet').slice(0, 60), brief: String(pr.brief || '').slice(0, 400), url: /^https:\/\//.test(pr.url || '') ? pr.url : '', kind: KINDS[n % KINDS.length], status: 'ouvert', links: [], color: pr.color || null, revenue: 0, owner: r.owner };
      });
      S.city = { v: 2, name: 'La Grande Place', description: 'La carte publique commune : chacun peut y exposer un projet.', favs: [], nextId: parcels.length + 1, island: Array.from(island), roads: [], parcels: parcels, residents: [] };
      $('viewerNote').hidden = false; $('viewerNote').textContent = 'La Grande Place · ' + rows.length + (rows.length > 1 ? ' projets exposés' : ' projet exposé');
      document.querySelector('.dock').hidden = true; render(); renderPanel();
      if (/[?&]paid=/.test(location.search)) say('Paiement reçu : votre projet apparaît sur la place dans quelques secondes.');
    });
  }
  function buyPlaza() {
    if (!S.user) { openAuth('signup', 'Créez votre compte pour exposer un projet sur la Grande Place.'); return; }
    var a = S.selected.split(',').map(Number), url = ($('fUrl').value || '').trim();
    var proj = { name: ($('fName').value || '').trim() || 'Mon projet', brief: ($('fBrief').value || '').trim(), url: /^https:\/\//.test(url) ? url : '' };
    if (S.admin) return supa.rpc('agora_plaza_admin_place', { p_i: a[0], p_j: a[1], p_project: proj }).then(function (r) { if (r.error) say('Placement impossible : ' + r.error.message); else loadPlaza(); });
    supa.rpc('agora_plaza_hold', { p_i: a[0], p_j: a[1], p_project: proj }).then(function (r) {
      if (r.error) { say(r.error.message === 'taken' ? 'Cette case vient d’être prise.' : 'Réservation impossible : ' + r.error.message); return; }
      var link = PLAZA_LINKS[r.data];
      if (!link) { say('Cette parcelle sera bientôt en vente.'); return; }
      location.href = link + '?client_reference_id=' + encodeURIComponent(S.user.id) + '&prefilled_email=' + encodeURIComponent(S.user.email || '');
    });
  }
  function resumeCopy() {
    var c; try { c = JSON.parse(localStorage.getItem('agora-copy')); localStorage.removeItem('agora-copy'); } catch (e) {}
    if (!c || S.readOnly) return;
    var g = sets(), best = null;
    S.city.island.forEach(function (k) { if (!best && !parcelAt(k) && !g.roads.has(k)) best = k; });
    if (!best) return;
    S.selected = best; openPanel(true); render();
    setTimeout(function () { if ($('fName')) { $('fName').value = c.name; $('fBrief').value = c.brief; } }, 50);
    say('Projet recopié : choisissez sa case puis construisez.');
  }
  S.city = viewerId || placeMode ? starter() : (loadLocal() || starter());
  if (viewerId || placeMode) { S.readOnly = true; S.city.residents = []; }
  fitZoom(); render(); spawnPeople(); requestAnimationFrame(tick);
  if (window.matchMedia('(max-width: 820px)').matches) openPanel(false);
  boot();
  if (!viewerId && !placeMode) setTimeout(resumeCopy, 900);
})();
