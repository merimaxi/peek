// Writes src/roster.gen.ts: every characters/<slug>/character.yaml, bundled into the Worker as text.
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseCanon } from '../src/canon.ts';

const root = path.resolve(import.meta.dirname, '..');
const slugs = [];
for (const slug of (await fs.readdir(path.join(root, 'characters'))).sort()) {
  const file = path.join(root, 'characters', slug, 'character.yaml');
  const raw = await fs.readFile(file, 'utf8').catch(() => null);
  if (raw === null) continue;
  parseCanon(raw); // fails here, not in production, if a character doesn't match the format
  slugs.push(slug);
}
const ident = (s: string) => s.replace(/[^a-zA-Z0-9_]/g, '_');
await fs.writeFile(path.join(root, 'src/roster.gen.ts'), [
  '// Made by scripts/roster.ts from characters/. Don\'t edit.',
  ...slugs.map((s) => `import ${ident(s)} from '../characters/${s}/character.yaml';`),
  '',
  `export const roster: Record<string, string> = { ${slugs.map((s) => (ident(s) === s ? s : `'${s}': ${ident(s)}`)).join(', ')} };`,
  '',
].join('\n'));
console.log(`roster: ${slugs.join(', ')}`);
