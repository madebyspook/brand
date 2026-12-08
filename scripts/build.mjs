import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { generateDocs } from './docs.mjs';

/** Formats each glow intensity for box shadows, text shadows, and drop-shadow filters. */
function generateGlow(intensities) {
  const glow = { box: {}, text: {}, drop: {} };
  for (const [intensity, layers] of Object.entries(intensities)) {
    if (!layers.length) continue;

    glow.box[intensity] = layers.map(({ blur, spread, color }) =>
      `0 0 ${blur}px${spread ? ` ${spread}px` : ''} ${color}`);
    glow.text[intensity] = layers.map(({ blur, color }) => `0 0 ${blur}px ${color}`);
    glow.drop[intensity] = layers.map(({ blur, color }) => `drop-shadow(0 0 ${blur / 2}px ${color})`).join(' ');
  }
  return glow;
}

/** Generates flat CSS and SCSS variables from nested tokens. */
function generateStyles(group, prefix = '') {
  for (const [name, value] of Object.entries(group)) {
    if (typeof value === 'object') {
      generateStyles(value, `${prefix}${name}-`);
    } else {
      css.push(`  --brand-${prefix}${name}: ${value};`);
      scss.push(`$brand-${prefix}${name}: ${value};`);
    }
  }
}

/** Top-level group names must be valid JavaScript identifiers for named exports. */
const source = JSON.parse(await readFile(new URL('../tokens.json', import.meta.url), 'utf8'));
const glowDefinitions = source.glow;
source.glow = generateGlow(glowDefinitions);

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
const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');
const version = readme.match(/Current version is `(v\d+\.\d+\.\d+)`\./)?.[1];
if (!version) throw new Error('Current version not found in README.md');
const out = new URL('../src/', import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, content] of Object.entries({
  'tokens.css': `:root {\n${css.join('\n')}\n}\n`,
  'tokens.scss': `${scss.join('\n')}\n`,
  'index.mjs': `${groups.map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`).join('\n')}\n`,
  'index.d.mts': `${groups.map(([name, value]) => `export declare const ${name}: ${describeToken(value)};`).join('\n')}\n`,
})) {
  await writeFile(new URL(name, out), `/* Made by Spook Brand ${version} */\n${content}`);
}

await generateDocs(tokens, Object.fromEntries(Object.entries(glowDefinitions).map(([name, layers]) => [
  name, layers.map((layer) => ({ ...layer, color: resolveReferences(layer.color) })),
])));
