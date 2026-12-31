import {diagnoseMonitorEvent} from './monitor-diagnosis.mjs';
import {verifyRevision} from './guardian-verify.mjs';
// Internal host only. Policy, checkout and isolated runner must be independently trusted.
// Read-only queue consumption: no automatic publication, baseline advance or repair execution.
export async function reviewStoredMonitorEvent({db,eventKey,policy,run,cwd,timeoutMs}){
 if(typeof eventKey!=='string'||eventKey.length>500||!eventKey)throw Error('Event key required');
 if(policy?.repository!=='AdanKhanSwati/project-cto'||typeof run!=='function'||typeof cwd!=='string'||!cwd)throw Error('Trusted verifier configuration required');
 const event=await db.prepare('SELECT event_key,repository,branch,baseline,head,status FROM repository_monitor_events WHERE event_key=?').bind(eventKey).first();
 if(!event||event.event_key!==eventKey)throw Error('Event unavailable');
 const approvedPolicy=structuredClone(policy);
 return diagnoseMonitorEvent({event,approvedRules:approvedPolicy.rules,verify:revision=>verifyRevision({...revision,policy:approvedPolicy,run,cwd,timeoutMs})});
}
