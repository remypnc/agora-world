// Synthetic end-to-end delivery receipt. No network, real payment or premium asset.
import {accept} from './freelance-webhook-fixture.mjs';
import {decide} from './freelance-delivery-contract.mjs';
import {openLedger} from './freelance-delivery-ledger.mjs';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const secret='fixture-only-not-a-real-secret', now=1700000000;
const expected={currency:'usd',amount:1200,link:'plink_fixture'};
function ingest(path,raw,header){
  const verdict=accept(raw,header,secret,now,new Set(),decide,expected);
  if(verdict!=='eligible') return verdict;
  const event=JSON.parse(raw);
  const ledger=openLedger(path);
  try{return ledger.reserve(event.id,event.data.object.id);}finally{ledger.close();}
}
function recover(path,interrupt=false){
  const ledger=openLedger(path);
  try {
    const db=new DatabaseSync(path);
    try {
      db.exec("PRAGMA busy_timeout=5000; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS fixture_receipts(session_id TEXT PRIMARY KEY, artifact TEXT NOT NULL)");
      db.exec('BEGIN IMMEDIATE');
      try {
        const rows=db.prepare("SELECT session_id FROM reservations WHERE state='pending'").all();
        for(const row of rows){
          db.prepare("INSERT INTO fixture_receipts VALUES (?,?) ON CONFLICT DO NOTHING").run(row.session_id,'synthetic-demo-only');
          if(interrupt) throw new Error('simulated interruption');
          db.prepare("UPDATE reservations SET state='delivered' WHERE session_id=?").run(row.session_id);
        }
        db.exec('COMMIT'); return rows.length;
      }catch(e){db.exec('ROLLBACK');throw e;}
    }finally{db.close();}
  }finally{ledger.close();}
}
const dir=mkdtempSync(join(tmpdir(),'agora-e2e-')), path=join(dir,'fixture.sqlite');
try {
  const session={id:'cs_test_fixture',livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',amount_total:1200,payment_link:'plink_fixture'};
  const event={id:'evt_fixture',livemode:false,type:'checkout.session.completed',data:{object:session}};
  const send=(e,valid=true)=>{const raw=Buffer.from(JSON.stringify(e));const h='t='+now+',v1='+createHmac('sha256',secret).update(now+'.').update(raw).digest('hex');return ingest(path,raw,valid?h:'invalid');};
  assert.equal(send(event,false),'invalid-signature');
  assert.equal(send({...event,livemode:true}),'reject');
  assert.equal(send({...event,data:{object:{...session,payment_status:'unpaid'}}}),'reject');
  assert.equal(send(event),'reserved');
  assert.equal(send(event),'duplicate');
  assert.equal(send({...event,id:'evt_other'}),'duplicate');
  assert.throws(()=>recover(path,true),/simulated interruption/);
  let db=new DatabaseSync(path);
  assert.equal(db.prepare('SELECT count(*) AS n FROM fixture_receipts').get().n,0);
  assert.equal(db.prepare('SELECT state FROM reservations').get().state,'pending');db.close();
  assert.equal(recover(path),1);
  assert.equal(recover(path),0);
  db=new DatabaseSync(path);
  assert.equal(db.prepare('SELECT count(*) AS n FROM fixture_receipts').get().n,1);
  assert.equal(db.prepare('SELECT state FROM reservations').get().state,'delivered');db.close();
  console.log('End-to-end fixture assertions passed: 13');
}finally{rmSync(dir,{recursive:true,force:true});}
