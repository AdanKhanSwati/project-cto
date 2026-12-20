import {businessRegistry} from './business-registry.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
export async function guardianPanel(db,owner,project){
 const registry=businessRegistry(db,owner,project);
 const rules=await registry.rules();
 const history=await registry.history();
 const events=history.results;
 if(!Array.isArray(events)) throw Error('History unavailable');
 return '<section><h2>Business protection</h2><p>Protected requirements: '+rules.length+'</p>'+
 (rules.length?'<ul>'+rules.map(r=>'<li>'+esc(r.id)+' — '+esc(r.priority)+' — version '+r.version+'</li>').join('')+'</ul>':'<p>No approved business requirements yet.</p>')+
 '<h3>Technical history</h3>'+
 (events.length?'<ul>'+events.map(e=>'<li>'+esc(e.kind)+' — '+esc(e.created_at)+'</li>').join('')+'</ul>':'<p>No recorded events.</p>')+
 '<p>Release status: independent workflow verification required. No automatic release.</p></section>';
}
