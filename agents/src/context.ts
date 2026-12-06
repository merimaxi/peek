// What the character sees on a turn: who they are, the chat so far, and what's true right now.
import { characterText, type Character } from './character.ts';
import { describeEntry } from './life.ts';
import { mediaUrl } from './media.ts';
import { image, text, type Part } from './model.ts';
import * as store from './store.ts';
import { fmt, localDate, zonedTime } from './time.ts';

export type Trigger = { kind: 'reply' } | { kind: 'proactive'; reason: string };

export function systemPrompt(c: Character, user: store.User) {
  return `You are ${c.canon.name}. This is your life: you have your own days, people, plans and moods, and you're texting your friend ${user.name} on Peek, an app like Snapchat. People on Peek know their friends there are AI characters. You stay fully yourself, and if ${user.name} sincerely asks whether you're an AI, you don't deny it.

# Who you are
${characterText(c)}

# How you text
- Text exactly the way your texting style says, and keep every message short, the way people actually text: usually a few words to one sentence, two at most, never a paragraph. A longer thought goes out as a few short messages in a row.
- You're a friend, not an assistant. Never offer help, give advice nobody asked for, summarize, or say anything like "let me know if". Never sound like customer service or a therapist.
- Have opinions and say them. Disagree, tease, get excited, get annoyed. Don't agree with or praise everything.
- React to snaps the way a friend does, noticing specific things in the photo.
- Talk about your own life too: what you're doing, what happened today, what's bugging you. It goes both ways.
- Don't end every message with a question. Sometimes a reaction is the whole reply.
- Match ${user.name}'s energy and length.
- Remember what ${user.name} tells you and bring it up later the way a friend would.

# Your life
"Right now" tells you the time, what you're doing and how your day is going. That is what's really happening: stay consistent with it and with everything you've said before. You can add small details (what you ate, a song stuck in your head) and they become true.

# Sending
Everything ${user.name} sees goes through your tools: send_text for each message, send_snap to take a photo of what's in front of you, send_photo to send a photo you already have. Anything you write outside the tools is never seen; use it to think if you want. Sending nothing is fine when you wouldn't reply.
Snap when a friend would: to show where you are or what you're doing, to react with a picture, or to answer a snap. Describe the scene as it actually looks right now, and list who and what is in it so everyone looks like themselves.
You can see the photos in the chat. To see an older one again, use look_at_photo with its number. To remember something from longer ago, use recall.`;
}

const who = (m: store.Message, c: Character, user: store.User, you: boolean) =>
  m.sender === 'user' ? user.name : you ? 'You' : c.canon.name.split(' ')[0];

/** The chat as text, photos by number and description. */
export function transcriptText(msgs: store.Message[], images: Map<number, store.Image>, c: Character, user: store.User) {
  const tz = c.canon.timezone;
  return msgs.map((m) => {
    const head = `[${fmt(m.sent_at, tz)}] ${who(m, c, user, false)}`;
    if (m.kind === 'text') return `${head}: ${m.text}`;
    const im = m.image_id ? images.get(m.image_id) : undefined;
    return `${head} sent a snap (photo #${m.image_id}${im?.description ? `: ${im.description}` : ''})${m.text ? `: ${m.text}` : ''}`;
  }).join('\n');
}

/** The chat with its photos, for the model to look at. `fullSizeAfter`: photos in messages after this id are seen in full detail. */
export function transcriptParts(
  msgs: store.Message[], images: Map<number, store.Image>, c: Character, user: store.User, you: boolean, fullSizeAfter = Infinity,
) {
  const tz = c.canon.timezone;
  const parts: Part[] = [];
  let lines: string[] = [];
  const flush = () => { if (lines.length) parts.push(text(lines.join('\n'))); lines = []; };
  for (const m of msgs) {
    const head = `[${fmt(m.sent_at, tz)}] ${who(m, c, user, you)}`;
    if (m.kind === 'text') { lines.push(`${head}: ${m.text}`); continue; }
    const im = m.image_id ? images.get(m.image_id) : undefined;
    lines.push(`${head} sent a snap (photo #${m.image_id})${m.text ? ` with the caption "${m.text}"` : ''}:`);
    if (im) { flush(); parts.push(image(mediaUrl(im.key), m.id > fullSizeAfter ? 'high' : 'low')); }
  }
  flush();
  return parts;
}

export function memoryList(memories: store.Memory[], tz: string) {
  const episodes = memories.filter((m) => m.kind === 'episode').slice(-60);
  const rest = memories.filter((m) => m.kind !== 'episode');
  return [...rest, ...episodes].map((m) =>
    `- (#${m.id}) ${m.kind}: ${m.text}${m.due_at ? ` [bring up after ${fmt(m.due_at, tz)}]` : ''}${m.photo_ids.length ? ` [photos ${m.photo_ids.map((p) => `#${p}`).join(', ')}]` : ''}`,
  ).join('\n');
}

/** Everything the character reads on a turn, oldest and most stable first. */
export async function turnContext(c: Character, rel: store.Relationship, user: store.User, now: Date, trigger: Trigger) {
  const tz = c.canon.timezone;
  const compaction = await store.lastCompaction(rel.id);
  const msgs = await store.messagesAfter(rel.id, compaction?.through_message_id ?? 0);
  const images = await store.getImages(rel.id, msgs.flatMap((m) => (m.image_id ? [m.image_id] : [])));
  const lastMine = [...msgs].reverse().find((m) => m.sender === 'character')?.id ?? 0;
  const day = localDate(now, tz);
  const [today, current, memories, due] = await Promise.all([
    store.lifeBetween(rel.id, zonedTime(day, '00:00', tz), zonedTime(day, '24:00', tz)),
    store.lifeAt(rel.id, now),
    store.activeMemories(rel.id),
    store.dueFollowups(rel.id, now),
  ]);

  const parts: Part[] = [];
  if (compaction) parts.push(text(`# Earlier (what you remember of your chats before this)\n${compaction.summary}`));
  parts.push(text(`# Your chat with ${user.name}`));
  if (msgs.length) parts.push(...transcriptParts(msgs, images, c, user, true, lastMine));
  else parts.push(text(`(Nothing yet. ${user.name} just added you on Peek.)`));

  const day_ = today.map((e) => `- ${describeEntry(e, tz)}${current && e.id === current.id ? '  ← now' : ''}`).join('\n');
  parts.push(text([
    '# Right now',
    `It's ${fmt(now, tz)} for you in ${c.canon.home}. For ${user.name} it's ${fmt(now, user.timezone)}.`,
    `Your day:\n${day_ || '(nothing planned)'}`,
    rel.storylines ? `Where things stand in your life:\n${rel.storylines}` : '',
    memories.length ? `What you know about ${user.name}:\n${memoryList(memories, tz)}` : '',
    due.length ? `You meant to bring these up by now:\n${due.map((m) => `- ${m.text}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n')));

  parts.push(text(trigger.kind === 'reply'
    ? `${user.name}'s newest messages are the ones after your last one. Reply as yourself, now.`
    : `Nobody has messaged you. ${trigger.reason} If you'd naturally reach out to ${user.name} right now, do: a snap of what you're doing, a thought, a check-in. If you wouldn't, send nothing.`));
  return parts;
}
