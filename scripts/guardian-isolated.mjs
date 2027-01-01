// Internal pilot only. Run from a trusted installation against a separate, trusted Git object store.
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import workerd from 'workerd';
import { verifyRevision } from './guardian-verify.mjs';
import { queueVerifiedIncidents } from './monitor-queue.mjs';

const repository = 'AdanKhanSwati/project-cto';
const runtime = 'workerd@1.20261216.1';
const source = 'src/guardian.mjs';
const sha = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
const rule = {
  id: 'guardian-release-decision', version: 1, priority: 'critical', paths: [source],
  runtime, impact: 'A release could bypass required human review.',
  repair: 'Restore evidence checks and require human review.',
  checks: ['missing', 'stale', 'failed-overrides-pass', 'complete'],
};
const policy = {repository, rules: [rule]};

// The expected outputs stay in the host, outside the candidate runtime.
function cases(commit) {
  const booking = {id: 'booking', priority: 'critical', version: 1, paths: ['booking.js']};
  const passed = {ruleId: 'booking', version: 1, commit, runId: 'fixture', outcome: 'passed'};
  const other = (commit[0] === 'a' ? 'b' : 'a') + commit.slice(1);
  return [
    [[], 'unverified', 'review'],
    [[{...passed, commit: other}], 'unverified', 'review'],
    [[passed, {...passed, outcome: 'failed'}], 'failed', 'block'],
    [[passed], 'passed', 'eligible-for-review'],
  ].map(([evidence, status, recommendation]) => ({
    input: {commit, rules: [booking], changed: ['booking.js'], evidence},
    expected: {commit, results: [{ruleId: 'booking', version: 1, priority: 'critical', affected: true, status}],
      recommendation, automaticRelease: false},
  }));
}

function moduleAt(cwd, commit) {
  const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], {
    cwd, encoding: 'utf8', timeout: 3000, maxBuffer: 128 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
    env: {PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_NO_LAZY_FETCH: '1', GIT_TERMINAL_PROMPT: '0'},
  });
  if (!sha(commit) || git('cat-file','-t',commit).trim() !== 'commit') throw Error('Invalid revision');
  const item = git('ls-tree', '-z', commit, '--', source);
  const match = /^100(?:644|755) blob ([0-9a-f]{40})\tsrc\/guardian\.mjs\0$/.exec(item);
  if (!match) throw Error('Expected a regular module');
  const blob = git('cat-file', 'blob', match[1]);
  if (blob.includes('\uFFFD') || blob.includes('\0')) throw Error('Invalid source encoding');
  return blob;
}

function launch(dir, signal, timeoutMs) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const child = spawn(workerd.default, ['test','check.capnp','probe:*'], {
      cwd: dir, env: {}, stdio: 'ignore',
    });
    let stopped = false;
    const stop = () => { stopped = true; child.kill('SIGKILL'); };
    const timer = setTimeout(stop, timeoutMs);
    signal?.addEventListener('abort', stop, {once: true});
    child.once('error', () => { stopped = true; });
    child.once('close', code => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      if (stopped || code !== 0) reject(Error('Incomplete execution'));
      else resolve();
    });
  });
}

const entry = `import { assessRelease } from './candidate.mjs';
export default { async fetch(req) { return Response.json(await assessRelease(await req.json())); } };`;

function wellFormed(row, commit) {
  const item = row?.results?.[0];
  return row?.commit === commit && typeof row.automaticRelease === 'boolean' &&
    ['review','block','eligible-for-review'].includes(row.recommendation) &&
    Array.isArray(row.results) && row.results.length === 1 && item?.ruleId === 'booking' &&
    item.version === 1 && item.priority === 'critical' && typeof item.affected === 'boolean' &&
    ['passed','failed','unverified'].includes(item.status);
}

export function guardianRunner({cwd, commit, timeoutMs = 6000}) {
  if (!sha(commit) || typeof cwd !== 'string' || !cwd ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000)
    throw Error('Invalid runner configuration');
  return async (request, signal) => {
    if (request.repository !== repository || request.commit !== commit || request.ruleId !== rule.id ||
        request.version !== rule.version || request.runtime !== runtime ||
        !isDeepStrictEqual(request.checks, rule.checks) || !request.runId ||
        'workerd@' + workerd.version !== runtime) throw Error('Runner identity mismatch');
    const report = {...request};
    signal?.throwIfAborted();
    const module = moduleAt(cwd, commit);
    const checks = cases(commit);
    const dir = mkdtempSync(join(tmpdir(), 'cto-guardian-'));
    try {
      mkdirSync(join(dir, 'out'), {mode: 0o700});
      for (const name of ['check.capnp', 'probe.mjs'])
        copyFileSync(new URL('./isolation/' + name, import.meta.url), join(dir, name));
      writeFileSync(join(dir, 'entry.mjs'), entry);
      writeFileSync(join(dir, 'candidate.mjs'), module);
      writeFileSync(join(dir, 'inputs.json'), JSON.stringify(checks.map(x => x.input)));
      await launch(dir, signal, timeoutMs);
      signal?.throwIfAborted();
      const rows = JSON.parse(readFileSync(join(dir,'out','result.json'), 'utf8'));
      if (!Array.isArray(rows) || rows.length !== checks.length ||
          !rows.every(row => wellFormed(row, commit)))
        throw Error('Malformed response');
      return {...report, results: checks.map((check, i) => ({
        id: rule.checks[i], status: isDeepStrictEqual(rows[i], check.expected) ? 'passed' : 'failed',
      }))};
    } finally {
      rmSync(dir, {recursive: true, force: true});
    }
  };
}

function config({cwd, base, head, timeoutMs}) {
  if (!sha(base) || !sha(head) || base === head) throw Error('Two distinct full commit IDs required');
  return {repository, policy, cwd, base, head, run: guardianRunner({cwd,commit:head,timeoutMs})};
}
export function verifyGuardianChange(options) {
  return verifyRevision(config(options));
}

// Host must approve this specific event. Only a confirmed failure can enter the review queue.
export function queueGuardianChange({db, ...options}) {
  const {base,head,cwd,policy,run} = config(options);
  const eventKey = JSON.stringify([repository,'main',base,head]);
  return queueVerifiedIncidents({db,eventKey,cwd,policy,run});
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [cwd,base,head] = process.argv.slice(2);
    const result = await verifyGuardianChange({cwd,base,head});
    console.log(JSON.stringify(result,null,2));
    process.exitCode = result.recommendation === 'eligible-for-review' ? 0 :
      result.recommendation === 'block' ? 1 : 2;
  } catch {
    console.error('Verification unavailable. Supply a trusted Git directory and two distinct full commit IDs.');
    process.exitCode = 2;
  }
}
