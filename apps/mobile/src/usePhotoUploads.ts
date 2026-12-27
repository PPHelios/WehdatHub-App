import { useCallback, useEffect, useRef } from 'react';
import { ApiClientError } from '@wehdathub/shared';
import type { PhotoUploadLink, UploadFile } from '@wehdathub/shared';
import { api } from './api';
import { compressAhead, inLanes, UPLOAD_LANES } from './compress';
import { uploadPhoto } from './photoUpload';

type SetPhotos = (f: (p: UploadFile[]) => UploadFile[]) => void;
const pending = (p: UploadFile) => p.type !== 'existing' && !p.key && !p.notKept;

/**
 * Sends the kept photos straight to storage when Save is pressed (never while picking), UPLOAD_LANES at a time, each with its own %.
 * An old server (no upload links) switches this off and the photos go with Save as before.
 * onProgress(done, total, fraction 0 to 1) feeds the Save button and the slow-connection note. Resolves when every kept
 * photo is in storage (or the old way applies), false when one failed (it shows a retry arrow and Save can be pressed again).
 * Resolves the kept photos with their storage keys (the screen's own copy of the list may not have caught up yet), or null on a failure.
 */
export function usePhotoUploads(photos: UploadFile[], setPhotos: SetPhotos) {
  const latest = useRef(photos);
  latest.current = photos;
  const legacy = useRef(false);

  // Uploads can finish after the screen is gone: nothing is drawn then.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  const patch = useCallback((uri: string, change: Partial<UploadFile>) => {
    if (!gone.current) setPhotos((p) => p.map((x) => (x.uri === uri ? { ...x, ...change } : x)));
  }, [setPhotos]);

  const uploadAll = useCallback(async (onProgress: (done: number, total: number, fraction: number) => void): Promise<UploadFile[] | null> => {
    const keptNow = () => latest.current.filter((p) => !p.notKept);
    const todo = latest.current.filter(pending);
    if (!todo.length || legacy.current) return keptNow();
    const keys: Record<string, string> = {};
    let links: PhotoUploadLink[];
    try {
      links = (await api.photoUploadLinks(Math.max(1, Math.min(15, todo.length)))).uploads;
    } catch (e) {
      if (e instanceof ApiClientError && (e.status === 404 || e.status === 405)) { legacy.current = true; return keptNow(); }
      return null;
    }
    if (links.length < todo.length) {
      todo.slice(links.length).forEach((p) => patch(p.uri, { failed: true }));
      return null;
    }
    const shrunk = compressAhead(todo); // shrinking runs ahead 2 at a time (phone memory); sending runs UPLOAD_LANES at a time
    let done = 0;
    const pcts = todo.map(() => 0);
    const report = () => onProgress(done, todo.length, pcts.reduce((a, b) => a + b, 0) / 100 / todo.length);
    try {
      await inLanes(todo.length, UPLOAD_LANES, async (n) => {
        const file = todo[n];
        const link = links[n];
        let last = -10;
        try {
          patch(file.uri, { pct: 0, failed: false });
          await uploadPhoto(file, link, (pct) => {
            pcts[n] = pct;
            report();
            if (pct - last >= 5 || pct === 100) { last = pct; patch(file.uri, { pct }); }
          }, shrunk[n]);
        } catch (e) {
          patch(file.uri, { failed: true, pct: undefined });
          throw e;
        }
        keys[file.uri] = link.key;
        patch(file.uri, { key: link.key, pct: 100 });
        pcts[n] = 100;
        done += 1;
        report();
      });
    } catch {
      return null;
    }
    return keptNow().map((p) => (keys[p.uri] ? { ...p, key: keys[p.uri], pct: 100 } : p));
  }, [patch]);

  const retry = useCallback((uri: string) => patch(uri, { failed: false }), [patch]);
  return { uploadAll, retry, hasFailed: photos.some((p) => p.failed) };
}
