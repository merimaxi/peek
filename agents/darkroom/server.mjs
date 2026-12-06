// POST /draw {prompt, refs: [{label, data (base64)}]} -> {jpeg (base64), width, height, auth (base64 of Codex's current sign-in)}
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';

const home = path.join(os.homedir(), '.codex');
const authFile = path.join(home, 'auth.json');
await fs.mkdir(home, { recursive: true });
if (process.env.CODEX_AUTH_JSON) await fs.writeFile(authFile, Buffer.from(process.env.CODEX_AUTH_JSON, 'base64'), { mode: 0o600 });

function codex(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('codex', args, { stdio: ['ignore', 'pipe', 'pipe'] }); // codex exec reads stdin until it closes
    let log = '';
    p.stdout.on('data', (d) => { log += d; });
    p.stderr.on('data', (d) => { log += d; });
    const timer = setTimeout(() => p.kill('SIGKILL'), 4 * 60_000);
    p.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve(log) : reject(new Error(`codex exited ${code}: ${log.slice(-1500)}`)); });
  });
}

// Codex keeps every image it makes; if it didn't copy one out, take the one it just made.
async function newest(since) {
  const root = path.join(home, 'generated_images');
  let best = null;
  for (const f of await fs.readdir(root, { recursive: true }).catch(() => [])) {
    if (!String(f).endsWith('.png')) continue;
    const file = path.join(root, String(f));
    const { mtimeMs } = await fs.stat(file);
    if (mtimeMs >= since && (!best || mtimeMs > best.mtime)) best = { file, mtime: mtimeMs };
  }
  if (!best) throw new Error('Codex made no image');
  return fs.readFile(best.file);
}

async function draw({ prompt, refs = [] }) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'draw-'));
  const started = Date.now();
  try {
    const files = [];
    for (const [i, r] of refs.entries()) {
      const f = path.join(dir, `ref-${i + 1}.jpg`);
      await fs.writeFile(f, Buffer.from(r.data, 'base64'));
      files.push(f);
    }
    const refList = refs.map((r, i) => `- Attached image ${i + 1}: ${r.label}`).join('\n');
    const instructions = [
      'Use your image generation tool to make exactly one image. Do not draw it with code or scripts.',
      refs.length ? `The attached images are references. Match them exactly (same face, hair, animal, room):\n${refList}` : '',
      `The image:\n${prompt}`,
      'Save the generated image in the current directory as out.png, then reply with only: done',
    ].filter(Boolean).join('\n\n');
    await codex(['exec', '--skip-git-repo-check', '--ephemeral', '--dangerously-bypass-approvals-and-sandbox', '-c', 'model_reasoning_effort="low"',
      '-C', dir, ...files.flatMap((f) => ['--image', f]), '--', instructions]);
    const png = await fs.readFile(path.join(dir, 'out.png')).catch(() => newest(started));
    const { data, info } = await sharp(png).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer({ resolveWithObject: true });
    const auth = await fs.readFile(authFile).catch(() => null);
    return { jpeg: data.toString('base64'), width: info.width, height: info.height, auth: auth ? auth.toString('base64') : null };
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

http.createServer(async (req, res) => {
  if (req.method !== 'POST' || req.url !== '/draw') { res.writeHead(200).end('darkroom'); return; }
  let body = '';
  for await (const chunk of req) body += chunk;
  try {
    const out = await draw(JSON.parse(body));
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out));
  } catch (e) {
    console.error(e);
    res.writeHead(500).end(String(e?.message ?? e));
  }
}).listen(8080, () => console.log('darkroom on 8080'));
