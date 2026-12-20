import test from 'node:test';
import assert from 'node:assert/strict';
import {renderGuardian} from '../src/guardian-panel.mjs';
test('empty records do not imply healthy software',()=>{
 const html=renderGuardian([],[],[]);
 assert.match(html,/Not verified/);
 assert.match(html,/No recorded incidents/);
 assert.match(html,/Approval actions are not enabled/);
});
const rule={id:'booking',version:2,priority:'critical'};
const event=(version)=>({kind:'assessment',created_at:'2026-12-20',payload_json:JSON.stringify({commit:'a'.repeat(40),recommendation:'block',results:[{ruleId:'booking',version,status:'failed'}]})});
test('stale rule evidence is not current',()=>assert.match(renderGuardian([rule],[event(1)],[]),/Not verified/));
test('failed current rule displays repair requirement',()=>assert.match(renderGuardian([rule],[event(2)],[]),/Changes require repair/));
test('untrusted labels are escaped',()=>assert.ok(!renderGuardian([{...rule,id:'<script>'}],[],[]).includes('<script>')));
