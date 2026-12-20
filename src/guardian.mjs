// Founder-approved rules are data, never executable instructions.
const sha = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const pathOK = x => typeof x === 'string' && x.length <= 240 && /^[\w./@-]+$/.test(x) && x.split('/').every(p => p && p !== '..' && p !== '.');
export function assessRelease({rules, commit, changed, evidence = []}) {
  if (!sha(commit) || !Array.isArray(rules) || !rules.length || !Array.isArray(changed) || !changed.every(pathOK) || !Array.isArray(evidence)) throw Error('Invalid assessment input');
  const ids = new Set();
  const results = rules.map(rule => {
    if (!rule || typeof rule.id !== 'string' || !rule.id || ids.has(rule.id) || !Number.isSafeInteger(rule.version) || rule.version < 1 || !['critical','normal'].includes(rule.priority) || !Array.isArray(rule.paths) || !rule.paths.length || !rule.paths.every(pathOK)) throw Error('Invalid rule');
    ids.add(rule.id);
    const affected = changed.some(p => rule.paths.some(scope => p === scope || p.startsWith(scope + '/')));
    const matches = evidence.filter(e => e?.ruleId === rule.id && e.version === rule.version && e.commit === commit);
    // Evidence must be supplied by a trusted server-side verifier, not a customer or model.
    const failed = matches.some(e => e.outcome === 'failed');
    const passed = matches.length > 0 && matches.every(e => e.outcome === 'passed' && typeof e.runId === 'string' && e.runId.length > 0);
    return {ruleId:rule.id, version:rule.version, priority:rule.priority, affected, status:failed?'failed':passed?'passed':'unverified'};
  });
  return {commit, results, recommendation:results.some(r=>r.status==='failed')?'block':results.some(r=>r.status!=='passed')?'review':'eligible-for-review', automaticRelease:false};
}
export function guardianStore(db, ownerId, projectId) {
  if (![ownerId,projectId].every(x=>typeof x==='string' && x.length>0)) throw Error('Verified owner and project required');
  return {
    async append(id, kind, payload) {
      if (!['rule-approved','assessment','incident','decision'].includes(kind) || typeof id!=='string' || !id) throw Error('Invalid event');
      const json=JSON.stringify(payload);
      if (!json || new TextEncoder().encode(json).length>65536) throw Error('Invalid payload');
      return db.prepare('INSERT INTO guardian_events (id,owner_id,project_id,kind,payload_json) VALUES (?,?,?,?,?)').bind(id,ownerId,projectId,kind,json).run();
    },
    async list() { return db.prepare('SELECT id,kind,payload_json,created_at FROM guardian_events WHERE owner_id=? AND project_id=? ORDER BY created_at DESC,id DESC LIMIT 100').bind(ownerId,projectId).all(); }
  };
}
