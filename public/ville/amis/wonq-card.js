// AGORA · fiche de Wonq partageable (format agora.wonq-card v1).
// Une fiche décrit un métier : rôle, checklist, format du résultat, exemple fictif.
// Elle ne transporte jamais d'historique, de données projet, de secret, de compte,
// de droits, de crédits, de connecteurs, d'outils, de scripts ni de MCP.
// L'import crée un Wonq neuf appartenant à l'ami ; il n'exécute rien et n'installe rien.

import { scrub, sha256 } from './amis-core.js';

export const CARD_FORMAT = 'agora.wonq-card';
export const CARD_VERSION = 1;
const ROLE_IDS = ['chefprojet', 'realisateur', 'monteur', 'motion', 'son', 'community', 'graphiste', 'dev', 'copy', 'analyste', 'prospection', 'ux'];
const TOP_KEYS = ['format', 'version', 'name', 'role', 'baseRole', 'language', 'mission', 'checklist', 'output', 'example'];
const FORBIDDEN_KEYS = /^(history|works|memory|notes|project|projects|parcel|parcels|brief|city|owner|author|account|email|user|uid|key|keys|apikey|api_key|secret|secrets|token|tokens|password|provider|providers|credential|credentials|credit|credits|balance|billing|rights|permissions|roles|connector|connectors|integrations|tools|mcp|mcpservers|mcp_servers|scripts|script|hooks|commands|install|plugins|skills|env|loan|loans)$/i;
const INSTALL_PATTERNS = [/\bnpx\s+\S/i, /\bnpm\s+(i|install)\b/i, /\bpip3?\s+install\b/i, /\bclaude\s+mcp\s+add\b/i, /\bcurl\b[^\n]*\|\s*(ba)?sh\b/i, /\bwget\b[^\n]*\|\s*(ba)?sh\b/i, /\bbrew\s+install\b/i, /<script\b/i, /\bmcpServers\b/];
const LIMITS = { name: 24, role: 60, mission: 600, item: 200, items: 12, sectionName: 40, sections: 8, request: 400, exampleOutput: 4000, total: 12000 };

function walkKeys(obj, path, out) {
  if (obj && typeof obj === 'object') for (const k of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.test(k)) out.push(path + k);
    walkKeys(obj[k], path + k + '.', out);
  }
}
function strings(obj, out = []) {
  if (typeof obj === 'string') out.push(obj);
  else if (obj && typeof obj === 'object') Object.values(obj).forEach((v) => strings(v, out));
  return out;
}
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;

// Renvoie { ok, errors[] }. Une fiche refusée n'est jamais importée, même en partie.
export function validateCard(card) {
  const errors = [];
  if (!card || typeof card !== 'object' || Array.isArray(card)) return { ok: false, errors: ['Fiche illisible.'] };
  if (JSON.stringify(card).length > LIMITS.total) errors.push('Fiche trop longue.');
  if (card.format !== CARD_FORMAT || card.version !== CARD_VERSION) errors.push('Format inconnu.');
  for (const k of Object.keys(card)) if (!TOP_KEYS.includes(k)) errors.push('Champ non autorisé : ' + k);
  const bad = []; walkKeys(card, '', bad);
  bad.forEach((k) => errors.push('Champ interdit : ' + k));
  if (!str(card.name, LIMITS.name)) errors.push('Nom invalide.');
  if (!str(card.role, LIMITS.role)) errors.push('Rôle invalide.');
  if (!ROLE_IDS.includes(card.baseRole)) errors.push('Métier de base inconnu.');
  if (!str(card.mission, LIMITS.mission)) errors.push('Mission invalide.');
  if (!Array.isArray(card.checklist) || !card.checklist.length || card.checklist.length > LIMITS.items || !card.checklist.every((x) => str(x, LIMITS.item))) errors.push('Checklist invalide.');
  const o = card.output;
  if (!o || !Array.isArray(o.sections) || !o.sections.length || o.sections.length > LIMITS.sections || !o.sections.every((x) => str(x, LIMITS.sectionName))) errors.push('Format du résultat invalide.');
  const e = card.example;
  if (!e || e.fictional !== true || !str(e.request, LIMITS.request) || !str(e.output, LIMITS.exampleOutput)) errors.push('Exemple manquant ou non marqué fictif.');
  for (const s of strings(card)) {
    if (scrub(s).found.length) { errors.push('Secret ou e-mail détecté dans la fiche.'); break; }
  }
  for (const s of strings(card)) {
    if (INSTALL_PATTERNS.some((re) => re.test(s))) { errors.push('Commande d’installation interdite dans une fiche.'); break; }
  }
  return { ok: errors.length === 0, errors };
}

