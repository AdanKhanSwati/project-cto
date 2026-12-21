import {spawn} from 'node:child_process';
import {realpathSync,statSync} from 'node:fs';
// Trusted host configuration only. Image must be independently reviewed and pinned.
export function isolatedCheck({checkout,image,argv,timeoutMs=60000}){
 if(!/^[a-z0-9./:_-]+@sha256:[a-f0-9]{64}$/.test(image)||!Array.isArray(argv)||!argv.length||!argv.every(x=>typeof x==='string'&&!x.includes('\0'))||!Number.isSafeInteger(timeoutMs)||timeoutMs<1000||timeoutMs>300000)throw Error('Invalid sandbox configuration');
 const source=realpathSync(checkout);
 if(!statSync(source).isDirectory()||source.includes(','))throw Error('Invalid checkout');
 const name='cto-'+crypto.randomUUID();
 return new Promise(resolve=>{
 const child=spawn('docker',['run','--rm','--pull=never','--name',name,'--network=none','--read-only','--cap-drop=ALL','--security-opt=no-new-privileges','--user=65534:65534','--memory=512m','--cpus=1','--pids-limit=128','--tmpfs','/tmp:rw,nosuid,nodev,size=64m','--mount','type=bind,source='+source+',target=/candidate,readonly','--workdir','/candidate',image,...argv],{stdio:'ignore'});
 let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;child.kill('SIGKILL');const cleanup=spawn('docker',['rm','-f',name],{stdio:'ignore'});cleanup.on('error',()=>{});},timeoutMs);
 child.on('error',()=>{clearTimeout(timer);resolve({status:'unverified'})});
 child.on('close',code=>{clearTimeout(timer);resolve({status:timedOut||code!==0?'unverified':'passed'})});
 });
}
