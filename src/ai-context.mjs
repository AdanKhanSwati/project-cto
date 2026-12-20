// Only aggregate counts and allowlisted technology labels leave the local analysis boundary.
const allowed=new Set(['React','Next.js','Vue','Express','Fastify','Supabase','PostgreSQL','Stripe','Firebase','Vite']);
export function reasoningContext(report){
 return {technologies:(report.technologies||[]).filter(t=>allowed.has(t)),files:Number(report.summary?.files)||0,sourceCandidates:Number(report.summary?.sourceCandidates)||0,verification:'not-run',reviewCount:(report.findings||[]).length};
}
export function founderPrompt(report){
 return [{role:'system',content:'Explain technical inventory in plain language. Never claim functionality, security or production readiness is verified. Recommend manual verification. Do not request credentials.'},{role:'user',content:JSON.stringify(reasoningContext(report))}];
}
