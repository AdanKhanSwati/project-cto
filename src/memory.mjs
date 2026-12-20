import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
export function compare(previous,current){
 const key=e=>JSON.stringify([e.type,e.path,e.line,e.label]);
 const a=new Map((previous?.sourceEvidence||[]).map(e=>[key(e),e])),b=new Map(current.sourceEvidence.map(e=>[key(e),e]));
 return {added:[...b].filter(([k])=>!a.has(k)).map(([,v])=>v),removed:[...a].filter(([k])=>!b.has(k)).map(([,v])=>v)};
}
export async function saveSnapshot(dir,report){
 await mkdir(dir,{recursive:true,mode:0o700});
 const id=randomUUID(),file=path.join(dir,id+'.json'),tmp=file+'.tmp';
 await writeFile(tmp,JSON.stringify(report),{mode:0o600,flag:'wx'});await rename(tmp,file);return id;
}
export async function loadSnapshot(dir,id){
 if(!/^[0-9a-f-]{36}$/.test(id))throw Error('Invalid snapshot ID');
 return JSON.parse(await readFile(path.join(dir,id+'.json'),'utf8'));
}
