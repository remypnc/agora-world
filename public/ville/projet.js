/* AGORA — brief structuré d'une parcelle, contrôles et Banque (lecture seule).
   Aucune donnée n'est inventée : ce qui n'est pas relié à une vraie source est marqué « Non connecté »
   ou « Non relevé ». Utilisé par app.js, vitrine.js et les tests (tests/ville). */
(function (root) {
  'use strict';
  var CATALOGS = {
    'studio-roblox': { label: 'Studio Roblox · catalogue Notion', file: 'data/studio-roblox.json' }
  };
  // Modèle proposé quand une parcelle s'appelle « Studio Roblox » : les champs restent modifiables.
  var TEMPLATES = {
    'studio-roblox': {
      goal: 'Faire découvrir nos jeux Roblox et y faire jouer en un clic.',
      audience: 'Joueurs Roblox de 9 à 16 ans et parents qui cherchent un jeu sûr.',
      cta: 'Jouer sur Roblox',
      catalog: 'studio-roblox'
    }
  };
  var SOURCES = [
    // id, libellé, ce qui est mesuré
    ['roblox', 'Roblox · Robux (DevEx)', 'Robux gagnés par jeu'],
    ['stripe', 'Stripe · parcelles AGORA', 'Ventes de parcelles'],
    ['gumroad', 'Gumroad', 'Ventes de produits numériques'],
    ['appstore', 'App Store', 'Ventes et abonnements iOS'],
    ['googleplay', 'Google Play', 'Ventes et abonnements Android']
  ];

  function blankSpec() { return { v: 1, goal: '', audience: '', cta: '', catalog: '', updatedAt: null }; }
  function templateFor(parcel) {
    if (parcel && /roblox/i.test(parcel.name || '')) return Object.assign(blankSpec(), TEMPLATES['studio-roblox']);
    return null;
  }
  function specComplete(spec) {
    return !!(spec && String(spec.goal || '').trim() && String(spec.audience || '').trim() && String(spec.cta || '').trim());
  }
  function robloxLinkOk(url) { return /^https:\/\/www\.roblox\.com\/games\/\d{6,}(\/[\w-]+)?\/?$/.test(String(url || '')); }

  /* Contrôle d'une vitrine : chaque ligne a un état vérifié / à faire / non connecté, jamais une estimation. */
  function controls(parcel, catalog) {
    var spec = parcel && parcel.spec, out = [];
    out.push({ id: 'brief', label: 'Brief structuré (objectif, public, action)', state: specComplete(spec) ? 'ok' : 'todo' });
    if (!spec || !spec.catalog) { out.push({ id: 'catalog', label: 'Catalogue relié', state: 'todo' }); return out; }
    if (!catalog) { out.push({ id: 'catalog', label: 'Catalogue relié', state: 'off' }); return out; }
    var live = catalog.games.filter(function (g) { return g.status === 'publie'; });
    var good = live.filter(function (g) { return robloxLinkOk(g.url); });
    out.push({ id: 'catalog', label: 'Catalogue relié · relevé du ' + frDate(catalog.source.lastReading), state: 'ok' });
    out.push({ id: 'links', label: 'Liens Roblox au bon format : ' + good.length + ' sur ' + live.length, state: good.length === live.length ? 'ok' : 'todo', note: 'Format vérifié ici ; ouverture réelle des pages non vérifiée.' });
    var thumbs = live.filter(function (g) { return g.thumb; }).length;
    out.push({ id: 'thumbs', label: 'Miniatures fournies : ' + thumbs + ' sur ' + live.length, state: thumbs === live.length ? 'ok' : 'todo' });
    return out;
  }

  /* Banque : recettes par source, en lecture seule. Montant null = rien de relevé. */
  function bank(catalogs) {
    return SOURCES.map(function (s) {
      var row = { id: s[0], label: s[1], what: s[2], amount: null, state: 'off', at: null };
      if (s[0] === 'roblox') {
        var cat = catalogs && catalogs['studio-roblox'];
        if (cat) {
          var vals = cat.games.map(function (g) { return g.robux; }).filter(function (v) { return typeof v === 'number'; });
          row.state = vals.length ? 'ok' : 'empty';
          row.amount = vals.length ? { value: vals.reduce(function (a, b) { return a + b; }, 0), unit: 'R$' } : null;
          row.at = cat.source.lastReading;
        }
      }
      return row;
    });
  }
  var STATE = { ok: 'Relevé', empty: 'Non relevé', off: 'Non connecté', todo: 'À faire' };
  function frDate(iso) {
    if (!iso) return '';
    var m = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], a = String(iso).split('-');
    return Number(a[2]) + ' ' + m[Number(a[1]) - 1] + ' ' + a[0];
  }
  var api = { CATALOGS: CATALOGS, SOURCES: SOURCES, STATE: STATE, blankSpec: blankSpec, templateFor: templateFor, specComplete: specComplete, robloxLinkOk: robloxLinkOk, controls: controls, bank: bank, frDate: frDate };
  root.AgoraProjet = api;
})(typeof window !== 'undefined' ? window : globalThis);
