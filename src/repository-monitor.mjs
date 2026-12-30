// Read-only monitoring decision core. Adapters must authenticate and persist atomically.
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
export async function monitorRepository({repository,branch,baseline,readHead,compare}){
 if(!/^[\w.-]+\/[\w.-]+$/.test(repository)||typeof branch!=='string'||!branch||!sha(baseline))throw Error('Explicit approved baseline required');
 const head=await readHead({repository,branch});
 if(!sha(head))throw Error('Invalid head');
 if(head===baseline)return {status:'unchanged',baseline,head};
 const result=await compare({repository,base:baseline,head});
 if(result?.base!==baseline||result?.head!==head||result?.status!=='ahead'||result?.complete!==true||!Array.isArray(result.files)||result.files.some(f=>typeof f!=='string'||!f))return {status:'review-required',baseline,head};
 return {status:'verification-required',repository,branch,baseline,head,changed:[...new Set(result.files)].sort(),incidentKey:JSON.stringify([repository,branch,baseline,head])};
}
