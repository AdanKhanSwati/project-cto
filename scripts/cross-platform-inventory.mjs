import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
export function classify(files){
 const modules=new Map(), evidence=[];
 for(const file of files){
 if(!/\.(kt|kts|java|[cm]?[jt]sx?|sql|css|scss)$|(?:^|\/)(?:AndroidManifest\.xml|package\.json|tsconfig(?:\.[\w-]+)?\.json|libs\.versions\.toml)$/.test(file))continue;
 const type=/(?:^|\/)(?:package\.json|tsconfig(?:\.[\w-]+)?\.json|libs\.versions\.toml)$/.test(file)?'configuration':/\.(css|scss)$/.test(file)?'style':/\.sql$/.test(file)?'database':/\.(kt|java)$/.test(file)?'jvm':/\.kts$/.test(file)?'gradle':file.endsWith('AndroidManifest.xml')?'android-manifest':'javascript';
 const test=/(^|\/)(test(?:[A-Z][A-Za-z0-9]*)?|tests|androidTest(?:[A-Z][A-Za-z0-9]*)?|__tests__)(\/|$)|\.(test|spec)\.[cm]?[jt]sx?$/.test(file);
 const module=file.split('/')[0];
 const key=module+':'+type;
 const entry=modules.get(key)||{module,type,files:0,tests:0};
 entry.files++;if(test)entry.tests++;modules.set(key,entry);
 if(evidence.length<5000)evidence.push({path:file,type,test});
 }
 return {modules:[...modules.values()],evidence,coverage:{eligible:[...modules.values()].reduce((n,m)=>n+m.files,0),reported:evidence.length},limitations:['Filename classification only; no dependency edges or verified defects','Tracked committed files only; no working tree changes','No source execution or content reads']};
}
export function inventory(root){
 const git=args=>execFileSync('git',['-C',root,...args],{encoding:'utf8',maxBuffer:16*1024*1024});
 const revision=git(['rev-parse','HEAD']).trim();
 const files=git(['ls-tree','-r','--name-only','-z',revision]).split('\0').filter(Boolean);
 return {revision,...classify(files)};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){
 if(!process.argv[2])throw Error('Repository path required');
 console.log(JSON.stringify(inventory(process.argv[2]),null,2));
}
