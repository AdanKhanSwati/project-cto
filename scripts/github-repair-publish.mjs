// Trusted host only. Use a short-lived installation token scoped to one repository.
export async function publishVerifiedDraft({repository,token,branch,baseBranch,base,head,incident,fetcher=fetch}){
 if(!/^[\w.-]+\/[\w.-]+$/.test(repository)||!/^cto-repair\/[a-z0-9-]+$/.test(branch)||baseBranch!=='main'||![base,head].every(x=>/^[a-f0-9]{40}$/.test(x))||base===head||!token)throw Error('Invalid publishing configuration');
 const root='https://api.github.com/repos/'+repository;
 const call=async(path,body)=>{
 const response=await fetcher(root+path,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Error('GitHub publishing failed: '+response.status);
 return response.json();
 };
 const [target,source]=await Promise.all([call('/git/ref/heads/main'),call('/git/ref/heads/'+branch)]);
 if(target.object?.sha!==base||source.object?.sha!==head)throw Error('Branch changed; reverify before publishing');
 const pr=await call('/pulls',{title:'Project CTO: verified repair proposal',head:branch,base:baseBranch,draft:true,body:'Verified candidate: '+head+'\nOriginal revision: '+base+'\nBusiness rule: '+String(incident.ruleId).replace(/[^a-zA-Z0-9_-]/g,'').slice(0,100)+'\nHuman review required. Do not merge without checking current CI.'});
 if(pr.head?.sha!==head||pr.base?.sha!==base||pr.draft!==true)throw Error('Draft created with unexpected revision; manual review required');
 return {number:pr.number,url:pr.html_url,draft:true};
}
