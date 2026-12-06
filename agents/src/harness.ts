// The harness's entry points: a user sends something (receive), and a friendship moves forward in time (step).
import { loadCharacter, type Character } from './character.ts';
import { maybeCompact } from './compaction.ts';
import { config } from './config.ts';
import { systemPrompt, turnContext, type Trigger } from './context.ts';
import { planAhead, planToday, replyTime } from './life.ts';
import { putImage } from './media.ts';
import { updateMemories } from './memory.ts';
import { model, runAgent } from './model.ts';
import * as store from './store.ts';
import { characterTools, type Sent } from './tools.ts';
import { fmt, localHour } from './time.ts';

/** A user's text or snap arrives. Returns when the character will see it. */
export async function receive(userId: string, slug: string, input: { text?: string; image?: { bytes: Uint8Array; contentType: string } }, now: Date) {
  const rel = await store.relationshipFor(userId, slug);
  let imageId: number | null = null;
  if (input.image) {
    const key = await putImage(rel.id, input.image.bytes, input.image.contentType);
    imageId = (await store.addImage({ relationship_id: rel.id, owner: 'user', key, width: null, height: null, description: null, prompt: null })).id;
  }
  const message = await store.addMessage({
    relationship_id: rel.id, sender: 'user', kind: imageId ? 'snap' : 'text',
    text: input.text?.trim() || null, image_id: imageId, sent_at: now,
  });
  let at = replyTime(now, await store.lifeAt(rel.id, now));
  if (rel.reply_due_at && rel.reply_due_at < at) at = rel.reply_due_at;
  await store.setReplyDue(rel.id, at);
  return { message, seenAt: await seenAt(await store.getRelationship(rel.id), now) };
}

/**
 * When the character will read what's waiting for them, or null if nothing is, or if it isn't known
 * yet because their day is still being planned (the first moments after they're added).
 */
export async function seenAt(rel: store.Relationship, now: Date) {
  if (!rel.reply_due_at) return null;
  if (rel.reply_due_at > now) return rel.reply_due_at;
  return (await store.lifeAt(rel.id, now)) ? rel.reply_due_at : null;
}

/**
 * Moves one friendship forward to `now`: plans the character's days, answers what's due, and lets
 * them reach out first. Only one runs at a time per friendship (its Durable Object). Returns when to look again.
 */
export async function step(userId: string, slug: string, now: Date) {
  const c = await loadCharacter(slug);
  const user = await store.getUser(userId);
  if (!user) return null;
  let rel = await store.relationshipFor(userId, slug);
  await planToday(c, rel, user, now);
  rel = await store.getRelationship(rel.id);

  let trigger: Trigger | null = null;
  if (rel.reply_due_at && rel.reply_due_at <= now) {
    // Their day may have been planned after the message came in: someone asleep answers when they wake.
    const doing = await store.lifeAt(rel.id, now);
    if (doing?.availability === 'asleep') await store.setReplyDue(rel.id, doing.ends_at);
    else trigger = { kind: 'reply' };
  } else {
    const reason = await proactiveReason(c, rel, user, now);
    if (reason) trigger = { kind: 'proactive', reason };
  }

  let contextTokens = 0;
  if (trigger) {
    const seen = (await store.lastMessage(rel.id))?.id ?? 0;
    ({ contextTokens } = await characterTurn(c, rel, user, now, trigger, seen));
    if (trigger.kind === 'reply') await store.answeredThrough(rel.id, seen);
    else await store.setProactive(rel.id, now);
  }

  // Answer anything that came in during the turn before the slower upkeep below.
  rel = await store.getRelationship(rel.id);
  if (rel.reply_due_at && rel.reply_due_at <= new Date()) return new Date();

  await updateMemories(c, rel.id, user, new Date());
  if (contextTokens) await maybeCompact(c, await store.getRelationship(rel.id), user, contextTokens);
  await planAhead(c, await store.getRelationship(rel.id), user, new Date());

  const due = (await store.getRelationship(rel.id)).reply_due_at;
  return new Date(Math.min(due?.getTime() ?? Infinity, Date.now() + config.checkEveryMs));
}

/** `seen`: the newest message when the turn starts, which they now have in front of them. */
async function characterTurn(c: Character, rel: store.Relationship, user: store.User, now: Date, trigger: Trigger, seen: number) {
  const sent: Sent[] = [];
  let contextTokens = 0;
  await store.setReadThrough(rel.id, seen);
  // Replying: they read it, and a moment later start typing.
  const typingSoon = trigger.kind === 'reply' ? setTimeout(() => void store.setTyping(rel.id, new Date(Date.now() + 3 * 60_000)), 1500) : undefined;
  try {
  await store.recorded(rel.id, trigger.kind, c.versionId, model(), async (turnId) => {
    const r = await runAgent({
      system: systemPrompt(c, user),
      user: await turnContext(c, rel, user, now, trigger),
      tools: characterTools(c, rel, user, now, turnId, sent),
      effort: config.effort[trigger.kind],
    });
    contextTokens = r.contextTokens;
    return { usage: r.usage, calls: r.calls, output: r.thoughts };
  });
  } finally {
    clearTimeout(typingSoon);
    await store.setTyping(rel.id, null);
  }
  return { sent, contextTokens };
}

/** Why the character would reach out on their own right now, if they would. */
async function proactiveReason(c: Character, rel: store.Relationship, user: store.User, now: Date) {
  const p = config.proactive;
  const hour = localHour(now, user.timezone);
  if (hour < p.quietBefore || hour >= p.quietAfter) return null;
  if (rel.last_proactive_at && now.getTime() - rel.last_proactive_at.getTime() < p.minGapHours * 3_600_000) return null;
  const doing = await store.lifeAt(rel.id, now);
  if (doing && doing.availability !== 'free' && !doing.snap_worthy) return null; // asleep, or busy with something they wouldn't snap

  const last = await store.lastMessage(rel.id);
  if (!last) return `${user.name} just added you on Peek and you haven't talked yet.`;
  const sinceLast = now.getTime() - last.sent_at.getTime();

  const due = await store.dueFollowups(rel.id, now);
  if (due.length) return `You'd been meaning to ask ${user.name} about: ${due.map((m) => m.text).join('; ')}.`;

  const sinceStart = doing ? now.getTime() - doing.starts_at.getTime() : Infinity;
  const notYetSnapped = !rel.last_proactive_at || (doing && rel.last_proactive_at < doing.starts_at);
  if (doing?.snap_worthy && notYetSnapped && sinceStart < 90 * 60_000 && (last.sender === 'user' || sinceLast > 3_600_000))
    return `You're in the middle of something you'd snap: ${doing.activity}${doing.place ? ` at ${doing.place}` : ''}.`;

  if (sinceLast > p.silenceHours * 3_600_000) return `You and ${user.name} haven't talked since ${fmt(last.sent_at, c.canon.timezone)}.`;
  return null;
}
