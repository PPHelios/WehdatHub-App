import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, LEAD_STAGES, PlanLockedError, SOLO_LEAD_STAGES, TRIAL_PLAN, UNIT_WARN_PCT, createApiClient, isPlanLapsed, isPlanLocked, isPlanPayError, perMonthPrice, planPeriods, visibleLeadStages } from './api';
import { codeSchema, phoneSchema } from './validation';

const reply = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });

describe('api client', () => {
  it('sends the bearer token and builds the query', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, { total: 0, limit: 20, offset: 0, items: [] }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    await api.units({ q: 'MV', mine: true, offset: 20, compound: undefined });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://x.test/api/v1/units?q=MV&mine=1&offset=20');
    expect((init as RequestInit).headers).toMatchObject({ Authorization: 'Bearer tok' });
  });

  it('gives up on a load that hangs for 30 s, and still passes a cancel through', async () => {
    vi.useFakeTimers();
    try {
      const f = vi.fn((_url: string, init: RequestInit) => new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(new Error('aborted')))));
      const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
      const hung = expect(api.me(new AbortController().signal)).rejects.toMatchObject({ status: 0, code: 'network' });
      await vi.advanceTimersByTimeAsync(30_000);
      await hung;
      const ctl = new AbortController();
      const cancelled = expect(api.me(ctl.signal)).rejects.toThrow('aborted');
      ctl.abort();
      await cancelled;
    } finally {
      vi.useRealTimers();
    }
  });

  it('turns an error reply into ApiClientError and signals a lost session', async () => {
    const onUnauthorized = vi.fn();
    const f = vi.fn().mockResolvedValue(reply(401, { error: 'unauthorized' }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', onUnauthorized, fetchImpl: f as unknown as typeof fetch });
    await expect(api.me()).rejects.toMatchObject({ status: 401, code: 'unauthorized' });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('does not signal a lost session for a wrong code (no token sent)', async () => {
    const onUnauthorized = vi.fn();
    const f = vi.fn().mockResolvedValue(reply(401, { error: 'invalid_code' }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => null, onUnauthorized, fetchImpl: f as unknown as typeof fetch });
    await expect(api.verifyCode('01012345678', '123456')).rejects.toMatchObject({ code: 'invalid_code' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('reads Retry-After and reports an unreachable server as status 0', async () => {
    const f = vi.fn().mockResolvedValueOnce(reply(429, { error: 'too_many' }, { 'retry-after': '30' })).mockRejectedValueOnce(new Error('offline'));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => null, fetchImpl: f as unknown as typeof fetch });
    await expect(api.requestCode('01012345678')).rejects.toMatchObject({ status: 429, retryAfterSec: 30 });
    const err = await api.requestCode('01012345678').catch((e) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err.status).toBe(0);
  });

  it('says an older server cannot describe the deletion, and sends the code with its request', async () => {
    const f = vi.fn().mockResolvedValueOnce(reply(404, { error: 'not_found' })).mockResolvedValueOnce(reply(500, { error: 'server_error' })).mockResolvedValueOnce(reply(200, { ok: true, scope: 'agency', confirmed: true }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    expect(await api.deletionInfo()).toBeNull();
    await expect(api.deletionInfo()).rejects.toMatchObject({ status: 500 });
    await api.deleteAccount({ code: '123456', requestId: 'r1' });
    expect(JSON.parse(f.mock.calls[2][1].body)).toEqual({ confirm: 'DELETE', code: '123456', requestId: 'r1' });
  });

  it('calls POST /plan/iap-sync with an empty JSON body', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, { ok: true, synced: true, active: true, sandbox: true, status: 'active', allowance: { source: 'paid' } }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    const out = await api.iapSync();
    expect(f.mock.calls[0][0]).toBe('https://x.test/api/v1/plan/iap-sync');
    expect(f.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({});
    expect(out.active).toBe(true);
    expect(out.sandbox).toBe(true);
  });
});

describe('input rules', () => {
  it('accepts typed phones and six-digit codes only', () => {
    expect(phoneSchema.safeParse('+20 101 234 5678').data).toBe('201012345678');
    expect(phoneSchema.safeParse('12').success).toBe(false);
    expect(phoneSchema.safeParse('0101234567').success).toBe(false);
    expect(phoneSchema.safeParse('01312345678').success).toBe(false);
    expect(phoneSchema.safeParse('01012345678').data).toBe('01012345678');
    expect(codeSchema.safeParse('123 456').data).toBe('123456');
    expect(codeSchema.safeParse('12345').success).toBe(false);
  });
});

describe('place suggestions', () => {
  it('asks for one list of compounds, areas and sub-zones', async () => {
    const f = vi.fn().mockResolvedValue(reply(200, { items: [{ kind: 'subzone', id: 's1', name_en: 'Golden Square', name_ar: null, path: 'New Cairo', via: 'name', area_id: 'a1', subzone_id: 's1' }] }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    const r = await api.placeSuggest('golden');
    expect(f.mock.calls[0][0]).toBe('https://x.test/api/v1/places/suggest?q=golden');
    expect(r.items[0]).toMatchObject({ kind: 'subzone', area_id: 'a1' });
  });
});

describe('plan guard errors', () => {
  const mk = (status: number, body: unknown, onPlanLocked?: (e: PlanLockedError) => void) =>
    createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', onPlanLocked, fetchImpl: vi.fn().mockResolvedValue(reply(status, body)) as unknown as typeof fetch });

  it('turns 402 plan_readonly and plan_blocked into a typed PlanLockedError and tells the app', async () => {
    const seen = vi.fn();
    const err = await mk(402, { error: 'plan_readonly', message: 'read only' }, seen).saveNotificationSettings({} as never).catch((e) => e);
    expect(err).toBeInstanceOf(PlanLockedError);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err).toMatchObject({ status: 402, code: 'plan_readonly', phase: 'readonly', serverMessage: 'read only' });
    expect(seen).toHaveBeenCalledWith(err);
    const blocked = await mk(402, { error: 'plan_blocked' }).me().catch((e) => e);
    expect(isPlanLocked(blocked)).toBe(true);
    expect(blocked.phase).toBe('blocked');
  });

  it('leaves any other 402 as a plain ApiClientError and does not call the plan handler', async () => {
    const seen = vi.fn();
    const err = await mk(402, { error: 'credits' }, seen).me().catch((e) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(isPlanLocked(err)).toBe(false);
    expect(seen).not.toHaveBeenCalled();
  });

  it('keeps the 422 plan error codes on the error and knows them', async () => {
    const err = await mk(422, { error: 'downgrade' }).planPay({ kind: 'plan', plan: 'solo', months: 1 }).catch((e) => e);
    expect(err).toMatchObject({ status: 422, code: 'downgrade' });
    expect(isPlanPayError(err.code)).toBe(true);
    for (const c of ['same_plan', 'period_switch', 'upgrade_required', 'upgrade_pending', 'lapsed', 'not_paid']) expect(isPlanPayError(c)).toBe(true);
    expect(isPlanPayError('invalid_code')).toBe(false);
  });

  it('prices per period and the per-month equivalent', () => {
    const solo = { prices: { 1: 199, 6: 1075, 12: 1990 } };
    expect(planPeriods(solo)).toEqual([1, 6, 12]);
    expect(planPeriods({ prices: { 12: 29900, 6: 16146 } })).toEqual([6, 12]); // Agency: no monthly
    expect(planPeriods({ prices: {} })).toEqual([]);
    expect(perMonthPrice(1075, 6)).toBe(179);
    expect(perMonthPrice(1990, 12)).toBe(166);
  });

  it('knows the lapsed steps and the trial terms', () => {
    expect(['grace', 'readonly', 'blocked'].every(isPlanLapsed)).toBe(true);
    expect(['paid', 'trial', 'free', 'pilot', undefined].some(isPlanLapsed)).toBe(false);
    expect(TRIAL_PLAN).toEqual({ days: 14, seats: 1, units: 50, credits: 80 });
    expect(UNIT_WARN_PCT).toBe(85);
  });
});

describe('cold calling & lead filter parity', () => {
  it('encodes source and createdBy filters on api.leads and api.leadCounts', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(reply(200, { items: [], more: false, total: 0, offset: 0, limit: 20 }))
      .mockResolvedValueOnce(reply(200, { counts: { all: 0 } }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    await api.leads({ tab: 'all', source: 'Cold Call', createdBy: 'broker-1' });
    expect(f.mock.calls[0][0]).toBe('https://x.test/api/v1/leads?source=Cold%20Call&createdBy=broker-1');
    await api.leadCounts('sara', undefined, undefined, undefined, 'Cold Call', 'broker-1');
    expect(f.mock.calls[1][0]).toBe('https://x.test/api/v1/leads/counts?q=sara&source=Cold%20Call&createdBy=broker-1');
  });

  it('calls cold call sheet/row endpoints and preserves 409 conflict row in ApiClientError.extra', async () => {
    const latestRow = { id: 'r1', sheet_id: 's1', row_num: 1, phone_e164: '+201012345678', status: 'no_answer', version: 2 };
    const f = vi.fn()
      .mockResolvedValueOnce(reply(200, { sheets: [], manageEnabled: false }))
      .mockResolvedValueOnce(reply(409, { error: 'conflict', message: 'Updated elsewhere', row: latestRow }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    const list = await api.coldCallSheets();
    expect(list.sheets).toEqual([]);
    const err = await api.updateColdCallStatus('r1', { status: 'not_interested', version: 1 }).catch((e) => e);
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err.status).toBe(409);
    expect(err.extra.message).toBe('Updated elsewhere');
    expect(err.extra.row).toEqual(latestRow);
  });

  it('calls convertColdCallRowToOwner, coldCallUnitPrefill, updateColdCallNotes, and owners({ coldCallUnitless })', async () => {
    const row = { id: 'r1', sheet_id: 's1', row_num: 1, phone_e164: '+201012345678', status: 'need_unit', version: 2 };
    const f = vi.fn()
      .mockResolvedValueOnce(reply(200, { outcome: 'created', row, owner: { id: 'o1', code: 'O-0001', name: 'Ahmed' } }))
      .mockResolvedValueOnce(reply(200, { rowId: 'r1', sheetId: 's1', ownerId: 'o1', ownerName: 'Ahmed', ownerPhone: '+201012345678', compound: 'Mivida', notes: '3BR Mivida 8M', isVipMasked: false }))
      .mockResolvedValueOnce(reply(200, { ok: true, row }))
      .mockResolvedValueOnce(reply(200, { items: [], more: false }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });

    const conv = await api.convertColdCallRowToOwner('r1', { version: 1 });
    expect(conv.outcome).toBe('created');
    expect(f.mock.calls[0][0]).toBe('https://x.test/api/v1/cold-calls/rows/r1/convert-owner');

    const prefill = await api.coldCallUnitPrefill('r1', true);
    expect(prefill.notes).toBe('3BR Mivida 8M');
    expect(f.mock.calls[1][0]).toBe('https://x.test/api/v1/cold-calls/rows/r1/unit-prefill?includeNotes=1');

    await api.updateColdCallNotes('r1', { notes: 'Updated note', version: 2 });
    expect(f.mock.calls[2][0]).toBe('https://x.test/api/v1/cold-calls/rows/r1/notes');

    await api.owners({ coldCallUnitless: true });
    expect(f.mock.calls[3][0]).toBe('https://x.test/api/v1/owners?coldCallUnitless=1');
  });
});

describe('ad studio calls', () => {
  const client = () => {
    const f = vi.fn().mockImplementation(() => Promise.resolve(reply(200, {})));
    return { f, api: createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch }) };
  };
  const call = (f: ReturnType<typeof vi.fn>, i = 0) => {
    const [url, init] = f.mock.calls[i] as [string, RequestInit];
    return { url, method: init.method, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) };
  };

  it('asks for a unit ad with the picked choices, logo off as 0 and hooks comma-joined', async () => {
    const { f, api } = client();
    await api.unitAd('A-1', { platform: 'dubizzle', lang: 'both', price: 'down', contact: 'none', logo: false, hooks: ['ready', 'cash'] });
    await api.unitAd('A 2');
    expect(call(f).url).toBe('https://x.test/api/v1/units/A-1/ad?platform=dubizzle&lang=both&price=down&contact=none&logo=0&hooks=ready%2Ccash');
    expect(call(f, 1).url).toBe('https://x.test/api/v1/units/A%202/ad');
  });

  it('checks a text, and reads and writes the managers’ ad settings', async () => {
    const { f, api } = client();
    await api.unitAdCheck('A-1', 'hello');
    await api.adCompounds({ q: 'mivida', filter: 'missing', page: 2 });
    await api.adCompound('p/1');
    await api.saveAdCompound('p1', { short_ar: 'x', hashtags: ['a', 'b'] });
    await api.resetAdCompound('p1');
    await api.adSettings();
    await api.saveAdStyle({ blocks: [{ key: 'intro', on: true }], intro_ar: 'hi', hashtags: '#a' });
    await api.saveAdLogo({ position: 'br', size: 'm', opacity: 70 });
    expect(f.mock.calls.map((_, i) => `${call(f, i).method} ${call(f, i).url.replace('https://x.test/api/v1', '')}`)).toEqual([
      'POST /units/A-1/ad/check',
      'GET /ads/compounds?q=mivida&filter=missing&page=2',
      'GET /ads/compounds/p%2F1',
      'PUT /ads/compounds/p1',
      'DELETE /ads/compounds/p1',
      'GET /ads/settings',
      'PUT /ads/settings/style',
      'PUT /ads/settings/logo',
    ]);
    expect(call(f, 0).body).toEqual({ text: 'hello' });
    expect(call(f, 3).body).toEqual({ short_ar: 'x', hashtags: ['a', 'b'] });
    expect(call(f, 6).body).toEqual({ blocks: [{ key: 'intro', on: true }], intro_ar: 'hi', hashtags: '#a' });
    expect(call(f, 7).body).toEqual({ position: 'br', size: 'm', opacity: 70 });
  });

  it('keeps the field of a too-long save on the error', async () => {
    const f = vi.fn().mockResolvedValue(reply(422, { error: 'too_long', field: 'long_ar' }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    await expect(api.saveAdCompound('p1', { long_ar: 'x' })).rejects.toMatchObject({ status: 422, code: 'too_long', extra: { field: 'long_ar' } });
  });

  it("calls the platform owner's endpoints", async () => {
    const f = vi.fn().mockImplementation(async () => reply(200, { ok: true }));
    const api = createApiClient({ baseUrl: 'https://x.test', getToken: () => 'tok', fetchImpl: f as unknown as typeof fetch });
    await api.platformToday();
    await api.platformAgencies('people_errors', 'دلتا & co');
    await api.platformAgencyInsight('a1');
    await api.platformMoney();
    await api.platformGrowth();
    await api.platformQuality();
    await api.platformProblems('closed', 'report');
    await api.platformProblemState('e:f1', 'ignored');
    await api.platformSettings();
    await api.platformTargets({ uptime: null, paying: 20 });
    await api.platformAgencyTest('a1', true);
    await api.platformAgencySource('a1', null);
    await api.platformAgencyPlan('a1', { plan: 'team', until: '2027-02-10' });
    await api.platformAgencyExtend('a1', { months: 3, amount: 1797 });
    await api.platformAgencyExtend('a1', { months: 1, gift: true });
    await api.platformDeletions();
    await api.platformDeletionDone('d1');
    await api.platformNewAgency({ agency: 'Nile', ownerName: 'Ali', ownerPhone: '01001234567', plan: 'pilot14' });
    await api.signup({ name: 'Ali', phone: '01001234567', source: 'google' });
    const sent = f.mock.calls.map(([url, init]) => [`${(init as RequestInit).method} ${String(url).replace('https://x.test/api/v1', '')}`, (init as RequestInit).body ? JSON.parse(String((init as RequestInit).body)) : undefined]);
    expect(sent).toEqual([
      ['GET /platform/today', undefined],
      [`GET /platform/agencies?filter=people_errors&q=${encodeURIComponent('دلتا & co')}`, undefined],
      ['GET /platform/agencies/a1', undefined],
      ['GET /platform/money', undefined],
      ['GET /platform/growth', undefined],
      ['GET /platform/quality', undefined],
      ['GET /platform/problems?state=closed&kind=report', undefined],
      ['POST /platform/problems/state', { key: 'e:f1', state: 'ignored' }],
      ['GET /platform/settings', undefined],
      ['POST /platform/targets', { uptime: null, paying: 20 }],
      ['POST /platform/agencies/a1/test', { on: true }],
      ['POST /platform/agencies/a1/source', { source: null }],
      ['POST /platform/agencies/a1/plan', { plan: 'team', until: '2027-02-10' }],
      ['POST /platform/agencies/a1/extend', { months: 3, amount: 1797 }],
      ['POST /platform/agencies/a1/extend', { months: 1, gift: true }],
      ['GET /platform/deletions', undefined],
      ['POST /platform/deletions/d1/done', {}],
      ['POST /platform/agencies', { agency: 'Nile', ownerName: 'Ali', ownerPhone: '01001234567', plan: 'pilot14' }],
      ['POST /auth/signup', { name: 'Ali', phone: '01001234567', source: 'google', flow: 'code' }],
    ]);
  });
});

describe('visibleLeadStages', () => {
  const solo = { tier: 'solo' as const, mode: 'solo' as const, members: 1, solo: true, teamStyle: 'shared' as const, analytics: false };
  const team = { tier: 'team' as const, mode: 'team' as const, members: 3, solo: false, teamStyle: 'shared' as const, analytics: false };
  const agency = { tier: 'agency' as const, mode: 'agency' as const, members: 20, solo: false, teamStyle: 'structured' as const, analytics: true };

  it('returns 6 stages for solo, adds junk when requested or current, preserves unexpected currentStage', () => {
    expect(visibleLeadStages(solo)).toEqual(SOLO_LEAD_STAGES);
    expect(visibleLeadStages(solo)).toEqual(['new', 'contacted', 'viewing', 'negotiation', 'won', 'lost']);
    expect(visibleLeadStages(solo, { includeJunk: true })).toEqual([...SOLO_LEAD_STAGES, 'junk']);
    expect(visibleLeadStages(solo, { currentStage: 'junk' })).toEqual([...SOLO_LEAD_STAGES, 'junk']);
    expect(visibleLeadStages(solo, { currentStage: 'reservation' })).toEqual([...SOLO_LEAD_STAGES, 'reservation']);
    expect(visibleLeadStages(solo, { includeJunk: true, currentStage: 'junk' })).toEqual([...SOLO_LEAD_STAGES, 'junk']);
  });

  it('returns all 10 stages for team, agency, or missing workspace', () => {
    expect(visibleLeadStages(team)).toEqual(LEAD_STAGES);
    expect(visibleLeadStages(agency)).toEqual(LEAD_STAGES);
    expect(visibleLeadStages(null)).toEqual(LEAD_STAGES);
    expect(visibleLeadStages(undefined)).toEqual(LEAD_STAGES);
  });
});
