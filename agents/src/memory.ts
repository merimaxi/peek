// After a turn: what the character should remember from the newest part of the chat.
import { z } from 'zod';
import type { Character } from './character.ts';
import { config } from './config.ts';
import { memoryList, transcriptParts } from './context.ts';
import { describeEntry } from './life.ts';
import { json, model, text } from './model.ts';
import * as store from './store.ts';
import { isoLocal, localDate, parseModelTime, zonedTime } from './time.ts';

const Changes = z.object({
  add: z.array(z.object({
    kind: z.enum(['fact', 'episode', 'followup', 'rapport']),
    text: z.string(),
    due_at: z.string().nullable().describe('followups only: ISO time with offset when to bring it up'),
    photo_ids: z.array(z.number()),
  })),
  replace: z.array(z.object({ id: z.number(), text: z.string() })).describe('memories that changed: the old id and what is true now'),
  done: z.array(z.number()).describe('ids of followups that were brought up or no longer matter'),
  life: z.array(z.object({
    start: z.string().describe('ISO time with offset'),
    end: z.string().describe('ISO time with offset'),
    activity: z.string(),
    place: z.string().nullable(),
    availability: z.enum(['free', 'busy', 'asleep']),
  })).describe('things the character said about their own life that their day does not already say'),
  photos: z.array(z.object({ id: z.number(), description: z.string() })),
});

export async function updateMemories(c: Character, relationshipId: number, user: store.User, now: Date) {
  const rel = await store.getRelationship(relationshipId);
  const msgs = await store.messagesAfter(rel.id, rel.remembered_through);
  if (!msgs.length) return;
  const tz = c.canon.timezone;
  const name = c.canon.name;
  const day = localDate(now, tz);
  const [memories, today, images] = await Promise.all([
    store.activeMemories(rel.id),
    store.lifeBetween(rel.id, zonedTime(day, '00:00', tz), zonedTime(day, '24:00', tz)),
    store.getImages(rel.id, msgs.flatMap((m) => (m.image_id ? [m.image_id] : []))),
  ]);
  const undescribed = [...images.values()].filter((i) => !i.description).map((i) => `#${i.id}`);

  const system = `You keep ${name}'s memory of their friendship with ${user.name}. You read the newest part of their chat and update what ${name} remembers: what a good friend would remember, not a transcript.`;
  const prompt = [
    text(`It's ${isoLocal(now, tz)} (${name}'s time). Give every time back as ISO with an offset.`),
    text(`# What ${name} remembers now\n${memoryList(memories, tz) || '(nothing yet)'}`),
    text(`# ${name}'s day so far\n${today.map((e) => `- ${describeEntry(e, tz)}`).join('\n') || '(nothing)'}`),
    text('# The newest part of the chat'),
    ...transcriptParts(msgs, images, c, user, false, 0),
    text([
      '# Update the memory',
      `The chat itself stays in ${name}'s context and is summarized later, so don't log the conversation. Remember what a good friend would still know or bring up weeks from now.`,
      `- fact: lasting things about ${user.name}: people in their life, where they live, work or school, likes and dislikes, ongoing situations.`,
      `- episode: something that happened in ${user.name}'s life or between them that matters (a trip, a breakup, news, a big night), with when. Not small talk.`,
      `- followup: something ${name} would naturally ask about later, with due_at when asking makes sense (the evening after the exam, the morning after the date).`,
      `- rapport: nicknames, inside jokes, what tone lands with ${user.name}, things to avoid.`,
      '- To change or add to a memory, replace it by id with the full new version. Never add one that repeats or contradicts another.',
      `- Mark followups done once ${name} brought them up, or they no longer matter.`,
      '- Attach the photo ids a memory is about.',
      `- life: anything ${name} said about their own life that their day doesn't already say ("just burned my toast", "going to a movie tonight"), with when it happens. It becomes true.`,
      undescribed.length ? `- photos: describe photos ${undescribed.join(', ')}: who and what is in them, where, and the details a friend would remember.` : '- photos: none to describe.',
      '- Most exchanges change nothing. Empty lists are the normal answer.',
    ].join('\n')),
  ];

  await store.recorded(rel.id, 'memory', c.versionId, model(), async () => {
    const { value, usage, raw } = await json({ name: 'memory_update', schema: Changes, system, user: prompt, effort: config.effort.memory });
    await store.applyMemoryChanges(rel.id, msgs.map((m) => m.id), msgs.at(-1)!.id, {
      add: value.add.map((m) => ({ kind: m.kind, text: m.text, photo_ids: m.photo_ids.filter((id) => images.has(id) || memories.some((x) => x.photo_ids.includes(id))), due_at: parseModelTime(m.due_at) })),
      replace: value.replace,
      done: value.done,
      life: value.life.flatMap((e) => {
        const starts_at = parseModelTime(e.start);
        const ends_at = parseModelTime(e.end);
        return starts_at && ends_at && ends_at > starts_at
          ? [{ starts_at, ends_at, activity: e.activity, place: e.place, availability: e.availability, mood: null, snap_worthy: false, source: 'improvised' as const }]
          : [];
      }),
      photos: value.photos.filter((p) => images.has(p.id)),
    });
    return { usage, output: raw };
  });
}
