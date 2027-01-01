import {hybridRepair} from './hybrid-repair.mjs';
import {homedir} from 'node:os';
const ops={'<':(a,b)=>a<b,'<=':(a,b)=>a<=b,'>':(a,b)=>a>b,'>=':(a,b)=>a>=b,'===':(a,b)=>a===b,'!==':(a,b)=>a!==b};
const pattern=/^export const check = \(a, b\) => a (<=|>=|===|!==|<|>) b;$/;
const sourceFor=op=>'export const check = (a, b) => a '+op+' b;';
const cases=Object.keys(ops).flatMap(expected=>Object.keys(ops).filter(wrong=>wrong!==expected).map(wrong=>({expected,wrong})));
const useAI=process.argv.includes('--ai');
let llama,model,grammar,Session;
const counts={ai:0,deterministic:0,escalated:0};
try{
 if(useAI){
 const lib=await import('node-llama-cpp');Session=lib.LlamaChatSession;
 llama=await lib.getLlama({gpu:false,build:'never'});
 model=await llama.loadModel({modelPath:homedir()+'/cto-models/qwen-coder-3b.gguf'});
 grammar=await llama.createGrammarForJsonSchema({type:'object',properties:{search:{type:'string'},replacement:{type:'string'}}});
 }
 for(const [i,{expected,wrong}] of cases.entries()){
 const source=sourceFor(wrong);
 const checks=[[-1,0],[0,0],[1,0],[0,-1],[5,5],[5,6]].map(([a,b])=>({a,b,expected:ops[expected](a,b)}));
 const passes=s=>{const m=pattern.exec(s);return !!m&&checks.every(c=>ops[m[1]](c.a,c.b)===c.expected);};
 const result=await hybridRepair({source,failure:JSON.stringify(checks),maxAttempts:3,
 complete:async prompt=>{
 if(!useAI)throw Error('AI disabled');
 const context=await model.createContext({contextSize:4096,threads:4});
 try{return await new Session({contextSequence:context.getSequence()}).prompt(prompt,{grammar,temperature:0,maxTokens:256});}finally{await context.dispose();}
 },
 verify:async({original,candidate})=>({baselineFailed:!passes(original),regressionsPassed:passes(candidate),candidate}),
 alternatives:Object.keys(ops).filter(op=>op!==wrong).map(op=>({search:'a '+wrong+' b',replacement:'a '+op+' b'}))});
 counts[result.origin??'escalated']++;
 console.log(i+1,wrong,'=>',expected,result.origin??'escalated');
 }
 console.log(JSON.stringify({total:cases.length,mode:useAI?'hybrid':'deterministic-only',...counts},null,2));
 if(counts.escalated)process.exitCode=1;
}finally{if(llama)await llama.dispose();}
