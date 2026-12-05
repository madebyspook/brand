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
const tokens = JSON.parse(await readFile(new URL('../tokens.json', import.meta.url), 'utf8'));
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
const out = new URL('../dist/', import.meta.url);
await mkdir(out, { recursive: true });

for (const [name, content] of Object.entries({
  'tokens.css': `:root {\n${css.join('\n')}\n}\n`,
  'tokens.scss': `${scss.join('\n')}\n`,
  'index.mjs': `${groups.map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`).join('\n')}\n`,
  'index.d.mts': `${groups.map(([name, value]) => `export declare const ${name}: ${describeToken(value)};`).join('\n')}\n`,
})) {
  await writeFile(new URL(name, out), content);
}
