// Edge Function agora-gift-run — À DÉPLOYER UNIQUEMENT SUR LE PROJET SUPABASE DE TEST.
// B (propriétaire) lance un job « ready ». Le worker utilise la clé Anthropic du donateur A,
// qui a consenti à CE job avec un budget ; aucune autre donnée de A n'est lue.
// Nécessite, sur le projet de test : la migration agora_gift et la fonction agora_get_ai_key(p_uid, p_provider)
// (même contrat que la production), plus SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY fournis par Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";
import { runJob, anthropicProvider } from "../_shared/gift-worker.js";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const admin = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = async (p: PromiseLike<{ data: any; error: any }>) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("authorization") || "";
  const token = auth.replace(/^Bearer /i, "");
  const { data: u } = await admin.auth.getUser(token);
  if (!u?.user) return json({ error: "Connectez-vous." }, 401);
  let body: any; try { body = await req.json(); } catch { return json({ error: "requête invalide" }, 400); }
  const jobId = String(body.jobId || ""); if (!UUID.test(jobId)) return json({ error: "job invalide" }, 400);

  // Contrôle d'appartenance avec les droits de l'utilisateur (B), pas ceux du service.
  const asUser = createClient(URL_, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const mine = await one(asUser.rpc("agora_gift_owner_jobs"));
  const job = (mine || []).find((j: any) => j.id === jobId);
  if (!job || job.status !== "ready") return json({ error: "Tâche introuvable ou pas prête." }, 403);

  const db = {
    claim: async (j: string) => (await one(admin.rpc("agora_gift_worker_claim", { p_job: j })))?.[0] || null,
    reserve: (j: string, t: number, c: number) => one(admin.rpc("agora_gift_worker_reserve", { p_job: j, p_tokens: t, p_cost: c })),
    settle: (j: string, rt: number, rc: number, t: number, c: number, s: number) => one(admin.rpc("agora_gift_worker_settle", { p_job: j, p_rt: rt, p_rc: rc, p_t: t, p_c: c, p_s: s })),
    finish: (j: string, k: string, txt: string) => one(admin.rpc("agora_gift_worker_finish", { p_job: j, p_kind: k, p_content: txt })),
    fail: (j: string, code: string) => one(admin.rpc("agora_gift_worker_fail", { p_job: j, p_code: code })),
    status: (j: string) => one(admin.rpc("agora_gift_worker_status", { p_job: j })),
  };
  const providerFor = async (donor: string) => {
    const { data } = await admin.rpc("agora_get_ai_key", { p_uid: donor, p_provider: "anthropic" });
    const k = data?.[0]?.secret; if (!k) return null;
    // V1 : modèle imposé, pour que le coût compté corresponde au prix réel (Haiku 4.5 : 1 $ / 5 $ par million de jetons).
    return anthropicProvider(k as string, "claude-haiku-4-5", { in: 1, out: 5 });
  };
  try {
    const r = await runJob({ db, jobId, providerFor });
    return json({ status: r.status, code: r.code || null }); // jamais le contenu : B le lit via agora_gift_result
  } catch (e) {
    await db.fail(jobId, "erreur_interne").catch(() => {});
    return json({ error: "Arrêt : " + String((e as Error).message).slice(0, 200) }, 500);
  }
});
