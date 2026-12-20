import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync } from 'node:fs';
import { architecture } from '../src/architecture.mjs';

const build = process.argv[2] === '--build';
const root = build ? '.' : process.argv[2] || '.';
const git = (...args) =>
  execFileSync('git', ['-C', root, ...args], { maxBuffer: 16 * 1024 * 1024 });
const commit = git('rev-parse', '--verify', 'HEAD').toString().trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw Error('Expected a GitHub commit ID');
if (build && git('status', '--porcelain', '--untracked-files=no').length)
  throw Error('Commit tracked changes before preparing a release.');
const blobs = new Map();
for (const record of git('ls-tree', '-rz', '-l', commit).toString().split('\0')) {
  const m = /^100(?:644|755) blob ([\da-f]{40})\s+(\d+)\t([\s\S]+)$/.exec(record);
  if (m) blobs.set(m[3], { sha: m[1], size: Number(m[2]) });
}
const report = architecture(
  [...blobs.keys()],
  (file, limit) => {
    const blob = blobs.get(file);
    return blob.size <= limit ? git('cat-file', 'blob', blob.sha) : null;
  },
  { generated: ['.cto/report.json'] },
);
const snapshot = { commit, ...report };
if (!build) console.log(JSON.stringify(snapshot, null, 2));
else {
  const data = JSON.stringify(snapshot);
  if (Buffer.byteLength(data) > 500000) throw Error('Report exceeds the build budget');
  mkdirSync('.cto', { recursive: true, mode: 0o700 });
  writeFileSync('.cto/report.json', data, { mode: 0o600 });
  console.log(
    JSON.stringify({
      commit,
      ...report.summary,
      coverage: report.coverage,
      findings: report.findings.length,
    }),
  );
  if (process.env.GITHUB_STEP_SUMMARY) {
    const s = report.summary;
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        '### Technical inventory',
        '',
        'Parsed ' +
          report.coverage.parsed +
          ' of ' +
          report.coverage.eligible +
          ' supported files. Found ' +
          s.declaredTables +
          ' table declarations and ' +
          s.sourceCandidates +
          ' route or path checks.',
        '',
        'Tests reference ' +
          s.testLinkedEntries +
          ' of ' +
          s.entryCandidates +
          ' entry candidates through static imports. This is not runtime coverage.',
        '',
        report.findings.length +
          ' items to review. ' +
          (report.coverage.complete ? '' : 'Partial inventory. '),
        '',
      ].join('\n'),
    );
  }
  if (
    report.coverage.invalid ||
    !report.summary.modules ||
    report.findings.some((f) => f.type === 'unresolved-import')
  )
    throw Error('Build blocked by unreadable modules or unresolved imports');
}
