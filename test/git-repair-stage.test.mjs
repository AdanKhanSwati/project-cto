import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gitRepairStage} from '../scripts/git-repair-stage.mjs';
test('real candidate changes only approved blob without moving HEAD or index',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'cto-stage-test-'));
 try{
 const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
 git('init');git('config','user.name','Test');git('config','user.email','test@example.invalid');
 writeFileSync(join(cwd,'booking.js'),'return start <= end;\n');
 writeFileSync(join(cwd,'other.js'),'unchanged\n');
 git('add','.');git('commit','-m','baseline');
 const base=git('rev-parse','HEAD');
 const original='return start <= end;\n',replacement='return start < end;\n';
 writeFileSync(join(cwd,'other.js'),'local staged edit\n');git('add','other.js');
 const status=git('status','--porcelain'),index=git('write-tree');
 const result=gitRepairStage({cwd,base,path:'booking.js',original,replacement});
 assert.equal(git('rev-parse',result.commit+'^'),base);
 assert.equal(git('show',result.commit+':booking.js'),replacement.trim());
 assert.equal(git('show',result.commit+':other.js'),'unchanged');
 assert.equal(git('rev-parse','HEAD'),base);
 assert.equal(git('write-tree'),index);
 assert.equal(git('status','--porcelain'),status);
 assert.equal(readFileSync(join(cwd,'booking.js'),'utf8'),original);
 assert.throws(()=>gitRepairStage({cwd,base,path:'booking.js',original:'stale',replacement}));
 assert.throws(()=>gitRepairStage({cwd,base,path:'../booking.js',original,replacement}));
 }finally{rmSync(cwd,{recursive:true,force:true});}
});
