import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,renameSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {reviewRevision} from '../scripts/guardian-review.mjs';
test('real revision comparison detects removed protected path and never invents evidence',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'cto-review-'));
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
 try {
 git('init','-q');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
 writeFileSync(join(cwd,'booking.js'),'export const booking=true;');git('add','.');git('commit','-qm','baseline');
 renameSync(join(cwd,'booking.js'),join(cwd,'replacement.js'));git('add','-A');git('commit','-qm','rename');
 const rules=[{id:'booking',version:1,priority:'critical',paths:['booking.js']}];
 const r=reviewRevision({cwd,base:'HEAD~1',head:'HEAD',rules});
 assert.equal(r.results[0].affected,true);assert.equal(r.recommendation,'review');assert.equal(r.verification,'not-run');assert.equal(r.changedCount,2);assert.equal(r.handoff.length,1);assert.equal(r.automaticRelease,false);
 assert.throws(()=>reviewRevision({cwd,base:'--help',head:'HEAD',rules}));
 } finally {rmSync(cwd,{recursive:true,force:true});}
});
