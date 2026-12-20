import {internalInstallationToken} from './github-app.mjs';
import {githubInventory} from './github-inventory.mjs';
export async function internalAnalysis(env){
 const token=await internalInstallationToken(env);
 return githubInventory({owner:'AdanKhanSwati',repo:'project-cto',token});
}
