import { ApiClientError } from '@wehdathub/shared';
import type { UploadFile } from '@wehdathub/shared';
import { api } from './api';
import { compressAhead, inLanes, UPLOAD_LANES } from './compress';
import { uploadPhoto } from './photoUpload';
import { MAX_PHOTOS } from './photos';
import { newSaveKey } from './saveKey';
import type { SharedItems } from './share';

/** One thing to keep: at most a unit's worth of photos. It remembers what was sent, so a retry sends only the rest. */
interface Part { shareKey: string; text?: string; photos: UploadFile[]; keys: (string | undefined)[]; sent: boolean }
export interface ShareJob { parts: Part[]; total: number }

/** A share as parts of up to 15 photos; the message goes with the first. */
export function shareJob(s: SharedItems): ShareJob {
  const photos = s.photos ?? [];
  const parts: Part[] = [];
  for (let i = 0; i === 0 || i < photos.length; i += MAX_PHOTOS) {
    const own = photos.slice(i, i + MAX_PHOTOS);
    parts.push({ shareKey: newSaveKey(), text: i === 0 ? s.text : undefined, photos: own, keys: own.map(() => undefined), sent: false });
  }
  return { parts, total: photos.length };
}

/** Sends the photos to storage, then keeps the share in the review list. Throws on a failure; calling it again goes on from there. */
export async function keepShare(job: ShareJob, onPhotos: (done: number) => void): Promise<void> {
  const report = () => onPhotos(job.parts.reduce((n, p) => n + p.keys.filter(Boolean).length, 0));
  report();
  for (const part of job.parts) {
    if (part.sent) continue;
    const todo = part.photos.map((file, at) => ({ file, at })).filter((x) => !part.keys[x.at]);
    if (todo.length) {
      const links = (await api.photoUploadLinks(todo.length)).uploads;
      if (links.length < todo.length) throw new Error('upload_links');
      const shrunk = compressAhead(todo.map((x) => x.file));
      await inLanes(todo.length, UPLOAD_LANES, async (n) => {
        await uploadPhoto(todo[n].file, links[n], () => undefined, shrunk[n]);
        part.keys[todo[n].at] = links[n].key;
        report();
      });
    }
    try {
      await api.reviewAdd({ text: part.text, photoKeys: part.keys as string[], shareKey: part.shareKey });
    } catch (e) {
      // The server no longer has these photos (kept too long before a retry): they are sent again.
      if (e instanceof ApiClientError && e.code === 'photo_missing') part.keys = part.photos.map(() => undefined);
      throw e;
    }
    part.sent = true;
  }
}
