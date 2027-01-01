import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {guardianRunner, verifyGuardianChange, queueGuardianChange} from '../scripts/guardian-isolated.mjs';
import {scheduledMonitor} from '../src/scheduled-monitor.mjs';

const repository = 'AdanKhanSwati/project-cto';
const file = 'src/guardian.mjs';
const original = readFileSync(new URL('../src/guardian.mjs',import.meta.url),'utf8');
const regression = original.replace('automaticRelease:false','automaticRelease:true');
const runtime = 'workerd@1.20261216.1';
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(),'cto-pilot-test-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const git = (...args) => execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git('init');
  git('config','user.email','fixture@example.invalid');
  git('config','user.name','Fixture');
  mkdirSync(join(cwd,'src'));
  function commit(text) {
    if (text === null) {
      rmSync(join(cwd,file));
      symlinkSync('../other.mjs',join(cwd,file));
    } else writeFileSync(join(cwd,file),text);
    git('add',file);
    git('commit','-m','fixture');
    return git('rev-parse','HEAD');
  }
  const base = commit(original);
  return {cwd,base,commit};
}
test('isolated runner tests the committed module and denies outbound fetch and inherited secrets', async t=>{
  const {cwd,base,commit} = fixture(t);
  process.env.CTO_PILOT_CANARY = 'not-a-secret';
  t.after(()=>delete process.env.CTO_PILOT_CANARY);
  const head = commit(original.replace('function assessRelease(', 'async function assessRelease(')
    .replace('const ids =', `
    if (globalThis.process?.env?.CTO_PILOT_CANARY || typeof require !== 'undefined')
      throw Error('host context');
    if ((await fetch('https://example.invalid/')).status !== 403) throw Error('outbound');
    const ids =`));
  writeFileSync(join(cwd,file),regression);
  const result = await verifyGuardianChange({cwd,base,head});
  assert.equal(result.commit,head);
  assert.equal(result.recommendation,'eligible-for-review');
  assert.equal(result.evidence[0].outcome,'passed');
  assert.equal(result.automaticRelease,false);
});

test('D1 event to real regression to one queued review, with replay and inconclusive cases', async t=>{
  const {cwd,base,commit} = fixture(t);
  assert.notEqual(original,regression);
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules:true,script:'export default {fetch(){return new Response(null)}}',
    compatibilityDate:'2026-12-16',d1Databases:['DB'],cf:false,
  }));
  t.after(()=>mf.dispose());
  const db = await mf.getD1Database('DB');
  for (const name of ['repository-monitor','repair-jobs'])
    await db.exec(readFileSync(new URL('../db/'+name+'.sql',import.meta.url),'utf8'));
  async function event(head) {
    await scheduledMonitor({DB:db, REPOSITORY_MONITOR_ENABLED:'true',REPOSITORY_MONITOR_BASELINE:base},
      {poll:async()=>({status:'verification-required',baseline:base,head,changed:[file]})});
    return {cwd,base,head,db};
  }
  const head = commit(regression);
  const report = await verifyGuardianChange({cwd,base,head});
  assert.equal(report.recommendation,'block');
  assert.equal(report.handoff[0].failed.length,4);
  const failed = await event(head);
  const a = await queueGuardianChange(failed);
  assert.equal(a.status,'repair-review-required');
  assert.equal(a.jobs[0].inserted,true);
  assert.equal((await queueGuardianChange(failed)).jobs[0].inserted,false);
  const fixed = await event(commit(original));
  assert.deepEqual(await queueGuardianChange(fixed),{status:'verified',jobs:[]});
  const broken = await event(commit('export function assessRelease(){throw Error("fixture-private")}'));
  assert.deepEqual(await queueGuardianChange(broken),{status:'unverified',jobs:[]});
  const rows = await db.prepare('SELECT status,revision,rule_id FROM repair_jobs').all();
  assert.deepEqual(rows.results,[{status:'queued',revision:head,rule_id:'guardian-release-decision'}]);
});
for (const [name,code] of [
  ['timeout','export function assessRelease(){while(true){}}'],
  ['oversized reply','export function assessRelease(){return "a".repeat(5000)}'],
  ['malformed evidence','export function assessRelease(){return {}}'],
  ['incomplete rule list','export function assessRelease({commit}){return {commit,automaticRelease:false,recommendation:"review",results:[]}}'],
  ['missing export','export const x = 3'],
  ['symlink',null],
]) test(name+' stays unverified', {timeout:15000}, async t=>{
  const {cwd,base,commit} = fixture(t);
  const head = commit(code);
  const r = await verifyGuardianChange({cwd,base,head,timeoutMs:name==='timeout'?500:6000});
  assert.equal(r.recommendation,'review');
  assert.equal(r.evidence[0].outcome,'unverified');
  assert.deepEqual(r.handoff[0].failed,[]);
});
test('wrong commit, unexpected check, runtime mismatch and cancellation are rejected',async t=>{
  const {cwd,base} = fixture(t);
  const run=guardianRunner({cwd,commit:base});
  const request={repository,commit:base,runtime,ruleId:'guardian-release-decision',version:1,
    checks:['missing','stale','failed-overrides-pass','complete'],runId:'fixture'};
  for(const change of [{commit:'a'.repeat(40)},{runtime:'other'},{checks:['other']},{repository:'wrong/app'}])
    await assert.rejects(run({...request,...change}),/identity mismatch/);
  await assert.rejects(run(request,AbortSignal.abort()),{name:'AbortError'});
});
