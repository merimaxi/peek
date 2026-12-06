// Photos live in R2 and are served at /media/<key>; the model sees them by URL.
import { env } from 'cloudflare:workers';
import { getContainer } from '@cloudflare/containers';
import type { Darkroom } from './darkroom.ts';

export const mediaUrl = (key: string) => `${env.PUBLIC_URL}/media/${key}`;

/** Stores a photo for a relationship and returns its key. */
export async function putImage(relationshipId: number, bytes: Uint8Array | ArrayBuffer, contentType = 'image/jpeg') {
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const key = `media/${relationshipId}/${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType } });
  return key;
}

/** Draws a picture in the darkroom container, matching the reference photos given by their keys. */
export function generateImage(prompt: string, refs: { label: string; key: string }[] = []) {
  return getContainer(env.DARKROOM as unknown as DurableObjectNamespace<Darkroom>, 'darkroom').draw(prompt, refs);
}
