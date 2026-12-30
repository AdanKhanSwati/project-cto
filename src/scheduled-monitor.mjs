import {pollInternalRepository} from './github-monitor.mjs';
export async function scheduledMonitor(env,{poll=pollInternalRepository}={}){
 if(env.REPOSITORY_MONITOR_ENABLED!=='true')return {status:'disabled'};
 const baseline=env.REPOSITORY_MONITOR_BASELINE;
 if(!/^[a-f0-9]{40}$/.test(baseline??''))throw Error('Approved monitor baseline required');
 const result=await poll(env,{baseline,branch:'main'});
 if(result.status==='unchanged')return {status:'unchanged'};
 if(!['verification-required','review-required'].includes(result.status)||result.baseline!==baseline||!/^[a-f0-9]{40}$/.test(result.head??''))throw Error('Invalid monitoring result');
 const repository='AdanKhanSwati/project-cto',branch='main';
 const key=JSON.stringify([repository,branch,baseline,result.head]);
 const changed=JSON.stringify(result.changed??[]);
 if(changed.length>200000)throw Error('Monitoring scope exceeds storage limit');
 const write=await env.DB.prepare('INSERT INTO repository_monitor_events (event_key,repository,branch,baseline,head,status,changed_json) VALUES (?,?,?,?,?,?,?) ON CONFLICT(event_key) DO NOTHING').bind(key,repository,branch,baseline,result.head,result.status,changed).run();
 if(!write.success)throw Error('Monitoring persistence failed');
 return {status:result.status,inserted:write.meta?.changes===1};
}
