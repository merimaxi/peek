// The character's own days: planned a day ahead, and when they're around to answer.
import { z } from 'zod';
import { characterText, type Character } from './character.ts';
import { config } from './config.ts';
import { json, model, text } from './model.ts';
import * as store from './store.ts';
import { addDays, fmtTime, localDate, localHour, weekday, zonedTime } from './time.ts';

const Plan = z.object({
  entries: z.array(z.object({
    start: z.string().describe('HH:MM, 24-hour, local time'),
    end: z.string().describe('HH:MM, 24-hour; 24:00 for midnight at the end of the day'),
    activity: z.string(),
    place: z.string().nullable(),
    availability: z.enum(['free', 'busy', 'asleep']),
    mood: z.string(),
    snap_worthy: z.boolean(),
  })),
  storylines: z.string().describe('Where each storyline stands after this day, a sentence or two each'),
});

export const describeEntry = (e: store.LifeEntry, tz: string) =>
  `${fmtTime(e.starts_at, tz)}–${fmtTime(e.ends_at, tz)} ${e.activity}${e.place ? ` (${e.place})` : ''}, ${e.availability}` +
  `${e.mood ? `, feeling ${e.mood}` : ''}${e.snap_worthy ? ', snap-worthy' : ''}${e.source === 'improvised' ? ' [said in chat]' : ''}`;

/** Plans one day of the character's life for one user's version of them. */
export async function planDay(c: Character, rel: store.Relationship, user: store.User, day: string) {
  const tz = c.canon.timezone;
  const dayStart = zonedTime(day, '00:00', tz);
  const dayEnd = zonedTime(day, '24:00', tz);
  if (await store.hasPlan(rel.id, dayStart, dayEnd)) return;

  const [before, memories, recent] = await Promise.all([
    store.lifeBetween(rel.id, zonedTime(addDays(day, -2), '00:00', tz), dayStart),
    store.activeMemories(rel.id),
    store.recentMessages(rel.id, 30),
  ]);
  const chat = recent.map((m) => `${m.sender === 'user' ? user.name : c.canon.name}: ${m.kind === 'snap' ? '[snap] ' : ''}${m.text ?? ''}`).join('\n');

  const system = `You plan one day in the life of ${c.canon.name}, a fictional person with a full, ordinary, specific life. ` +
    `The day you write becomes what really happens to them. Their friend ${user.name} sees it through their snaps and texts.`;
  const prompt = [
    `# ${c.canon.name}\n${characterText(c)}`,
    `# Where their storylines stand\n${rel.storylines || '(nothing has happened yet; start them from the arcs above)'}`,
    `# The last two days\n${before.map((e) => `${localDate(e.starts_at, tz)} ${describeEntry(e, tz)}`).join('\n') || '(none yet)'}`,
    `# What they know about ${user.name}, and plans or promises\n${memories.map((m) => `- ${m.kind}: ${m.text}`).join('\n') || '(nothing yet)'}`,
    `# Their recent chat with ${user.name}\n${chat || '(they haven\'t talked yet)'}`,
    `# Plan ${weekday(day)}, ${day}\n` +
      '- Cover the whole day from 00:00 to 24:00 in their local time with no gaps, sleep included.\n' +
      '- Follow their routine, but let real life happen: errands, small surprises, plans with people, a good or bad mood. Most days are ordinary.\n' +
      '- Move a storyline forward a little when it fits, not every day, consistent with where it stands.\n' +
      `- Keep anything they told ${user.name} they would do.\n` +
      '- availability: asleep; busy when they can\'t really text (working, class, driving, a movie); otherwise free.\n' +
      '- snap_worthy: the two to four moments a day a person would actually snap a friend.\n' +
      '- Write activity the way they\'d describe it, with specific details (what they ate, who they saw).',
  ].join('\n\n');

  await store.recorded(rel.id, 'plan', c.versionId, model(), async () => {
    const { value, usage, raw } = await json({ name: 'day', schema: Plan, system, user: [text(prompt)], effort: config.effort.plan });
    const entries = value.entries
      .map((e) => ({ ...e, starts_at: zonedTime(day, e.start, tz), ends_at: zonedTime(day, e.end, tz) }))
      .filter((e) => e.ends_at > e.starts_at)
      .map((e) => ({
        starts_at: e.starts_at, ends_at: e.ends_at, activity: e.activity, place: e.place, availability: e.availability,
        mood: e.mood, snap_worthy: e.snap_worthy, source: 'planned' as const,
      }));
    await store.addLife(rel.id, entries);
    await store.setStorylines(rel.id, value.storylines);
    return { usage, output: raw };
  });
}

/** Makes sure today is planned, and tomorrow once it's evening for them. */
/** Makes sure today is planned: a turn can't happen without knowing what they're doing. */
export const planToday = (c: Character, rel: store.Relationship, user: store.User, now: Date) =>
  planDay(c, rel, user, localDate(now, c.canon.timezone));

/** Once it's evening for them, plans tomorrow (done when nothing is waiting on them). */
export async function planAhead(c: Character, rel: store.Relationship, user: store.User, now: Date) {
  if (localHour(now, c.canon.timezone) >= 20) await planDay(c, rel, user, addDays(localDate(now, c.canon.timezone), 1));
}

/** When they'll read a message that arrives now: right away when free, later when busy or asleep. */
export function replyTime(now: Date, current: store.LifeEntry | null) {
  if (!current || current.availability === 'free') return new Date(now.getTime() + (2 + Math.random() * 4) * 1000);
  if (current.availability === 'asleep') return current.ends_at;
  const glance = new Date(now.getTime() + (10 + Math.random() * 35) * 60_000); // checks the phone at some point
  return glance < current.ends_at ? glance : current.ends_at;
}
