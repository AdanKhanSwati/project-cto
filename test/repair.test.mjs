import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeTestRepair,validateTestRepair} from '../src/repair.mjs';
const input={manifest:'{"name":"example","scripts":{"build":"echo build"}}',testPath:'test/app.test.mjs',testSource:"import test from 'node:test';\n"};
test('proposes bounded test script without overwriting existing scripts',()=>{
 const p=proposeTestRepair(input); assert.equal(p.status,'approval-required');
 assert.deepEqual(JSON.parse(p.replacement).scripts,{build:'echo build',test:'node --test test/app.test.mjs'});
 assert.equal(validateTestRepair(p,input).runtimeVerification,'not-run');
});
test('rejects stale or tampered proposals',()=>{
 const p=proposeTestRepair(input);
 for(const q of [{...p,replacement:'{}'},{...p,path:'other.json'}]) assert.equal(validateTestRepair(q,input).status,'rejected');
 assert.equal(validateTestRepair(p,{...input,manifest:'{}'}).status,'rejected');
 assert.equal(validateTestRepair(p,{...input,testSource:input.testSource+'\n'}).status,'rejected');
});
test('rejects unsafe paths, existing scripts and malformed manifests',()=>{
 for(const x of [{testPath:'test/../app.test.mjs'},{testPath:'test/a;evil.test.mjs'},{manifest:'{"scripts":{"pretest":"echo x"}}'},{manifest:'{"scripts":{"test":"existing"}}'},{manifest:'null'},{testSource:'// no test'}]) assert.equal(proposeTestRepair({...input,...x}),null);
});
