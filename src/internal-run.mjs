import {internalInstallationToken} from './github-app.mjs';
import {githubInventory} from './github-inventory.mjs';
import {digest} from './session.mjs';
export async function internalRun(request,env){
 const reply=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
 if(env.INTERNAL_ANALYSIS_ENABLED!=='true'||!env.INTERNAL_ANALYSIS_SECRET||env.INTERNAL_ANALYSIS_SECRET.length<32)return reply({error:'Disabled'},503);
 if(request.method!=='POST')return reply({error:'Method not allowed'},405);
 const supplied=request.headers.get('authorization')||'';
 const a=await digest(supplied),b=await digest('Bearer '+env.INTERNAL_ANALYSIS_SECRET);
 let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
 if(diff)return reply({error:'Unauthorized'},401);
 let stage='installation-token';
 try{
 const token=await internalInstallationToken(env);
 stage='repository-inventory';
 const report=await githubInventory({owner:'AdanKhanSwati',repo:'project-cto',token});
 stage='database-storage';
 await env.DB.prepare('INSERT INTO internal_scans(id,commit_sha,report_json) VALUES (?,?,?)').bind(crypto.randomUUID(),report.commit,JSON.stringify(report)).run();
 return reply({status:'stored',commit:report.commit,fileCount:report.fileCount,complete:report.complete});
 }catch(e){const match=/^(?:Installation token request failed|GitHub request failed): (\d{3})$/.exec(e?.message||'');return reply({error:'Analysis failed',stage,...(['Missing app credentials','Invalid installation','key-import-failed','jwt-signing-failed','github-network-failed','github-fetch-illegal-invocation','github-fetch-header-error','github-fetch-redirect-error','github-fetch-connectivity-error','github-fetch-other-error','Missing installation token'].includes(e?.message)?{reason:e.message}:{}),...(match?{upstreamStatus:Number(match[1])}:{})},502);}
}
