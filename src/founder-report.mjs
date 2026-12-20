import {analyze} from './intelligence.mjs';
import {mapSource} from './source-map.mjs';
export async function founderReport(root){
 const a=await analyze(root),s=await mapSource(root);
 return {schemaVersion:2,generatedAt:new Date().toISOString(),technologies:a.technologies,graph:a.graph,sourceEvidence:s.evidence,findings:a.findings.map(f=>({...f,priority:f.type==='sensitive-file'?'review':'advisory'})),summary:{files:a.inventory.fileCount,declaredTechnologies:a.technologies.length,sourceCandidates:s.evidence.length,verification:'not-run'},limitations:[...a.limitations,...s.limitations]};
}
