import { describe, expect, it } from 'vitest';
import type { Granularity } from '../src/core/calendar.ts';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import { computeFlows } from '../src/reports/treasury/flows.ts';
import { account, book, demoLedger, price, transaction } from './helpers.ts';

function flows(ledger: Ledger, asOf: string, granularity: Granularity = 'month', names?: string[]) {
  const accounts = ledger.accountsOfType('BANK').filter((a) => !names || names.includes(a.name));
  const [f] = computeFlows(ledger, accounts, [ledger.calendar.current(asOf, granularity)]);
  return [f!.inflow, f!.outflow, f!.net, f!.other].map((x) => toNumber(x));
}

describe('cash flows of the demo file', () => {
  it('count a refund as an inflow', async () => {
    expect(flows(await demoLedger(), '2026-11-30')).toEqual([3050, -1400, 1650, 0]);
  });
  it('keep exchange rate changes apart', async () => {
    // 860 GBP going from 1.20 to 1.15
    expect(flows(await demoLedger(), '2026-06-30')).toEqual([3000, -1400, 1600, -43]);
  });
  it('do not count opening balances, but count transfers to investments', async () => {
    expect(flows(await demoLedger(), '2025-01-31')).toEqual([3000, -3400, -400, 16200]);
  });
  it('add up over an accounting period', async () => {
    // 80 GBP of shares and 60 GBP of restaurant at 1.20
    expect(flows(await demoLedger(), '2025-12-31', 'year')).toEqual([36000, -(12 * 1400 + 2000 + 96 + 72), 17032, 16200]);
  });
});

describe('transfers', () => {
  const ledger = new Ledger(book(
    [account('a', 'BANK'), account('b', 'BANK'), account('gbp', 'BANK', 'GBP'), account('food', 'EXPENSE')],
    [
      transaction('2026-01-05', 'EUR', ['a', '-100/1'], ['b', '100/1']),
      // The bank's rate is not the one of the price database
      transaction('2026-01-06', 'GBP', ['gbp', '100/1'], ['a', '-100/1', '-125/1']),
      transaction('2026-01-07', 'EUR', ['a', '-50/1'], ['b', '30/1'], ['food', '20/1']),
    ],
    [price('GBP', 'EUR', '2026-01-01', '12/10')],
  ));
  it('between the accounts shown are not flows', () => {
    // -125 EUR became 100 GBP worth 120 EUR: a loss on exchange
    expect(flows(ledger, '2026-01-31')).toEqual([0, -20, -20, -5]);
  });
  it('to an account that is not shown are flows', () => {
    expect(flows(ledger, '2026-01-31', 'month', ['b'])).toEqual([130, 0, 130, 0]);
  });
});
