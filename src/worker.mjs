export default {async fetch(request,env){
 const url=new URL(request.url);
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'};
 const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers});
 if(request.method!=='GET'||url.pathname!=='/health')return reply({error:'Not found'},404);
 try{
 const row=await env.DB.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('users','projects','snapshots')").first();
 const ready=Number(row?.n)===3;
 return reply({service:'project-cto',database:ready?'ready':'not-ready'},ready?200:503);
 }catch{return reply({service:'project-cto',database:'unavailable'},503);}
}};
