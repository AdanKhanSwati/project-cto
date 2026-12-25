import {hybridRepair} from './hybrid-repair.mjs';
import assert from 'node:assert/strict';
const groups=[
 ['collections',{'a.includes(b)':(a,b)=>a.includes(b),'!a.includes(b)':(a,b)=>!a.includes(b),'a.every(x=>x===b)':(a,b)=>a.every(x=>x===b)},[[[],1],[[1,2],1],[[1,1],1],[[2],1]]],
 ['validation',{'Number.isInteger(a)':a=>Number.isInteger(a),'Number.isFinite(a)':a=>Number.isFinite(a),'Boolean(a)':a=>Boolean(a)},[[0],[1.5],[2],[NaN],[Infinity],['2']]],
 ['time',{'a>b':(a,b)=>a>b,'a>=b':(a,b)=>a>=b,'a<b':(a,b)=>a<b},[[100,90],[100,100],[100,110]]],
 ['finance',{'a+b':(a,b)=>a+b,'a-b':(a,b)=>a-b,'a*b':(a,b)=>a*b},[[100,20],[0,5],[5,0],[-5,2]]]
];
let total=0,passed=0,repairs=0,rejections=0;
for(const [name,ops,inputs] of groups){
 const keys=Object.keys(ops),code=k=>'export const check = (a,b) => '+k+';';
 for(const expected of keys)for(const wrong of keys.filter(k=>k!==expected)){
 const source=code(wrong), checks=inputs.map(args=>[args,ops[expected](...args)]);
 const matches=s=>keys.some(k=>s===code(k)&&checks.every(([args,v])=>Object.is(ops[k](...args),v)));
 const r=await hybridRepair({source,failure:name,complete:async()=>{throw Error('AI disabled')},alternatives:keys.filter(k=>k!==wrong).map(k=>({search:wrong,replacement:k})),verify:async({original,candidate})=>({baselineFailed:!matches(original),regressionsPassed:matches(candidate),candidate})});
 const ok=r.origin==='deterministic'&&r.candidate===code(expected);total++;if(ok){passed++;repairs++;}console.log(name,wrong,'=>',expected,ok?'PASS':'FAIL');
 }
 for(const scenario of ['no-original-failure','unavailable-verifier']){
 const source=code(keys[0]);
 const r=await hybridRepair({source,failure:scenario,complete:async()=>{throw Error('AI disabled')},alternatives:[{search:keys[0],replacement:keys[1]}],verify:async({candidate})=>{if(scenario==='unavailable-verifier')throw Error('offline');return {baselineFailed:false,regressionsPassed:true,candidate};}});
 const ok=r.status==='escalated';total++;if(ok){passed++;rejections++;}console.log(name,scenario,ok?'PASS':'FAIL');
 }
}
console.log(JSON.stringify({total,passed,failed:total-passed,repairs,rejections},null,2));
assert.equal(total,32);assert.equal(passed,total);
