import test from 'node:test';
import assert from 'node:assert/strict';
import {safeguards} from '../scripts/database-safeguards.mjs';
test('detect trigger and lock without claiming verification',()=>{
 const r=safeguards(['001.sql'],()=> 'CREATE TRIGGER guard BEFORE INSERT ON bookings FOR EACH ROW EXECUTE FUNCTION check_booking(); SELECT 1 FROM customers FOR UPDATE;');
 assert.equal(r.evidence.length,2);
 assert.equal(r.evidence[0].table,'bookings');
 assert.equal(r.evidence[0].function,'check_booking');
 assert.ok(r.evidence.every(e=>e.verification==='not-run'));
});
test('ignore commented trigger and report unreadable migrations',()=>{
 const r=safeguards(['a.sql','b.sql'],f=>{if(f==='b.sql')throw Error();return '-- SELECT 1 FOR UPDATE';});
 assert.deepEqual(r.evidence,[]);
 assert.deepEqual(r.skipped,['b.sql']);
});

import {combine} from '../scripts/cross-platform-impact.mjs';
test('trigger edit reaches SQL caller and mobile client without clearing triage',()=>{
 const route='app/api/items/route.ts';
 const sources={
  'app/Client.kt':'val url="/api/items"',
  [route]:'export function POST(){return sql`INSERT INTO items VALUES (1)`}',
  'guard.sql':'CREATE TRIGGER check_item BEFORE INSERT ON public.Items FOR EACH ROW EXECUTE FUNCTION validate_item();',
  'other.sql':'SELECT 1 FOR UPDATE;'
 };
 const r=combine(Object.keys(sources),f=>sources[f],['guard.sql']);
 assert.deepEqual(r.impact.affected,['app/Client.kt',route,'guard.sql']);
 const issue=r.backend.diagnosis.issues.find(i=>i.evidence.file===route);
 assert.equal(issue.status,'needs-verification');
 assert.equal(issue.fileTriggerCandidates.length,1);
 assert.equal(issue.fileTriggerCandidates[0].verification,'not-run');
 assert.ok(issue.affectedFiles.includes('app/Client.kt'));
 assert.equal(r.backend.diagnosis.complete,false);
});
test('unrelated triggers and standalone lock candidates create no links',()=>{
 const files={'a.ts':'sql`SELECT * FROM users`','g.sql':'SELECT 1 FOR UPDATE; CREATE TRIGGER g BEFORE INSERT ON items FOR EACH ROW EXECUTE FUNCTION guard();'};
 const r=combine(Object.keys(files),f=>files[f],['g.sql']);
 assert.deepEqual(r.triggerEdges,[]);
 assert.deepEqual(r.impact.affected,['g.sql']);
 assert.equal(r.databaseSafeguards.evidence.length,2);
});
