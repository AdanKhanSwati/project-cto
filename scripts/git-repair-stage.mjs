import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Trusted local repository only. Creates objects, never updates refs or executes candidate code.
export function gitRepairStage({cwd,base,path,original,replacement}){
 if(!/^[a-f0-9]{40}$/.test(base)||typeof path!=='string'||!/^([a-zA-Z0-9_-][a-zA-Z0-9_.-]*\/)*[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(path)||path.split('/').some(p=>p.toLowerCase()==='.git')||
 typeof original!=='string'||typeof replacement!=='string'||original===replacement||original.length>6000||replacement.length>12000)throw Error('Invalid staging input');
 const dir=mkdtempSync(join(tmpdir(),'cto-index-'));
 try{
 const env={PATH:process.env.PATH,HOME:dir,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_INDEX_FILE:join(dir,'index'),GIT_AUTHOR_NAME:'Project CTO',GIT_AUTHOR_EMAIL:'cto@localhost',GIT_COMMITTER_NAME:'Project CTO',GIT_COMMITTER_EMAIL:'cto@localhost'};
 const git=(args,input)=>execFileSync('git',['-c','core.hooksPath=/dev/null','-c','commit.gpgSign=false',...args],{cwd,env,input,encoding:'utf8',maxBuffer:1024*1024,timeout:15000});
 if(git(['cat-file','-t',base]).trim()!=='commit')throw Error('Baseline must be commit');
 const entry=git(['ls-tree',base,'--',path]).trim();
 const match=entry.match(/^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/);
 if(!match||match[3]!==path||git(['cat-file','blob',match[2]])!==original)throw Error('Stale or unsupported source');
 git(['read-tree',base]);
 const blob=git(['hash-object','-w','--stdin'],replacement).trim();
 git(['update-index','--cacheinfo',match[1]+','+blob+','+path]);
 const tree=git(['write-tree']).trim();
 const commit=git(['commit-tree',tree,'-p',base,'-m','Project CTO: unverified repair candidate']).trim();
 if(git(['diff-tree','--no-commit-id','--name-only','-r',base,commit]).trim()!==path)throw Error('Unexpected candidate diff');
 return {base,commit};
 }finally{rmSync(dir,{recursive:true,force:true});}
}
