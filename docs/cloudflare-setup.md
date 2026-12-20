# Release and analysis

Only the internal Project CTO installation is supported. GitHub OAuth remains disabled by default. Rotate the previously shared OAuth and internal analysis secrets before enabling customer login or using those credentials again. Keep runtime secrets in Cloudflare.

## One deployment owner

Use the existing Workers Builds connection to this repository and production branch main. Use the repository root, Node 24, dev dependencies, npm ci and the deploy command npx wrangler deploy. Leave the optional build command empty. Wrangler runs npm run verify from its custom build configuration. Do not configure a second publisher in GitHub Actions. Verify that automatic builds for main are active in Cloudflare. Committing this file cannot turn them on.

The CI workflow runs on pull requests, main pushes and manual dispatch. It uses a read-only checkout, runs npm run check and writes counts to the run summary. It does not receive deployment credentials. The same unit and integration checks run inside the Wrangler build, so a failed preflight stops Wrangler before publication, independently of GitHub Actions. CI additionally checks the dry-run output bundle.

The preflight requires a Git checkout with clean tracked files. It generates a private report from HEAD in .cto/report.json and packages that report into the Worker. The analysis toolchain stays in the build environment. If the Worker stops deploying, inspect the build log and compare the 12-character revision at /health with main. Health checks the existence of all five tables. It does not validate their column definitions or prove the last scan succeeded.

## Internal storage

No new migration is needed for an existing installation with db/schema.sql, db/sessions.sql and db/internal-scans.sql applied. The existing GitHub App must have read access only to project-cto. The scheduled handler uses the same INTERNAL_ANALYSIS_ENABLED switch and minimum secret length as the protected POST route. Disable that switch to stop both. One hourly trigger at minute 17 UTC checks D1 before making GitHub calls. A release that has already been stored skips GitHub entirely. This uses one cron slot and consumes some free usage. Check account limits before enabling other schedules.

The worker obtains an installation token, retrieves the current default-branch inventory and attaches the build report only on an exact commit match. A newer GitHub revision postpones scheduled storage until a matching deployment runs. The protected POST /internal/analysis retains inventory-only behavior during that gap. A repeated matching scan returns unchanged. Only deployed revisions still current at scan time are recorded. No customer records are written.

Inspect recent stored reports in the authenticated D1 console with this read-only query.

```sql
SELECT created_at, substr(commit_sha,1,12) AS revision,
       json_extract(report_json,'$.analysis.coverage.parsed') AS parsed,
       json_extract(report_json,'$.analysis.coverage.complete') AS supported_files_complete,
       json_array_length(report_json,'$.analysis.findings') AS findings
FROM internal_scans
WHERE json_extract(report_json,'$.analysis.schemaVersion')=3
ORDER BY created_at DESC LIMIT 5;
```

For rollback, select the previous working Worker version and check the trigger separately. Existing inventory snapshots remain readable.
