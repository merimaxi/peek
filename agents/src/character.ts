// The characters this Worker has (src/roster.gen.ts, made from characters/ by scripts/roster.ts) and their reference photos in R2.
import { env } from 'cloudflare:workers';
import { canonText, parseCanon, subjects, type Canon } from './canon.ts';
import { roster } from './roster.gen.ts';
import { saveCharacterVersion } from './store.ts';

export type Character = { slug: string; versionId: number; canon: Canon };

const loaded = new Map<string, Promise<Character>>();

export const characterSlugs = () => Object.keys(roster);
export const canonOf = (slug: string) => parseCanon(roster[slug]);

/** The character as deployed, recorded as a version the first time it's seen. */
export function loadCharacter(slug: string): Promise<Character> {
  if (!roster[slug]) throw new Error(`no character ${slug}`);
  if (!loaded.has(slug)) {
    loaded.set(slug, (async () => {
      const raw = roster[slug];
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
      const hash = [...new Uint8Array(digest)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
      const canon = parseCanon(raw);
      return { slug, versionId: await saveCharacterVersion(slug, hash, canon), canon };
    })().catch((e) => { loaded.delete(slug); throw e; }));
  }
  return loaded.get(slug)!;
}

export const characterSubjects = (c: Character) => subjects(c.slug, c.canon);
export const characterText = (c: Character) => canonText(c.canon);
export const refKey = (slug: string, key: string) => `refs/${slug}/${key}.jpg`;

/** The reference photos that exist for these keys, to attach when drawing a snap. */
export async function refsFor(c: Character, keys: string[]) {
  const all = characterSubjects(c);
  const out: { label: string; key: string }[] = [];
  for (const key of keys) {
    const s = all.find((x) => x.key === key);
    if (s && (await env.MEDIA.head(refKey(c.slug, key)))) out.push({ label: s.label, key: refKey(c.slug, key) });
  }
  return out;
}
