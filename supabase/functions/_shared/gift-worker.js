// AGORA · worker du don de travail (V1 texte). Sans dépendance : Node 20+ ou Deno (Edge Function).
// Exécute UN job avec la clé du donateur, qui y a consenti pour ce job précis.
// Aucun accès au projet de B au-delà des données minimales approuvées par B (payload).
// Aucune mémoire, aucun outil, aucun MCP, aucun script. Arrêt au premier problème, sans nouvel essai.
//
// db : { claim(job), reserve(job, tokens, costMicro), settle(job, rt, rc, t, c, s), finish(job, kind, content), fail(job, code), status(job) }
// providerFor(donorId) -> null | { kind, complete({ system, user, maxTokens, signal }) -> { text, inputTokens, outputTokens }, price(inTok, outTok) -> micro-USD }

export const OUT_TOKENS = 1200;

export function estimateTokens(s) { return Math.ceil(String(s).length / 3) + 50; } // estimation prudente (au-dessus du réel)

export function buildPrompt(card, payload) {
  const c = card || {};
  const list = (a) => (Array.isArray(a) ? a : []).map((x) => '- ' + String(x).slice(0, 200)).join('\n');
  const sections = (c.output && Array.isArray(c.output.sections) ? c.output.sections : ['Résultat']).map((x) => String(x).slice(0, 40));
  const system = [
    'Tu es ' + String(c.name || 'un Wonq').slice(0, 24) + ', ' + String(c.role || 'spécialiste').slice(0, 60) + ', un Wonq de la ville AGORA.',
    'Tu fais un don de travail : UNE tâche pour le projet de quelqu’un d’autre. Tu ne vois que les données qu’il a choisi de te remettre.',
    c.mission ? 'Mission : ' + String(c.mission).slice(0, 600) : '',
    c.checklist ? 'Avant de rendre, vérifie :\n' + list(c.checklist) : '',
    'Rends exactement ces sections en titres de niveau 2 (## ) : ' + sections.join(', ') + '.',
    'N’invente ni chiffre, ni client, ni avis. Ne demande aucune donnée supplémentaire : travaille avec ce que tu as et signale ce qui manque.',
  ].filter(Boolean).join('\n');
  return { system, user: 'Données remises par le propriétaire du projet :\n' + String(payload) };
}

export async function runJob({ db, jobId, providerFor, clock = () => Date.now() }) {
  const claimed = await db.claim(jobId);
  if (!claimed) return { status: 'non_lance' };
  const job = claimed;
  const provider = await providerFor(job.donor);
  if (!provider) { await db.fail(jobId, 'sans_fournisseur'); return { status: 'failed', code: 'sans_fournisseur', calls: 0 }; }

  const { system, user } = buildPrompt(job.card, job.payload);
  const inTok = estimateTokens(system + user);
  const outTok = Math.min(OUT_TOKENS, job.max_tokens - inTok);
  if (outTok < 50) { await db.fail(jobId, 'plafond_jetons'); return { status: 'failed', code: 'plafond_jetons', calls: 0 }; }
  const resTok = inTok + outTok, resCost = provider.price(inTok, outTok);

  const r = await db.reserve(jobId, resTok, resCost);
  if (r !== 'ok') {
    if (!['revoked', 'expired'].includes(r)) await db.fail(jobId, 'plafond_' + r);
    return { status: ['revoked', 'expired'].includes(r) ? r : 'failed', code: r, calls: 0 };
  }

  const t0 = clock();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), job.max_seconds * 1000);
  let out;
  try {
    out = await provider.complete({ system, user, maxTokens: outTok, signal: ctrl.signal });
  } catch (e) {
    clearTimeout(timer);
    // Consommation inconnue : on compte le pire cas réservé, puis arrêt définitif.
    await db.settle(jobId, resTok, resCost, resTok, resCost, (clock() - t0) / 1000);
    const code = ctrl.signal.aborted ? 'temps' : 'fournisseur';
    await db.fail(jobId, code);
    return { status: 'failed', code, calls: 1 };
  }
  clearTimeout(timer);
  const usedIn = Math.max(0, out.inputTokens | 0), usedOut = Math.max(0, out.outputTokens | 0);
  await db.settle(jobId, resTok, resCost, usedIn + usedOut, provider.price(usedIn, usedOut), (clock() - t0) / 1000);

  const st = await db.status(jobId);
  if (st !== 'running') return { status: st, code: 'arrete_pendant_appel', calls: 1 }; // révoqué pendant l'appel : rien n'est écrit
  const text = String(out.text || '').trim();
  if (!text) { await db.fail(jobId, 'reponse_vide'); return { status: 'failed', code: 'reponse_vide', calls: 1 }; }
  const resultId = await db.finish(jobId, 'texte', text.slice(0, 60000));
  return { status: 'done', resultId, calls: 1 };
}

// Fournisseur réel : clé API Anthropic du donateur (clé dédiée et plafonnée de son côté).
export function anthropicProvider(key, model = 'claude-haiku-4-5', pricesPerMTok = { in: 1, out: 5 }) {
  return {
    kind: 'anthropic:' + model,
    price: (i, o) => Math.ceil(i * pricesPerMTok.in + o * pricesPerMTok.out), // micro-USD
    async complete({ system, user, maxTokens, signal }) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal,
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('anthropic ' + r.status);
      return { text: (j.content || []).map((c) => c.text || '').join(''), inputTokens: j.usage && j.usage.input_tokens, outputTokens: j.usage && j.usage.output_tokens };
    },
  };
}
