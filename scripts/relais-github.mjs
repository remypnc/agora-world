// AGORA · relais — adaptateur GitHub (REST). Le jeton vient du propriétaire ou de l'ami, obtenu sur l'écran
// officiel de GitHub (`gh auth login --web`, puis `gh auth token`) ; il n'est jamais écrit sur disque ici.
// Toute écriture exige { confirm: true } et vérifie d'abord le droit nécessaire.

export function github({ token, fetchImpl = globalThis.fetch, api = 'https://api.github.com' }) {
  if (!token) throw Object.assign(new Error('Jeton GitHub requis (gh auth token).'), { code: 'no_token' });
  const call = async (method, path, body) => {
    const r = await fetchImpl(api + path, { method, headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await r.text(); const j = text ? JSON.parse(text) : null;
    if (!r.ok) throw Object.assign(new Error('GitHub ' + r.status + ' ' + method + ' ' + path + (j && j.message ? ' : ' + j.message : '')), { code: 'github_' + r.status, status: r.status });
    return j;
  };
  const need = (confirm, what) => { if (confirm !== true) throw Object.assign(new Error('Confirmation explicite requise : ' + what), { code: 'confirm' }); };
  const gh = {
    whoami: () => call('GET', '/user').then((u) => ({ login: u.login, id: u.id })),
    repo: (full) => call('GET', '/repos/' + full).then((r) => ({ fullName: r.full_name, private: r.private, defaultBranch: r.default_branch, admin: !!(r.permissions && r.permissions.admin), push: !!(r.permissions && r.permissions.push) })),
    permission: (full, login) => call('GET', '/repos/' + full + '/collaborators/' + encodeURIComponent(login) + '/permission').then((p) => p.permission).catch((e) => (e.status === 404 ? 'none' : Promise.reject(e))),
    // Invitation nominative, seulement sur un dépôt privé dont l'appelant est administrateur.
    async invite(full, login, { confirm } = {}) {
      need(confirm, 'inviter ' + login + ' sur ' + full);
      const r = await gh.repo(full);
      if (!r.private) throw Object.assign(new Error('Refus : le dépôt n’est pas privé.'), { code: 'not_private' });
      if (!r.admin) throw Object.assign(new Error('Refus : droit administrateur requis.'), { code: 'not_admin' });
      return call('PUT', '/repos/' + full + '/collaborators/' + encodeURIComponent(login), { permission: 'push' }).then((x) => ({ invited: !!x, login }));
    },
    pull: (full, n) => call('GET', '/repos/' + full + '/pulls/' + n).then((p) => ({ number: p.number, url: p.html_url, state: p.state, merged: p.merged, author: p.user && p.user.login, baseRef: p.base.ref, baseRepo: p.base.repo.full_name, headSha: p.head.sha, headRepo: p.head.repo && p.head.repo.full_name })),
    // La PR part-elle du SHA exact ? La tête descend du checkpoint ET son point de départ par rapport à la
    // branche cible est le checkpoint lui-même (pas un commit de la branche arrivé plus tard).
    async startsFrom(full, sha, headSha, baseBranch) {
      const a = await call('GET', '/repos/' + full + '/compare/' + sha + '...' + headSha);
      if (!(a.status === 'ahead' || a.status === 'identical') || !a.merge_base_commit || a.merge_base_commit.sha !== sha) return false;
      if (!baseBranch) return true;
      const b = await call('GET', '/repos/' + full + '/compare/' + encodeURIComponent(baseBranch) + '...' + headSha);
      return !!b.merge_base_commit && b.merge_base_commit.sha === sha;
    },
    comments: (full, n) => call('GET', '/repos/' + full + '/issues/' + n + '/comments?per_page=100').then((l) => l.map((c) => ({ author: c.user && c.user.login, body: c.body || '', at: c.created_at }))),
    // Merge explicite, verrouillé sur la tête remise : échoue si la branche a bougé depuis.
    async merge(full, n, headSha, { confirm } = {}) {
      need(confirm, 'fusionner la PR #' + n);
      return call('PUT', '/repos/' + full + '/pulls/' + n + '/merge', { sha: headSha, merge_method: 'merge', commit_title: 'AGORA relais : PR #' + n + ' acceptée' }).then((m) => ({ merged: m.merged, sha: m.sha }));
    },
    async close(full, n, { confirm } = {}) { need(confirm, 'fermer la PR #' + n); return call('PATCH', '/repos/' + full + '/pulls/' + n, { state: 'closed' }).then((p) => ({ state: p.state })); },
    async comment(full, n, body, { confirm } = {}) { need(confirm, 'commenter la PR #' + n); return call('POST', '/repos/' + full + '/issues/' + n + '/comments', { body }).then((c) => ({ id: c.id })); },
    branchSha: (full, branch) => call('GET', '/repos/' + full + '/branches/' + encodeURIComponent(branch)).then((b) => b.commit.sha),
  };
  return gh;
}

// Autorisation nominative de l'ami pour la tentative n : un commentaire de SON compte sur la PR.
export const AUTH_RE = (n) => new RegExp('^\\s*/agora\\s+autorise\\s+tentative\\s+' + n + '\\s*$', 'mi');
export function friendAuthorized(comments, friendLogin, n) {
  return comments.some((c) => String(c.author).toLowerCase() === String(friendLogin).toLowerCase() && AUTH_RE(n).test(c.body));
}
