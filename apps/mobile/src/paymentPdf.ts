import { ApiClientError } from '@wehdathub/shared';
import { useAuth } from './auth';
import { API_BASE_URL } from './config';
import { authHeaders } from './sample';
import { shareServerFile } from './shareFile';

/** The offer's PDF comes as the file itself (not JSON): downloaded here, then handed to the share sheet. */
export async function sharePaymentPdf(id: string): Promise<void> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 30000);
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}/api/v1/payment/offers/${encodeURIComponent(id)}/pdf`, { headers: authHeaders(useAuth.getState().token ?? ''), signal: stop.signal });
  } finally {
    clearTimeout(timer);
  }
  // The session ended: sign out, as every other call does.
  if (res.status === 401) await useAuth.getState().signOut();
  if (!res.ok) throw new ApiClientError(res.status, 'pdf');
  const blob = await res.blob();
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('read failed'));
    r.readAsDataURL(blob);
  });
  await shareServerFile({ filename: 'payment-offer.pdf', mime: 'application/pdf', base64 });
}
