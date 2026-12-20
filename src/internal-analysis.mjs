import { internalInstallationToken } from './github-app.mjs';
import { githubInventory } from './github-inventory.mjs';

export function enabled(env) {
  return (
    env.INTERNAL_ANALYSIS_ENABLED === 'true' &&
    typeof env.INTERNAL_ANALYSIS_SECRET === 'string' &&
    env.INTERNAL_ANALYSIS_SECRET.length >= 32
  );
}

export async function internalAnalysis(env, build, { stage = () => {}, scheduled = false } = {}) {
  stage('installation-token');
  const token = await internalInstallationToken(env);
  stage('repository-inventory');
  const inventory = await githubInventory({ owner: 'AdanKhanSwati', repo: 'project-cto', token });
  if (!/^[0-9a-f]{40}$/.test(inventory.commit)) throw Error('Invalid commit');
  // A manual scan may race a newer push. Never splice observations from two commits.
  const matched = build?.commit === inventory.commit;
  if (scheduled && !matched) return { status: 'awaiting-deploy' };
  const report = { ...inventory, analysis: matched ? build : null };
  stage('database-storage');
  const result = await env.DB.prepare(
    `
    INSERT INTO internal_scans(id,commit_sha,report_json)
    SELECT ?,?,? WHERE NOT EXISTS (
      SELECT 1 FROM internal_scans WHERE commit_sha=?
      AND json_extract(report_json,'$.analysis.schemaVersion')=3
    )`,
  )
    .bind(crypto.randomUUID(), inventory.commit, JSON.stringify(report), inventory.commit)
    .run();
  if (!result.success) throw Error('Store failed');
  return {
    status: result.meta?.changes === 0 ? 'unchanged' : 'stored',
    commit: inventory.commit,
    fileCount: inventory.fileCount,
    complete: inventory.complete,
    analysis: matched
      ? { ...build.summary, coverage: build.coverage, findings: build.findings.length }
      : null,
  };
}

export async function scheduledAnalysis(env, build) {
  if (!enabled(env) || !build?.commit) return;
  let stage = 'database-read';
  try {
    const existing = await env.DB.prepare(
      `
    SELECT 1 AS present FROM internal_scans WHERE commit_sha=?
    AND json_extract(report_json,'$.analysis.schemaVersion')=3 LIMIT 1`,
    )
      .bind(build.commit)
      .first();
    if (existing) return;
    await internalAnalysis(env, build, {
      stage: (s) => {
        stage = s;
      },
      scheduled: true,
    });
  } catch {
    throw Error('Scheduled analysis failed at ' + stage);
  }
}
