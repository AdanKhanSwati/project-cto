import {randomToken,createSession,sessionCookie} from './session.mjs';
const stateCookie=(s,age)=>'__Host-cto_state='+s+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
export function cookie(req,name){return (req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||'';}
export async function oauth(req,env){
 const u=new URL(req.url),base='https://project-cto.auxwork3.workers.dev',callback=base+'/auth/github/callback';
 const headers={'cache-control':'no-store','referrer-policy':'no-referrer'};
 const fail=(status=400)=>new Response('Authentication unavailable or invalid',{status,headers});
 if(env.AUTH_ENABLED!=='true'||!env.GITHUB_CLIENT_ID||!env.GITHUB_CLIENT_SECRET)return fail(503);
 if(req.method!=='GET'||u.origin!==base)return fail();
 if(u.pathname==='/auth/github'){
 const state=randomToken(),target=new URL('https://github.com/login/oauth/authorize');
 target.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID,redirect_uri:callback,state}).toString();
 return new Response(null,{status:302,headers:{...headers,location:target.href,'set-cookie':stateCookie(state,600)}});
 }
 const state=cookie(req,'__Host-cto_state'),code=u.searchParams.get('code');
 if(!/^[a-f0-9]{64}$/.test(state)||state!==u.searchParams.get('state')||!code)return fail();
 try{
 const t=await fetch('https://github.com/login/oauth/access_token',{method:'POST',headers:{accept:'application/json','content-type':'application/json'},body:JSON.stringify({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code,redirect_uri:callback})});
 if(!t.ok)return fail(502);const token=(await t.json()).access_token;if(!token)return fail();
 const r=await fetch('https://api.github.com/user',{headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','user-agent':'project-cto'}});
 if(!r.ok)return fail(502);const user=await r.json();if(!Number.isSafeInteger(user.id)||user.id<=0)return fail();
 const id='github:'+user.id;
 await env.DB.prepare('INSERT INTO users(id,github_id) VALUES (?,?) ON CONFLICT(github_id) DO NOTHING').bind(id,String(user.id)).run();
 const row=await env.DB.prepare('SELECT id FROM users WHERE github_id=?').bind(String(user.id)).first();
 const session=await createSession(env.DB,row.id);
 const h=new Headers({...headers,location:'/dashboard'});h.append('set-cookie',stateCookie('',0));h.append('set-cookie',sessionCookie(session));return new Response(null,{status:303,headers:h});
 }catch{return fail(502);}
}
