// Installation token must be obtained server-side for an authorized installation.
export async function githubInventory({owner,repo,token,fetcher=(...args)=>globalThis.fetch(...args)}){
 if(!/^[A-Za-z0-9_.-]{1,100}$/.test(owner)||!/^[A-Za-z0-9_.-]{1,100}$/.test(repo)||[owner,repo].some(x=>x==='.'||x==='..')||!token)throw Error('Invalid repository context');
 const base='https://api.github.com/repos/'+encodeURIComponent(owner)+'/'+encodeURIComponent(repo);
 const get=async url=>{const r=await fetcher(url,{headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'project-cto'},redirect:'manual'});if(!r.ok)throw Error('GitHub request failed: '+r.status);return r.json();};
 const meta=await get(base);
 const commit=await get(base+'/commits/'+encodeURIComponent(meta.default_branch));
 const sha=commit.commit.tree.sha;
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error('Invalid tree');
 const tree=await get(base+'/git/trees/'+sha+'?recursive=1');
 const files=tree.tree.filter(x=>x.type==='blob'&&x.mode!=='120000');
 const manifests=files.filter(x=>/(^|\/)package\.json$/.test(x.path));
 const routes=files.filter(x=>/(^|\/)app\/(?:.*\/)?route\.[jt]s$|(^|\/)pages\/api\//.test(x.path));
 return {commit:commit.sha,fileCount:files.length,complete:!tree.truncated,manifests:manifests.slice(0,100).map(x=>x.path),routeCandidates:routes.slice(0,200).map(x=>x.path),limitations:['Path-based inventory only; source contents and runtime behavior not verified.','Evidence lists capped at 100 manifests and 200 routes.']};
}
