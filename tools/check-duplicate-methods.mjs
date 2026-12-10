#!/usr/bin/env node
// Audit the reachable module graph for shadowed duplicate class methods.
// A later method definition silently overrides an earlier one in JS classes;
// this checker fails (exit 1) listing file, class, (kind,static,name), lines.
// Usage: node tools/check-duplicate-methods.mjs [entryFile]
// Default entry: <repo>/src/main.js. Requires the `acorn` devDependency.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

const toolDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(toolDir, '..');
const entry = process.argv[2] ? resolve(process.argv[2]) : join(repoRoot, 'src/main.js');
const baseForDisplay = entry.startsWith(repoRoot) ? repoRoot : dirname(entry);
const display = (p) => (isAbsolute(p) && p.startsWith(baseForDisplay) ? relative(baseForDisplay, p) : p);

function resolveImport(from, spec) {
  const base = resolve(dirname(from), spec);
  for (const c of [base, `${base}.js`, `${base}.mjs`, join(base, 'index.js')]) {
    if (existsSync(c)) return c;
  }
  return null;
}

// Reachable graph (same BFS semantics as test-integration.js)
const seen = new Set();
const queue = [entry];
while (queue.length) {
  const f = queue.pop();
  if (seen.has(f)) continue;
  seen.add(f);
  let src;
  try { src = readFileSync(f, 'utf8'); } catch { continue; }
  for (const m of src.matchAll(/(?:import|export)[^'"]*from\s*['"]([^'"]+)['"]|import\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1] || m[2];
    if (!spec.startsWith('.')) continue;
    const t = resolveImport(f, spec);
    if (t && !seen.has(t)) queue.push(t);
  }
}

const problems = [];
for (const file of [...seen].sort()) {
  let ast;
  try {
    ast = parse(readFileSync(file, 'utf8'), { ecmaVersion: 'latest', sourceType: 'module', locations: true });
  } catch (e) {
    problems.push(`${display(file)}: PARSE FAILURE ${e.message.split('\n')[0]}`);
    continue;
  }
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
      const groups = new Map();
      for (const el of node.body.body) {
        if (el.type !== 'MethodDefinition') continue;
        const name = el.key?.name ?? el.key?.value;
        if (name == null) continue;
        const key = `${el.kind}|static=${!!el.static}|${String(name)}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(el.loc.start.line);
      }
      for (const [key, lines] of groups) {
        if (lines.length > 1) {
          problems.push(`${display(file)} class=${node.id?.name || '(anonymous)'} ${key} lines=${lines.join(',')}`);
        }
      }
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk); else walk(v);
    }
  };
  walk(ast);
}

console.log(`duplicate-method audit: ${seen.size} reachable files from ${display(entry)}`);
if (problems.length) {
  console.error(`FAIL ${problems.length} duplicate group(s) / parse failure(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('OK: 0 duplicate method groups');
