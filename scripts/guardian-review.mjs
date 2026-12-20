import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { assessRelease } from '../src/guardian.mjs';
import { pathToFileURL } from 'node:url';

export function revisionDiff({base, head, cwd=process.cwd()}) {
  const git = (...args) => execFileSync('git', args, {cwd, encoding:'utf8', maxBuffer: 4_000_000, timeout:15000});
  const resolve = ref => {
    if (typeof ref !== 'string' || !ref || ref.startsWith('-')) throw Error('Invalid revision');
    return git('rev-parse','--verify','--end-of-options',ref+'^{commit}').trim();
  };
  const before=resolve(base), commit=resolve(head);
  const changed=git('diff','--no-ext-diff','--no-renames','--name-only','-z',before,commit,'--').split('\0').filter(Boolean);
  return {base:before,commit,changed};
}

export function reviewRevision({rules,...revision}) {
  const {base:before,commit,changed}=revisionDiff(revision);
  const assessment=assessRelease({rules,commit,changed,evidence:[]});
  return {base:before,...assessment,changedCount:changed.length,verification:'not-run',handoff:assessment.results.filter(r=>r.affected).map(r=>({ruleId:r.ruleId,action:'Review protected functionality and run its approved business workflow tests against the candidate revision.'}))};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const [base,head,file]=process.argv.slice(2);
    if (!file) throw Error('Usage: node scripts/guardian-review.mjs BASE HEAD RULES.json');
    const rules=JSON.parse(readFileSync(file,'utf8'));
    console.log(JSON.stringify(reviewRevision({base,head,rules}),null,2));
  } catch(e) { console.error('Guardian assessment unavailable: '+e.message); process.exitCode=1; }
}
