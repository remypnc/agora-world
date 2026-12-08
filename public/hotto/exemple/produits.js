/* Exemple fictif : la boutique, ses produits et ses prix sont inventés pour montrer HOTTO. */
window.HOTTO_BOUTIQUE = {
  nom: 'Comptoir Plume',
  metier: 'Papeterie, déco et petits plaisirs',
  ville: 'Votre ville',
  horaires: 'Du mardi au samedi, 10 h – 19 h · dimanches 14 et 21 décembre, 10 h – 13 h',
  sms: '', // dans un vrai guide : le numéro de la boutique
  fin: '31 janvier'
};

window.HOTTO_PROFILS = [
  ['maman', 'Pour maman'], ['ado', 'Pour un ado'], ['collegue', 'Pour un collègue'],
  ['enfant', 'Pour les petits'], ['cosy', 'Pour qui a froid'], ['creatif', 'Pour un créatif']
];

window.HOTTO_PRODUITS = [
  { id: 'carnet', nom: 'Carnet toilé « Hiver »', prix: 14, pour: ['collegue', 'creatif', 'ado'], txt: 'Couverture en toile, 192 pages pointillées. Le carnet qu’on ose enfin commencer.', pict: 'carnet', c: '#2e5a47' },
  { id: 'bougie', nom: 'Bougie sapin & cèdre', prix: 18, pour: ['maman', 'collegue', 'cosy'], txt: 'Cire végétale, 40 heures. Sent la forêt sans aller dehors.', pict: 'bougie', c: '#c8963a' },
  { id: 'cartes', nom: 'Jeu « 52 questions »', prix: 12, pour: ['ado', 'collegue'], txt: '52 cartes pour faire parler toute la table après le dessert.', pict: 'cartes', c: '#b3322a' },
  { id: 'stickers', nom: 'Planche d’autocollants brodés', prix: 9, pour: ['enfant', 'ado'], txt: '8 écussons à coller sur un sac, une veste ou une trousse.', pict: 'stickers', c: '#d97b5f' },
  { id: 'mug', nom: 'Mug en grès émaillé', prix: 24, pour: ['maman', 'cosy', 'collegue'], txt: 'Tourné à la main, chacun est un peu différent. Va au lave-vaisselle.', pict: 'mug', c: '#5b7fa6' },
  { id: 'plume', nom: 'Stylo plume débutant', prix: 32, pour: ['creatif', 'ado'], txt: 'Livré avec 6 cartouches et une fiche pour apprendre à le tenir.', pict: 'plume', c: '#171411' },
  { id: 'puzzle', nom: 'Puzzle 500 pièces « Les toits »', prix: 29, pour: ['enfant', 'cosy', 'maman'], txt: 'Illustration originale, boîte en carton recyclé. Pour les après-midis de pluie.', pict: 'puzzle', c: '#8a6bb0' },
  { id: 'the', nom: 'Coffret 4 thés de Noël', prix: 38, pour: ['maman', 'cosy', 'collegue'], txt: 'Épices, agrumes, chocolat, menthe. 4 boîtes à garder après.', pict: 'the', c: '#a2523a' },
  { id: 'agenda', nom: 'Agenda 2027 relié main', prix: 45, pour: ['creatif', 'collegue', 'maman'], txt: 'Une semaine sur deux pages, papier 100 g qui ne bave pas.', pict: 'agenda', c: '#2e5a47' },
  { id: 'plaid', nom: 'Plaid en laine recyclée', prix: 69, pour: ['cosy', 'maman'], txt: '130 × 170 cm, tissé au Portugal. Le cadeau qu’on ne rend jamais.', pict: 'plaid', c: '#b3322a' },
  { id: 'lampe', nom: 'Lampe champignon', prix: 59, pour: ['ado', 'enfant', 'cosy'], txt: 'Lumière douce, rechargeable, 8 heures d’autonomie. Se pose partout.', pict: 'lampe', c: '#c8963a' },
  { id: 'aquarelle', nom: 'Coffret aquarelle 24 couleurs', prix: 54, pour: ['creatif', 'enfant'], txt: 'Godets en métal, deux pinceaux, un bloc de 12 feuilles.', pict: 'aquarelle', c: '#5b7fa6' }
];

window.HOTTO_BUDGETS = [
  ['petit', 'Moins de 20 €', function (p) { return p < 20; }],
  ['moyen', 'De 20 à 50 €', function (p) { return p >= 20 && p <= 50; }],
  ['grand', 'Plus de 50 €', function (p) { return p > 50; }]
];

