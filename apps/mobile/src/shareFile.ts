import Share from 'react-native-share';
import type { SharedFile } from '@wehdathub/shared';
import { sampleStop } from './sample';

/** Hands a file the server made (a zip as base64, a calendar file as text) to the phone's share sheet. Nothing is written to disk. */
export async function shareServerFile(f: SharedFile): Promise<void> {
  if (sampleStop()) return;
  const url = f.base64 !== undefined ? `data:${f.mime};base64,${f.base64}` : `data:${f.mime};charset=utf-8,${encodeURIComponent(f.text ?? '')}`;
  await Share.open({ url, filename: f.filename.replace(/\.[^.]+$/, ''), type: f.mime, failOnCancel: false });
}
