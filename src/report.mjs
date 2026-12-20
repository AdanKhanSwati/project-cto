import {analyze} from './intelligence.mjs';
import path from 'node:path';
console.log(JSON.stringify(await analyze(path.resolve(process.argv[2]||'.')),null,2));
