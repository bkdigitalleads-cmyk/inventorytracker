/**
 * Item photos: taken with the camera or picked from the photo library
 * (the system picker, which needs no library access), made small (1000
 * points on the long side, JPEG), and kept in the app's own documents
 * folder. They never leave the phone. The database stores only the file
 * name, so a restore to a new phone path still finds them.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

function dir(): Directory {
  const d = new Directory(Paths.document, 'photos');
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return d;
}

/** The file URI for a stored photo name, or null. */
export function photoUri(name: string | null): string | null {
  if (!name) return null;
  try {
    const f = new File(dir(), name);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

export function deletePhoto(name: string | null): void {
  if (!name) return;
  try {
    const f = new File(dir(), name);
    if (f.exists) f.delete();
  } catch {
    // harmless: an orphan file in the app's own folder
  }
}

export type PhotoResult = { ok: true; name: string } | { ok: false; why: 'cancelled' | 'denied' | 'failed' };

/** Takes or picks a photo and stores a small copy. Asks for the camera only when "camera" is chosen. */
export async function addPhoto(from: 'camera' | 'library', itemId: string): Promise<PhotoResult> {
  try {
    if (from === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return { ok: false, why: 'denied' };
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false };
    const res = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets?.[0]) return { ok: false, why: 'cancelled' };
    const a = res.assets[0];
    const long = Math.max(a.width || 0, a.height || 0);
    const ctx = ImageManipulator.manipulate(a.uri);
    if (long > 1000) ctx.resize(a.width >= a.height ? { width: 1000 } : { height: 1000 });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    const name = `${itemId}-${Date.now().toString(36)}.jpg`;
    new File(out.uri).move(new File(dir(), name));
    return { ok: true, name };
  } catch {
    return { ok: false, why: 'failed' };
  }
}
