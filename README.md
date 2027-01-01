# Project CTO

Read-only technical intelligence for founders maintaining an application. The current hosted pipeline targets this repository only. Public login stays disabled by default.

## Development

Use Node 24 and a clean Git checkout. Run the following from this repository.

```sh
npm ci --ignore-scripts
npm run check
npm run impact -- db/internal-scans.sql
```

The check runs unit tests, creates a report, exercises the Worker with temporary D1 and simulated GitHub replies and tests a Wrangler dry-run bundle. It does not deploy. The build stops on parse failures or unresolved relative imports. Use npm run impact without paths for the latest commit. The output includes downstream source files and candidate tests to rerun.

Run npm run analyze -- /path/to/checkout for a JSON report on a different trusted local checkout. Analysis reads committed blobs from HEAD. Untracked files, working tree edits, symlinks and submodules are excluded. The analyzer never imports or executes target code. Do not run Project CTO's build or test commands inside an untrusted target project.

## What the evidence means

The parser connects JS and TS imports, selected handler patterns, package declarations, static SQL queries and table declarations. It follows imports from tests and flags possible gaps. File paths, package names and schema identifiers are sensitive metadata. Keep generated reports private. Raw source, SQL strings, HTTP paths and credential values are not report fields.

The default limits are 500 supported files, 160 KB per file, 4 MB total and 2,000 observations. Coverage records skipped and unparseable files. Complete means that the supported input set fit the parser limits. Dynamic code, build aliases, multiline SQL declarations, runtime behavior and external clients can escape this map. This is neither a security audit nor proof of software correctness.

The legacy npm run scan and local workspace operate on the working directory and use simpler heuristics. See [deployment and D1 checks](docs/cloudflare-setup.md) for how to verify a release.

### Optional local PostgreSQL check

Use a non-root account with PostgreSQL 16 (initdb, postgres and pg_ctl) on PATH.
After npm ci, run the following from the project root.

```sh
npm install --no-save --package-lock=false --ignore-scripts --no-audit --no-fund pg@8
node scripts/postgres-check.mjs
```

This uses a temporary cluster with a random password on IPv4 loopback.
Two writers contend for one counter. A third connection verifies the blocker
before the first writer commits. Cleanup runs on normal return and thrown errors.
Only use trusted fixtures. Local isolation does not sandbox arbitrary SQL or code.
The check exercises a synthetic counter only. It gives no evidence about deployed
migrations. Cross-platform reports retain unverified trigger and lock candidates
separately from runtime results.

### Guardian isolated verification pilot

Run from a trusted Project CTO installation on Linux or macOS with the locked dependencies
installed. The second directory is a trusted local Git object store. Supply two distinct,
full Git commit IDs from that store. The CLI is read-only.

```sh
node scripts/guardian-isolated.mjs /path/to/project-cto BASE_SHA HEAD_SHA
node --test test/guardian-isolated.test.mjs
```

This pilot covers only the self-contained `assessRelease` export in `src/guardian.mjs`.
The host reads one regular blob from the requested commit. A fresh workerd process runs
four release decisions for missing, stale, conflicting and complete evidence. It has an
empty inherited environment, no listener, a local denial service for outbound fetch,
a 64 MiB isolate limit and a six-second default process deadline. A separate probe
can write bounded responses into a disposable directory. The host checks the results.
Exit 0 means eligible for human review, 1 means a confirmed mismatch, 2 means
inconclusive or unavailable. No result authorizes release.

The internal host API `queueGuardianChange({db, cwd, base, head})` selects an existing
Project CTO main-branch event for that approved pair. It can enqueue a deduplicated
review job for a confirmed regression. The caller supplies a trusted D1 binding
with the repository-monitor and repair-jobs schemas. There is no automatic polling,
repair execution, publishing or deployment in this adapter. The existing CI test
command runs a temporary Git history and local D1 regression test.

Use reviewed internal inputs only. This is a process and Worker isolation test, with
no OS-level container boundary or whole-process memory quota. Keep customer code,
secrets and production data out of this pilot. The separate Docker smoke test
remains independent.
