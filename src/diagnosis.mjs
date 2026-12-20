// Deterministic triage. Findings are hypotheses, not verified runtime failures.
const rules = {
  'invalid-manifest': ['high','Validate the package manifest and dependency declarations.','Parse the corrected manifest and run dependency installation in an isolated environment.'],
  'parse-failed': ['high','Inspect syntax and supported compiler options.','Parse the file with the project compiler and run its build.'],
  'unresolved-import': ['high','Check the import target, aliases and generated files.','Resolve the import using the actual project build configuration.'],
  'undeclared-package': ['medium','Check workspace ownership and dependency declarations.','Install from the lockfile and run the relevant build.'],
  'no-test-command': ['medium','Locate existing tests or add a test command.','Run the documented test suite and confirm it executes tests.'],
  'unlinked-entry': ['medium','Check whether this entry is exercised by integration tests.','Exercise the entry with valid, invalid and unauthorized inputs as applicable.'],
  'dynamic-code-execution': ['high','Review whether executable strings can be influenced by untrusted input. Replace dynamic execution where feasible.','Test that untrusted input cannot execute code and that intended behavior still works.'],
  'dynamic-sql': ['high','Review SQL construction for untrusted values; use bound parameters and allowlisted identifiers.','Test adversarial inputs against an isolated database and verify query behavior.'],
  'unsafe-html': ['high','Review the HTML source and sanitization boundary. Prefer text rendering when possible.','Test that untrusted markup cannot execute scripts in a browser.'],
};
export function diagnose(report, {limit=100}={}) {
  const reverse=new Map();
  for(const e of report.edges ?? []) {
    if(!reverse.has(e.target)) reverse.set(e.target,new Set());
    reverse.get(e.target).add(e.file);
  }
  const issues=[];
  for(const f of report.findings ?? []) {
    const rule=rules[f.type]; if(!rule) continue;
    const affected=new Set([f.file]);
    for(const file of affected) for(const parent of reverse.get(file) ?? []) affected.add(parent);
    const paths=[...affected].sort();
    issues.push({type:f.type,severity:rule[0],status:'needs-verification',evidence:{file:f.file,line:f.line},repairPlan:rule[1],verification:rule[2],affectedCount:paths.length,affectedFiles:paths.slice(0,20),suggestedTests:paths.filter(p=>/(^|\/)(?:tests?|__tests__|spec)\/|\.(?:test|spec)\.[^.]+$/.test(p)).slice(0,20)});
  }
  issues.sort((a,b)=>Number(b.severity==='high')-Number(a.severity==='high')||a.evidence.file.localeCompare(b.evidence.file)||a.evidence.line-b.evidence.line);
  return {version:1,verification:'not-run',total:issues.length,issues:issues.slice(0,limit),complete:!!report.coverage?.complete&&issues.length<=limit,limitations:['Static candidates only; severity is triage priority, not confirmed exploitability.','No repair has been applied or executed.']};
}
