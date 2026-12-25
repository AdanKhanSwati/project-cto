import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {inventory} from './cross-platform-inventory.mjs';
import {mapLinks} from './cross-platform-links.mjs';
import {contractCandidates} from './contract-candidates.mjs';
import {architecture,impact} from '../src/architecture.mjs';
export function combine(files,read,changed=[]){
 const backend=architecture(files,(f,max)=>{try{const s=read(f);return Buffer.byteLength(s)<=max?s:null;}catch{return null;}});
 const mobile=mapLinks(files,read);
 const contracts=contractCandidates(files,read);
 const edges=[...backend.edges,...contracts.apiEdges,...contracts.databaseEdges,...mobile.edges.map(e=>({file:e.from,target:e.to,line:e.line,kind:e.kind}))];
 const graph={...backend,edges};
 return {backend,mobile,contracts,impact:{...impact(graph,changed),complete:false},limitations:['Impact is a static candidate scope, not verified behavior','Mobile and SQL edges are heuristic; completeness is not established']};
}
export function analyze(root,changed=[]){
 const report=inventory(root);
 const git=args=>execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:1024*1024});
 const read=f=>git(['show',report.revision+':'+f]);
 return {revision:report.revision,inventoryCoverage:report.coverage,...combine(report.evidence.map(e=>e.path),read,changed)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 if(!process.argv[2])throw Error('Repository path required');
 console.log(JSON.stringify(analyze(process.argv[2],process.argv.slice(3)),null,2));
}
