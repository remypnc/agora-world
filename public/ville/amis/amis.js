// Démo du lot Amis : tout est fictif et reste dans la page (pas de Supabase, pas de GitHub réel).
import * as A from './amis-core.js';

const REPO = 'agora-demo/sandbox';
const CODE = 'demo-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
const PROJECT = {
  name: 'Shop démo', stack: 'HTML statique, sans build', paths: ['public/shop/index.html'],
  summary: 'Boutique fictive de céramiques. Contact : proprio@example.com. Ancienne clé collée par erreur : sk-ant-api03-EXEMPLEFICTIF0000',
  notes: 'Notes privées du propriétaire', serverPrompt: 'Consigne serveur du Wonq vendeur', env: { STRIPE_SECRET_KEY: 'sk_live_EXEMPLEFICTIF' }, ownerEmail: 'proprio@example.com',
};
const github = { [REPO]: { 'lina-test': 'none' } };
const adapter = A.fakeGithub(github);
let s = A.emptyState();
let t = Date.now();
const now = () => (t += 1000);

const STEPS = [
  { h: 'Invitation nominative', p: 'Le propriétaire invite Lina (compte Agora + login GitHub attendu). Le code est remis hors Agora ; seule son empreinte est gardée.',
    acts: [['Inviter Lina', async () => { const inv = await A.createInvitation(s, { now: now(), id: 'inv1', code: CODE, ownerId: 'u-proprio', toAgoraId: 'u-lina', toGithubLogin: 'lina-test', projectId: 'p-shop', repo: REPO }); return 'Invitation créée, expire le ' + new Date(inv.expiresAt).toLocaleDateString('fr-FR') + '.\nCode remis à Lina : ' + CODE; }]] },
  { h: 'Acceptation', p: 'Seul le compte invité peut accepter, avec le bon code, une seule fois.',
    acts: [['Sam essaie', async () => { await A.acceptInvitation(s, { now: now(), invId: 'inv1', agoraId: 'u-sam', code: CODE }); }, true],
      ['Lina accepte', async () => { await A.acceptInvitation(s, { now: now(), invId: 'inv1', agoraId: 'u-lina', code: CODE }); return 'Acceptée par u-lina. Aucun accès GitHub n’a été donné.'; }]] },
  { h: 'Statut GitHub, vérifié à part', p: 'Lecture seule de la permission de lina-test sur le dépôt de test. Agora ne modifie aucun droit : c’est le propriétaire du dépôt qui ajoute Lina, en dehors d’Agora.',
    acts: [['Vérifier', async () => (await A.checkGithub(s, { now: now(), invId: 'inv1', adapter })).status],
      ['Simuler : le propriétaire l’ajoute (write)', async () => { github[REPO]['lina-test'] = 'write'; return 'Simulation locale : permission write sur ' + REPO + '. Revérifie.'; }, false, 'ghost']] },
  { h: 'Tâche assignée', p: 'Refusée tant que le statut GitHub n’est pas « verified ».',
    acts: [['Assigner la FAQ', async () => { const k = A.assignTask(s, { now: now(), id: 't1', invId: 'inv1', ownerId: 'u-proprio', title: 'Page FAQ du shop', goal: 'Ajouter une FAQ de 6 questions, lisible sur mobile.', criteria: ['Lisible à 360 px', 'Aucun nouveau script tiers'] }); return 'Branche attendue : ' + k.branch; }]] },
  { h: 'Brief filtré', p: 'Liste blanche de champs, secrets et e-mails retirés, consignes serveur des Wonqs exclues.',
    acts: [['Générer le brief', async () => { const b = A.buildBrief(s, { taskId: 't1', project: PROJECT }); return b.markdown + '\n\n— retirés : ' + (b.redactions.join(', ') || 'rien') + '\n— champs exclus : ' + b.excluded.join(', '); }]] },
  { h: 'Où tourne l’IA', p: 'Lina utilise son Claude Code natif : Agora ne consomme rien. Un agent lancé dans Agora exigerait une API autorisée, facturée à celui qui le lance.',
    acts: [['Claude Code de Lina', async () => A.checkInference({ where: 'friend-claude-code', launchedBy: 'u-lina' }).reason],
      ['Agora + jeton Pro/Max', async () => { const r = A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind: 'claude-subscription-oauth', ownerId: 'u-lina', billingAccount: 'u-lina' } }); if (!r.ok) throw new Error(r.reason); }, true, 'ghost'],
      ['Agora + clé du propriétaire', async () => { const r = A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind: 'anthropic-api-key', ownerId: 'u-proprio', billingAccount: 'u-proprio' } }); if (!r.ok) throw new Error(r.reason); }, true, 'ghost']] },
  { h: 'Branche, PR, aperçu protégé', p: 'Lina rend la PR ; un aperçu public ou de production est refusé.',
    acts: [['Aperçu de production', async () => { A.submitWork(s, { now: now(), taskId: 't1', by: 'u-lina', branch: 'amis/lina-test/page-faq-du-shop', prUrl: 'https://github.com/' + REPO + '/pull/7', preview: { url: 'https://agora-world-live.vercel.app', protected: true }, productionHosts: ['agora-world-live.vercel.app'] }); }, true, 'ghost'],
      ['Rendre la PR', async () => { const k = A.submitWork(s, { now: now(), taskId: 't1', by: 'u-lina', branch: 'amis/lina-test/page-faq-du-shop', prUrl: 'https://github.com/' + REPO + '/pull/7', preview: { url: 'https://sandbox-git-amis-lina-demo.vercel.app', protected: true, target: 'preview' }, productionHosts: ['agora-world-live.vercel.app'] }); return 'PR #' + k.pr.number + ' en revue, aperçu protégé.'; }]] },
  { h: 'Révocation', p: 'Agora coupe la tâche et le brief tout de suite ; le retrait GitHub se fait à part, puis se vérifie.',
    acts: [['Révoquer dans Agora', async () => A.revokeInvitation(s, { now: now(), invId: 'inv1', ownerId: 'u-proprio' }).github],
      ['Vérifier GitHub', async () => (await A.confirmGithubRevocation(s, { now: now(), invId: 'inv1', adapter })) ? 'Retrait GitHub confirmé.' : 'Lina a encore write sur GitHub : à retirer par le propriétaire.'],
      ['Simuler le retrait GitHub', async () => { github[REPO]['lina-test'] = 'none'; return 'Simulation locale : permission retirée. Revérifie.'; }, false, 'ghost']] },
];

const ol = document.getElementById('steps');
STEPS.forEach((st, i) => {
  const li = document.createElement('li'); li.className = 'step';
  li.innerHTML = '<div><h2>' + st.h + '</h2><p>' + st.p + '</p><div class="row"></div><div class="out" aria-live="polite"></div></div>';
  const row = li.querySelector('.row'); const out = li.querySelector('.out');
  st.acts.forEach(([label, fn, expectFail, cls]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; if (cls) b.className = cls;
    b.onclick = async () => {
      try { const r = await fn(); out.innerHTML = '<span class="' + (expectFail ? 'no' : 'ok') + '">' + (expectFail ? 'Passé alors qu’on attendait un refus' : 'OK') + '</span>\n' + esc(r || ''); }
      catch (e) { out.innerHTML = '<span class="' + (expectFail ? 'ok' : 'no') + '">' + (expectFail ? 'Refusé, comme prévu' : 'Refusé') + '</span>\n' + esc(e.message); }
    };
    row.appendChild(b);
  });
  ol.appendChild(li);
});
function esc(x) { return String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
