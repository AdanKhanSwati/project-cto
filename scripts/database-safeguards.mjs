export function safeguards(files,read){
 const evidence=[],skipped=[];
 for(const file of files.filter(f=>f.endsWith('.sql'))){
 let source;try{source=read(file);if(typeof source!=='string'||source.length>500000)throw Error();}catch{skipped.push(file);continue;}
 const s=source.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g,x=>x.replace(/[^\n]/g,' '));
 for(const m of s.matchAll(/\bcreate\s+(?:constraint\s+)?trigger\s+(\w+)\s+([\s\S]*?)\bon\s+([\w.]+)\s+([\s\S]*?)execute\s+(?:function|procedure)\s+([\w.]+)\s*\(/gi)){
 evidence.push({file,line:s.slice(0,m.index).split('\n').length,kind:'trigger-candidate',name:m[1],table:m[3],function:m[5],verification:'not-run'});
 }
 for(const m of s.matchAll(/\bfor\s+(?:no\s+key\s+)?update\b|\bpg_advisory_xact_lock\s*\(/gi))evidence.push({file,line:s.slice(0,m.index).split('\n').length,kind:'lock-candidate',verification:'not-run'});
 }
 return {evidence,skipped,limitations:['Lexical candidates only; function association and deployed schema not verified','Never suppress a finding based solely on these candidates']};
}
