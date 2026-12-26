import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compute, PAYMENT_DISCLAIMER, type PaymentInput } from './paymentMath';
import fx from './payment-math.fixture.json';

// The cases are the server's (tests/fixtures/payment-math.fixture.json): the phone must give the server's numbers.
const serverDirs = [process.env.WEHDATHUB_SERVER_DIR, '../../../../WehdatHub-Server', '../../../../whatsapp-broker-bot'].filter(Boolean) as string[];
const serverFile = serverDirs.map((d) => path.resolve(__dirname, d, 'tests/fixtures/payment-math.fixture.json')).find((f) => existsSync(f));

describe('payment math cases', () => {
  it.each(fx.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    expect(compute(c.input as unknown as PaymentInput)).toEqual(c.result);
  });

  it('carries the server disclaimer', () => {
    expect(PAYMENT_DISCLAIMER).toEqual(fx.disclaimer);
  });

  it.skipIf(!serverFile)('equal the server copy, byte for byte', () => {
    expect(readFileSync(path.join(__dirname, 'payment-math.fixture.json')).equals(readFileSync(serverFile!))).toBe(true);
  });

  it('rejects discount_pct outside 0..100 and treats empty maintenance_pct as missing', () => {
    expect(compute({ price: 1_000_000, start: '2026-01-01', deliveryMonths: 12, plan: { discount_pct: -5, years: 5 } })).toEqual({ ok: false, error: 'over_100' });
    expect(compute({ price: 1_000_000, start: '2026-01-01', deliveryMonths: 12, plan: { discount_pct: 120, years: 5 } })).toEqual({ ok: false, error: 'over_100' });
    const r = compute({ price: 1_000_000, start: '2026-01-01', deliveryMonths: 12, plan: { years: 5, maintenance_pct: '' as unknown as number } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.maintenance).toBeNull();
      expect(r.first12.missing).toContain('maintenance');
    }
  });

  it('keeps the rows adding up over many combinations', () => {
    let n = 0;
    for (const price of [999_999, 3_250_001, 12_000_000]) {
      for (const down_payment_pct of [0, 5, 10, 33.3, 60]) {
        for (const years of [0, 1, 1.5, 7, 10]) {
          for (const frequency of ['monthly', 'quarterly', 'semi_annual', 'annual']) {
            for (const discount_pct of [0, 7.5]) {
              for (const delivery_pct of [0, 10]) {
                for (const deliveryMonths of [null, 0, 37]) {
                  const r = compute({ price, start: '2026-01-31', deliveryMonths, plan: { down_payment_pct, years, frequency, discount_pct, delivery_pct, maintenance_pct: 8, maintenance_due: 'installments', milestones: [{ pct: 5, due_after_months: 14 }] }, fees: [{ label: 'x', amount: 500, due: 'contract' }] });
                  if (!r.ok) continue;
                  n += 1;
                  const sum = (kinds: string[]) => r.rows.filter((x) => kinds.includes(x.kind)).reduce((s, x) => s + x.amount, 0);
                  expect(sum(['down', 'cash', 'installment', 'milestone', 'delivery', 'balance'])).toBe(r.net);
                  expect(r.rows.reduce((s, x) => s + x.amount, 0)).toBe(r.grand_total);
                  expect(r.grand_total).toBe(r.net + (r.maintenance ?? 0) + r.fees_total);
                }
              }
            }
          }
        }
      }
    }
    expect(n).toBeGreaterThan(3000);
  });
});