// Ce que l'ami lit avant d'importer : texte brut, aucun lien actif, rien d'exécuté.
export function readCard(card) {
  const v = validateCard(card);
  if (!v.ok) return { ok: false, errors: v.errors };
  return {
    ok: true,
    text: [
      card.name + ' · ' + card.role,
      '', card.mission, '',
      'Checklist :', ...card.checklist.map((c, i) => (i + 1) + '. ' + c), '',
      'Résultat rendu en : ' + card.output.sections.join(' / '), '',
      'Exemple fictif — demande : ' + card.example.request,
      '', 'Cette fiche ne contient ni historique, ni projet, ni clé, ni outil. L’importer crée votre propre Wonq, qui utilisera votre propre IA.',
    ].join('\n'),
  };
}

// Crée un Wonq neuf, propriété de l'ami. Aucune référence au propriétaire d'origine.
export async function importCard(card, { ownerId, id, now }) {
  const v = validateCard(card);
  if (!v.ok) { const e = new Error(v.errors.join(' ')); e.code = 'invalid_card'; throw e; }
  if (!ownerId) { const e = new Error('Propriétaire requis.'); e.code = 'invalid'; throw e; }
  const snapshot = JSON.parse(JSON.stringify({ name: card.name, role: card.role, baseRole: card.baseRole, language: card.language || 'fr', mission: card.mission, checklist: card.checklist, output: card.output, example: card.example }));
  return Object.freeze({
    id, owner: ownerId, name: card.name, role: card.role, roleId: card.baseRole,
    card: Object.freeze(snapshot), cardHash: await sha256(JSON.stringify(snapshot)),
    importedAt: now, history: [], tools: Object.freeze([]), connectors: Object.freeze([]),
  });
}

// Consigne système construite uniquement depuis la fiche et la parcelle de l'ami.
export function systemPrompt(wonq, parcel) {
  const c = wonq.card;
  return [
    'Tu es ' + c.name + ', ' + c.role + ', un Wonq de la ville AGORA.',
    'Parcelle : « ' + parcel.name + ' ». Brief : « ' + parcel.brief + ' ».',
    'Mission : ' + c.mission,
    'Avant de rendre, vérifie chaque point :', ...c.checklist.map((x) => '- ' + x),
    'Rends exactement ces sections, dans cet ordre, chacune en titre de niveau 2 (## ) : ' + c.output.sections.join(', ') + '.',
    'N’invente ni chiffre, ni client, ni avis. Signale ce qui est à vérifier.',
    'Exemple de forme (fictif, ne pas recopier le fond) :', c.example.output,
  ].join('\n');
}

export function checkSections(wonq, text) {
  const missing = wonq.card.output.sections.filter((s) => !new RegExp('^##\\s+' + s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'mi').test(text));
  return { ok: missing.length === 0, missing };
}

// Lance une tâche. provider = fournisseur de l'ami, déjà autorisé par lui :
// { ownerId, authorized: true, kind, complete({ system, user, maxTokens }) -> Promise<string> }
// Aucune mémoire d'un tiers : seul l'historique de CE Wonq (celui de l'ami) peut servir.
export async function runTask({ wonq, parcel, request, by, provider, now, maxTokens = 1200 }) {
  const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
  if (by !== wonq.owner) fail('forbidden', 'Seul le propriétaire du Wonq lance une tâche.');
  if (!parcel || parcel.owner !== by) fail('forbidden', 'La parcelle doit appartenir à celui qui lance.');
  if (parcel.test !== true) fail('not_test', 'Parcours limité aux parcelles de test.');
  if (!String(request || '').trim()) fail('invalid', 'Demande vide.');
  if (!provider) fail('no_provider', 'Aucune IA connectée : connectez votre propre fournisseur. Rien n’a été envoyé.');
  if (provider.ownerId !== by || provider.authorized !== true) fail('provider', 'Le fournisseur doit être le vôtre et autorisé par vous.');
  const clean = scrub(String(request).slice(0, 4000));
  if (clean.found.length) fail('secret', 'La demande contient un secret ou un e-mail : retirez-le.');
  const system = systemPrompt(wonq, parcel);
  const prior = wonq.history.slice(-2).map((h) => 'Mon travail précédent (demande : ' + h.request.slice(0, 200) + ') :\n' + h.output.slice(0, 900)).join('\n\n---\n\n');
  const user = (prior ? 'Mémoire (mes propres travaux) :\n' + prior + '\n\n===\n\n' : '') + 'Demande : ' + clean.text;
  const output = await provider.complete({ system, user, maxTokens });
  const sections = checkSections(wonq, output);
  const record = { at: now, parcelId: parcel.id, request: clean.text, output, provider: provider.kind, sectionsOk: sections.ok, missing: sections.missing };
  return { record, wonq: Object.freeze({ ...wonq, history: Object.freeze([...wonq.history, record]) }) };
}
