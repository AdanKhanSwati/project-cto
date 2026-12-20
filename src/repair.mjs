import { createHash } from 'node:crypto';
const hash = text => createHash('sha256').update(text).digest('hex');
// Only propose a conventional Node test command when the caller has explicitly
// selected an existing Node test. Never execute repository code here.
export function proposeTestRepair({manifest, testPath, testSource}) {
  if (typeof manifest !== 'string' || manifest.length > 262144 ||
      typeof testSource !== 'string' || testSource.length > 262144 ||
      typeof testPath !== 'string' || !/^(?:test|tests)\/(?:[\w-]+\/)*[\w-]+\.test\.mjs$/.test(testPath) ||
      !/^\s*import\s+[^;\n]+\s+from\s+['"]node:test['"]/m.test(testSource)) return null;
  let pkg;
  try { pkg = JSON.parse(manifest); } catch { return null; }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg) ||
      (pkg.scripts !== undefined && (!pkg.scripts || typeof pkg.scripts !== 'object' || Array.isArray(pkg.scripts))) ||
      ['test','pretest','posttest'].some(k => Object.hasOwn(pkg.scripts ?? {}, k))) return null;
  const command = 'node --test ' + testPath;
  const replacement = JSON.stringify({...pkg, scripts:{...pkg.scripts,test:command}}, null, 2) + '\n';
  return {version:1, rule:'no-test-command', path:'package.json', baseHash:hash(manifest), replacement,
    testPath, testHash:hash(testSource), status:'approval-required', verification:'not-run'};
}
// Recompute rather than trusting an externally supplied replacement or command.
export function validateTestRepair(proposal, current) {
  const expected = proposeTestRepair(current);
  if (!expected || !proposal || Object.keys(expected).some(k => proposal[k] !== expected[k]))
    return {status:'rejected', reason:'stale-or-invalid-proposal'};
  return {status:'static-check-passed', runtimeVerification:'not-run', replacement:expected.replacement};
}
