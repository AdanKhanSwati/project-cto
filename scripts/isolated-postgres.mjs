// Only for trusted fixtures. A separate local cluster is not an OS sandbox.
import {randomBytes,randomInt} from "node:crypto";
import {writeFileSync,mkdtempSync,rmSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

export async function withPostgres(Client,run){
 const root=mkdtempSync('/tmp/cto-pg-');
 const data=join(root,'data');
 const env={PATH:process.env.PATH,HOME:root,LC_ALL:'C'};
 const exec=(bin,...args)=>execFileSync(bin,args,{cwd:root,env,timeout:30000,stdio:'pipe'});
 const sessions=[];
 const password=randomBytes(32).toString('hex');
 const port=randomInt(20000,60000);
 const pwfile=join(root,'password');
 try{
   writeFileSync(pwfile,password+'\n',{mode:0o600});
   exec('initdb','-D',data,'-U','fixture','--no-locale','-E','UTF8','--pwfile',pwfile,'--auth=scram-sha-256');
   exec('pg_ctl','-D',data,'-l',join(root,'server.log'),'-o',
     "-c listen_addresses=127.0.0.1 -c unix_socket_directories='' -p "+port,'-w','-t','15','start');
   for(let i=0;i<3;i++){
     const client=new Client({host:"127.0.0.1",port,password,user:'fixture',database:'postgres',
       ssl:false,connectionTimeoutMillis:4000,statement_timeout:10000,query_timeout:12000,
       idle_in_transaction_session_timeout:15000,options:'-c search_path=public'});
     sessions.push(client);
     await client.connect();
   }
   return await run(...sessions);
 }finally{
   await Promise.allSettled(sessions.map(c=>c.end()));
   if(existsSync(join(data,'postmaster.pid')))exec('pg_ctl','-D',data,'-m','immediate','-w','-t','15','stop');
   rmSync(root,{force:true,recursive:true});
 }
}

// Caller holds the first transaction open while the second statement is in flight.
export async function waitForBlock(observer,holder,waiter){
 const deadline=performance.now()+5000;
 while(performance.now()<deadline){
   const result=await observer.query('SELECT $1::int = ANY(pg_blocking_pids($2::int)) AS blocked',
     [holder.processID,waiter.processID]);
   if(result.rows[0].blocked)return;
   await delay(20);
 }
 throw Error('PostgreSQL did not confirm the expected blocking session');
}
