import { diagnose } from './diagnosis.mjs';
import { parse } from '@babel/parser';
import { posix as path } from 'node:path';
import { isBuiltin } from 'node:module';

const extensions = ['.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx'];
const excluded =
  /(^|\/)(?:node_modules|coverage|vendor|build|dist|\.next|\.git|\.wrangler|\.cto|\.cto-memory)\//;
const testPath = /(^|\/)(?:__tests__|tests?|spec)\/|\.(?:test|spec)\.[^.]+$/;
const toolsPath = /^(?:scripts|tools)\//;
const string = (n) =>
  n?.type === 'StringLiteral'
    ? n.value
    : n?.type === 'TemplateLiteral' && n.expressions.length === 0
      ? n.quasis[0].value.cooked
      : null;
const method = /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/;
const messages = {
  'dynamic-code-execution': 'Dynamic code execution candidate; inspect input trust.',
  'dynamic-sql': 'Dynamic SQL construction candidate; inspect parameter binding.',
  'unsafe-html': 'Raw HTML assignment candidate; inspect sanitization.',
  'invalid-manifest':
    'A package manifest could not be read. Validate its JSON and dependency lists.',
  'no-test-command':
    'No test command is declared here. Confirm whether another workspace runs the tests.',
  'unresolved-import':
    'A relative import could not be linked. Check the path and any build-time generation.',
  'parse-failed': 'A file could not be parsed. Review its syntax or compiler extensions.',
  'unlinked-entry':
    'No test imports this entry through the mapped files. Check for external tests.',
  'undeclared-package':
    'An imported package is absent from the nearest manifest. Check workspace dependencies.',
};

function resolve(files, from, spec, absolute = false) {
  const base = path.normalize(absolute ? spec : path.join(path.dirname(from), spec));
  const options = [
    base,
    ...extensions.map((ext) => base + ext),
    ...extensions.map((ext) => base + '/index' + ext),
  ];
  if (/\.[cm]?jsx?$/.test(base))
    options.push(base.replace(/js(x?)$/, 'ts$1'), base.replace(/\.js$/, '.tsx'));
  return options.find((x) => files.has(x));
}

