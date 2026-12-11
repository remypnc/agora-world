/* AGORA — client du serveur ÉPHÉMÈRE LOCAL de vitrines (recette seulement).
   Actif uniquement en environnement de test et si la page a été ouverte avec ?vitrineStore=http://127.0.0.1:PORT.
   Sans ce paramètre, rien ne change : la vitrine reste dans le navigateur (mode local).
   Le contrôle propriétaire est fait par le serveur ; ce fichier ne protège rien à lui seul. */
(function (root) {
  'use strict';
  var KEY = 'agora-vitrine-store';
  function valid(u) { return /^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}$/.test(String(u || '')); }
  function configured() {
    var env = root.AgoraEnv; if (!env || !env.test) return null;
    var q = new URLSearchParams(location.search).get('vitrineStore');
    try { if (valid(q)) sessionStorage.setItem(KEY, q); return valid(sessionStorage.getItem(KEY)) ? sessionStorage.getItem(KEY) : (valid(q) ? q : null); }
    catch (e) { return valid(q) ? q : null; }
  }
  function token(base, email) {
    var k = KEY + ':jeton:' + email;
    try { var t = sessionStorage.getItem(k); if (t) return Promise.resolve(t); } catch (e) {}
    return fetch(base + '/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: email }) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Session refusée'); try { sessionStorage.setItem(k, j.token); } catch (e) {} return j.token; }); });
  }
  function call(base, email, method, path, body, retried) {
    return token(base, email).then(function (t) {
      return fetch(base + path, { method: method, headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    }).then(function (r) {
      // serveur redémarré : les sessions sont perdues (pas les vitrines) ; une seule nouvelle session, puis on réessaie
      if (r.status === 401 && !retried) { try { sessionStorage.removeItem(KEY + ':jeton:' + email); } catch (e) {} return call(base, email, method, path, body, true); }
      return r.json().then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Erreur ' + r.status)); e.status = r.status; throw e; } return j; });
    });
  }
  root.AgoraVitrineStore = {
    configured: configured,
    put: function (base, email, parcelKey, site) { return call(base, email, 'PUT', '/vitrines/by-parcel/' + encodeURIComponent(parcelKey), { title: site.title, html: site.html, htmlHash: site.htmlHash }); },
    get: function (base, email, id) { return call(base, email, 'GET', '/vitrines/' + encodeURIComponent(id)); },
    list: function (base, email) { return call(base, email, 'GET', '/vitrines'); },
    valid: valid
  };
})(typeof window !== 'undefined' ? window : globalThis);
