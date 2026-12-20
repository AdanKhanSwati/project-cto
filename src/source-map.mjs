import {readdir,readFile,lstat} from 'node:fs/promises';
import path from 'node:path';
const excluded=new Set(['.git','node_modules','dist','build','.next','coverage']);
export async function mapSource(root){
 const evidence=[];let visited=0,skipped=0;
 async function walk(dir,depth=0){
 if(depth>20||visited>=10000)return;
 for(const e of await readdir(dir,{withFileTypes:true})){
 if(++visited>10000)return;
 if(e.isSymbolicLink()||excluded.has(e.name)||e.name.startsWith('.'))continue;
 const p=path.join(dir,e.name),rel=path.relative(root,p).split(path.sep).join('/');
 if(e.isDirectory()){await walk(p,depth+1);continue;}
 if(!e.isFile()||!/\.(?:[cm]?[jt]sx?|sql|prisma)$/.test(e.name))continue;
 if((await lstat(p)).size>262144){skipped++;continue;}
 const add=(type,label,line)=>evidence.push({type,label,path:rel,line,confidence:'heuristic'});
 if(/(?:^|\/)app\/(?:.*\/)?route\.[jt]s$/.test(rel))add('route-file',rel,1);
 if(/(?:^|\/)pages\/api\//.test(rel))add('route-file',rel,1);
 const lines=(await readFile(p,'utf8')).split(/\r?\n/);
 for(let i=0;i<lines.length;i++){
 const s=lines[i];
 if(/\b(?:app|router)\.(get|post|put|patch|delete)\s*\(/.test(s))add('http-handler','HTTP handler candidate',i+1);
 if(/\bcreateClient\s*\(/.test(s))add('integration','Client initialization candidate',i+1);
 if(/\bcreate\s+table\b/i.test(s))add('schema','SQL table declaration candidate',i+1);
 if(/\bmodel\s+\w+\s*\{/.test(s)&&e.name.endsWith('.prisma'))add('schema','Prisma model candidate',i+1);
 }
 }
 }
 await walk(root);return {evidence,visited,skipped,limitations:['Heuristic matches may include comments or dead code; no runtime claims.','No source snippets or secret values exported.']};
}
