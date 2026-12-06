// Données fictives.
export const PRODUCTS = [
  { name: 'Thé fumé', price: 24 },
  { name: 'Figue noire', price: 26 },
];
export const formatPrice = (n) => n.toFixed(2).replace('.', ',') + ' €';
if (typeof document !== 'undefined') {
  document.getElementById('products').innerHTML = PRODUCTS.map((p) => '<li><span>' + p.name + '</span><b>' + formatPrice(p.price) + '</b></li>').join('');
}
