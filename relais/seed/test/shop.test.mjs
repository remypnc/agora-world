import test from 'node:test';
import assert from 'node:assert/strict';
import { PRODUCTS, formatPrice } from '../shop.js';
test('prix au format français', () => assert.equal(formatPrice(24), '24,00 €'));
test('au moins deux produits fictifs', () => assert.ok(PRODUCTS.length >= 2));
