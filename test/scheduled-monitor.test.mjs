import test from 'node:test';
import assert from 'node:assert/strict';
import {scheduledMonitor} from '../src/scheduled-monitor.mjs';
const baseline='a'.repeat(40),head='b'.repeat(40);
test('disabled monitor never polls',async()=>assert.deepEqual(await scheduledMonitor({}, {poll:()=>assert.fail()}),{status:'disabled'}));
test('missing approved baseline fails closed',async()=>assert.rejects(()=>scheduledMonitor({REPOSITORY_MONITOR_ENABLED:'true'},{poll:()=>assert.fail()})));
test('unchanged head requires no database write',async()=>assert.deepEqual(await scheduledMonitor({REPOSITORY_MONITOR_ENABLED:'true',REPOSITORY_MONITOR_BASELINE:baseline},{poll:async()=>({status:'unchanged'})}),{status:'unchanged'}));
test('duplicate observations use same key and conflict-safe insert',async()=>{const keys=new Set();const DB={prepare(sql){assert.match(sql,/ON CONFLICT\(event_key\) DO NOTHING/);return {bind(key){return {async run(){const changes=keys.has(key)?0:1;keys.add(key);return {success:true,meta:{changes}};}};}};}};const env={DB,REPOSITORY_MONITOR_ENABLED:'true',REPOSITORY_MONITOR_BASELINE:baseline};const opts={poll:async()=>({status:'verification-required',baseline,head,changed:['src/a.mjs']})};assert.equal((await scheduledMonitor(env,opts)).inserted,true);assert.equal((await scheduledMonitor(env,opts)).inserted,false);});
