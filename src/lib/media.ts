import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';

import type { Attachment, Media } from '@/store/peek';

export type Picked = { media: Media; attachment?: Attachment };

/** Longest side, in pixels, of the copy a friend looks at. */
const LOOK_SIZE = 1024;

/**
 * Take or choose one photo or video. Returns what to show in the chat, plus a small JPEG
 * for the friend to look at: the photo itself, or one frame of a video.
 */
export async function pickMedia(source: 'camera' | 'library'): Promise<Picked | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 60 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets[0]) return null;

  const asset = result.assets[0];
  const aspect = asset.width > 0 && asset.height > 0 ? asset.width / asset.height : 3 / 4;

  if (asset.type !== 'video') {
    return { media: { kind: 'photo', uri: asset.uri, aspect }, attachment: await toJpeg(asset.uri, aspect) };
  }

  // A friend can't watch video, so they get a frame from half a second in.
  let poster: string | undefined;
  try {
    poster = (await VideoThumbnails.getThumbnailAsync(asset.uri, { time: 500 })).uri;
  } catch {
    // No frame available (web, or an unreadable file): the video still sends, unseen.
  }
  return {
    media: { kind: 'video', uri: asset.uri, aspect, poster, duration: asset.duration ?? undefined },
    attachment: poster ? await toJpeg(poster, aspect) : undefined,
  };
}

async function toJpeg(uri: string, aspect: number): Promise<Attachment | undefined> {
  try {
    const size = aspect >= 1 ? { width: LOOK_SIZE } : { height: LOOK_SIZE };
    const image = await ImageManipulator.manipulate(uri).resize(size).renderAsync();
    const saved = await image.saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
    return saved.base64 ? { base64: saved.base64, mediaType: 'image/jpeg' } : undefined;
  } catch {
    return undefined;
  }
}
