import {createServer} from 'node:http';
import {founderReport} from './founder-report.mjs';
import {saveSnapshot} from './memory.mjs';
import path from 'node:path';
const root=path.resolve(process.argv[2]||'.');
const storage=path.resolve(process.env.CTO_MEMORY_DIR||'.cto-memory');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const server=createServer(async(req,res)=>{
 res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'");
 res.setHeader('Cache-Control','no-store');
 if(req.url!=='/'||req.method!=='GET'){res.writeHead(404);res.end();return;}
 try{const r=await founderReport(root);res.setHeader('Content-Type','text/html; charset=utf-8');
 res.end(`<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Project CTO</title><style>body{font:16px system-ui;background:#101216;color:#eee;max-width:960px;margin:48px auto;padding:24px}h1{font-size:36px}section{border:1px solid #343840;border-radius:12px;padding:20px;margin:16px 0}small{color:#aab}li{margin:8px 0}</style><h1>Technical workspace</h1><small>Local read-only analysis · Runtime verification not performed</small><section><h2>Overview</h2><p>${r.summary.files} files · ${r.summary.declaredTechnologies} technologies · ${r.summary.sourceCandidates} source candidates</p><p>${r.technologies.map(esc).join(', ')||'No recognized dependencies'}</p></section><section><h2>Findings</h2><ul>${r.findings.map(f=>'<li>'+esc(f.type)+' — '+esc(f.path)+'</li>').join('')}</ul></section><section><h2>Architecture evidence</h2><ul>${r.sourceEvidence.slice(0,200).map(e=>'<li>'+esc(e.label)+' — '+esc(e.path)+':'+e.line+'</li>').join('')}</ul></section><section><h2>Limitations</h2><ul>${r.limitations.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul></section></html>`);
 }catch{res.writeHead(500);res.end('Analysis failed');}
});server.listen(4173,'127.0.0.1',()=>console.log('Workspace: http://127.0.0.1:4173'));
