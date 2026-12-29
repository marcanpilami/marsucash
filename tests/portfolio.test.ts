import { describe, expect, it } from 'vitest';
import type { Fraction } from '../src/core/fraction.ts';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import type { Account, Price, Transaction } from '../src/gnucash/model.ts';
import type { Portfolio } from '../src/reports/portfolio/compute.ts';
import { averagePrice, computePortfolio, unrealizedGain } from '../src/reports/portfolio/compute.ts';
import { account, book, demoLedger, price, transaction } from './helpers.ts';

const number = (f: Fraction | undefined) => f && toNumber(f, 4);
const positions = (p: Portfolio) => [...p.groups.flatMap((g) => g.positions), ...p.closed];
const find = (p: Portfolio, name: string) => positions(p).find((x) => x.account.name === name)!;
/** Kind, quantity held, average price, value, gain of the sale. */
const history = (p: Portfolio, name: string) => find(p, name).movements.map((m) =>
  [m.kind, number(m.after.quantity), number(averagePrice(m.after)), number(m.after.value), number(m.gain)]);

const ACCOUNTS = [
  account('assets', 'ASSET'), account('bank', 'BANK', 'EUR', 'assets'),
  account('pea', 'ASSET', 'EUR', 'assets'), account('cash', 'ASSET', 'EUR', 'pea'), account('fund', 'STOCK', 'FUND', 'pea'),
  account('other', 'ASSET', 'EUR', 'assets'), account('moved', 'STOCK', 'FUND', 'other'),
  account('gains', 'INCOME'), account('fees', 'EXPENSE'), account('opening', 'EQUITY'),
];
const portfolio = (transactions: Transaction[], prices: Price[] = [], accounts: Account[] = ACCOUNTS, asOf = '2026-12-31') =>
  computePortfolio(new Ledger(book(accounts, transactions, prices)), asOf);

describe('portfolio of the demo file', () => {
  it('lists every asset but the bank accounts, by container', async () => {
    const p = computePortfolio(await demoLedger(), '2026-11-30');
    expect(p.groups.map((g) => [g.category, g.account?.name ?? null, toNumber(g.total), g.positions.map((x) => x.account.name)])).toEqual([
      // 10 x 180, 100 x 0.80 GBP at 1.15, 2000 - 1505 of cash
      ['investments', 'PEA & titres', 2387, ['Airbus', 'Espèces PEA', 'Vodafone']],
      ['property', null, 4200, ['SCPI Horizon']],
      ['otherAssets', null, 200000, ['Appartement']],
    ]);
    expect(toNumber(p.total)).toBe(206587);
    // Airbus +300, Vodafone 92 - 96, SCPI +200
    expect([toNumber(p.cost), toNumber(p.unrealized)]).toEqual([1500 + 96 + 4000, 496]);
  });
  it('keeps the exchange rate of the purchase in the average price', async () => {
    const vodafone = find(computePortfolio(await demoLedger(), '2026-11-30'), 'Vodafone');
    expect([number(averagePrice(vodafone)), number(vodafone.value), number(unrealizedGain(vodafone))]).toEqual([0.96, 92, -4]);
  });
  it('stops at the report date', async () => {
    const p = computePortfolio(await demoLedger(), '2025-01-31');
    expect(number(find(p, 'Airbus').value)).toBe(1500);
    expect(find(p, 'Vodafone')).toBeUndefined();
  });
});

