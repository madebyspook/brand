import { mkdir, readFile, writeFile } from 'node:fs/promises';

/** Generates flat CSS and SCSS variables from nested tokens. */
function generateStyles(group, prefix = '') {
  for (const [name, value] of Object.entries(group)) {
    if (typeof value === 'object') {
      generateStyles(value, `${prefix}${name}-`);
    } else {
      css.push(`  --${prefix}${name}: ${value};`);
      scss.push(`$${prefix}${name}: ${value};`);
    }
  }
}

/** Top-level group names must be valid JavaScript identifiers for named exports. */
const source = JSON.parse(await readFile(new URL('../tokens.json', import.meta.url), 'utf8'));

/** Resolves token references, joins multiline values, and omits empty placeholders. */
function resolveReferences(value, path = '', chain = []) {
  if (Array.isArray(value)) {
    return value.map((entry) => {
      if (typeof entry !== 'string') throw new Error(`Expected string entries in ${path}`);
      return resolveReferences(entry, path, chain);
    }).join(', ');
  }

  if (typeof value === 'object') {
    return Object.fromEntries(Object.entries(value)
      .filter(([, child]) => child !== '')
      .map(([name, child]) => [name, resolveReferences(child, path ? `${path}.${name}` : name)]));
  }

  return value.replace(/\{([^{}]*)\}/g, (_, reference) => {
    const nextChain = [...chain, path];
    if (nextChain.includes(reference)) {
      throw new Error(`Circular token reference: ${[...nextChain, reference].join(' -> ')}`);
    }

    const target = reference.split('.').reduce((group, name) => (
      group && typeof group === 'object' && !Array.isArray(group) && Object.hasOwn(group, name)
        ? group[name] : undefined
    ), source);
    if ((typeof target !== 'string' && !Array.isArray(target)) || target === '') {
      throw new Error(`Unresolved token reference {${reference}} in ${path}`);
    }
    return resolveReferences(target, reference, nextChain);
  });
}

const tokens = resolveReferences(source);
const css = [];
const scss = [];
generateStyles(tokens);

/** Generates TypeScript types to enable token autocomplete. */
function describeToken(token) {
  if (typeof token === 'string') return 'string';
  const properties = Object.entries(token).map(([name, value]) => `"${name}": ${describeToken(value)};`);
  return `{ ${properties.join(' ')} }`;
}

const groups = Object.entries(tokens);
const out = new URL('../src/', import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, content] of Object.entries({
  'tokens.css': `:root {\n${css.join('\n')}\n}\n`,
  'tokens.scss': `${scss.join('\n')}\n`,
  'index.mjs': `${groups.map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`).join('\n')}\n`,
  'index.d.mts': `${groups.map(([name, value]) => `export declare const ${name}: ${describeToken(value)};`).join('\n')}\n`,
})) {
  await writeFile(new URL(name, out), content);
}
