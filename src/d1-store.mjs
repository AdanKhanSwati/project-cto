// ownerId must originate from a verified server-side session, never request input.
export function projectStore(db,ownerId){
 if(typeof ownerId!=='string'||!ownerId)throw Error('Authenticated owner required');
 return {
 async list(){return (await db.prepare('SELECT id,name,repository,created_at FROM projects WHERE owner_id=? ORDER BY created_at DESC').bind(ownerId).all()).results;},
 async get(id){return db.prepare('SELECT id,name,repository FROM projects WHERE owner_id=? AND id=?').bind(ownerId,id).first();},
 async snapshots(id){return (await db.prepare('SELECT id,created_at FROM snapshots WHERE owner_id=? AND project_id=? ORDER BY created_at DESC LIMIT 100').bind(ownerId,id).all()).results;}
 };
}