/* Pictogrammes en argile (SVG), un par produit. */
window.HOTTO_PICT = (function () {
  var sh = '<ellipse cx="60" cy="104" rx="38" ry="7" fill="#000" opacity=".12"/>';
  return {
    carnet: sh + '<rect x="30" y="22" width="60" height="78" rx="6" fill="C"/><rect x="30" y="22" width="12" height="78" rx="4" fill="#000" opacity=".18"/><rect x="52" y="40" width="28" height="5" rx="2.5" fill="#fff" opacity=".7"/><rect x="80" y="22" width="5" height="44" fill="#f3d36b"/>',
    bougie: sh + '<rect x="34" y="46" width="52" height="54" rx="10" fill="C"/><rect x="34" y="58" width="52" height="16" fill="#fff" opacity=".55"/><path d="M60 22c7 9 8 15 0 22-8-7-7-13 0-22z" fill="#f0a13a"/><rect x="58.5" y="40" width="3" height="8" fill="#171411"/>',
    cartes: sh + '<rect x="26" y="30" width="46" height="66" rx="7" fill="#fffaf2" transform="rotate(-12 49 63)"/><rect x="46" y="26" width="46" height="66" rx="7" fill="C" transform="rotate(8 69 59)"/><text x="69" y="66" font-family="Anybody,sans-serif" font-weight="900" font-size="22" fill="#fff" text-anchor="middle" transform="rotate(8 69 59)">?</text>',
    stickers: sh + '<rect x="24" y="24" width="72" height="76" rx="8" fill="#fffaf2"/><circle cx="44" cy="46" r="11" fill="C"/><path d="M76 34l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#c8963a"/><path d="M36 72h20l-10 18z" fill="#2e5a47"/><circle cx="76" cy="78" r="11" fill="#5b7fa6"/>',
    mug: sh + '<path d="M82 52h6a12 12 0 0 1 0 24h-6" fill="none" stroke="C" stroke-width="8"/><rect x="30" y="36" width="54" height="64" rx="12" fill="C"/><rect x="30" y="36" width="54" height="12" rx="6" fill="#fff" opacity=".35"/><path d="M48 28c-4-6 4-8 0-14M62 28c-4-6 4-8 0-14" stroke="#bdb3a3" stroke-width="3" fill="none" stroke-linecap="round"/>',
    plume: sh + '<rect x="54" y="18" width="14" height="66" rx="7" fill="C" transform="rotate(30 61 51)"/><path d="M38 86l10-22 10 6z" fill="#c8963a"/><rect x="58" y="22" width="5" height="26" rx="2.5" fill="#c8963a" transform="rotate(30 61 51)"/>',
    puzzle: sh + '<path d="M28 30h26a8 8 0 1 1 12 0h26v26a8 8 0 1 0 0 12v28H28z" fill="C"/><path d="M28 64h64" stroke="#fff" stroke-width="3" opacity=".5"/><path d="M60 30v68" stroke="#fff" stroke-width="3" opacity=".5"/>',
    the: sh + '<rect x="26" y="40" width="68" height="60" rx="8" fill="C"/><rect x="26" y="40" width="68" height="14" rx="6" fill="#000" opacity=".15"/><rect x="34" y="62" width="22" height="30" rx="4" fill="#fffaf2" opacity=".85"/><rect x="64" y="62" width="22" height="30" rx="4" fill="#fffaf2" opacity=".85"/><path d="M60 40v-12M50 28h20" stroke="#c8963a" stroke-width="5" stroke-linecap="round"/>',
    agenda: sh + '<rect x="28" y="22" width="64" height="80" rx="6" fill="C"/><rect x="28" y="22" width="64" height="80" rx="6" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="2"/><text x="60" y="70" font-family="Anybody,sans-serif" font-weight="900" font-size="20" fill="#fffaf2" text-anchor="middle">2027</text><rect x="84" y="48" width="12" height="16" rx="3" fill="#c8963a"/>',
    plaid: sh + '<rect x="22" y="70" width="76" height="28" rx="12" fill="C"/><rect x="26" y="50" width="68" height="26" rx="11" fill="C"/><rect x="26" y="50" width="68" height="26" rx="11" fill="#fff" opacity=".18"/><rect x="30" y="30" width="60" height="24" rx="10" fill="C"/><rect x="30" y="30" width="60" height="24" rx="10" fill="#fff" opacity=".32"/><path d="M40 30v24M80 30v24M38 50v26M82 50v26M34 70v28M86 70v28" stroke="#fffaf2" stroke-width="3" opacity=".55"/>',
    lampe: sh + '<path d="M22 62c0-24 17-38 38-38s38 14 38 38z" fill="C"/><circle cx="46" cy="44" r="5" fill="#fff" opacity=".7"/><circle cx="70" cy="38" r="4" fill="#fff" opacity=".7"/><circle cx="80" cy="52" r="3.5" fill="#fff" opacity=".7"/><rect x="50" y="62" width="20" height="38" rx="8" fill="#efe6d6"/>',
    aquarelle: sh + '<rect x="20" y="38" width="80" height="52" rx="8" fill="#e7e1d6"/><g><circle cx="36" cy="56" r="8" fill="#b3322a"/><circle cx="56" cy="56" r="8" fill="#c8963a"/><circle cx="76" cy="56" r="8" fill="#2e5a47"/><circle cx="36" cy="76" r="8" fill="C"/><circle cx="56" cy="76" r="8" fill="#8a6bb0"/><circle cx="76" cy="76" r="8" fill="#171411"/></g><rect x="86" y="18" width="6" height="44" rx="3" fill="#a2523a" transform="rotate(20 89 40)"/>'
  };
})();
window.hottoPict = function (p) {
  return '<svg viewBox="0 0 120 112" aria-hidden="true">' + window.HOTTO_PICT[p.pict].replace(/="C"/g, '="' + p.c + '"') + '</svg>';
};
