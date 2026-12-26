import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseCandidate,generateCandidate} from '../scripts/local-repair-candidate.mjs';
const edit=(search,replacement)=>JSON.stringify({search,replacement});
for(const [name,source,search,replacement] of [
 ['booking boundary','return start <= previousEnd;', '<=', '<'],
 ['loyalty threshold','return points > 5;', '> 5', '>= 5'],
 ['null handling','return user.name;', 'user.name', 'user?.name'],
 ['literal replacement','return value;', 'value', '"$&"']
]){
 test(name+' remains an unverified candidate',async()=>{
  const result=await generateCandidate({source,failure:name,complete:async()=>edit(search,replacement)});
  assert.deepEqual(result,{status:'unverified',source:source.replace(search,()=>replacement)});
 });
}
test('rejects ambiguous, stale, malformed and unchanged edits',()=>{
 for(const output of [edit('x','y'),edit('missing','y'),edit('x x','x x'),'not JSON',JSON.stringify({search:'x x',replacement:'y',path:'secret'}),edit('','y')])
  assert.throws(()=>parseCandidate(output,'x x'));
});
test('rejects oversized inputs before model invocation',async()=>{
 await assert.rejects(generateCandidate({source:'x'.repeat(6001),failure:'bug',complete:async()=>assert.fail('model called')}));
});
test('model failure propagates without a candidate',async()=>{
 await assert.rejects(generateCandidate({source:'x',failure:'bug',complete:async()=>{throw Error('offline model unavailable')}}));
});
