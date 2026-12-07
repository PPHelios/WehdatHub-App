import type { LeadQueue } from '@wehdathub/shared';
import { LEAD_QUEUE_IDS, queueLabel } from '../src/i18n';

// Compile-time: adding a LeadQueue id without listing it in LEAD_QUEUE_IDS fails typecheck.
export const _all: Record<LeadQueue, true> = Object.fromEntries(LEAD_QUEUE_IDS.map((q) => [q, true])) as Record<(typeof LEAD_QUEUE_IDS)[number], true>;

describe('lead queue labels', () => {
  it.each(LEAD_QUEUE_IDS)('%s has an Arabic and an English label, never the raw key', (id) => {
    for (const lang of ['ar', 'en'] as const) {
      const label = queueLabel(lang, id);
      expect(label).toBeTruthy();
      expect(label).not.toBe(id);
      expect(label).not.toMatch(/^lq_/);
    }
    expect(queueLabel('ar', id)).toMatch(/[؀-ۿ]/);
  });
  it('unknown id does not leak the raw key', () => {
    expect(queueLabel('ar', 'brand-new-queue')).not.toContain('brand-new');
  });
});
