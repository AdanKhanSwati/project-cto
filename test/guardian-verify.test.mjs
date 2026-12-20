import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyRevision } from '../scripts/guardian-verify.mjs';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

const cwd = mkdtempSync(join(tmpdir(), 'guardian-'));
test.after(() => rmSync(cwd, {recursive:true, force:true}));
const git = (...args) => execFileSync('git',args,{cwd});
git('init','-q');
for (const content of ['first','second']) {
  writeFileSync(join(cwd,'app'),content);
  git('add','app');
  git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm',content);
}
const repository='example/app';
const rule={id:'order',version:2,priority:'critical',paths:['app'],runtime:'jvm',
  checks:['create','cancel'],impact:'Orders may be lost.',repair:'Restore order handling.'};
const policy={repository,rules:[rule]};
const check=(run,extra={})=>verifyRevision({cwd,base:'HEAD~1',head:'HEAD',repository,policy,run,...extra});
const pass = req => ({...req,results:req.checks.map(id=>({id,status:'passed'}))});

test('complete checks allow human review only',async()=>{
  const r=await check(pass);
  assert.equal(r.recommendation,'eligible-for-review');
  assert.equal(r.results[0].affected,true);
  assert.equal(r.automaticRelease,false);
  assert.deepEqual(r.handoff,[]);
});
test('a failure overrides duplicate passes and provides repair guidance',async()=>{
  const r=await check(req=>({...req,results:[...pass(req).results,{id:'create',status:'failed'}]}));
  assert.equal(r.recommendation,'block');
  assert.deepEqual(r.handoff,[{ruleId:rule.id,impact:rule.impact,failed:['create'],action:rule.repair,rerun:rule.checks}]);
});
for(const key of ['repository','commit','ruleId','version','runtime','runId']){
  test('reject mismatched '+key,async()=>{
    assert.equal((await check(req=>({...pass(req),[key]:'wrong'}))).recommendation,'review');
  });
}
test('incomplete, duplicated, skipped or unexpected results cannot pass',async()=>{
  const a={id:'create',status:'passed'}, b={id:'cancel',status:'passed'};
  for(const results of [[],[a],[a,a],[a,b,b],[a,{...b,status:'skipped'}],[a,b,null]]){
    assert.equal((await check(req=>({...req,results}))).recommendation,'review');
  }
});
test('runner errors and timeouts are inconclusive',async()=>{
  let aborted=false;
  const r=await check((req,signal)=>new Promise(()=>signal.addEventListener('abort',()=>{aborted=true})),{timeoutMs:10});
  assert.equal(aborted,true);
  assert.equal(r.recommendation,'review');
  assert.equal((await check(()=>{throw Error('private')})).recommendation,'review');
});
test('invalid policy rejected before running checks',async()=>{
  await assert.rejects(check(pass,{repository:'different'}),/configuration/);
  await assert.rejects(check(pass,{policy:{repository,rules:[{...rule,checks:[]}]}}),/policy/);
});
