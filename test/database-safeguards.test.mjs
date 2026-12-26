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
