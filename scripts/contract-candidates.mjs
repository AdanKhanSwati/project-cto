import {parse} from '@babel/parser';
export function contractCandidates(files,read){
 const routes=[],clients=[],tables=[],queries=[],skipped=[];
 for(const file of files){
 if(!/\.(kt|sql|[jt]sx?)$/.test(file))continue;
 let s;try{s=read(file);if(typeof s!=='string'||s.length>500000)throw Error();}catch{skipped.push(file);continue;}
 if(file.endsWith('.kt')){
 for(const [i,line] of s.split('\n').entries()){
 if(/^\s*(\/\/|\*|\/\*)/.test(line))continue;
 for(const m of line.matchAll(/"([^"\n]*?\/api\/[\w/-]+)(?=["$?])/g)){
 const endpoint=m[1].slice(m[1].indexOf('/api/')).replace(/\/$/,'');
 const verb=/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b/.exec(line);
 clients.push({file,line:i+1,endpoint,methodCandidate:verb?.[1]??null,kind:'string-prefix'});
 }
 }
 }else if(file.endsWith('.sql')){
 const clean=s.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'/g,x=>x.replace(/[^\n]/g,' '));
 for(const m of clean.matchAll(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?([a-z_]\w*)(?:\.([a-z_]\w*))?/gi))tables.push({file,table:(m[2]??m[1]).toLowerCase(),line:clean.slice(0,m.index).split('\n').length});
 }else{
 let ast;try{ast=parse(s,{sourceType:'unambiguous',plugins:['typescript','jsx','decorators-legacy']});}catch{skipped.push(file);continue;}
 const route=/(?:^|\/)app\/api\/(.+)\/route\.[jt]s$/.exec(file);
 const methods=new Set();
 for(const n of ast.program.body)if(n.type==='ExportNamedDeclaration'){
 for(const id of [n.declaration?.id,...(n.declaration?.declarations??[]).map(d=>d.id),...(n.specifiers??[]).map(d=>d.exported)])if(/^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(id?.name??''))methods.add(id.name);
 }
 if(route)routes.push({file,endpoint:'/api/'+route[1],methods:[...methods]});
 const stack=[ast.program];
 while(stack.length){
 const n=stack.pop();if(!n?.type)continue;
 const tag=n.tag?.name??n.tag?.property?.name??(n.tag?.type==='CallExpression'?n.tag.callee?.name:null);
 if(n.type==='TaggedTemplateExpression'&&['sql','query'].includes(tag)){
 for(const q of n.quasi.quasis)for(const m of q.value.raw.matchAll(/\b(from|join|update|insert\s+into|delete\s+from)\s+([a-z_]\w*)(?:\.([a-z_]\w*))?/gi))queries.push({file,line:q.loc.start.line,table:(m[3]??m[2]).toLowerCase(),operation:m[1].toLowerCase()});
 }
 for(const [k,v] of Object.entries(n))if(k!=='loc'&&k!=='extra'){if(Array.isArray(v)){for(const c of v)if(c?.type)stack.push(c);}else if(v?.type)stack.push(v);}
 }
 }
 }
 const apiEdges=[],review=[],databaseEdges=[];
 for(const c of clients){
 const targets=routes.filter(r=>r.endpoint===c.endpoint);
 if(targets.length!==1)continue;
 const r=targets[0];apiEdges.push({file:c.file,target:r.file,line:c.line,kind:'api-candidate'});
 if(c.methodCandidate&&r.methods.length&&!r.methods.includes(c.methodCandidate)&&!(c.methodCandidate==='HEAD'&&r.methods.includes('GET'))&&c.methodCandidate!=='OPTIONS')review.push({file:c.file,line:c.line,target:r.file,kind:'method-review'});
 }
 for(const q of queries){const matches=tables.filter(t=>t.table===q.table);if(matches.length===1)databaseEdges.push({file:q.file,target:matches[0].file,line:q.line,kind:'sql-candidate',table:q.table});}
 return {routes,clients,tables,queries,apiEdges,databaseEdges,review,skipped,limitations:['String prefixes and same-line verbs are heuristic; no request schema or runtime verification','Tagged SQL only; schema-qualified names may collide; no migration execution','Review candidates are not verified defects']};
}
