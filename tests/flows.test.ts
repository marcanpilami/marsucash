import { describe, expect, it } from 'vitest';
import type { Granularity } from '../src/core/calendar.ts';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import { computeGlobalFlows } from '../src/reports/flows/compute.ts';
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

describe('global flows', () => {
  const global = (ledger: Ledger, asOf: string, granularity: Granularity, count: number) =>
    computeGlobalFlows(ledger, ledger.calendar.lastPeriods(asOf, granularity, count)).flows
      .map((f) => [f.inflow, f.outflow, f.net, f.other].map((x) => toNumber(x)));
  it('are income, expenses and the capital of the loan', async () => {
    // A refund of 50 in November is deducted from the expenses
    expect(global(await demoLedger(), '2026-11-30', 'month', 2)).toEqual([[3000, -1400, 1600, 0], [3000, -1350, 1650, 0]]);
  });
  it('ignore opening balances, purchases of shares, exchange rates and the year-end closing', async () => {
    expect(global(await demoLedger(), '2025-12-31', 'year', 1)).toEqual([[36000, -(9677 + 12 * 600), 19123, 0]]);
  });
  it('count money borrowed and paid back, but neither transfers nor a loan replaced by another', () => {
    const ledger = new Ledger(book(
      [account('bank', 'BANK'), account('house', 'ASSET'), account('loan', 'LIABILITY'), account('loan2', 'LIABILITY'),
        account('interest', 'EXPENSE'), account('opening', 'EQUITY'), account('shares', 'STOCK', 'FUND')],
      [
        transaction('2026-01-05', 'EUR', ['bank', '-1000'], ['shares', '1000', '10']),
        transaction('2026-01-06', 'EUR', ['loan', '-5000'], ['house', '6000'], ['bank', '-1000']),
        transaction('2026-01-07', 'EUR', ['loan', '200'], ['interest', '30'], ['bank', '-230']),
        transaction('2026-01-08', 'EUR', ['loan', '4800'], ['loan2', '-4800']),
        transaction('2026-01-09', 'EUR', ['opening', '700'], ['loan2', '-700']),
      ],
    ));
    expect(global(ledger, '2026-01-31', 'month', 1)).toEqual([[5000, -230, 4770, 0]]);
  });
  it('leave out the gains and losses of sales, but not taxes, fees or dividends', () => {
    const accounts = [
      account('bank', 'BANK'), account('shares', 'STOCK', 'FUND'), account('gains', 'INCOME'), account('dividends', 'INCOME'),
      account('losses', 'EXPENSE'), account('tax', 'EXPENSE'), account('fees', 'EXPENSE'),
    ];
    const months = (...transactions: ReturnType<typeof transaction>[]) => global(new Ledger(book(accounts, transactions)), '2026-04-30', 'month', 4);
    expect(months(
      // Gain of 500, with 90 of tax and 10 of fees, in the transaction of the sale
      transaction('2026-01-05', 'EUR', ['bank', '1400'], ['shares', '-1500', '-10'], ['tax', '90'], ['fees', '10'], ['shares', '500', '0'], ['gains', '-500']),
      // Loss of 200, with 5 of fees, recorded apart
      transaction('2026-02-05', 'EUR', ['bank', '795'], ['shares', '-800', '-10'], ['fees', '5']),
      transaction('2026-02-06', 'EUR', ['shares', '-200', '0'], ['losses', '200']),
      // Dividend paid in shares
      transaction('2026-03-05', 'EUR', ['shares', '60', '1'], ['dividends', '-60']),
      // Capital given back, which lowers the cost, with 20 of tax
      transaction('2026-04-05', 'EUR', ['bank', '80'], ['tax', '20'], ['shares', '-100', '0']),
    )).toEqual([[0, -100, -100, 0], [0, -5, -5, 0], [60, 0, 60, 0], [0, -20, -20, 0]]);
  });
});
