// Uploads every character's reference photos to the hosted Worker as JPEGs, and a square face crop of
// each character's own photo as their avatar (avatars/<slug>.jpg), skipping what's already there:
//   node --env-file=.env scripts/upload-refs.ts
// Faces are found with macOS Vision (scripts/faces.swift), so this runs on a Mac.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const api = process.env.PEEK_API_URL;
const token = process.env.PEEK_API_TOKEN;
if (!api || !token) throw new Error('PEEK_API_URL and PEEK_API_TOKEN must be set (.env)');

let sent = 0, kept = 0;
async function upload(key: string, jpeg: Buffer) {
  const head = await fetch(`${api}/media/${key}`, { method: 'HEAD' });
  if (head.ok && head.headers.get('etag')?.replaceAll('"', '') === createHash('md5').update(jpeg).digest('hex')) { kept++; return; }
  const put = await fetch(`${api}/admin/media/${key}`, { method: 'PUT', body: jpeg, headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' } });
  if (!put.ok) throw new Error(`${key}: ${put.status} ${await put.text()}`);
  sent++;
}

type Face = { file: string; x?: number; y?: number; w?: number; h?: number };

/** A square around the face, with the hair above and the neck below, at 512 px. */
async function avatar(file: string, face: Face) {
  const img = sharp(file);
  const { width: W = 0, height: H = 0 } = await img.metadata();
  if (face.x === undefined || face.y === undefined || face.w === undefined || face.h === undefined) {
    return img.resize(512, 512, { fit: 'cover', position: 'top' }).jpeg({ quality: 86 }).toBuffer();
  }
  const fw = face.w * W, fh = face.h * H;
  const side = Math.min(W, H, Math.round(Math.max(fw, fh) * 2.4));
  const cx = face.x * W + fw / 2, cy = face.y * H + fh / 2;
  const left = Math.round(Math.min(Math.max(cx - side / 2, 0), W - side));
  const top = Math.round(Math.min(Math.max(cy - side * 0.45, 0), H - side));
  return img.extract({ left, top, width: side, height: side }).resize(512, 512).jpeg({ quality: 86 }).toBuffer();
}

const slugs = [];
for (const slug of await fs.readdir(path.join(root, 'characters'))) {
  const dir = path.join(root, 'characters', slug, 'refs');
  const files = (await fs.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.png'));
  if (!files.length) continue;
  for (const file of files) {
    const jpeg = await sharp(path.join(dir, file)).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 86 }).toBuffer();
    await upload(`refs/${slug}/${file.replace(/\.png$/, '.jpg')}`, jpeg);
  }
  if (files.includes(`${slug}.png`)) slugs.push(slug);
}

const portraits = slugs.map((s) => path.join(root, 'characters', s, 'refs', `${s}.png`));
const { stdout } = await promisify(execFile)('swift', [path.join(root, 'scripts/faces.swift'), ...portraits]);
const faces = stdout.trim().split('\n').map((l) => JSON.parse(l) as Face);
for (const [i, slug] of slugs.entries()) {
  if (faces[i]?.x === undefined) console.warn(`${slug}: no face found, avatar is the top of the photo`);
  await upload(`avatars/${slug}.jpg`, await avatar(portraits[i], faces[i]));
}
console.log(`photos: ${sent} uploaded, ${kept} already there`);
