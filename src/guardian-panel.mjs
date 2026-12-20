import {businessRegistry} from './business-registry.mjs';
import {projectStore} from './d1-store.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export function renderGuardian(rules,events,snapshots){
 const assessment=events.find(e=>e.kind==='assessment');
 const report=assessment?JSON.parse(assessment.payload_json):null;
 const current=report&&Array.isArray(report.results)&&rules.length>0&&rules.every(r=>report.results.some(x=>x.ruleId===r.id&&x.version===r.version));
 const status=current?({block:'Changes require repair',review:'Verification required','eligible-for-review':'Eligible for human review'}[report.recommendation]||'Unknown'):'Not verified';
 const rows=rules.map(r=>{const result=current?report.results.find(x=>x.ruleId===r.id&&x.version===r.version):null;return '<li>'+esc(r.id)+' · '+esc(r.priority)+' · '+esc(result?.status||'unverified')+'</li>';}).join('');
 const history=kind=>events.filter(e=>e.kind===kind).map(e=>'<li>'+esc(e.created_at)+' · '+esc(e.id)+'</li>').join('');
 return '<section><h2>Release readiness</h2><p><strong>'+esc(status)+'</strong></p><p>Latest recorded assessment: '+esc(assessment?.created_at||'None')+' · '+esc(report?.commit||'No revision')+'</p><p>Not a live uptime check. No automatic release.</p><h3>Protected functionality ('+rules.length+')</h3>'+(rows?'<ul>'+rows+'</ul>':'<p>No approved rules.</p>')+'<h3>Project scans</h3><p>'+snapshots.length+' recent snapshots · Latest: '+esc(snapshots[0]?.created_at||'None')+'</p><h3>Incident history</h3>'+(history('incident')?'<ul>'+history('incident')+'</ul>':'<p>No recorded incidents; this does not establish absence of incidents.</p>')+'<h3>Repair recommendations</h3><p>'+ (current&&report.results.some(x=>x.status==='failed')?'Review failed business rules and rerun independent checks after repair.':'No verified repair recommendation recorded.')+'</p><h3>Release decisions</h3>'+(history('decision')?'<ul>'+history('decision')+'</ul>':'<p>No recorded decisions.</p>')+'<p>Approval actions are not enabled.</p></section>';
}
export async function guardianPanel(db,owner,project){
 const registry=businessRegistry(db,owner,project);
 const rules=await registry.rules();
 const history=await registry.history();
 const snapshots=await projectStore(db,owner).snapshots(project);
 if(!Array.isArray(history.results)||!Array.isArray(snapshots))throw Error('Records unavailable');
 return renderGuardian(rules,history.results,snapshots);
}
