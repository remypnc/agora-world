// Offline fixture only. Never connect this to a live webhook.
import {createHmac,timingSafeEqual} from 'node:crypto';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
export function verify(raw, header, secret, now) {
  if (!Buffer.isBuffer(raw) || typeof header !== 'string' || !secret || !Number.isSafeInteger(now)) return false;
  const fields=header.split(',').map(x=>x.trim().split('='));
  const ts=fields.filter(x=>x[0]==='t');
  if(ts.length!==1 || !/^\d+$/.test(ts[0][1]??'')) return false;
  const t=Number(ts[0][1]);
  if(!Number.isSafeInteger(t)||Math.abs(now-t)>300) return false;
  const mac=createHmac('sha256',secret).update(`${ts[0][1]}.`).update(raw).digest();
  return fields.some(([k,v])=>k==='v1' && /^[a-f0-9]{64}$/i.test(v??'') && timingSafeEqual(mac,Buffer.from(v,'hex')));
}
export function accept(raw,header,secret,now,seen,decide,expected){
  if(!verify(raw,header,secret,now)) return 'invalid-signature';
  let e; try{e=JSON.parse(raw.toString('utf8'));}catch{return 'invalid-json';}
  if(!e || e.livemode!==false || !['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(e.type) || typeof e.id!=='string' || !e.id.startsWith('evt_')) return 'reject';
  if(seen.has(e.id)) return 'duplicate';
  const result=decide(e.data?.object,expected,seen);
  if(result==='eligible'){seen.add(e.id);seen.add(e.data.object.id);}
  return result;
}
export async function selfTest(){
  const {decide}=await import('./freelance-delivery-contract.mjs');
  const secret='fixture-only-not-a-real-secret', now=1700000000;
  const expected={currency:'usd',amount:1200,link:'plink_fixture'};
  const session={id:'cs_test_fixture',livemode:false,mode:'payment',status:'complete',payment_status:'paid',currency:'usd',amount_total:1200,payment_link:'plink_fixture'};
  const event={id:'evt_fixture',livemode:false,type:'checkout.session.completed',data:{object:session}};
  const raw=Buffer.from(JSON.stringify(event));
  const sign=(b,t=now)=>`t=${t},v1=${createHmac('sha256',secret).update(`${t}.`).update(b).digest('hex')}`;
  const h=sign(raw), seen=new Set();
  assert.equal(verify(raw,h,secret,now),true);
  assert.equal(verify(Buffer.concat([raw,Buffer.from(' ')]),h,secret,now),false);
  assert.equal(verify(raw,h,'wrong',now),false);
  assert.equal(verify(raw,sign(raw,now-301),secret,now),false);
  assert.equal(verify(raw,sign(raw,now+301),secret,now),false);
  assert.equal(verify(raw,h+',t='+now,secret,now),false);
  assert.equal(verify(raw,`t=${now},v1=bad`,secret,now),false);
  assert.equal(verify(raw,h+',v1=bad',secret,now),true);
  assert.equal(accept(raw,h,secret,now,seen,decide,expected),'eligible');
  assert.equal(accept(raw,h,secret,now,seen,decide,expected),'duplicate');
  const check=(e)=>{const b=Buffer.from(JSON.stringify(e));return accept(b,sign(b),secret,now,seen,decide,expected);};
  assert.equal(check({...event,id:'evt_second'}),'duplicate');
  assert.equal(check({...event,id:'evt_live',livemode:true}),'reject');
  assert.equal(check({...event,id:'evt_unpaid',data:{object:{...session,id:'cs_test_unpaid',payment_status:'unpaid'}}}),'reject');
  const bad=Buffer.from('{');assert.equal(accept(bad,sign(bad),secret,now,seen,decide,expected),'invalid-json');
  console.log('Webhook fixture assertions passed: 14');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await selfTest();
