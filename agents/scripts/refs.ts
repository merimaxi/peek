// Draws a character's missing reference photos with Codex (on the ChatGPT plan it's signed in with):
//   node scripts/refs.ts <slug> [<slug> ...]
// The character is drawn first; anyone whose look mentions them (a sibling) is drawn from their photo.
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { parseCanon, subjects } from '../src/canon.ts';

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, '..');
const exists = (f: string) => fs.access(f).then(() => true, () => false);

async function draw(prompt: string, refs: string[], out: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'peek-ref-'));
  try {
    const job = run('codex', [
      'exec', '--skip-git-repo-check', '--ephemeral', '--sandbox', 'workspace-write', '-C', dir,
      ...refs.flatMap((r) => ['--image', r]), '--',
      `Use your image generation tool to make exactly one image. Do not draw it with code or scripts.\n\n${prompt}\n\nSave the generated image in the current directory as out.png, then reply with only: done`,
    ], { timeout: 4 * 60_000, maxBuffer: 20 * 1024 * 1024 });
    job.child.stdin?.end(); // codex exec reads stdin until it closes
    await job;
    await fs.copyFile(path.join(dir, 'out.png'), out);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

for (const slug of process.argv.slice(2)) {
  const dir = path.join(root, 'characters', slug);
  const canon = parseCanon(await fs.readFile(path.join(dir, 'character.yaml'), 'utf8'));
  await fs.mkdir(path.join(dir, 'refs'), { recursive: true });
  const file = (key: string) => path.join(dir, 'refs', `${key}.png`);
  const [self, ...others] = subjects(slug, canon);
  const first = canon.name.split(' ')[0];
  const one = async (s: (typeof others)[number]) => {
    if (!s.look || (await exists(file(s.key)))) return;
    const related = s.kind === 'cast' && s.look.includes(first) && (await exists(file(self.key)));
    const prompt = s.kind === 'place'
      ? `A candid smartphone photo of ${s.label}: ${s.look}. No people in it. Vertical 9:16, natural light.`
      : `A clear, candid, well-lit smartphone photo of ${s.label}: ${s.look}. Face and features clearly visible, plain indoor background, natural light, vertical 9:16. ` +
        `This is the reference photo every later picture of them must match.${related ? ` They are related to ${first}, shown in the attached photo, and should look like family.` : ''}`;
    console.log(`${slug}: drawing ${s.key}…`);
    await draw(prompt, related ? [file(self.key)] : [], file(s.key));
    console.log(`${slug}: saved refs/${s.key}.png`);
  };
  await one(self);
  await Promise.all(others.map(one));
}
