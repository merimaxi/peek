import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** A photo ready to send: a local URI to show and a JPEG data URL to upload. */
export type PreparedSnap = { uri: string; dataUrl: string };

/** Long edge of an uploaded snap. Phone-screen sharp, and a few hundred KB as JPEG. */
const MAX_EDGE = 1440;
const QUALITY = 0.7;

/**
 * Take a photo or pick one, then shrink it for upload. Resolves to null if you cancel or
 * don't allow the camera.
 */
export async function getSnap(source: 'camera' | 'library'): Promise<PreparedSnap | null> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return null;
  }
  // The library picker needs no permission; it only hands back what you choose.
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.[0]) return null;
  return prepare(result.assets[0]);
}

async function prepare(asset: ImagePicker.ImagePickerAsset): Promise<PreparedSnap> {
  // Decoding straight to the bounded size keeps a 48 MP camera photo from ever sitting in memory at full size.
  const image = await ImageManipulator.manipulate(asset.uri, { maxWidth: MAX_EDGE, maxHeight: MAX_EDGE }).renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: QUALITY, base64: true });
  if (!saved.base64) throw new Error('Could not encode the photo');
  return { uri: saved.uri, dataUrl: `data:image/jpeg;base64,${saved.base64}` };
}
