const enc=new TextEncoder();
const b64url=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
function der(tag,b){const n=b.length;const len=n<128?[n]:n<256?[129,n]:[130,n>>8,n&255];return Uint8Array.from([tag,...len,...b]);}
function keyBytes(pem){const rsa=pem.includes('BEGIN RSA PRIVATE KEY');const raw=Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g,'').replace(/\s/g,'')),c=>c.charCodeAt(0));return rsa?der(48,Uint8Array.from([2,1,0,48,13,6,9,42,134,72,134,247,13,1,1,1,5,0,...der(4,raw)])):raw;}
export async function appJwt(env,now=Math.floor(Date.now()/1000)){
 if(!/^\d+$/.test(String(env.GITHUB_APP_ID??'').trim())||!env.GITHUB_APP_PRIVATE_KEY)throw Error('Missing app credentials');
 let key;try{key=await crypto.subtle.importKey('pkcs8',keyBytes(env.GITHUB_APP_PRIVATE_KEY),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}catch{throw Error('key-import-failed');}
 const body=b64url(enc.encode(JSON.stringify({alg:'RS256',typ:'JWT'})))+'.'+b64url(enc.encode(JSON.stringify({iat:now-60,exp:now+540,iss:String(env.GITHUB_APP_ID).trim()})));
 try{return body+'.'+b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,enc.encode(body)));}catch{throw Error('jwt-signing-failed');}
}
export async function internalInstallationToken(env,fetcher=(...args)=>globalThis.fetch(...args)){
 const id=String(env.GITHUB_APP_INSTALLATION_ID??'').trim();
 if(!/^\d+$/.test(id||''))throw Error('Invalid installation');
 const jwt=await appJwt(env);let r;try{r=await fetcher('https://api.github.com/app/installations/'+id+'/access_tokens',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+jwt,accept:'application/vnd.github+json','content-type':'application/json','user-agent':'project-cto'},body:JSON.stringify({repositories:['project-cto'],permissions:{contents:'read'}})});}catch(e){const m=String(e?.message||'');const reason=/illegal invocation/i.test(m)?'github-fetch-illegal-invocation':/header/i.test(m)?'github-fetch-header-error':/redirect/i.test(m)?'github-fetch-redirect-error':/network|connect|dns|tls|socket/i.test(m)?'github-fetch-connectivity-error':'github-fetch-other-error';throw Error(reason);}
 if(!r.ok)throw Error('Installation token request failed: '+r.status);
 const data=await r.json();if(!data.token)throw Error('Missing installation token');return data.token;
}
