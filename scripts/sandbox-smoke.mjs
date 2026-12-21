import {isolatedCheck} from './isolated-check.mjs';
import {mkdtempSync,writeFileSync,chmodSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const image=process.env.CTO_SMOKE_IMAGE;
const checkout=mkdtempSync(join(tmpdir(),'cto-smoke-'));
try{
 chmodSync(checkout,0o755);
 writeFileSync(join(checkout,'fixture'),'booking-ok',{mode:0o644});
 const run=argv=>isolatedCheck({checkout,image,argv,timeoutMs:10000});
 assert.equal((await run(['sh','-ec','test "$(id -u)" = 65534; test "$(cat fixture)" = booking-ok; if touch /candidate/new; then exit 1; fi; if touch /root-write; then exit 1; fi; test "$(ls /sys/class/net)" = lo'])).status,'passed');
 assert.equal((await run(['sh','-c','exit 1'])).status,'unverified');
 console.log('Sandbox smoke: read-only source, non-root, network isolation and fail-closed exit verified');
}finally{rmSync(checkout,{recursive:true,force:true})}
