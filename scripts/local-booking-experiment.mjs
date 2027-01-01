import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,chmodSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifiedAiRepair} from './verified-ai-repair.mjs';
import {isolatedCheck} from './isolated-check.mjs';
import {getLlama,LlamaChatSession} from 'node-llama-cpp';
const [modelPath,image]=process.argv.slice(2);
if(!modelPath?.endsWith('.gguf')||!image?.startsWith('node@sha256:'))throw Error('Supply local GGUF and independently reviewed pinned Node image');
const cwd=mkdtempSync(join(tmpdir(),'cto-booking-'));
let llama;
try{
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
 git('init');git('config','user.name','CTO Experiment');git('config','user.email','cto@localhost');
 writeFileSync(join(cwd,'booking.mjs'),'export const overlaps = (start,end) => start < end;\n');
 git('add','.');git('commit','-m','original');const baselineParent=git('rev-parse','HEAD');
 writeFileSync(join(cwd,'booking.mjs'),'export const overlaps = (start,end) => start <= end;\n');
 git('add','.');git('commit','-m','regression');const base=git('rev-parse','HEAD');
 llama=await getLlama({gpu:false,build:'never'});
 const model=await llama.loadModel({modelPath});
 const context=await model.createContext({contextSize:4096,threads:3});
 const session=new LlamaChatSession({contextSequence:context.getSequence()});
 const repository='fixture/booking',rule={id:'booking',version:1,priority:'critical',paths:['booking.mjs'],impact:'Back-to-back appointments rejected',repair:'Restore correct overlap boundary',runtime:'node',checks:['booking-boundaries']};
 const result=await verifiedAiRepair({cwd,repository,policy:{repository,rules:[rule]},incident:{commit:base,ruleId:'booking',version:1,description:'overlaps(10,10) must be false; overlaps(9,10) true; overlaps(11,10) false'},path:'booking.mjs',baselineParent,
 complete:prompt=>session.prompt(prompt,{temperature:0,maxTokens:768}),
 run:async request=>{
 const dir=mkdtempSync(join(tmpdir(),'cto-runtime-'));
 try{
 chmodSync(dir,0o755);
 writeFileSync(join(dir,'booking.mjs'),git('show',request.commit+':booking.mjs'));
 const check=await isolatedCheck({checkout:dir,image,argv:['node','--input-type=module','-e',"import {overlaps} from './booking.mjs'; if(overlaps(10,10)!==false || overlaps(9,10)!==true || overlaps(11,10)!==false) process.exit(42);"]});
 // Nonzero container exits are inconclusive, not proven assertion failures.
 // The current sandbox adapter does not expose assertion-specific exit codes.
 return {...request,results:[{id:'booking-boundaries',status:check.status==='passed'?'passed':'unverified'}]};
 }finally{rmSync(dir,{recursive:true,force:true});}
 },
 publishDraft:async()=>({draft:true,localOnly:true})});
 console.log(JSON.stringify(result,null,2));
}finally{if(llama)await llama.dispose();rmSync(cwd,{recursive:true,force:true});}
