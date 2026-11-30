// Read-only checkout preflight. Node 18+. No purchases, credentials or customer data.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
export function inspect(html, expected) {
  const links = [...html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&'));
  const checkout = links.some(x=>x===expected);
  const manual = /(?:2|deux)\s+jours\s+ouvr[ée]s|livraison\s+manuelle/i.test(html);
  return {checkout, manual, automaticDeliveryVerified:false};
}
export async function preflight(fetcher=fetch) {
  const landing='https://kit-freelance-okeysho.vercel.app';
  const checkout='https://buy.stripe.com/dRm4gr89T9ataxM0iL9fW00';
  const page=await fetcher(landing,{signal:AbortSignal.timeout(15000)});
  if(!page.ok) throw Error('Landing HTTP '+page.status);
  const result=inspect(await page.text(),checkout);
  const payment=await fetcher(checkout,{redirect:'follow',signal:AbortSignal.timeout(15000)});
  return {...result,checkoutHttp:payment.status,checkoutReachable:payment.ok,readyForPromotion:false};
}
export function selfTest(){
  const url='https://buy.stripe.com/example';
  assert.deepEqual(inspect('<a href="'+url+'">Acheter</a> Livraison sous deux jours ouvrés',url),{checkout:true,manual:true,automaticDeliveryVerified:false});
  assert.equal(inspect('<a href="'+url+'.evil">Acheter</a>',url).checkout,false);
  assert.equal(inspect('Livraison immédiate',url).automaticDeliveryVerified,false);
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  selfTest();
  if(process.argv.includes('--self-test')) console.log('3 assertions passed');
  else preflight().then(r=>{console.log(JSON.stringify(r,null,2));process.exitCode=r.checkout&&r.checkoutReachable?0:1;}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
