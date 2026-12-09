// agora-build : depuis la ville, l'IA connectée par l'utilisateur fabrique le site d'une parcelle et le publie.
// Appelé par public/ville/app.js (bouton « Construire le site »). Clé IA de l'utilisateur, jamais celle d'OKEYSHO.
import { createClient } from "npm:@supabase/supabase-js@2";

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const OPENAI_LIKE: Record<string, { url: string; model: string }> = {
  openai: { url: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini" },
  mistral: { url: "https://api.mistral.ai/v1/chat/completions", model: "mistral-small-latest" },
  openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", model: "openrouter/auto" },
  huggingface: { url: "https://router.huggingface.co/v1/chat/completions", model: "meta-llama/Llama-3.3-70B-Instruct" },
  deepseek: { url: "https://api.deepseek.com/chat/completions", model: "deepseek-chat" },
};
const ORDER = ["anthropic", "openai", "gemini", "mistral", "openrouter", "deepseek", "huggingface"];
const MAX = 8000;

async function callModel(provider: string, key: string, model: string, system: string, user: string): Promise<string> {
  if (provider === "anthropic") {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify({ model: model || "claude-haiku-4-5", max_tokens: MAX, system, messages: [{ role: "user", content: user }] }) });
    const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message || "Anthropic " + r.status);
    return (j.content || []).map((c: any) => c.text || "").join("");
  }
  if (provider === "gemini") {
    const m = model || "gemini-2.5-flash";
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: "POST", headers: { "x-goog-api-key": key, "content-type": "application/json" }, body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: "user", parts: [{ text: user }] }], generationConfig: { maxOutputTokens: MAX } }) });
    const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message || "Gemini " + r.status);
    return (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
  }
  const p = OPENAI_LIKE[provider]; if (!p) throw new Error("Fournisseur inconnu");
  const r = await fetch(p.url, { method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify({ model: model || p.model, max_tokens: MAX, messages: [{ role: "system", content: system }, { role: "user", content: user }] }) });
  const j = await r.json(); if (!r.ok) throw new Error(j?.error?.message || provider + " " + r.status);
  return j.choices?.[0]?.message?.content || "";
}

async function keyFor(uid: string, provider: string) {
  const { data } = await admin.rpc("agora_get_ai_key", { p_uid: uid, p_provider: provider });
  return data?.[0]?.secret ? { provider, key: data[0].secret as string, model: (data[0].model || "") as string } : null;
}

function extractHtml(out: string): string | null {
  const fence = out.match(/```(?:html)?\s*([\s\S]*?)```/i);
  let h = (fence ? fence[1] : out).trim();
  const start = h.search(/<!doctype html|<html/i);
  if (start < 0) return null;
  h = h.slice(start);
  const end = h.toLowerCase().lastIndexOf("</html>");
  if (end < 0) return null;
  return h.slice(0, end + 7);
}

