# GIVRO by OKEYSHO

Le « plan B sans neige » des loueurs en station : une page séjour vivante par logement, en français, espagnol et catalan.

- `index.html` : la page de vente pour les loueurs (prix 39 € par logement, 149 € pour 5). La commande part par e-mail à contact@okeysho.com : aucun paiement en ligne.
- `s/index.html?c=<code>` : la page séjour que le loueur partage (lien + QR). Elle n'existe pas en fichier : son contenu est lu dans Supabase (table `givro_sejours`) par la fonction `givro_page(code)`. Le client anonyme lit une page par son code mais ne peut pas lister les autres. Page non indexée, marquée au nom du logement, sélection et impression désactivées.
- Exemple : `s/?c=exemple-les-angles` (logement fictif, marqué comme tel).
- `img/` : images générées dans le fichier Figma « GIVRO — images du site ». **Ce sont des aperçus de 256 px** : remplace-les par les exports JPG pleine résolution des calques du même nom.

Ajouter un logement (SQL, rôle service) :

```sql
insert into givro_sejours (code, logement, data) values ('chalet-xyz-7k2p', 'Chalet XYZ', '{...}'::jsonb);
```

Le code doit être difficile à deviner (nom + 4 caractères aléatoires). Mettre à jour `data` et `maj` quand la station change.
