import { revisionDiff } from './guardian-review.mjs';
import { assessRelease } from '../src/guardian.mjs';

const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 500;

// Internal API only. Supply the policy and runner from outside the candidate checkout.
// The runner must independently identify the tested checkout and enforce isolation.
export async function verifyRevision({ repository, policy, run, timeoutMs = 60000, ...revision }) {
  if (!label(repository) || policy?.repository !== repository || typeof run !== 'function' ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2147483647)
    throw Error('Invalid verifier configuration');
  const rules = structuredClone(policy.rules);
  const { base, commit, changed } = revisionDiff(revision);
  assessRelease({ rules, commit, changed });
  for (const rule of rules) {
    if (![rule.impact, rule.repair, rule.runtime].every(label) ||
        !Array.isArray(rule.checks) || !rule.checks.length || !rule.checks.every(label) ||
        new Set(rule.checks).size !== rule.checks.length) throw Error('Invalid check policy');
  }
  const evidence = [], handoff = [];
  for (const rule of rules) {
    const request = Object.freeze({ repository, commit, ruleId: rule.id, version: rule.version,
      runtime: rule.runtime, runId: crypto.randomUUID(), checks: Object.freeze(rule.checks) });
    const controller = new AbortController();
    let timer, report;
    try {
      const deadline = new Promise(resolve => {
        timer = setTimeout(() => { resolve(null); controller.abort(); }, timeoutMs);
      });
      report = await Promise.race([run(request, controller.signal), deadline]);
    } catch {
      // A runner crash is inconclusive. Do not expose runner logs or credentials.
    } finally {
      clearTimeout(timer);
    }
    const bound = ['repository','commit','ruleId','version','runtime','runId']
      .every(key => report?.[key] === request[key]);
    const rows = bound && Array.isArray(report.results) ? report.results : [];
    const failed = rule.checks.filter(id => rows.some(row => row?.id === id && row.status === 'failed'));
    const complete = rows.length === rule.checks.length &&
      rule.checks.every(id => rows.some(row => row?.id === id && row.status === 'passed'));
    const outcome = failed.length ? 'failed' : complete ? 'passed' : 'unverified';
    evidence.push({ ruleId: rule.id, version: rule.version, commit, runId: request.runId, outcome });
    if (outcome !== 'passed') handoff.push({ ruleId: rule.id, impact: rule.impact, failed,
      action: failed.length ? rule.repair : 'Obtain a complete trusted run for this revision.',
      rerun: rule.checks });
  }
  const assessment = assessRelease({ rules, commit, changed, evidence });
  return { repository, base, changedCount: changed.length, ...assessment, evidence, handoff };
}
