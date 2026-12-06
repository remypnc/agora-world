/* Environnement de test du don de travail. Laisser à null tant qu'aucun projet Supabase de test n'existe :
   la page Don reste alors inactive et ne contacte aucun serveur.
   Quand le projet de test existe : window.AGORA_TEST = { url: 'https://<ref-test>.supabase.co', key: 'sb_publishable_...' };
   (clé publiable uniquement, jamais une clé service_role). */
window.AGORA_TEST = null;
