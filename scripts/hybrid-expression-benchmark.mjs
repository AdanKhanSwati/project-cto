import {hybridRepair} from './hybrid-repair.mjs';
import assert from 'node:assert/strict';
const groups=[
 {name:'arithmetic',ops:{'+':(a,b)=>a+b,'-':(a,b)=>a-b,'*':(a,b)=>a*b,'/':(a,b)=>a/b,'%':(a,b)=>a%b},inputs:[[2,3],[9,2],[-4,3],[0,2],[5,0]]},
 {name:'Boolean',ops:{'&&':(a,b)=>a&&b,'||':(a,b)=>a||b,'!==':(a,b)=>a!==b,'===':(a,b)=>a===b},inputs:[[true,true],[true,false],[false,true],[false,false]]},
 {name:'nullish',ops:{'??':(a,b)=>a??b,'||':(a,b)=>a||b,'&&':(a,b)=>a&&b},inputs:[[null,7],[undefined,7],[0,7],[false,7],['',7],[3,7]]}
];
let total=0,passed=0;
for(const {name,ops,inputs} of groups){
 const keys=Object.keys(ops);
 const code=op=>'export const check = (a, b) => a '+op+' b;';
 for(const expected of keys)for(const wrong of keys.filter(k=>k!==expected)){
  total++;
  const source=code(wrong);
  const checks=inputs.map(([a,b])=>[a,b,ops[expected](a,b)]);
  const matches=s=>keys.some(op=>s===code(op)&&checks.every(([a,b,v])=>Object.is(ops[op](a,b),v)));
  const r=await hybridRepair({source,failure:name,complete:async()=>{throw Error('AI disabled')},alternatives:keys.filter(k=>k!==wrong).map(k=>({search:'a '+wrong+' b',replacement:'a '+k+' b'})),verify:async({original,candidate})=>({baselineFailed:!matches(original),regressionsPassed:matches(candidate),candidate})});
  const ok=r.origin==='deterministic'&&r.candidate===code(expected);
  if(ok)passed++;
  console.log(name,wrong,'=>',expected,ok?'PASS':'FAIL');
 }
}
console.log(JSON.stringify({total,passed,failed:total-passed,mode:'deterministic-only'},null,2));
assert.equal(passed,total);