function inspect(filename, text, emit) {
  const plugins = ['decorators-legacy', 'importAttributes'];
  if (/\.[mc]?tsx?$/.test(filename)) plugins.push('typescript');
  if (/\.[jt]sx$|\.js$/.test(filename)) plugins.push('jsx');
  const ast = parse(text, { sourceType: 'unambiguous', plugins, attachComment: false });
  const stack = [ast.program];
  while (stack.length) {
    const n = stack.pop();
    if (!n?.type) continue;
    const line = n.loc.start.line;
    if (
      ['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(n.type) &&
      n.source
    )
      emit('import', line, string(n.source));
    if (
      n.type === 'ExportNamedDeclaration' &&
      /(?:^|\/)app\/(?:.*\/)?route\.[jt]s$/.test(filename)
    ) {
      const verb = n.declaration?.id?.name ?? n.declaration?.declarations?.[0]?.id?.name;
      if (method.test(verb)) emit('route', line, verb);
    }
    if (
      n.type === 'BinaryExpression' &&
      ['===', '=='].includes(n.operator) &&
      n.left.property?.name === 'pathname' &&
      string(n.right)?.startsWith('/')
    )
      emit('path-check', line);
    if (n.type === 'AssignmentExpression' && ['innerHTML','outerHTML'].includes(n.left.property?.name) && string(n.right) === null) emit('unsafe-html', line);
    if (['CallExpression','NewExpression'].includes(n.type) && ['eval','Function'].includes(n.callee?.name)) emit('dynamic-code-execution', line);
    if (n.type === 'CallExpression') {
      const fn = n.callee,
        arg = string(n.arguments[0]);
      if (fn.type === 'Import' || fn.name === 'require') emit('import', line, arg);
      const op = fn.property?.name;
      if (
        ['app', 'router', 'fastify'].includes(fn.object?.name) &&
        method.test(op?.toUpperCase()) &&
        arg?.startsWith('/')
      )
        emit('route', line, op.toUpperCase());
      if (op === 'prepare' && ['TemplateLiteral','BinaryExpression'].includes(n.arguments[0]?.type) && arg === null) emit('dynamic-sql', line);
      if (op === 'prepare' && arg) {
        const m =
          /^\s*(select\b[\s\S]*?\bfrom|insert(?:\s+or\s+ignore)?\s+into|update|delete\s+from)\s+["`\[]?([A-Za-z_]\w*)/i.exec(
            arg,
          );
        if (m) emit(/^select/i.test(m[1]) ? 'reads' : 'writes', line, m[2].toLowerCase());
      }
    }
    for (const [k, v] of Object.entries(n)) {
      if (k === 'loc' || k === 'extra') continue;
      if (Array.isArray(v)) {
        for (const child of v) if (child?.type) stack.push(child);
      } else if (v?.type) stack.push(v);
    }
  }
}

// The caller supplies immutable, tracked files. Never load a project's modules.
export function architecture(
  paths,
  read,
  {
    maxFiles = 500,
    maxBytes = 4_000_000,
    maxFile = 160_000,
    maxEvidence = 2000,
    generated = [],
  } = {},
) {
  const files = new Set([...paths, ...generated]),
    manifests = new Map(),
    modules = [],
    tables = new Map();
  const findings = [],
    edges = [],
    signals = [],
    pending = [],
    imports = new Map(),
    roots = [];
  const coverage = {
    eligible: 0,
    parsed: 0,
    bytes: 0,
    oversized: 0,
    budgetSkipped: 0,
    invalid: 0,
    omitted: 0,
  };
  const push = (array, item) => {
    if (findings.length + edges.length + signals.length >= maxEvidence) {
      coverage.omitted++;
      return;
    }
    array.push(item);
  };
  const find = (type, file, line = 1) =>
    push(findings, { type, file, line, detail: messages[type] });
  const eligible = [...paths]
    .filter(
      (f) =>
        !excluded.test(f) &&
        !/(^|\/)\.|\.min\.js$|\.d\.[cm]?ts$/.test(f) &&
        (extensions.includes(path.extname(f)) ||
          path.basename(f) === 'package.json' ||
          f.endsWith('.sql')),
    )
    .sort();
  coverage.eligible = eligible.length;
  for (const file of eligible) {
    if (coverage.parsed + coverage.invalid >= maxFiles) {
      coverage.budgetSkipped++;
      continue;
    }
    const bytes = read(file, maxFile);
    if (bytes == null || Buffer.byteLength(bytes) > maxFile) {
      coverage.oversized++;
      continue;
    }
    if (coverage.bytes + Buffer.byteLength(bytes) > maxBytes) {
      coverage.budgetSkipped++;
      continue;
    }
    coverage.bytes += Buffer.byteLength(bytes);
    const text = bytes.toString('utf8');
    if (path.basename(file) === 'package.json') {
      try {
        const pkg = JSON.parse(text);
        if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) throw Error();
        const packages = new Set();
        for (const group of [
          pkg.dependencies,
          pkg.devDependencies,
          pkg.peerDependencies,
          pkg.optionalDependencies,
        ]) {
          if (group === undefined) continue;
          if (!group || typeof group !== 'object' || Array.isArray(group)) throw Error();
          for (const name of Object.keys(group))
            if (/^(?:@[\w.-]+\/)?[\w.-]{1,128}$/.test(name)) packages.add(name);
        }
        manifests.set(path.dirname(file), { file, packages });
        if (typeof pkg.scripts?.test !== 'string' || !pkg.scripts.test.trim())
          find('no-test-command', file);
      } catch {
        coverage.invalid++;
        find('invalid-manifest', file);
        continue;
      }
    } else if (file.endsWith('.sql')) {
      // Static DDL candidates. Match identifiers only, never export SQL or literal values.
      const ddl = text.replace(/--[^\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'/g, (s) =>
        s.replace(/[^\n]/g, ' '),
      );
      let line = 1;
      for (const row of ddl.split('\n')) {
        for (const m of row.matchAll(/\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?["`\[]?(\w+)/gi))
          tables.set(m[1].toLowerCase(), { file, line });
        line++;
      }
    } else {
      const isTest = testPath.test(file);
      if (isTest) roots.push(file);
      modules.push(file);
      try {
        inspect(file, text, (kind, line, value) => {
          if (['dynamic-code-execution','dynamic-sql','unsafe-html'].includes(kind)) { if (!isTest && !toolsPath.test(file)) find(kind,file,line); }
          else if (kind === 'import' && value) pending.push({ file, line, kind, value });
          else if (!isTest && !toolsPath.test(file) && ['reads', 'writes'].includes(kind))
            pending.push({ file, line, kind, value });
          else if (!isTest && !toolsPath.test(file) && kind !== 'import')
            push(signals, { kind, file, line, method: value });
        });
      } catch {
        coverage.invalid++;
        find('parse-failed', file);
        continue;
      }
    }
    coverage.parsed++;
  }
  const configs = new Map();
  for (const file of paths.filter(f=>/(^|\/)tsconfig\.json$/.test(f))) {
    try {
      const cfg=JSON.parse(read(file,160000).toString());
      configs.set(path.dirname(file),cfg.compilerOptions??{});
    } catch { /* unsupported config; do not guess */ }
  }
  function alias(from,spec) {
    let dir=path.dirname(from);
    while(!configs.has(dir)&&dir!=='.')dir=path.dirname(dir);
    const cfg=configs.get(dir);
    if(!cfg)return null;
    for(const [key,targets] of Object.entries(cfg.paths??{})){
      const star=key.indexOf('*');
      const match=star<0?(key===spec?'':null):spec.startsWith(key.slice(0,star))&&spec.endsWith(key.slice(star+1))?spec.slice(star,spec.length-key.slice(star+1).length):null;
      if(match===null||!Array.isArray(targets))continue;
      for(const target of targets)if(typeof target==='string'){
        const candidate=resolve(files,from,path.join(dir,cfg.baseUrl??'.',target.replace('*',match)),true);
        if(candidate)return candidate;
      }
    }
    return null;
  }
  const deps = new Set();
  for (const { file, line, kind, value } of pending) {
    if (kind !== 'import') {
      const declaration = tables.get(value);
      if (declaration)
        push(edges, {
          file,
          line,
          kind,
          target: declaration.file,
          targetLine: declaration.line,
          table: value,
        });
    } else if (value.startsWith('./') || value.startsWith('../') || alias(file,value)) {
      const target = alias(file,value) ?? resolve(files, file, value);
      if (!target) {
        find('unresolved-import', file, line);
        continue;
      }
      if (!imports.has(file)) imports.set(file, new Set());
      imports.get(file).add(target);
      push(edges, { file, line, kind, target });
    } else if (!isBuiltin(value) && /^(?:@[\w.-]+\/)?[a-zA-Z0-9_][\w.-]*(?:\/|$)/.test(value)) {
      const name = value
        .split('/')
        .slice(0, value.startsWith('@') ? 2 : 1)
        .join('/');
      let dir = path.dirname(file);
      while (!manifests.has(dir) && dir !== '.') dir = path.dirname(dir);
      const manifest = manifests.get(dir);
      if (manifest?.packages.has(name)) {
        deps.add(name);
        push(edges, { file, line, kind: 'uses', target: manifest.file, package: name });
      } else if (manifest) find('undeclared-package', file, line);
    }
  }
  function reachable(start) {
    const seen = new Set(start);
    for (const f of seen) for (const next of imports.get(f) ?? []) seen.add(next);
    return seen;
  }
  const tested = reachable(roots);
  const entries = [
    ...new Set([
      ...signals.map((s) => s.file),
      ...modules.filter(
        (f) => /(^|\/)(worker|server|main)\.[mc]?[jt]s$/.test(f) && !testPath.test(f),
      ),
    ]),
  ];
  for (const file of entries) if (!tested.has(file)) find('unlinked-entry', file);
  const summary = {
    files: paths.length,
    modules: modules.length,
    manifests: manifests.size,
    declaredTables: tables.size,
    testModules: roots.length,
    testLinkedEntries: entries.filter((f) => tested.has(f)).length,
    entryCandidates: entries.length,
    sourceCandidates: signals.length,
    verification: 'not-run',
  };
  coverage.complete =
    !coverage.oversized && !coverage.invalid && !coverage.budgetSkipped && !coverage.omitted;
  return {
    diagnosis: diagnose({findings,edges,coverage}),
    schemaVersion: 3,
    coverage,
    summary,
    packages: [...deps].sort(),
    signals,
    edges,
    findings,
    limitations: [
      'Only supported tracked files are parsed. Dynamic paths, aliases and generated files can affect findings.',
      'Test links show static imports. They do not establish execution, coverage or working user flows.',
    ],
  };
}

// Follow dependencies in reverse to suggest a concrete retest scope for a change.
export function impact(report, changed) {
  const reverse = new Map();
  for (const { file, target } of report.edges) {
    if (!reverse.has(target)) reverse.set(target, new Set());
    reverse.get(target).add(file);
  }
  const affected = new Set(changed);
  for (const target of affected) {
    for (const importer of reverse.get(target) ?? []) affected.add(importer);
  }
  return {
    affected: [...affected].sort(),
    suggestedTests: [...affected].filter((p) => testPath.test(p)).sort(),
    signals: report.signals.filter((s) => affected.has(s.file)),
    complete:
      report.coverage.complete && !report.findings.some((f) => f.type === 'unresolved-import'),
  };
}
