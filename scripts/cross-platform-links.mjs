import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {inventory} from './cross-platform-inventory.mjs';
export function mapLinks(files,read){
 const routes=files.filter(f=>/(^|\/)app\/api\/.+\/route\.[jt]s$/.test(f)).map(f=>({file:f,endpoint:'/api/'+f.split('/app/api/').pop().replace(/^app\/api\//,'').replace(/\/route\.[jt]s$/,'')}));
 const edges=[],unmatched=[],skipped=[];
 for(const file of files.filter(f=>/\.kt$/.test(f))){
 let source;try{source=read(file);}catch{skipped.push(file);continue;}
 if(typeof source!=='string'||source.length>500000){skipped.push(file);continue;}
 const lines=source.split(/\r?\n/);
 for(let i=0;i<lines.length;i++){
 if(/^\s*(?:\/\/|\*|\/\*)/.test(lines[i]))continue;
 for(const match of lines[i].matchAll(/["'](\/api\/[A-Za-z0-9_/-]+)["']/g)){
 const endpoint=match[1].replace(/\/$/,'');
 const targets=routes.filter(r=>r.endpoint===endpoint);
 const evidence={from:file,line:i+1,endpoint};
 if(targets.length===1)edges.push({...evidence,to:targets[0].file,kind:'literal-route-candidate'});
 else unmatched.push({...evidence,reason:targets.length?'ambiguous':'no-exact-route'});
 }
 }
 }
 return {routes,edges,unmatched,skipped,limitations:['Literal references only; comments and unused strings may produce false positives','Dynamic routes, HTTP methods, authentication and runtime behavior not verified','Unmatched references are not confirmed defects']};
}
export function analyze(root){
 const report=inventory(root);
 const files=report.evidence.map(e=>e.path);
 const read=file=>execFileSync('git',['-C',root,'show',report.revision+':'+file],{encoding:'utf8',maxBuffer:512000});
 return {revision:report.revision,inventoryCoverage:report.coverage,...mapLinks(files,read)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 if(!process.argv[2])throw Error('Repository path required');
 console.log(JSON.stringify(analyze(process.argv[2]),null,2));
}
