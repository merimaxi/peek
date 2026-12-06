// What the character can do on a turn: send texts and snaps, look at old photos, remember.
import { z } from 'zod';
import { characterSubjects, refsFor, type Character } from './character.ts';
import { generateImage, mediaUrl, putImage } from './media.ts';
import { tool, type Tool } from './model.ts';
import * as store from './store.ts';
import { fmt } from './time.ts';

export type Sent =
  | { kind: 'text'; text: string; at: Date }
  | { kind: 'snap'; text: string | null; imageId: number; url: string; at: Date };

/** The longest text a character can send. */
export const MAX_TEXT = 200;

/** About how long a person takes to type a text: half a second plus 40 ms a character, at most 4 s. */
const typingTime = (text: string) => Math.min(4000, 500 + text.length * 40);

export function characterTools(c: Character, rel: store.Relationship, user: store.User, now: Date, turnId: number, sent: Sent[]): Tool[] {
  const tz = c.canon.timezone;
  const all = characterSubjects(c);
  const keys = all.map((s) => s.key) as [string, ...string[]];
  // They're shown typing from the moment they start sending until the turn ends.
  let typing = false;
  const startTyping = async () => {
    if (!typing) await store.setTyping(rel.id, new Date(Date.now() + 3 * 60_000));
    typing = true;
  };
  // Each message goes out after the last, so they keep their order.
  const nextTime = () => new Date(Math.max(now.getTime() + (sent.length + 1) * 1000, Date.now()));

  const send = async (kind: 'text' | 'snap', body: string | null, imageId: number | null) => {
    const at = nextTime();
    await store.addMessage({ relationship_id: rel.id, sender: 'character', kind, text: body, image_id: imageId, sent_at: at, turn_id: turnId });
    return at;
  };

  return [
    tool({
      name: 'send_text',
      description: `Send ${user.name} one chat message, as short as a real text (${MAX_TEXT} characters at most). Call it once per message; several short ones in a row is normal.`,
      input: z.object({ text: z.string().min(1) }),
      run: async ({ text }) => {
        if (text.length > MAX_TEXT) return `Not sent: that's too long for a text (${text.length} characters, ${MAX_TEXT} at most). Cut it down or split it into a few short messages.`;
        await startTyping();
        await new Promise((r) => setTimeout(r, typingTime(text))); // the time it takes to type it
        sent.push({ kind: 'text', text, at: await send('text', text, null) });
        return 'Sent.';
      },
    }),

    tool({
      name: 'send_snap',
      description: `Take a photo right now and send it to ${user.name} as a snap. Takes about half a minute to develop.`,
      input: z.object({
        scene: z.string().describe('What the photo shows, concretely: where, what is happening, the light, the angle'),
        camera: z.enum(['front', 'back']).describe('front for a selfie, back for what you see'),
        shows: z.array(z.enum(keys)).describe(`Who and what from your life is in it: ${all.map((s) => `${s.key} = ${s.label}`).join('; ')}`),
        caption: z.string().describe('Caption text on the snap; empty for none'),
      }),
      run: async ({ scene, camera, shows, caption }) => {
        await startTyping();
        const inIt = all.filter((s) => shows.includes(s.key)).map((s) => `- ${s.label}${s.look ? `: ${s.look}` : ''}`).join('\n');
        const prompt = [
          `A photo ${c.canon.name} just took on their phone to send a friend on Snapchat, ${camera === 'front' ? 'a front-camera selfie at arm\'s length' : 'taken with the back camera'}.`,
          `It's ${fmt(now, tz)} in ${c.canon.home}.`,
          `Scene: ${scene}`,
          inIt ? `In it:\n${inIt}` : '',
          'A real, candid phone photo: vertical 9:16, slightly imperfect framing, natural light. No text, captions, stickers or watermarks in the image.',
        ].filter(Boolean).join('\n');
        const drawn = await generateImage(prompt, await refsFor(c, shows));
        const key = await putImage(rel.id, drawn.bytes);
        const im = await store.addImage({ relationship_id: rel.id, owner: 'character', key, width: drawn.width, height: drawn.height, prompt, description: `${c.canon.name}'s snap: ${scene}` });
        const body = caption.trim() || null;
        sent.push({ kind: 'snap', text: body, imageId: im.id, url: mediaUrl(key), at: await send('snap', body, im.id) });
        return `Sent (photo #${im.id}).`;
      },
    }),

    tool({
      name: 'send_photo',
      description: 'Send a photo you already have, yours or one they sent you, by its number.',
      input: z.object({ photo_id: z.number().int(), caption: z.string().describe('Caption; empty for none') }),
      run: async ({ photo_id, caption }) => {
        const im = (await store.getImages(rel.id, [photo_id])).get(photo_id);
        if (!im) return `There's no photo #${photo_id}.`;
        const body = caption.trim() || null;
        sent.push({ kind: 'snap', text: body, imageId: im.id, url: mediaUrl(im.key), at: await send('snap', body, im.id) });
        return 'Sent.';
      },
    }),

    tool({
      name: 'look_at_photo',
      description: 'See an older photo again by its number.',
      input: z.object({ photo_id: z.number().int() }),
      run: async ({ photo_id }) => {
        const im = (await store.getImages(rel.id, [photo_id])).get(photo_id);
        if (!im) return `There's no photo #${photo_id}.`;
        const whose = im.owner === 'user' ? `${user.name}'s` : 'yours';
        return { text: `Photo #${im.id}, ${whose}${im.description ? `: ${im.description}` : ''}`, images: [{ label: `Photo #${im.id}:`, url: mediaUrl(im.key) }] };
      },
    }),

    tool({
      name: 'recall',
      description: `Search everything from your history with ${user.name}: memories, old messages, and photos.`,
      input: z.object({ query: z.string().describe('Words to look for, like a name, place or topic') }),
      run: async ({ query }) => {
        const found = await store.recall(rel.id, query);
        if (!found.length) return 'Nothing comes to mind.';
        return found.map((f) => {
          const when = fmt(f.at, tz);
          if (f.kind === 'memory') return `[${when}] memory: ${f.text}`;
          if (f.kind === 'photo') return `[${when}] photo #${f.id} (${f.sender === 'user' ? user.name : 'yours'}): ${f.text}`;
          return `[${when}] ${f.sender === 'user' ? user.name : 'you'}: ${f.text}`;
        }).join('\n');
      },
    }),
  ];
}
