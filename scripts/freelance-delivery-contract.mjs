// Offline synthetic checkout delivery contract; no Stripe calls or premium content.
import assert from 'node:assert/strict';
export function decide(session, expected, delivered = new Set()) {
  if (!session || session.livemode !== false || session.mode !== 'payment' ||
      session.status !== 'complete' || session.payment_status !== 'paid' ||
      session.currency !== expected.currency || session.amount_total !== expected.amount ||
      session.payment_link !== expected.link || typeof session.id !== 'string' ||
      !session.id.startsWith('cs_test_') || session.id.length <= 8) return 'reject';
  if (delivered.has(session.id)) return 'duplicate';
  return 'eligible';
}
const expected = {currency:'usd',amount:1200,link:'plink_fixture'};
const valid = {id:'cs_test_fixture',livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',amount_total:1200,payment_link:'plink_fixture'};
export function selfTest() {
  assert.equal(decide(valid,expected),'eligible');
  for (const patch of [{livemode:true},{payment_status:'unpaid'},{status:'open'},{currency:'eur'},{amount_total:1},{payment_link:'other'},{id:'cs_live_fixture'},{id:'cs_test_'},{id:'csXtestXfixture'},{mode:'subscription'}]) assert.equal(decide({...valid,...patch},expected),'reject');
  assert.equal(decide(null,expected),'reject');
  assert.equal(decide(valid,expected,new Set([valid.id])),'duplicate');
  return 13;
}
// This is a decision contract, not a webhook. Production requires verified Stripe
// signatures, server-side session retrieval, durable atomic idempotency and private delivery.
console.log('Synthetic assertions passed:',selfTest());
