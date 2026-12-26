// Offline, single-incident repair. Run from the affected revision with an explicit
// local GGUF path and node-llama-cpp 3.22.4 installed in a parent directory.
// Nothing is executed from model output. stdout contains a proposed file only.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const original = '! touch /candidate/new; ! touch /root-write;';
export function proposeWriteRepair(source, output) {
  if (source.split(original).length !== 2) throw Error('Unexpected baseline');
  const code = output.match(/^\x60{3}sh\n([\s\S]*?)\n\x60{3}(?:\n|$)/)?.[1];
  const lines = code?.split('\n').map(line => line.trim());
  if (lines?.length !== 6) throw Error('Unexpected proposal');
  const guards = ['/candidate/new', '/root-write'].map((path, index) => {
    const [condition, action, end] = lines.slice(index * 3, index * 3 + 3);
    if (condition !== 'if touch ' + path + '; then' || action !== 'exit 1' || end !== 'fi')
      throw Error('Unexpected proposal');
    return condition + ' ' + action + '; ' + end + ';';
  });
  return source.replace(original, guards.join(' '));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = readFileSync(new URL('./sandbox-smoke.mjs', import.meta.url), 'utf8');
  if (!source.includes(original)) throw Error('Repair does not apply');
  const modelPath = resolve(process.argv[2]);
  const { getLlama, LlamaChatSession } = await import('node-llama-cpp');
  const llama = await getLlama({gpu:false, build:'never'});
  try {
    const model = await llama.loadModel({modelPath});
    const context = await model.createContext({contextSize:1024, threads:3});
    const session = new LlamaChatSession({contextSequence:context.getSequence()});
    const prompt='Write POSIX shell code for a read-only filesystem test. If touch /candidate/new succeeds, immediately exit 1. If touch /root-write succeeds, immediately exit 1. Use if then fi. No echo, no else. Return only shell code.';
    const output=await session.prompt(prompt,{temperature:0,maxTokens:85,responsePrefix:'```sh\nif touch /candidate/new; then'});
    process.stdout.write(proposeWriteRepair(source, output));
  } finally {
    await llama.dispose();
  }
}
