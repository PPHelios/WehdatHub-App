import { createApiClient } from '@wehdathub/shared';
import { forgetHeard, rememberHeard, voiceTokenFor } from '../src/voiceHeard';

test('every request carrying the heard words unchanged sends the voice token; other words and retyped words do not', async () => {
  const sent: { url: string; body: string }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    sent.push({ url: String(url), body: String(init?.body ?? '') });
    return { ok: true, status: 200, json: async () => ({}) };
  }) as unknown as typeof fetch;
  try {
    const api = createApiClient({ baseUrl: 'http://x', getToken: () => 't', voiceTokenFor });
    rememberHeard('villa in Rehab', 'vt1');
    const all = (q: string) => Promise.all([
      api.search(q), api.askResults({ q }), api.assistantQuery({ q }), api.ask(q), api.leadCommand({ text: q }),
      api.leadUpdate('L-1', { version: 1, note: 'n', text: q }),
    ]);
    await all('villa in Rehab');
    expect(sent).toHaveLength(6);
    for (const r of sent) expect(r.url + r.body).toMatch(/voiceToken(=|":")vt1/);
    expect(sent.find((r) => r.url.endsWith('/update'))?.body).toContain('"text":"villa in Rehab"');
    sent.length = 0;
    await all('villa in Rehab cheap');
    forgetHeard('villa in Rehab');
    await all('villa in Rehab');
    for (const r of sent) expect(r.url + r.body).not.toContain('voiceToken');
  } finally {
    globalThis.fetch = realFetch;
  }
});
