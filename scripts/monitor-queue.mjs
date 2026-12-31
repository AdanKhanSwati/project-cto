import {reviewStoredMonitorEvent} from './monitor-review.mjs';
import {enqueueRepairJob} from '../src/repair-jobs.mjs';
// Trusted host, explicit event selection. No candidate execution or publication here.
export async function queueVerifiedIncidents({db,eventKey,policy,run,cwd,timeoutMs}){
 const diagnosis=await reviewStoredMonitorEvent({db,eventKey,policy,run,cwd,timeoutMs});
 if(diagnosis.status!=='repair-review-required')return {...diagnosis,jobs:[]};
 const event=await db.prepare('SELECT event_key,repository,branch,baseline,head,status FROM repository_monitor_events WHERE event_key=?').bind(eventKey).first();
 if(!event||event.event_key!==eventKey)throw Error('Event unavailable');
 const jobs=[];
 for(const incident of diagnosis.incidents)jobs.push(await enqueueRepairJob(db,event,incident));
 return {...diagnosis,jobs};
}
