const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export function randomToken(){return hex(crypto.getRandomValues(new Uint8Array(32)));}
export async function digest(token){return hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));}
export async function createSession(db,userId){const token=randomToken();await db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').bind(await digest(token),userId,Date.now()+86400000).run();return token;}
export async function sessionUser(db,token){if(!/^[a-f0-9]{64}$/.test(token||''))return null;return db.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND expires_at>?').bind(await digest(token),Date.now()).first();}
export async function revokeSession(db,token){if(/^[a-f0-9]{64}$/.test(token||''))await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await digest(token)).run();}
export function sessionCookie(token,maxAge=86400){return '__Host-cto_session='+token+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+maxAge;}