describe('average purchase price', () => {
  it('follows purchases and sales, without the fees', () => {
    const p = portfolio([
      transaction('2026-01-05', 'EUR', ['fund', '1000', '10'], ['fees', '8'], ['bank', '-1008']),
      transaction('2026-02-05', 'EUR', ['fund', '600', '5'], ['bank', '-600']),
      // Average 1600 / 15 = 106.6667. Sale of 6 at 130: 780 - 640
      transaction('2026-03-05', 'EUR', ['fund', '-780', '-6'], ['fees', '5'], ['bank', '775'], ['fund', '140', '0'], ['gains', '-140']),
      // 960 left for 9, plus 3 at 80
      transaction('2026-04-05', 'EUR', ['fund', '240', '3'], ['bank', '-240']),
    ], [price('FUND', 'EUR', '2026-01-05', '100'), price('FUND', 'EUR', '2026-03-01', '130'), price('FUND', 'EUR', '2026-04-05', '80')]);
    expect(history(p, 'fund')).toEqual([
      ['buy', 10, 100, 1000, undefined],
      ['buy', 15, 106.6667, 1500, undefined],
      ['sell', 9, 106.6667, 1170, 140],
      ['gain', 9, 106.6667, 1170, undefined],
      ['buy', 12, 100, 960, undefined],
    ]);
    expect(toNumber(find(p, 'fund').realized)).toBe(140);
    expect(toNumber(p.unrealized)).toBe(960 - 1200);
  });

  it('starts again once everything is sold, and lists closed positions apart', () => {
    const sold = [
      transaction('2026-01-05', 'EUR', ['fund', '1000', '10'], ['bank', '-1000']),
      transaction('2026-02-05', 'EUR', ['fund', '-900', '-10'], ['bank', '900']),
    ];
    const closed = portfolio(sold);
    expect(closed.groups).toEqual([]);
    expect(closed.closed.map((x) => [x.account.name, toNumber(x.realized), toNumber(x.cost)])).toEqual([['fund', -100, 0]]);
    const again = portfolio([...sold, transaction('2026-03-05', 'EUR', ['fund', '70', '1'], ['bank', '-70'])]);
    expect(history(again, 'fund').at(-1)).toEqual(['buy', 1, 70, 70, undefined]);
  });

  it('tells which sales have no recorded gain', () => {
    const buy = transaction('2026-01-05', 'EUR', ['fund', '1000', '10'], ['bank', '-1000']);
    const sell = (day: string, value: string, ...more: [string, string, string?][]) =>
      transaction(day, 'EUR', ['fund', `-${value}`, '-1'], ['bank', value], ...more);
    const gain = (day: string, value: string) => transaction(`${day}`, 'EUR', ['fund', value, '0'], ['gains', `-${value}`]);
    const unrecorded = (...transactions: Transaction[]) =>
      [...find(portfolio([buy, ...transactions]), 'fund').unrecorded].map((m) => m.transaction.date);

    expect(unrecorded(sell('2026-02-05', '130'))).toEqual(['2026-02-05']);
    // Neither a gain nor a loss: nothing to record
    expect(unrecorded(sell('2026-02-05', '100'))).toEqual([]);
    expect(unrecorded(sell('2026-02-05', '130', ['fund', '30', '0'], ['gains', '-30']), sell('2026-03-05', '90'))).toEqual(['2026-03-05']);
    // Recorded apart, before the sale in the file, then with another amount
    expect(unrecorded(gain('2026-02-05', '30'), sell('2026-02-05', '130'))).toEqual([]);
    expect(unrecorded(sell('2026-02-05', '130'), gain('2026-02-05', '28'))).toEqual([]);
    // The amount tells which sale it is about, even once both are done
    expect(unrecorded(sell('2026-02-05', '130'), sell('2026-03-05', '150'), gain('2026-04-05', '30'))).toEqual(['2026-03-05']);
    // A gain already recorded does not count for a later sale
    expect(unrecorded(sell('2026-02-05', '130'), gain('2026-02-05', '30'), sell('2026-03-05', '130'))).toEqual(['2026-03-05']);
  });

  it('handles splits, free shares and capital given back', () => {
    const p = portfolio([
      transaction('2026-01-05', 'EUR', ['fund', '1000', '10'], ['opening', '-1000']),
      transaction('2026-02-05', 'EUR', ['fund', '0', '30']),
      transaction('2026-03-05', 'EUR', ['fund', '0', '-20']),
      transaction('2026-04-05', 'EUR', ['fund', '-100', '0'], ['bank', '100']),
      transaction('2026-05-05', 'EUR', ['fund', '0', '0'], ['gains', '-12'], ['bank', '12']),
    ], [price('FUND', 'EUR', '2026-01-01', '50')]);
    expect(history(p, 'fund').map((m) => m.slice(0, 3))).toEqual([
      ['opening', 10, 100], ['free', 40, 25], ['merge', 20, 50], ['cost', 20, 45], ['link', 20, 45],
    ]);
  });

  it('moves with the shares from one account to another', () => {
    const p = portfolio([
      transaction('2026-01-05', 'EUR', ['fund', '1000', '10'], ['bank', '-1000']),
      // Recorded at the price of the day, which is neither a purchase nor a sale
      transaction('2026-02-05', 'EUR', ['moved', '600', '4'], ['fund', '-600', '-4']),
    ]);
    expect(history(p, 'fund').at(-1)!.slice(0, 3)).toEqual(['transferOut', 6, 100]);
    expect(history(p, 'moved').at(-1)!.slice(0, 3)).toEqual(['transferIn', 4, 100]);
    expect(toNumber(find(p, 'fund').realized)).toBe(0);
  });

  it('buys before selling within a day, unless everything sold was already held', () => {
    const buy = (value: string, quantity: string, day: string) => transaction(day, 'EUR', ['fund', value, quantity], ['bank', `-${value}`]);
    const sell = (value: string, quantity: string, day: string) => transaction(day, 'EUR', ['fund', `-${value}`, `-${quantity}`], ['bank', value]);
    const unordered = portfolio([sell('120', '1', '2026-01-05'), buy('1000', '10', '2026-01-05')]);
    expect(history(unordered, 'fund').map((m) => [m[0], m[1], m[2], m[4]])).toEqual([['buy', 10, 100, undefined], ['sell', 9, 100, 20]]);
    const roundTrip = portfolio([buy('1000', '10', '2026-01-05'), sell('1500', '10', '2026-02-05'), buy('1500', '10', '2026-02-05')]);
    expect(history(roundTrip, 'fund').map((m) => [m[0], m[2], m[4]])).toEqual([['buy', 100, undefined], ['sell', undefined, 500], ['buy', 150, undefined]]);
  });
});

it('follows the balance of accounts in a currency, and reports missing prices', () => {
  const p = portfolio(
    [
      transaction('2026-01-05', 'EUR', ['cash', '500'], ['bank', '-500']),
      transaction('2026-01-06', 'EUR', ['cash', '-120'], ['bank', '120']),
      transaction('2026-01-07', 'USD', ['fund', '10', '1'], ['dollars', '-10']),
    ],
    [], [...ACCOUNTS, account('dollars', 'BANK', 'USD')],
  );
  expect(history(p, 'cash')).toEqual([['money', 500, 0, 500, undefined], ['money', 380, 0, 380, undefined]]);
  expect([...new Set(p.missing.map((m) => m.account.name))]).toEqual(['fund']);
  expect(toNumber(p.total)).toBe(380);
});
