// Offline prototype: durable reservation, not proof of actual delivery.
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export function openLedger(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS reservations(event_id TEXT PRIMARY KEY, session_id TEXT NOT NULL UNIQUE, state TEXT NOT NULL DEFAULT \'pending\')');
  const insert = db.prepare('INSERT INTO reservations(event_id,session_id) VALUES (?,?) ON CONFLICT DO NOTHING');
  return {
    // Call only after signature and checkout contract validation.
    reserve(eventId, sessionId) {
      if (typeof eventId !== 'string' || !/^evt_[A-Za-z0-9_]+$/.test(eventId) || typeof sessionId !== 'string' || !/^cs_test_[A-Za-z0-9_]+$/.test(sessionId)) return 'reject';
      return insert.run(eventId,sessionId).changes === 1 ? 'reserved' : 'duplicate';
    },
    pending() { return db.prepare("SELECT event_id,session_id FROM reservations WHERE state='pending' ORDER BY event_id").all(); },
    close() { db.close(); }
  };
}
const self = fileURLToPath(import.meta.url);
if (process.argv[1] === self && process.argv[2] === '--worker') {
  const ledger = openLedger(process.argv[3]);
  console.log(ledger.reserve(process.argv[4],process.argv[5])); ledger.close();
} else if (process.argv[1] === self) {
  const dir = mkdtempSync(join(tmpdir(),'agora-ledger-')); const path = join(dir,'test.sqlite');
  try {
    let ledger = openLedger(path);
    assert.equal(ledger.reserve('evt_a','cs_test_a'),'reserved');
    assert.equal(ledger.reserve('evt_a','cs_test_b'),'duplicate');
    assert.equal(ledger.reserve('evt_b','cs_test_a'),'duplicate');
    assert.equal(ledger.reserve('evt_live','cs_live_a'),'reject');
    ledger.close(); ledger = openLedger(path);
    assert.equal(ledger.reserve('evt_a','cs_test_a'),'duplicate');
    assert.equal(ledger.pending().length,1); ledger.close();
    const worker = i => new Promise((resolve,reject)=>{
      const p=spawn(process.execPath,[self,'--worker',path,`evt_race_${i}`,'cs_test_race']); let out='';
      p.stdout.on('data',b=>out+=b); p.on('error',reject); p.on('close',code=>code===0?resolve(out.trim()):reject(new Error(`worker exit ${code}`)));
    });
    const results=await Promise.all(Array.from({length:8},(_,i)=>worker(i)));
    assert.equal(results.filter(x=>x==='reserved').length,1);
    assert.equal(results.filter(x=>x==='duplicate').length,7);
    ledger=openLedger(path); assert.equal(ledger.pending().length,2); ledger.close();
    console.log('Ledger assertions passed: 9 (8 concurrent processes)');
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
