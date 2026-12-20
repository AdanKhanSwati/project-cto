import test from 'node:test';
import assert from 'node:assert/strict';
import {proposeManifestRepair,verifyRepair,compareVerification} from '../src/verification.mjs';
import {proposeTestRepair} from '../src/repair.mjs';
test('BOM repair preserves every remaining byte and rejects stale input',()=>{
 const manifest='\uFEFF{"name":"example"}\n'; const p=proposeManifestRepair(manifest);
 assert.equal(verifyRepair(p,{manifest}).replacement,manifest.slice(1));
 assert.equal(verifyRepair(p,{manifest:manifest+' '}).status,'rejected');
 assert.equal(verifyRepair({...p,replacement:'{}'},{manifest}).status,'rejected');
 assert.equal(proposeManifestRepair('\uFEFFnull'),null);
});
test('existing test repair remains static only',()=>{
 const current={manifest:'{}',testPath:'test/app.test.mjs',testSource:"import test from 'node:test';"};
 assert.equal(verifyRepair(proposeTestRepair(current),current).runtimeVerification,'not-run');
});
test('comparison rejects missing tests, timeout and invalid counts',()=>{
 const before={status:'failed',passed:2,failed:1};
 assert.equal(compareVerification(before,{status:'passed',passed:3,failed:0}).status,'reported-improvement');
 assert.equal(compareVerification(before,{status:'passed',passed:2,failed:0}).status,'regression-or-unresolved');
 assert.equal(compareVerification(before,{status:'timeout',passed:0,failed:0}).status,'inconclusive');
 assert.equal(compareVerification(before,{status:'passed',passed:0,failed:0}).status,'inconclusive');
});
