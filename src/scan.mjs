import {readdir,readFile,lstat} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const skip=new Set(['.git','node_modules','dist','build','.next','coverage']);
export async function scan(root){
 const files=[], findings=[], packages=[];
 async function walk(dir,depth=0){
 if(depth>20||files.length>=10000)return;
 for(const e of await readdir(dir,{withFileTypes:true})){
 if(files.length>=10000)break;
 if(e.isSymbolicLink()||skip.has(e.name))continue;
 const p=path.join(dir,e.name), rel=path.relative(root,p);
 if(e.isDirectory()){await walk(p,depth+1);continue;}
 if(!e.isFile())continue;
 files.push(rel);
 if(/^\.env($|\.)/.test(e.name)&&! /example|sample|template/.test(e.name))findings.push({type:'sensitive-file',path:rel,detail:'Review whether this environment file is tracked; contents not read.'});
 if(e.name==='package.json'&&(await lstat(p)).size<262144){
 try{const j=JSON.parse(await readFile(p,'utf8'));packages.push({path:rel,dependencies:Object.keys({...j.dependencies,...j.devDependencies}),scripts:Object.keys(j.scripts||{})});if(!j.scripts?.test)findings.push({type:'missing-test-script',path:rel,detail:'No test script declared; tests may exist elsewhere.'});}catch{findings.push({type:'invalid-manifest',path:rel});}
 }
 }
 }
 await walk(root);
 return {fileCount:files.length,packages,findings,limitations:['Static inventory only; no runtime verification','Traversal limited to 10000 files and 20 directory levels']};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){console.log(JSON.stringify(await scan(path.resolve(process.argv[2]||'.')),null,2));}
