import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';

/** Generates the README dashboard and its standalone SVG previews. */
export async function generateDocs(tokens, glowDefinitions) {
  const root = new URL('../', import.meta.url);
  const previews = new URL('docs/previews/', root);
  await mkdir(previews, { recursive: true });
  const generated = new Set();
  const escape = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const code = (value) => `<code>${escape(value)}</code>`;
  const svg = (body, width = 160, height = 72, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><defs>${defs}</defs>${body}</svg>\n`;
  const preview = async (name, content, width) => {
    const file = `${name}.svg`;
    generated.add(file);
    await writeFile(new URL(file, previews), content);
    return `<img src="docs/previews/${file}" alt="${escape(name)} preview"${width ? ` width="${width}"` : ''}>`;
  };
  const table = (rows) => `<table>\n${rows.map((row) => `<tr>${row.map((cell) => `<td align="center">${cell}</td>`).join('')}</tr>`).join('\n')}\n</table>\n`;
  const sections = ['## Colors\n'];
  const bases = Object.keys(tokens.color).filter((name) => !/(?:-light|-dark)$/.test(name));
  const colors = [];
  for (const suffix of ['', '-light', '-dark']) {
    if (suffix && !bases.some((name) => tokens.color[`${name}${suffix}`])) continue;
    const row = [];
    for (const name of bases) {
      const key = `${name}${suffix}`;
      const value = tokens.color[key];
      if (!value) {
        row.push('');
        continue;
      }
      const image = await preview(`color-${key}`, svg(`<rect width="160" height="72" rx="8" fill="${escape(value)}"/>`), suffix ? 72 : 120);
      row.push(`${code(key)}<br>${image}<br>${code(value)}`);
    }
    colors.push(row);
  }
  sections.push(table(colors));

  sections.push('## Theme palettes\n');
  for (const theme of ['dark', 'light']) {
    const groups = Object.entries(tokens[theme]).filter(([, group]) => Object.keys(group).length);
    if (!groups.length) continue;
    sections.push(`### ${theme[0].toUpperCase()}${theme.slice(1)}\n`);
    for (const [group, values] of groups) {
      const entries = Object.entries(values);
      const cells = [];
      for (const [name, value] of entries) {
        const token = `${theme}.${group}.${name}`;
        const background = tokens[theme].background?.primary || tokens.dark.background.primary;
        const body = group === 'text'
          ? `<rect width="160" height="72" rx="8" fill="${background}"/><text x="80" y="45" text-anchor="middle" font-family="sans-serif" font-size="25" fill="${value}">Aa</text>`
          : `<rect width="160" height="72" rx="8" fill="${value}"/>`;
        const image = await preview(token.replaceAll('.', '-'), svg(body), 120);
        cells.push(`${image}<br>${code(name)}<br>${code(value)}`);
      }
      sections.push(`**${group[0].toUpperCase()}${group.slice(1)}**\n`, table([cells]));
    }
  }

  const radius = [];
  for (const [name, value] of Object.entries(tokens.radius)) {
    const image = await preview(`radius-${name}`, svg(`<rect width="160" height="72" rx="8" fill="${tokens.dark.background.secondary}"/><rect x="34" y="12" width="92" height="48" rx="${escape(value)}" fill="${tokens.color.electric}"/>`), 130);
    radius.push(`${image}<br>${code(name)}<br>${code(value)}`);
  }
  sections.push('## Border radius\n', table([radius]));

  // The unfiltered scene is repeated behind each clipped, filtered glass panel.
  const scene = `<radialGradient id="electric"><stop stop-color="${tokens.color.electric}" stop-opacity=".38"/><stop offset="1" stop-color="${tokens.color.electric}" stop-opacity="0"/></radialGradient><radialGradient id="cosmic"><stop stop-color="${tokens.color.cosmic}" stop-opacity=".5"/><stop offset="1" stop-color="${tokens.color.cosmic}" stop-opacity="0"/></radialGradient>`;
  const background = `<rect width="240" height="120" fill="${tokens.dark.background.primary}"/><ellipse cx="57" cy="70" rx="105" ry="70" fill="url(#electric)"/><ellipse cx="181" cy="35" rx="105" ry="70" fill="url(#cosmic)"/><g fill="${tokens.color.neon}" opacity=".55"><circle cx="21" cy="28" r=".65"/><circle cx="58" cy="22" r=".8"/><circle cx="91" cy="57" r=".65"/><circle cx="132" cy="32" r=".8"/><circle cx="177" cy="68" r=".65"/><circle cx="220" cy="23" r=".8"/><circle cx="209" cy="98" r=".65"/><circle cx="46" cy="99" r=".65"/></g><g fill="none" stroke="${tokens.color['electric-light']}" stroke-width=".7" opacity=".48"><path d="M-8 104 L94 18 L155 69"/><path d="M100 121 L179 39 L248 99"/><path d="M153 14 L211 72"/></g>`;
  const { blur, lens, sheen, glow: glassGlow, ...surfaces } = tokens.glass;
  const glass = [];
  for (const [name, value] of Object.entries(surfaces)) {
    const defs = `${scene}<clipPath id="panel"><rect x="30" y="20" width="180" height="80" rx="${tokens.radius.medium}"/></clipPath><filter id="backdrop" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="${parseFloat(value.blur)}"/><feColorMatrix type="saturate" values="${value.saturation}"/></filter>`;
    const body = `${background}<g clip-path="url(#panel)"><g filter="url(#backdrop)">${background}</g><rect x="30" y="20" width="180" height="80" rx="${tokens.radius.medium}" fill="${value.fill.color}" fill-opacity="${parseFloat(value.fill.opacity) / 100}"/></g><rect x="30.5" y="20.5" width="179" height="79" rx="${tokens.radius.medium}" fill="none" stroke="${value.border.color}" stroke-opacity="${parseFloat(value.border.opacity) / 100}"/>`;
    glass.push(`${code(name)}<br>${await preview(`glass-scene-${name}`, svg(body, 240, 120, defs), 220)}`);
  }
  const properties = Object.entries(Object.values(surfaces)[0]).flatMap(([key, value]) =>
    typeof value === 'string' ? [key] : Object.keys(value).map((child) => `${key}.${child}`));
  const glassRows = [glass];
  for (const property of properties) {
    glassRows.push(Object.values(surfaces).map((value) => `${code(property)}<br>${code(property.split('.').reduce((entry, key) => entry?.[key], value) ?? '—')}`));
  }
  sections.push('## Glass\n', 'The same scene appears behind each preset. Blur and saturation are simulated in the SVG.\n', table(glassRows));

  sections.push('### Blur\n', table([Object.keys(blur).map(code), Object.values(blur).map(code)]));

  const { weak, strong, ...shared } = lens;
  sections.push('### Lens\n', 'Weak and strong set the displacement scale. Both use the same optical settings.\n',
    table([[code('weak'), code('strong')], [code(weak), code(strong)]]),
    table([Object.keys(shared).map(code), Object.values(shared).map(code)]));

  sections.push('### Glass sheen\n', table([
    ['Property', 'Weak', 'Strong'],
    ...Object.keys(sheen.weak).map(key => [code(key), code(sheen.weak[key]), code(sheen.strong[key])]),
  ]));

  sections.push('### Glass glow\n');
  for (const [name, { intensity, border, inner, outer }] of Object.entries(glassGlow)) {
    sections.push(`**${name}** — Border ${code(border.color)} at ${code(border.opacity)} opacity. Glow intensity ${code(intensity)} multiplies both layers.\n`,
      table([['Property', 'Inner', 'Outer'], ...Object.keys(inner).map(key => [code(key), code(inner[key]), code(outer[key])])]));
  }

  const shadowCells = [];
  for (const [name, value] of Object.entries(tokens.shadow)) {
    const match = value.match(/^0\s+([\d.]+)rem\s+([\d.]+)rem\s+color-mix\(in srgb,\s*(#[\da-f]+)\s+([\d.]+)%,\s*transparent\)$/i);
    if (!match) {
      shadowCells.push(`${code(name)}<br>Preview unavailable`);
      continue;
    }
    const [, offset, blur, color, opacity] = match;
    const defs = `<filter id="effect" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur in="SourceAlpha" stdDeviation="${Number(blur) * 8}"/><feOffset dy="${Number(offset) * 16}" result="blurred"/><feFlood flood-color="${color}" flood-opacity="${Number(opacity) / 100}"/><feComposite in2="blurred" operator="in"/></filter>`;
    const shape = `<rect x="52" y="17" width="56" height="38" rx="${tokens.radius.small}" fill="${tokens.dark.background.tertiary}"/>`;
    shadowCells.push(`${await preview(`shadow-${name}`, svg(`<rect width="160" height="72" fill="${tokens.dark.background.secondary}"/><g filter="url(#effect)">${shape}</g>${shape}`, 160, 72, defs), 130)}<br>${code(name)}`);
  }
  sections.push('## Shadows\n', table([shadowCells]));

  const glowRows = [[`<strong>Intensity</strong>`, ...['box', 'text', 'drop'].map((type) => `<strong>${type}</strong>`)]];
  for (const [name, layers] of Object.entries(glowDefinitions)) {
    if (!layers.length) continue;
    const cells = [code(name)];
    for (const type of ['box', 'text', 'drop']) {
      const defs = layers.map(({ blur, spread, color }, i) => `<filter id="glow${i}" x="-150%" y="-150%" width="400%" height="400%"><feMorphology in="SourceAlpha" operator="dilate" radius="${type === 'box' ? spread : 0}"/><feGaussianBlur stdDeviation="${blur / 2}" result="blurred"/><feFlood flood-color="${color.slice(0, 7)}" flood-opacity="${color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1}"/><feComposite in2="blurred" operator="in"/>${type === 'drop' ? '<feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>' : ''}</filter>`).join('');
      const shape = type === 'text' ? `<text x="80" y="47" text-anchor="middle" font-family="sans-serif" font-size="29" font-weight="bold" fill="${tokens.color.electric}">Aa</text>` : `<rect x="60" y="23" width="40" height="26" rx="${tokens.radius.small}" fill="${tokens.color.electric}"/>`;
      const effect = type === 'drop' ? layers.reduce((body, _, i) => `<g filter="url(#glow${i})">${body}</g>`, shape) : `${layers.map((_, i) => `<g filter="url(#glow${i})">${shape}</g>`).reverse().join('')}${shape}`;
      const image = await preview(`glow-${type}-${name}`, svg(`<rect width="160" height="72" fill="${tokens.dark.background.primary}"/>${effect}`, 160, 72, defs), 140);
      cells.push(image);
    }
    glowRows.push(cells);
  }
  sections.push('## Glow\n', table(glowRows));

  /** Lists approved images in nested asset directories. */
  async function images(directory = '') {
    const entries = await readdir(new URL(`assets/${directory}`, root), { withFileTypes: true });
    const files = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const path = `${directory}${entry.name}`;
      if (entry.isDirectory()) files.push(...await images(`${path}/`));
      else if (/\.(svg|png|jpe?g|gif|webp|avif)$/i.test(entry.name)) files.push(path);
    }
    return files;
  }
  const assets = await images();
  sections.push('## Brand assets\n', table([assets.map((path) => `<a href="assets/${encodeURI(path)}"><img src="assets/${encodeURI(path)}" alt="${escape(path)}" width="140"></a><br><a href="assets/${encodeURI(path)}">${escape(path.split('/').pop())}</a>`)]));
  const readmeUrl = new URL('README.md', root);
  const readme = await readFile(readmeUrl, 'utf8');
  const start = '<!-- GENERATED REFERENCE START -->';
  const end = '<!-- GENERATED REFERENCE END -->';
  if (!readme.includes(start) || !readme.includes(end)) throw new Error('README reference markers not found');
  await writeFile(readmeUrl, `${readme.slice(0, readme.indexOf(start) + start.length)}\n\n${sections.join('\n')}\n${readme.slice(readme.indexOf(end))}`);
  for (const file of await readdir(previews)) {
    if (file.endsWith('.svg') && !generated.has(file)) await unlink(new URL(file, previews));
  }
}
