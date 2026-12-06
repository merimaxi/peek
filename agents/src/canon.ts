// What a character is, as written in characters/<slug>/character.yaml. Shared by the Worker and local scripts.
import YAML from 'yaml';
import { z } from 'zod';

export const Canon = z.object({
  name: z.string(),
  tagline: z.string().default('').describe('their one-line bio in the app, in their own voice'),
  starters: z.array(z.string()).default([]).describe('things a new friend might send them first'),
  age: z.number(),
  home: z.string(),
  timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; } }, 'unknown timezone'),
  does: z.string(),
  personality: z.string(),
  opinions: z.array(z.string()).default([]),
  texting: z.string(),
  look: z.string(),
  cast: z.array(z.object({
    key: z.string(), name: z.string(), relation: z.string(), about: z.string().optional(), look: z.string().optional(),
  })).default([]),
  places: z.array(z.object({ key: z.string(), about: z.string(), look: z.string().optional() })).default([]),
  routine: z.record(z.string(), z.string()),
  arcs: z.array(z.string()).default([]),
});
export type Canon = z.infer<typeof Canon>;

export const parseCanon = (yaml: string) => Canon.parse(YAML.parse(yaml));

/** Who and what can appear in their snaps: themself, their people and pets, their places. */
export function subjects(slug: string, canon: Canon) {
  return [
    { key: slug, label: `${canon.name} (the character)`, look: canon.look, kind: 'person' as const },
    ...canon.cast.map((p) => ({ key: p.key, label: `${p.name}, ${p.relation}`, look: p.look, kind: 'cast' as const })),
    ...canon.places.map((p) => ({ key: p.key, label: p.about, look: p.look, kind: 'place' as const })),
  ];
}

/** The character as the model reads it. */
export const canonText = (canon: Canon) => YAML.stringify(canon).trim();
