// Once the chat in context passes a size, the older part becomes a summary; the newest stays word for word.
import type { Character } from './character.ts';
import { config } from './config.ts';
import { transcriptText } from './context.ts';
import { model, text, write } from './model.ts';
import * as store from './store.ts';

/** `contextTokens`: how big the last turn's prompt was. */
export async function maybeCompact(c: Character, rel: store.Relationship, user: store.User, contextTokens: number) {
  if (contextTokens < config.compactAtTokens) return;
  const prev = await store.lastCompaction(rel.id);
  const msgs = await store.messagesAfter(rel.id, prev?.through_message_id ?? 0);
  if (msgs.length <= config.keepAfterCompaction) return;
  const fold = msgs.slice(0, msgs.length - config.keepAfterCompaction);
  const images = await store.getImages(rel.id, fold.flatMap((m) => (m.image_id ? [m.image_id] : [])));
  const name = c.canon.name;

  const system = `You write ${name}'s memory of their chats with ${user.name}, the way ${name} would remember them. It replaces the chat it covers, so keep what matters.`;
  const prompt = [
    prev ? `# What ${name} already remembered from before\n${prev.summary}` : '',
    `# The chat to fold in\n${transcriptText(fold, images, c, user)}`,
    `# Write the story so far\nIn order, with dates: what happened between them, what ${user.name} shared and how they felt, what ${name} told them about their own life, ` +
      'plans and promises, jokes and nicknames, and how the way they talk to each other changed. Refer to photos by number with a few words on each one worth remembering ([photo #12: ...]). ' +
      'Keep specifics (names, places, exact words that stuck); drop small talk. Write it in the third person, as notes.',
  ].filter(Boolean).join('\n\n');

  await store.recorded(rel.id, 'compaction', c.versionId, model(), async () => {
    const { text: summary, usage } = await write({ system, user: [text(prompt)], effort: config.effort.compaction });
    if (!summary.trim()) throw new Error('empty summary');
    await store.addCompaction(rel.id, fold.at(-1)!.id, summary.trim());
    return { usage, output: summary };
  });
}
