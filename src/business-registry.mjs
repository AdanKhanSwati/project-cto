import { assessRelease, guardianStore } from './guardian.mjs';

// Only call with an authenticated owner and a server-authorized project.
export function businessRegistry(db, ownerId, projectId) {
  const memory = guardianStore(db, ownerId, projectId);
  async function authorize() {
    const row = await db.prepare('SELECT id FROM projects WHERE id=? AND owner_id=?').bind(projectId,ownerId).first();
    if (!row) throw Error('Project unavailable');
  }
  return {
    async approve(rule) {
      await authorize();
      assessRelease({rules:[rule],commit:'0'.repeat(40),changed:[]});
      const clean={id:rule.id,version:rule.version,priority:rule.priority,paths:[...rule.paths]};
      await memory.append(crypto.randomUUID(),'rule-approved',clean);
      return clean;
    },
    async rules() {
      await authorize();
      const rows=await db.prepare("SELECT payload_json FROM guardian_events WHERE owner_id=? AND project_id=? AND kind='rule-approved' LIMIT 1001").bind(ownerId,projectId).all();
      if (!Array.isArray(rows.results) || rows.results.length>1000) throw Error('Rule history unavailable or exceeds limit');
      const latest=new Map();
      for(const row of rows.results){
        const rule=JSON.parse(row.payload_json);
        assessRelease({rules:[rule],commit:'0'.repeat(40),changed:[]});
        const old=latest.get(rule.id);
        if(old && old.version===rule.version && JSON.stringify(old)!==JSON.stringify(rule)) throw Error('Conflicting rule approvals');
        if(!old || old.version<rule.version) latest.set(rule.id,rule);
      }
      return [...latest.values()].sort((a,b)=>a.id.localeCompare(b.id));
    },
    async assess({commit,changed}) {
      const rules=await this.rules();
      // No caller-supplied verification evidence is accepted.
      const result=assessRelease({rules,commit,changed,evidence:[]});
      await memory.append(crypto.randomUUID(),'assessment',result);
      return result;
    },
    async history(){await authorize();return memory.list();}
  };
}
