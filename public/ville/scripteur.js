/* AGORA — une commande à un seul Wonq Scripteur (V1).
   Boucle : boutique (parcelle + brief) → commande au Scripteur → rendu conservé → le propriétaire accepte ou refuse.
   Une commande ne vit que dans la ville de son propriétaire (même stockage que la ville, isolé par compte).
   Un rendu porte toujours sa source : un rendu d'IA n'est jamais confondu avec une fixture de test.
   Utilisé par app.js (navigateur), scripts/scripteur.mjs (Node) et les tests. */
(function (root) {
  'use strict';

  // channel : comment le rendu est arrivé. « manuel » = copié à la main depuis une conversation Claude,
  // « automatisé » = produit par un programme relié à l'IA, « test » = fixture. Jamais confondus.
  var SOURCES = {
    'claude-ai-manuel': { label: 'Rédigé dans Claude (abonnement du propriétaire), copié à la main', ai: true, channel: 'manuel',
      note: 'Passation manuelle déclarée par le propriétaire : AGORA ne peut pas vérifier d’où vient le texte.' },
    'claude-code-local': { label: 'Claude Code du propriétaire, sur sa machine', ai: true, channel: 'automatisé', note: '' },
    'api-google-essai': { label: 'Gemini (Google Cloud), essai unique sur crédits existants', ai: true, channel: 'automatisé',
      note: 'Produit par scripts/essai-gemini-unique.mjs, hors de la ville et de la production.' },
    'fixture-test': { label: 'Fixture de test — pas une réponse d’IA', ai: false, channel: 'test', note: '' }
  };
  var CHANNELS = { manuel: 'Passation manuelle', 'automatisé': 'Connexion automatisée', test: 'Test' };
  var STATUS = { bloque: 'En attente d’une IA', rendu: 'Rendu à relire', accepte: 'Accepté', refuse: 'Refusé' };
  var LIMITS = { brief: 1500, request: 400, output: 20000 };

  var SECRET_PATTERNS = [
    [/sk-ant-[A-Za-z0-9_-]{8,}/g, 'clé Anthropic'],
    [/sk-(?:proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, 'clé API'],
    [/(?:rk|pk|sk)_(?:live|test)_[A-Za-z0-9]{8,}/g, 'clé Stripe'],
    [/whsec_[A-Za-z0-9]{8,}/g, 'secret webhook'],
    [/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/g, 'jeton GitHub'],
    [/sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}/g, 'clé Supabase'],
    [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, 'jeton JWT'],
    [/AKIA[0-9A-Z]{16}/g, 'clé AWS'],
    [/AIza[0-9A-Za-z_-]{30,}/g, 'clé Google'],
    [/hf_[A-Za-z0-9]{20,}/g, 'jeton Hugging Face'],
    [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, 'clé privée'],
    [/\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|SERVICE_ROLE)[A-Z0-9_]*\s*[=:]\s*\S+/gi, 'variable secrète'],
    [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'e-mail']
  ];
  function scrub(text) {
    var out = String(text == null ? '' : text), found = [];
    SECRET_PATTERNS.forEach(function (p) { out = out.replace(p[0], function () { found.push(p[1]); return '[retiré : ' + p[1] + ']'; }); });
    return { text: out, found: found };
  }
  // empreinte courte (FNV-1a) : sert à relier un rendu importé à SA commande, pas à la sécurité
  function hash(s) { var h = 0x811c9dc5; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); }
  function err(code, msg) { var e = new Error(msg); e.code = code; return e; }

  /* Ce qui part vers l'IA : la fiche du Scripteur, le nom et le brief de la boutique, la demande. Rien d'autre. */
  function buildPrompt(card, job) {
    var c = card;
    var system = [
      'Tu es ' + c.name + ', ' + c.role + ', un Wonq de la ville AGORA.',
      'Mission : ' + c.mission,
      'Avant de rendre, vérifie chaque point :'].concat(c.checklist.map(function (x) { return '- ' + x; }), [
      'Rends exactement ces sections, dans cet ordre, chacune en titre de niveau 2 (## ) : ' + c.output.sections.join(', ') + '.',
      'Réponds directement avec le texte du script, sans utiliser d’outil ni lire de fichier.',
      'N’invente ni chiffre, ni prix, ni client, ni avis. Signale ce qui est à vérifier.',
      'Exemple de forme (fictif, ne pas recopier le fond) :', c.example.output]).join('\n');
    var user = 'Boutique : « ' + job.shop + ' ».\nBrief : ' + job.brief + '\n\nDemande : ' + job.request;
    return { system: system, user: user };
  }
  // apostrophes droites ou typographiques : « Texte à l'écran » = « Texte à l’écran »
  function norm(t) { return String(t).replace(/[\u2018\u2019\u02BC']/g, "'"); }
  function checkSections(card, text) {
    text = norm(text);
    var missing = card.output.sections.filter(function (s) {
      return !new RegExp('^##\\s+' + norm(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'mi').test(text);
    });
    return { ok: missing.length === 0, missing: missing };
  }

  /* ---------- commande ---------- */
  function createJob(o) {
    var shop = String(o.shop || '').trim(), brief = String(o.brief || '').trim(), request = String(o.request || '').trim();
    if (!o.owner) throw err('owner', 'Connectez-vous : une commande appartient à un compte.');
    if (!shop || !brief) throw err('brief', 'La boutique doit avoir un nom et un brief.');
    if (!request) throw err('request', 'Écrivez ce que le Scripteur doit faire.');
    if (brief.length > LIMITS.brief || request.length > LIMITS.request) throw err('long', 'Brief ou demande trop long.');
    var found = scrub(brief).found.concat(scrub(request).found);
    if (found.length) throw err('secret', 'Le brief ou la demande contient ' + found[0] + ' : retirez-le. Rien n’a été envoyé.');
    var at = o.now || Date.now();
    var job = { id: 'cmd-' + hash(o.owner + ':' + o.parcelId + ':' + at), v: 1, owner: o.owner, parcelId: o.parcelId, wonq: 'scripteur',
      shop: shop, brief: brief, request: request, createdAt: new Date(at).toISOString(), status: 'bloque', blocker: null, output: null, decision: null };
    job.briefHash = hash(job.shop + '\n' + job.brief + '\n' + job.request);
    return job;
  }
  function block(job, reason) { job.status = 'bloque'; job.blocker = reason; return job; }
  function deliver(job, card, r) {
    if (job.status !== 'bloque') throw err('state', 'Cette commande a déjà un rendu.');
    if (!SOURCES[r.source]) throw err('source', 'Source de rendu inconnue.');
    var text = String(r.text || '').trim();
    if (!text) throw err('empty', 'Rendu vide : rien n’est conservé.');
    if (text.length > LIMITS.output) throw err('long', 'Rendu trop long.');
    if (scrub(text).found.length) throw err('secret', 'Le rendu contient un secret ou un e-mail : il n’est pas conservé.');
    var s = checkSections(card, text);
    job.output = { text: text, source: r.source, ai: SOURCES[r.source].ai, channel: SOURCES[r.source].channel, provider: String(r.provider || '').slice(0, 80),
      at: r.at || new Date().toISOString(), importedAt: new Date().toISOString(), declaredBy: r.declaredBy || null, sectionsOk: s.ok, missing: s.missing };
    job.status = 'rendu'; job.blocker = null;
    return job;
  }
  function decide(job, verdict, by, note, now) {
    if (by !== job.owner) throw err('forbidden', 'Seul le propriétaire décide.');
    if (job.status !== 'rendu') throw err('state', job.decision ? 'Décision déjà prise : elle ne change plus.' : 'Rien à relire pour l’instant.');
    if (verdict !== 'accepte' && verdict !== 'refuse') throw err('verdict', 'Accepter ou refuser, explicitement.');
    job.decision = { verdict: verdict, by: by, at: new Date(now || Date.now()).toISOString(), note: String(note || '').slice(0, 280) };
    job.status = verdict;
    return job;
  }
  /* Rendu produit hors de la page (scripts/scripteur.mjs) : il doit correspondre exactement à cette commande. */
  function importResult(job, card, file, by) {
    if (!file || file.format !== 'agora.scripteur-rendu' || file.v !== 1) throw err('format', 'Fichier de rendu inconnu.');
    if (file.jobId !== job.id || file.briefHash !== job.briefHash) throw err('mismatch', 'Ce rendu ne correspond pas à cette commande (brief ou demande différents).');
    if (['claude-code-local', 'claude-ai-manuel', 'api-google-essai'].indexOf(file.source) < 0) throw err('source', 'Source de rendu non acceptée ici (attendu : Claude, copié à la main, scripts/scripteur.mjs ou l’essai Gemini unique).');
    if (file.source === 'claude-ai-manuel' && by !== job.owner) throw err('forbidden', 'Seul le propriétaire déclare une passation manuelle.');
    return deliver(job, card, { text: file.text, source: file.source, provider: file.provider, at: file.at, declaredBy: file.source === 'claude-ai-manuel' ? by : null });
  }
  /* Réponse collée depuis une conversation Claude : soit le texte Markdown, soit le JSON de rendu demandé. */
  function importPasted(job, card, raw, by) {
    var t = String(raw || '').trim();
    if (!t) throw err('empty', 'Collez la réponse de Claude.');
    if (by !== job.owner) throw err('forbidden', 'Seul le propriétaire importe une réponse.');
    var fence = /^```[a-z]*\s*\n([\s\S]*?)\n```$/i.exec(t); if (fence) t = fence[1].trim();
    if (t.charAt(0) === '{') {
      var f; try { f = JSON.parse(t); } catch (e) { throw err('format', 'JSON illisible : collez plutôt le texte du script.'); }
      return importResult(job, card, Object.assign({}, f, { source: 'claude-ai-manuel' }), by);
    }
    return deliver(job, card, { text: t, source: 'claude-ai-manuel', provider: 'Claude (claude.ai)', declaredBy: by });
  }
  /* Ce qu'on colle dans Claude : la commande complète, lisible, avec la forme de réponse attendue. */
  function promptForClaude(card, job) {
    var p = buildPrompt(card, job);
    return p.system + '\n\n---\n\n' + p.user + '\n\n---\n\nRéponds uniquement avec le script en Markdown, les 5 sections en titres « ## ». ' +
      'Commande AGORA ' + job.id + ' · empreinte ' + job.briefHash + '.';
  }
  function exportJob(job, card) {
    var o = { format: 'agora.scripteur-commande', v: 1, jobId: job.id, briefHash: job.briefHash, shop: job.shop, brief: job.brief, request: job.request };
    if (card) {
      o.pourClaude = promptForClaude(card, job);
      o.reponseAttendue = { format: 'agora.scripteur-rendu', v: 1, jobId: job.id, briefHash: job.briefHash, source: 'claude-ai-manuel', provider: 'Claude (claude.ai)', text: '<le script en Markdown>' };
    }
    return o;
  }

  var api = { SOURCES: SOURCES, CHANNELS: CHANNELS, STATUS: STATUS, importPasted: importPasted, promptForClaude: promptForClaude, scrub: scrub, hash: hash, buildPrompt: buildPrompt, checkSections: checkSections,
    createJob: createJob, block: block, deliver: deliver, decide: decide, importResult: importResult, exportJob: exportJob };
  root.AgoraScripteur = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
