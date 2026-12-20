import { createHash } from 'node:crypto';
import { validateTestRepair } from './repair.mjs';
const hash = s => createHash('sha256').update(s).digest('hex');
// A second bounded repair: remove a UTF-8 BOM from an otherwise valid JSON manifest.
export function proposeManifestRepair(manifest) {
  if (typeof manifest !== 'string' || manifest.length > 262144 || !manifest.startsWith('\uFEFF')) return null;
  const replacement = manifest.slice(1);
  try { const p = JSON.parse(replacement); if (!p || typeof p !== 'object' || Array.isArray(p)) return null; } catch { return null; }
  return {version:1,rule:'manifest-bom',path:'package.json',baseHash:hash(manifest),replacement,status:'approval-required',verification:'not-run'};
}
export function verifyRepair(proposal, current) {
  if (!proposal || !current) return {status:'rejected'};
  if (proposal.rule === 'no-test-command') {
    const result = validateTestRepair(proposal,current);
    if (result.status !== 'static-check-passed') return {status:'rejected'};
    return {status:'static-check-passed',runtimeVerification:'not-run',checks:['proposal-recomputed','manifest-valid','existing-scripts-preserved'],replacement:result.replacement};
  }
  const expected = proposeManifestRepair(current.manifest);
  if (!expected || Object.keys(expected).some(k=>proposal[k]!==expected[k])) return {status:'rejected'};
  return {status:'static-check-passed',runtimeVerification:'not-run',checks:['proposal-recomputed','manifest-valid','only-bom-removed'],replacement:expected.replacement};
}
// Compare externally produced test outcomes. This does not authenticate the runner
// or prove isolation; the caller must establish both before trusting the result.
export function compareVerification(before, after) {
  const valid = x => x && ['passed','failed','timeout','error'].includes(x.status) && Number.isSafeInteger(x.passed) && x.passed >= 0 && Number.isSafeInteger(x.failed) && x.failed >= 0 && (x.status !== 'passed' || (x.failed === 0 && x.passed > 0));
  if (!valid(before) || !valid(after)) return {status:'inconclusive'};
  if (['timeout','error'].includes(before.status) || ['timeout','error'].includes(after.status)) return {status:'inconclusive'};
  if (after.status !== 'passed' || after.passed < before.passed + before.failed) return {status:'regression-or-unresolved'};
  return {status:before.status === 'failed' ? 'reported-improvement' : 'reported-no-regression',trusted:false};
}
