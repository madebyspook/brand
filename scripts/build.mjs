#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const namePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const referencePattern = /\{([a-z][a-z0-9]*(?:-[a-z0-9]+)*)\}/g;

async function readTokens(path) {
  const source = JSON.parse(await readFile(path, 'utf8'));
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new Error(`Expected a token object in ${path}`);
  }
  for (const [name, value] of Object.entries(source)) {
    if (!namePattern.test(name) || typeof value !== 'string' || !value.trim() ||
        /[{}]/.test(value.replaceAll(referencePattern, ''))) {
      throw new Error(`Invalid token "${name}" in ${path}`);
    }
  }
  return source;
}

function resolveTokens(source) {
  const resolved = new Map();
  const resolving = new Set();

  function resolve(name) {
    if (resolved.has(name)) return resolved.get(name);
    if (!Object.hasOwn(source, name)) throw new Error(`Unknown token "${name}"`);
    if (resolving.has(name)) {
      throw new Error(`Circular token reference: ${[...resolving, name].join(' -> ')}`);
    }
    resolving.add(name);
    const value = source[name].replaceAll(referencePattern, (_, reference) => resolve(reference));
    resolving.delete(name);
    resolved.set(name, value);
    return value;
  }

  for (const name of Object.keys(source)) resolve(name);
  return resolved;
}

async function build() {
  const { values: options } = parseArgs({
    options: {
      overrides: { type: 'string' },
      out: { type: 'string' },
    },
  });
  if (options.overrides !== undefined && !options.out) {
    throw new Error('Provide --out when using --overrides');
  }

  const source = await readTokens(new URL('../tokens.json', import.meta.url));
  if (options.overrides !== undefined) {
    Object.assign(source, await readTokens(options.overrides));
  }
  const resolved = resolveTokens(source);
  const css = [];
  const scss = [];
  const types = [];

  for (const name of resolved.keys()) {
    const cssValue = source[name].replaceAll(referencePattern, (_, reference) => `var(--${reference})`);
    const scssValue = source[name].replaceAll(referencePattern, (_, reference) => `$${reference}`);
    css.push(`  --${name}: ${cssValue};`);
    scss.push(`$${name}: ${scssValue} !default;`);
    types.push(`  readonly "${name}": string;`);
  }

  const json = JSON.stringify(Object.fromEntries(resolved), null, 2);
  const comment = 'Generated from tokens.json.';
  const files = {
    'tokens.css': `/* ${comment} */\n:root {\n${css.join('\n')}\n}\n`,
    'tokens.scss': `// ${comment}\n${scss.join('\n')}\n`,
    'tokens.json': `${json}\n`,
    'index.cjs': `// ${comment}\nmodule.exports = Object.freeze(${json});\n`,
    'index.d.cts': `// ${comment}\ndeclare const tokens: {\n${types.join('\n')}\n};\nexport = tokens;\n`,
  };
  const out = options.out ?? fileURLToPath(new URL('../dist', import.meta.url));
  await mkdir(out, { recursive: true });

  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(out, name), content);
  }
}

try {
  await build();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
