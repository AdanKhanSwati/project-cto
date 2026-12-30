import {monitorRepository} from './repository-monitor.mjs';
import {internalInstallationToken} from './github-app.mjs';
// Initial pilot deliberately restricted to the existing installation's repository.
export async function pollInternalRepository(env,{baseline,branch='main',fetcher=(...a)=>globalThis.fetch(...a),tokenProvider=internalInstallationToken}={}){
 const repository='AdanKhanSwati/project-cto';
 const token=await tokenProvider(env,fetcher);
 async function get(path){
  const r=await fetcher('https://api.github.com/repos/'+repository+path,{redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'project-cto'}});
  if(!r.ok)throw Error('Monitoring GitHub request failed: '+r.status);
  return r.json();
 }
 return monitorRepository({repository,branch,baseline,
 readHead:async()=> (await get('/branches/'+encodeURIComponent(branch))).commit?.sha,
 compare:async({base,head})=>{
  const r=await get('/compare/'+base+'...'+head+'?per_page=100');
  return {base:r.base_commit?.sha,head:r.commits?.at(-1)?.sha,status:r.status,complete:r.total_commits>0&&r.total_commits<=100&&r.commits?.length===r.total_commits&&Array.isArray(r.files)&&r.files.length<300&&!r.files.some(f=>f.status==='renamed'),files:r.files?.map(f=>f.filename)};
 }});
}