const SYSTEM = (name: string, brief: string) => `Tu es le Wonq Développeur de la ville AGORA. Tu fabriques le site d'un projet, prêt à être publié tel quel.
Projet : « ${name} ». Brief : « ${brief} ».

Livre UN SEUL fichier HTML complet, de <!doctype html> à </html>, et rien d'autre (pas d'explication avant ni après).
- Tout le CSS et le JavaScript sont dans le fichier. Seules ressources externes autorisées : Google Fonts. Pas d'autre script externe, pas d'image distante : utilise des formes CSS, des dégradés, du SVG inline ou des emojis avec parcimonie.
- Une direction artistique propre au projet (palette, 2 polices, mise en page), pas un modèle générique. Lisible sur mobile (390 px) comme sur ordinateur.
- Sections : en-tête avec la promesse, ce que le projet propose, pour qui, comment ça marche, prix si le brief en donne, appel à l'action, pied de page.
- Le bouton d'action ouvre un lien mailto: vers l'adresse de contact du brief, ou un formulaire qui affiche « Merci, nous revenons vers vous » sans rien envoyer s'il n'y a pas d'adresse.
- Honnêteté : aucun faux avis, aucun faux client, aucun chiffre de ventes, aucune fausse urgence, aucun logo de marque existante. Si une information manque, écris un texte neutre plutôt que de l'inventer.
- Langue : celle du brief.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const token = (req.headers.get("authorization") || "").replace(/^Bearer /i, "");
  const { data: u } = await admin.auth.getUser(token);
  const uid = u?.user?.id; if (!uid) return json({ error: "Connectez-vous d'abord." }, 401);
  let body: any; try { body = await req.json(); } catch { return json({ error: "requête invalide" }, 400); }
  const parcelId = Number(body.parcelId), extra = String(body.request || "").slice(0, 2000);

  const since = new Date(Date.now() - 3600e3).toISOString();
  const { count } = await admin.from("agora_works").select("id", { count: "exact", head: true }).eq("owner", uid).gte("created_at", since);
  if ((count || 0) >= 40) return json({ error: "Limite de 40 demandes par heure atteinte." }, 429);
  const { count: builds } = await admin.from("agora_sites").select("id", { count: "exact", head: true }).eq("owner", uid).gte("updated_at", since);
  if ((builds || 0) >= 10) return json({ error: "Limite de 10 constructions de site par heure atteinte." }, 429);

  const { data: city } = await admin.from("agora_cities").select("data").eq("owner", uid).maybeSingle();
  const parcels = city?.data?.parcels || [];
  const parcel = parcels.find((p: any) => p.id === parcelId);
  if (!parcel) return json({ error: "Parcelle introuvable. Enregistrez d'abord votre ville (connectez-vous)." }, 404);
  if (!String(parcel.brief || "").trim()) return json({ error: "Écrivez d'abord le brief de ce projet." }, 400);

  let ai: { provider: string; key: string; model: string } | null = null;
  if (body.provider) ai = await keyFor(uid, String(body.provider));
  if (!ai) for (const p of ORDER) { ai = await keyFor(uid, p); if (ai) break; }
  if (!ai) return json({ error: "Connectez d'abord votre IA (section Mes IA)." }, 400);

  // Ce que les parcelles reliées ont déjà produit (textes, plans, accroches) nourrit le site.
  const linked = (parcel.links || []).slice(0, 4);
  const { data: around } = await admin.from("agora_works").select("parcel_id,role,output").eq("owner", uid).in("parcel_id", [parcelId, ...linked]).order("created_at", { ascending: false }).limit(6);
  const names = Object.fromEntries(parcels.map((p: any) => [p.id, p.name]));
  const memory = (around || []).map((w: any) => `Travail de « ${names[w.parcel_id] || w.parcel_id} » (${w.role}) :\n${String(w.output).slice(0, 1500)}`).join("\n\n---\n\n");
  const user = (memory ? `Travaux déjà faits dans la ville, à réutiliser :\n${memory}\n\n===\n\n` : "") + "Fabrique le site complet de ce projet." + (extra ? `\nConsignes supplémentaires : ${extra}` : "");

  let out: string;
  try { out = await callModel(ai.provider, ai.key, ai.model, SYSTEM(String(parcel.name).slice(0, 80), String(parcel.brief).slice(0, 1200)), user); }
  catch (e) { return json({ error: "L'IA a répondu une erreur : " + String((e as Error).message).slice(0, 300) }, 502); }
  const html = extractHtml(out);
  if (!html) return json({ error: "L'IA n'a pas rendu un site complet. Réessayez, ou choisissez un modèle plus puissant." }, 502);
  if (html.length > 400_000) return json({ error: "Le site rendu est trop lourd." }, 502);

  const { data: site, error } = await admin.from("agora_sites").upsert({ owner: uid, parcel_id: parcelId, title: String(parcel.name).slice(0, 120), html, provider: ai.provider, updated_at: new Date().toISOString() }, { onConflict: "owner,parcel_id" }).select("id").single();
  if (error || !site) return json({ error: "Enregistrement impossible : " + (error?.message || "inconnu") }, 500);
  await admin.from("agora_works").insert({ owner: uid, parcel_id: parcelId, resident_id: "build", role: "Développeur", request: "Construire le site" + (extra ? " — " + extra : ""), output: `Site publié (${Math.round(html.length / 1024)} Ko).`, provider: ai.provider });
  return json({ siteId: site.id, provider: ai.provider });
});
