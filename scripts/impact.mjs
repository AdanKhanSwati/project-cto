import { readFileSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { impact } from '../src/architecture.mjs';

const report = JSON.parse(readFileSync('.cto/report.json', 'utf8'));
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
if (report.commit !== git('rev-parse', 'HEAD')) throw Error('Run npm run build for this revision.');
const summarize = process.argv[2] === '--summary';
const files = summarize ? [] : process.argv.slice(2);
if (!files.length)
  files.push(
    ...git('diff-tree', '--root', '--no-commit-id', '--name-only', '-r', '-m', '-z', report.commit)
      .split('\0')
      .filter(Boolean),
  );
const result = impact(report, files);
if (summarize) {
  if (!process.env.GITHUB_STEP_SUMMARY) throw Error('Summary destination missing');
  const summary =
    '\n### Change impact\n\n' +
    new Set(files).size +
    ' files changed against the parent commit. ' +
    result.affected.length +
    ' files fall within the mapped change set, including ' +
    result.suggestedTests.length +
    ' test modules. These links are static estimates. The full unit suite ran independently.\n';
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
} else
  console.log(
    JSON.stringify(
      {
        commit: report.commit,
        changed: files,
        ...result,
        note: 'Current dependency graph only. Deleted paths, dynamic imports and external callers may be missed. Run the full suite.',
      },
      null,
      2,
    ),
  );
