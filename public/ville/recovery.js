(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const req = get('request'), change = get('change'), send = get('send'), save = get('save');
  const status = get('status'), restart = get('restart'), pw = get('newPassword'), confirm = get('confirmation');
  const generic = 'Si un compte correspond à cette adresse, un lien de réinitialisation vous sera envoyé.';
  const invalid = 'Ce lien n’est plus valable. Demandez un nouveau lien.';
  const state = (message, retry = false) => { status.textContent = message; restart.hidden = !retry; };
  const clearAddress = () => { history.replaceState(null, '', location.pathname); };
  const clear = () => { pw.value = ''; confirm.value = ''; };
  const config = window.AGORA_RECOVERY_CONFIG;
  let here, expected;
  try {
    here = new URL(location.href); expected = new URL(config.callbackUrl);
    if (here.origin !== expected.origin || here.pathname !== expected.pathname || expected.search || expected.hash || typeof window.supabase?.createClient !== 'function') throw Error();
  } catch { clearAddress(); state('La réinitialisation est indisponible sur cette adresse.'); return; }
  const hash = new URLSearchParams(here.hash.slice(1));
  const failed = [here.searchParams, hash].some(p => p.has('error') || p.has('error_code'));
  const isReturn = !here.search && hash.get('type') === 'recovery' && !!hash.get('access_token') && !!hash.get('refresh_token');
  if (failed || (!isReturn && (here.search || here.hash))) { clearAddress(); state(invalid, true); return; }
  const client = window.supabase.createClient(config.supabaseUrl, config.publishableKey, {
    auth: { detectSessionInUrl: isReturn, flowType: 'implicit', persistSession: false, autoRefreshToken: false, storageKey: 'agora-recovery-ephemeral' }
  });
  if (!isReturn) {
    const key = 'agora-recovery-requested-at'; let inProgress = false, last = 0;
    req.hidden = false; send.disabled = false; state('Saisissez l’adresse liée à votre compte.');
    req.addEventListener('submit', async e => {
      e.preventDefault(); if (inProgress || !req.reportValidity()) return;
      const now = Date.now(); let stored = 0;
      try { stored = Number(sessionStorage.getItem(key)) || 0; } catch {}
      const recently = now - Math.max(last, stored);
      if (recently >= 0 && recently < 60000) { state(generic); return; }
      inProgress = true; send.disabled = true; last = now;
      try { sessionStorage.setItem(key, String(now)); } catch {}
      try { await client.auth.resetPasswordForEmail(get('email').value.trim(), { redirectTo: expected.href }); }
      catch {} finally { state(generic); inProgress = false; send.disabled = false; }
    });
    return;
  }
  let unlocked = false, busy = false, stopped = false, authSub;
  const timer = setTimeout(() => {
    if (unlocked || stopped) return;
    stopped = true; authSub?.unsubscribe(); clearAddress(); state(invalid, true);
  }, 10000);
  authSub = client.auth.onAuthStateChange((event, session) => {
    if (stopped || unlocked || event !== 'PASSWORD_RECOVERY' || !session?.user?.id) return;
    unlocked = true; clearTimeout(timer); clearAddress();
    change.hidden = false; save.disabled = false; state('Choisissez un nouveau mot de passe.'); pw.focus();
  }).data.subscription;
  change.addEventListener('submit', async e => {
    e.preventDefault(); if (!unlocked || stopped || busy || !change.reportValidity()) return;
    if (pw.value !== confirm.value) { state('Les deux mots de passe ne correspondent pas.'); confirm.focus(); return; }
    busy = true; save.disabled = true;
    try {
      const { error } = await client.auth.updateUser({ password: pw.value });
      if (error) { clear(); state('Le mot de passe n’a pas été modifié. Réessayez ou demandez un nouveau lien.', true); return; }
      stopped = true; unlocked = false; clear(); change.hidden = true; authSub?.unsubscribe();
      try { await client.auth.signOut({ scope: 'local' }); } catch {}
      state('Mot de passe mis à jour. Vous pouvez revenir à la connexion.');
    } catch { clear(); state('Impossible de confirmer la modification. Réessayez ou demandez un nouveau lien.', true); }
    finally { save.disabled = stopped || !unlocked; busy = false; }
  });
})();
