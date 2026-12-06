// AGORA — préparation d'un premier aperçu : dépôt de test privé (GitHub) + aperçu protégé (Vercel).
//
// État de cette branche : SIMULÉ. Aucun appel réseau, aucun secret lu, aucun dépôt ni projet créé.
// Les adaptateurs « réels » refusent de tourner tant qu'une autorisation de TEST n'a pas été donnée
// explicitement (voir connectionStatus). Un aperçu simulé n'a jamais d'URL : on ne prétend pas qu'il est déployé.
//
// Reprise sans doublons : chaque étape est inscrite dans un registre (fichier JSON) dès qu'elle réussit.
// Relancer après une coupure reprend à l'étape suivante ; relancer sans changement ne refait rien.
// Le dépôt et le projet Vercel sont liés au projet (une seule fois) ; l'envoi des fichiers et l'aperçu
// sont liés à la révision du brief (empreinte du contenu publié).

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SECRET_KEYS = /(key|token|secret|password|pass|credential|brief|prompt)/i;
const SECRET_VALUES = /(sk_(live|test)_|ghp_|github_pat_|vercel_|eyJhbGciOi|-----BEGIN)/;

export function slugify(s) {
  return String(s || 'projet').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'projet';
}

// Contenu publié dans l'aperçu : la vitrine seulement. Le brief de travail et tout champ sensible sont exclus.
export function buildBundle(parcel, catalog) {
  const spec = parcel.spec || {};
  const pub = { name: parcel.name, goal: spec.goal || '', audience: spec.audience || '', cta: spec.cta || '', catalog: spec.catalog || '' };
  const files = { 'vitrine.json': JSON.stringify({ project: pub, catalog: catalog || null }, null, 2) + '\n' };
  files['README.md'] = `# ${pub.name}\n\nAperçu de test généré par AGORA. Dépôt privé, ne pas publier.\n`;
  assertClean(files);
  return files;
}

export function assertClean(files) {
  for (const [path, body] of Object.entries(files)) {
    if (SECRET_VALUES.test(body)) throw new Error(`secret détecté dans ${path}`);
    if (path.endsWith('.json')) {
      const walk = (o) => { if (o && typeof o === 'object') for (const k of Object.keys(o)) { if (SECRET_KEYS.test(k)) throw new Error(`champ interdit « ${k} » dans ${path}`); walk(o[k]); } };
      walk(JSON.parse(body));
    }
  }
}

export function revisionOf(files) {
  const h = createHash('sha256');
  for (const p of Object.keys(files).sort()) h.update(p + '\0' + files[p] + '\0');
  return h.digest('hex').slice(0, 16);
}

/* ---------- registre ---------- */
export class Ledger {
  constructor(path) { this.path = path; this.data = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : { v: 1, entries: {} }; }
  get(k) { return this.data.entries[k]; }
  set(k, v) {
    this.data.entries[k] = { ...v, at: new Date().toISOString() };
    mkdirSync(dirname(this.path), { recursive: true });
    const tmp = this.path + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    renameSync(tmp, this.path); // écriture atomique : pas de registre à moitié écrit
  }
}

/* ---------- adaptateurs ---------- */
// Simulés : résultats déterministes, aucun effet extérieur, jamais d'URL.
export function simulatedAdapters(log = []) {
  const call = (name, args, result) => { log.push({ name, args }); return Promise.resolve({ simulated: true, ...result }); };
  return {
    mode: 'simulé',
    log,
    github: {
      ensurePrivateRepo: ({ name }) => call('github.ensurePrivateRepo', { name, private: true }, { repo: `sim/${name}` }),
      pushFiles: ({ repo, branch, files }) => call('github.pushFiles', { repo, branch, paths: Object.keys(files).sort() }, { commit: 'sim-' + revisionOf(files) })
    },
    vercel: {
      ensureProtectedProject: ({ name, repo }) => call('vercel.ensureProtectedProject', { name, repo, protection: 'sso' }, { project: `sim_${name}` }),
      deployPreview: ({ project, commit }) => call('vercel.deployPreview', { project, commit, target: 'preview' }, { deployment: `sim_dpl_${commit.slice(4, 12)}`, url: null })
    }
  };
}

// Aucune autorisation de test n'est enregistrée pour AGORA : on dit laquelle manque, on ne lit aucune valeur.
export function connectionStatus(env = process.env) {
  const g = !!env.AGORA_TEST_GITHUB_APP, v = !!env.AGORA_TEST_VERCEL_PROJECT;
  const declared = 'autorisation déclarée, adaptateur réel non activé dans cette branche';
  const missing = [];
  if (!g) missing.push('GitHub : application installée sur un seul dépôt de test privé (AGORA_TEST_GITHUB_APP)');
  if (!v) missing.push('Vercel : projet de test protégé, hors production (AGORA_TEST_VERCEL_PROJECT)');
  return { github: g ? declared : 'non connecté', vercel: v ? declared : 'non connecté', missing };
}
export function liveAdapters() {
  throw new Error('Adaptateurs réels désactivés : aucune autorisation de test GitHub/Vercel accordée pour AGORA. Utiliser simulatedAdapters().');
}

/* ---------- orchestration ---------- */
export async function preparePreview({ ownerId, parcel, catalog, ledger, adapters }) {
  if (!ownerId) throw new Error('ville non rattachée à une identité');
  if (!parcel || !parcel.spec) throw new Error('brief structuré manquant');
  const files = buildBundle(parcel, catalog);
  const rev = revisionOf(files), slug = `agora-${slugify(parcel.name)}-${String(parcel.id)}`;
  const base = `${ownerId}:${parcel.id}`;
  const steps = [];
  async function step(key, label, fn) {
    const done = ledger.get(key);
    if (done && done.status === 'done') { steps.push({ label, state: 'repris', result: done.result }); return done.result; }
    const result = await fn();
    ledger.set(key, { status: 'done', result });
    steps.push({ label, state: adapters.mode, result });
    return result;
  }
  const repo = await step(`${base}:repo`, 'Dépôt de test privé', () => adapters.github.ensurePrivateRepo({ name: slug }));
  const proj = await step(`${base}:vercel`, 'Projet Vercel de test protégé', () => adapters.vercel.ensureProtectedProject({ name: slug, repo: repo.repo }));
  const push = await step(`${base}:push:${rev}`, 'Envoi de la vitrine', () => adapters.github.pushFiles({ repo: repo.repo, branch: 'apercu', files }));
  const dep = await step(`${base}:deploy:${rev}`, 'Aperçu protégé', () => adapters.vercel.deployPreview({ project: proj.project, commit: push.commit }));
  return { revision: rev, mode: adapters.mode, deployed: false, url: dep.url || null, steps };
}
