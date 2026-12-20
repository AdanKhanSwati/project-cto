import {assessRelease} from './guardian.mjs';
import {businessRegistry} from './business-registry.mjs';
// Internal trusted runner boundary only. Never expose directly as a customer endpoint.
export async function recordVerification(db,{ownerId,projectId,repository,commit,changed,evidence,runId}){
 if(typeof runId!=='string'||!/^[a-f0-9-]{36}$/.test(runId))throw Error('Invalid run identifier');
 const project=await db.prepare('SELECT repository FROM projects WHERE id=? AND owner_id=?').bind(projectId,ownerId).first();
 if(!project||project.repository!==repository)throw Error('Project unavailable');
 const rules=await businessRegistry(db,ownerId,projectId).rules();
 const result=assessRelease({rules,commit,changed,evidence});
 const events=[['assessment',result],...result.results.filter(r=>r.status==='failed').map(r=>['incident',{commit,ruleId:r.ruleId,version:r.version,action:'Repair the failed business rule and independently verify the new revision.'}])];
 const statements=events.map(([kind,payload],i)=>{
 const json=JSON.stringify(payload);
 if(new TextEncoder().encode(json).length>65536)throw Error('Payload too large');
 return db.prepare('INSERT INTO guardian_events (id,owner_id,project_id,kind,payload_json) VALUES (?,?,?,?,?)').bind(runId+':'+i,ownerId,projectId,kind,json);
 });
 await db.batch(statements);
 return result;
}
