/* AGORA — vitrines du modèle sur le serveur de RECETTE local (server/recette).
   Actif seulement en mode recette (?recette=http://127.0.0.1:PORT, voir env.js) : la vitrine est envoyée avec le jeton
   de la session réellement ouverte par code. Sans mode recette, rien ne change : la vitrine reste dans le navigateur.
   L'ancien raccourci « adresse seule » (/sessions) n'existe plus. Le serveur décide seul qui lit quoi. */
(function (root) {
  'use strict';
  function env() { return root.AgoraEnv || {}; }
  function configured() { var e = env(); return e.test && e.recette && e.backend && e.backend.recette ? e.recette : null; }
  function call(method, path, body) {
    var base = configured(), t = base && env().backend._token();
    if (!base) return Promise.reject(new Error('Mode recette non configuré'));
    if (!t) { var e0 = new Error('Session requise'); e0.status = 401; return Promise.reject(e0); }
    return fetch(base + path, { method: method, headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Erreur ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }
  root.AgoraVitrineStore = {
    configured: configured,
    put: function (parcelKey, site) { return call('PUT', '/vitrines/by-parcel/' + encodeURIComponent(parcelKey), { title: site.title, html: site.html, htmlHash: site.htmlHash }); },
    get: function (id) { return call('GET', '/vitrines/' + encodeURIComponent(id)); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
