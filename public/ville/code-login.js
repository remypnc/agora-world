(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const request = el('request'), verify = el('verify'), email = el('email'), token = el('token');
  const send = el('send'), check = el('check'), resend = el('resend'), change = el('changeEmail');
  const put = msg => { el('status').textContent = msg; };
  const generic = 'Si un compte correspond à cette adresse, un code lui sera envoyé. Vérifiez aussi vos courriers indésirables.';
  const cfg = window.AGORA_RECOVERY_CONFIG;
  let expected, client;
  try {
    expected = new URL('connexion-code.html', cfg.callbackUrl);
    if (location.href !== expected.href || typeof window.supabase?.createClient !== 'function') throw Error();
    client = window.supabase.createClient(cfg.supabaseUrl, cfg.publishableKey, { auth: { detectSessionInUrl: false } });
  } catch { history.replaceState(null, '', location.pathname); put('La connexion par code est indisponible sur cette adresse.'); return; }
  const key = 'agora-code-requested-at';
  let stage = 'address', address = '', busy = false, last = 0, attempts = 0, tick;
  function waitMore() {
    let ts = last;
    try { ts = Math.max(ts, Number(sessionStorage.getItem(key)) || 0); } catch {}
    const elapsed = Date.now() - ts;
    return elapsed >= 0 && elapsed < 60000 ? 60000 - elapsed : 0;
  }
  function render() {
    const wait = waitMore();
    request.hidden = stage !== 'address'; verify.hidden = stage !== 'token';
    send.disabled = busy; check.disabled = busy || attempts >= 5; change.disabled = busy; resend.disabled = busy || !!wait;
    clearTimeout(tick);
    if (!busy && wait) tick = setTimeout(render, wait + 20);
  }
  async function issue(target) {
    if (busy) return;
    if (waitMore()) { put('Patientez une minute entre deux demandes de code.'); return; }
    busy = true; render(); put('Demande en cours…');
    last = Date.now(); try { sessionStorage.setItem(key, String(last)); } catch {}
    let unavailable = false;
    try {
      const { error } = await client.auth.signInWithOtp({ email: target, options: { shouldCreateUser: false, emailRedirectTo: expected.href } });
      unavailable = error?.name === 'AuthRetryableFetchError';
    } catch { unavailable = true; }
    busy = false;
    if (unavailable) { put('Connexion indisponible. Réessayez dans un instant.'); render(); return; }
    address = target; stage = 'token'; attempts = 0; token.value = '';
    put(generic.replace('un code', 'un code à huit chiffres')); render(); token.focus();
  }
  request.addEventListener('submit', e => { e.preventDefault(); if (stage === 'address' && request.reportValidity()) void issue(email.value.trim()); });
  resend.addEventListener('click', () => { if (stage === 'token' && address) void issue(address); });
  change.addEventListener('click', () => {
    if (busy) return;
    address = ''; token.value = ''; stage = 'address'; attempts = 0;
    put('Saisissez l’adresse liée à votre compte.'); render(); email.focus();
  });
  verify.addEventListener('submit', async e => {
    e.preventDefault();
    if (stage !== 'token' || !address || busy || attempts >= 5 || !/^[0-9]{8}$/.test(token.value) || !verify.reportValidity()) return;
    busy = true; attempts++; render(); put('Vérification du code…');
    try {
      const { data, error } = await client.auth.verifyOtp({ email: address, token: token.value, type: 'email' });
      if (!error && data?.session?.user?.id) { token.value = ''; location.replace(new URL('app.html', expected).href); return; }
    } catch {}
    busy = false; token.value = '';
    put(attempts >= 5 ? 'Trop de tentatives sur cette page. Demandez un nouveau code.' : 'Code invalide ou expiré. Réessayez ou demandez un nouveau code.');
    render(); if (attempts < 5) token.focus();
  });
  put('Saisissez l’adresse liée à votre compte.'); render();
})();
