/* AGORA — environnement d'exécution.
   Par défaut : production (Supabase + Stripe, comportement inchangé).
   Environnement de test : ouvrir n'importe quelle page avec ?env=test. Le choix reste actif dans l'onglet
   (sessionStorage) ; ?env=prod le retire. En test, aucune requête n'est envoyée à Supabase ni à Stripe :
   comptes, villes et codes e-mail sont simulés dans le navigateur, sous des clés « agora-test: ». */
(function () {
  'use strict';
  /* Hôtes de production : seuls endroits où la ville parle à Supabase et Stripe.
     Tout autre hôte *.vercel.app est un aperçu : l'environnement de test y est imposé (aucune donnée réelle,
     aucun paiement), et ?env=prod n'y peut rien. En local, ?env=test reste un choix. */
  var PROD_HOSTS = ['agora-world-live.vercel.app', 'agora-world-live-remypncs-projects.vercel.app'];
  function decide(host, search, stored) {
    var flag = new URLSearchParams(search || '').get('env');
    var preview = /\.vercel\.app$/.test(host) && PROD_HOSTS.indexOf(host) < 0;
    if (preview) return { test: true, preview: true, store: 'test' };
    var test = flag === 'test' || (flag !== 'prod' && stored === 'test');
    return { test: test, preview: false, store: flag === 'test' ? 'test' : flag === 'prod' ? null : stored };
  }
  var stored = null; try { stored = sessionStorage.getItem('agora-env'); } catch (e) {}
  var d = decide(location.hostname, location.search, stored);
  try { if (d.store === 'test') sessionStorage.setItem('agora-env', 'test'); else sessionStorage.removeItem('agora-env'); } catch (e) {}
  var test = d.test;
  var Env = { test: test, preview: d.preview, name: test ? 'test' : 'prod', backend: null, storePrefix: test ? 'agora-test:' : '', decide: decide };
  window.AgoraEnv = Env;
  if (!test) return;

  /* ---------- backend de test, compatible avec le sous-ensemble du client Supabase utilisé par la ville ---------- */
  var DBK = 'agora-test:db';
  var OWNERS = ['proprietaire@agora.test']; // propriétaire fictif : sa ville ne déclenche aucun achat
  function load() { try { return JSON.parse(localStorage.getItem(DBK)) || null; } catch (e) { return null; } }
  function db() { var d = load() || {}; d.users = d.users || {}; d.cities = d.cities || {}; d.otp = d.otp || {}; d.session = d.session || null; return d; }
  function put(d) { localStorage.setItem(DBK, JSON.stringify(d)); }
  function uid(email) { var h = 0; for (var i = 0; i < email.length; i++) h = (h * 31 + email.charCodeAt(i)) >>> 0; return 'test-' + h.toString(16); }
  function ok(data) { return Promise.resolve({ data: data, error: null }); }
  function ko(msg) { return Promise.resolve({ data: null, error: { message: msg } }); }
  function me() { var d = db(); var e = d.session && d.users[d.session]; return e ? { id: d.session, email: e.email } : null; }
  var listeners = [];
  function emit() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }

  function Query(table) { this.t = table; this.f = []; this.single = false; this.lim = null; }
  Query.prototype.select = function () { return this; };
  Query.prototype.eq = function (c, v) { this.f.push([c, v]); return this; };
  Query.prototype.order = function () { return this; };
  Query.prototype.limit = function (n) { this.lim = n; return this; };
  Query.prototype.maybeSingle = function () { this.single = true; return this; };
  Query.prototype.then = function (res, rej) { return this.run().then(res, rej); };
  Query.prototype.run = function () {
    var u = me(), d = db();
    if (this.t === 'agora_cities') {
      var owner = (this.f.find(function (x) { return x[0] === 'owner'; }) || [])[1];
      var row = owner ? d.cities[owner] : null;
      // même règle que la RLS : on ne lit que sa propre ville, ou une ville publique/amis
      if (row && (!u || u.id !== owner) && row.visibility === 'private') row = null;
      return ok(this.single ? (row || null) : (row ? [row] : []));
    }
    return ok(this.single ? null : []);
  };
  Query.prototype.upsert = function (row) {
    var u = me();
    if (this.t !== 'agora_cities') return ko('test: table non simulée');
    if (!u || row.owner !== u.id) return ko('test: écriture refusée (pas votre ville)');
    var d = db(), prev = d.cities[u.id] || { credits: 0 };
    d.cities[u.id] = Object.assign({}, prev, row, { credits: prev.credits || 0, updated_at: new Date().toISOString() });
    put(d); return ok(null);
  };

  Env.backend = {
    test: true,
    auth: {
      getUser: function () { return ok({ user: me() }); },
      onAuthStateChange: function (f) { listeners.push(f); return { data: { subscription: { unsubscribe: function () {} } } }; },
      signInWithOtp: function (o) {
        var email = String(o && o.email || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return ko('E-mail invalide.');
        var d = db(), code = String(Math.floor(100000 + Math.random() * 900000));
        d.otp[email] = { code: code, at: Date.now() }; put(d);
        window.dispatchEvent(new CustomEvent('agora-test-mail', { detail: { email: email, code: code } }));
        return ok({});
      },
      verifyOtp: function (o) {
        var email = String(o && o.email || '').trim().toLowerCase(), d = db(), rec = d.otp[email];
        if (!rec || rec.code !== String(o.token || '').trim()) return ko('Code incorrect.');
        if (Date.now() - rec.at > 10 * 60 * 1000) return ko('Code expiré.');
        delete d.otp[email];
        var id = uid(email); d.users[id] = { email: email }; d.session = id; put(d); emit();
        return ok({ user: { id: id, email: email }, session: { user: { id: id } } });
      },
      signInWithOAuth: function () { return ko('google_not_connected'); },
      signInWithPassword: function () { return ko('En test, utilisez le code e-mail.'); },
      signUp: function () { return ko('En test, utilisez le code e-mail.'); },
      signOut: function () { var d = db(); d.session = null; put(d); emit(); return ok(null); }
    },
    from: function (t) { return new Query(t); },
    rpc: function (name) {
      var u = me();
      if (name === 'agora_is_admin') return ok(!!u && OWNERS.indexOf(u.email) >= 0);
      if (name === 'agora_my_profile') return ok(u ? [{ code: 'TEST-' + u.id.slice(-4).toUpperCase() }] : []);
      // fournisseurs fictifs : uniquement si une recette les déclare ; aucune clé n'existe en test
      if (name === 'agora_ai_providers') return ok(Array.isArray(window.AgoraTestProviders) ? window.AgoraTestProviders : []);
      if (name === 'agora_friends_list' || name === 'agora_loans_list') return ok([]);
      return ko('Non disponible dans l’environnement de test.');
    },
    // aucun appel réseau : chaque tentative est notée (recettes) puis refusée
    functions: { invoke: function (name, o) { (window.AgoraTestInvokes = window.AgoraTestInvokes || []).push({ name: name, body: o && o.body }); return ko('Les IA ne sont pas appelées dans l’environnement de test.'); } },
    _reset: function () { localStorage.removeItem(DBK); }
  };
})();
