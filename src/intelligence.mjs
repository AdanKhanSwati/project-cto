import {scan} from './scan.mjs';
export async function analyze(root){
 const inventory=await scan(root);
 const nodes=[],edges=[],findings=[...inventory.findings];
 const known={react:'React',next:'Next.js',vue:'Vue',express:'Express',fastify:'Fastify','@supabase/supabase-js':'Supabase',pg:'PostgreSQL',stripe:'Stripe',firebase:'Firebase',vite:'Vite'};
 for(const pkg of inventory.packages){
 const id='manifest:'+pkg.path;nodes.push({id,type:'manifest',label:pkg.path});
 for(const dep of pkg.dependencies){
 const target='dependency:'+dep;
 if(!nodes.some(n=>n.id===target))nodes.push({id:target,type:'dependency',label:known[dep]||dep});
 edges.push({from:id,to:target,type:'declares',evidence:pkg.path});
 }
 }
 return {schemaVersion:1,inventory,graph:{nodes,edges},technologies:[...new Set(inventory.packages.flatMap(p=>p.dependencies.filter(d=>Object.hasOwn(known,d)).map(d=>known[d])))],findings,limitations:['Dependency declarations do not establish runtime usage or working integrations.','No source execution, network access or business workflow verification.']};
}
