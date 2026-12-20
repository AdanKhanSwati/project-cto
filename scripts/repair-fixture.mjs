import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {proposeTestRepair} from '../src/repair.mjs';
import {verifyRepair} from '../src/verification.mjs';
// Internal fixture only. Never accept external repository paths or commands.
assert.equal(process.argv[2], '--approve-internal-fixture');
const dir=mkdtempSync(join(tmpdir(),'cto-fixture-'));
try {
 const manifest='{"name":"internal-fixture","private":true}\n';
 const testPath='test/app.test.mjs';
 const testSource="import test from 'node:test';\nimport assert from 'node:assert/strict';\ntest('fixture arithmetic',()=>assert.equal(2+2,4));\n";
 mkdirSync(join(dir,'test')); writeFileSync(join(dir,testPath),testSource); writeFileSync(join(dir,'package.json'),manifest);
 const run=()=>spawnSync('npm',['test'],{cwd:dir,encoding:'utf8',timeout:15000,maxBuffer:65536,env:{PATH:process.env.PATH,HOME:dir,CI:'true',npm_config_offline:'true',npm_config_cache:join(dir,'.cache')}});
 const before=run(); assert.ifError(before.error); assert.equal(before.status,1); assert.match(before.stderr,/Missing script: ["']test["']/);
 const current={manifest:readFileSync(join(dir,'package.json'),'utf8'),testPath,testSource:readFileSync(join(dir,testPath),'utf8')};
 const proposal=proposeTestRepair(current); const verified=verifyRepair(proposal,current); assert.equal(verified.status,'static-check-passed');
 writeFileSync(join(dir,'package.json'),verified.replacement);
 const after=run(); assert.ifError(after.error); assert.equal(after.status,0); assert.match(after.stdout,/# pass 1\b/); assert.match(after.stdout,/# fail 0\b/);
 assert.equal(readFileSync(join(dir,testPath),'utf8'),testSource);
 console.log(JSON.stringify({scope:'internal-fixture-only',rule:proposal.rule,baseline:'missing-test-command',after:'one-test-passed',testSourceUnchanged:true}));
} finally {rmSync(dir,{recursive:true,force:true});}
