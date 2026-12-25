/** Prints the totals of a GnuCash file, to compare them with GnuCash. Read-only; nothing leaves the computer. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { lastPeriods, periodOf, periodsSince, previousPeriod, toDay } from '../src/core/dates.ts';
import type { Fraction } from '../src/core/fraction.ts';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import type { Account } from '../src/gnucash/model.ts';
import { GnucashError } from '../src/gnucash/model.ts';
import { readGnucash } from '../src/gnucash/read.ts';
import { balanceTable, type MissingPrice } from '../src/reports/balances.ts';
import { computeExpenses } from '../src/reports/expenses/compute.ts';
import { computeOverview } from '../src/reports/overview/compute.ts';
import { computeTreasury } from '../src/reports/treasury/compute.ts';
import { CATEGORIES, computeValuation } from '../src/reports/valuation/compute.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { 'as-of': { type: 'string' } } });
const file = positionals[0];
const asOf = values['as-of'] ?? toDay(new Date());
if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
  console.error('Usage: npm run totals -- <file.gnucash> [--as-of YYYY-MM-DD]');
  process.exit(2);
}

const money = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const show = (f: Fraction) => money.format(toNumber(f)).padStart(15);
const units = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
const title = (text: string) => console.log(`\n== ${text}`);
const missing: MissingPrice[] = [];

try {
  const started = performance.now();
  const ledger = new Ledger(await readGnucash(new Uint8Array(await readFile(file))));
  const { book } = ledger;
  const name = (a: Account) => ledger.path(a).map((x) => x.name).join(':');
  console.log(`${book.accounts.length} accounts, ${book.transactions.length} transactions, ${book.prices.length} prices, read in ${Math.round(performance.now() - started)} ms`);
  console.log(`Transactions from ${ledger.firstDay ?? '-'} to ${ledger.lastDay ?? '-'}. Totals as of ${asOf}, in EUR.`);

  title('Account balances (own currency or number of shares, then EUR)');
  const now = lastPeriods(asOf, 'month', 1);
  const held = ledger.accountsOfType('BANK', 'CASH', 'STOCK', 'MUTUAL', 'ASSET', 'RECEIVABLE', 'LIABILITY', 'PAYABLE', 'CREDIT');
  for (const { account, balances, values } of balanceTable(ledger, held, now).series) {
    const unit = account.commodity?.split('::')[1] ?? '';
    console.log(`${units.format(toNumber(balances[0]!, 6)).padStart(15)} ${unit.padEnd(12)} ${show(values[0]!)}  ${account.type.padEnd(10)} ${name(account)}`);
  }

  const first = ledger.firstDay ?? asOf;
  for (const [label, periods] of [['month', lastPeriods(asOf, 'month', 13)], ['year', periodsSince(first, asOf, 'year')]] as const) {
    const treasury = computeTreasury(ledger, periods);
    title(`Treasury by ${label}`);
    periods.forEach((p, i) => console.log(`${p.key.padEnd(8)}${show(treasury.totals[i]!)}`));

    const valuation = computeValuation(ledger, periods);
    title(`Valuation by ${label}`);
    console.log(`${''.padEnd(8)}${[...CATEGORIES, 'NET'].map((h) => h.padStart(15)).join('')}`);
    periods.forEach((p, i) => console.log(p.key.padEnd(8) + CATEGORIES.map((c) => show(valuation.categories[c].totals[i]!)).join('') + show(valuation.net[i]!)));
    for (const c of Object.values(valuation.categories)) missing.push(...c.missing);
  }

  title('Change of the net valuation per month');
  const overview = computeOverview(ledger, asOf, 12);
  overview.months.forEach((m, i) => console.log(`${m.key.padEnd(8)}${show(overview.changes[i]!)}`));

  const year = { ...periodOf(asOf, 'year'), end: asOf };
  for (const period of [previousPeriod(periodOf(asOf, 'month')), year]) {
    const expenses = computeExpenses(ledger, period);
    title(`Expenses from ${period.start} to ${period.end}`);
    for (const g of expenses.groups) {
      console.log(`${show(g.total)}  ${g.account.name}`);
      for (const a of g.accounts) if (a.account !== g.account) console.log(`${' '.repeat(4)}${show(a.total)}  ${name(a.account)}`);
    }
    console.log(`${show(expenses.total)}  TOTAL`);
    missing.push(...expenses.missing);
  }

  if (missing.length > 0) {
    title('WARNING: no price known, left out of the totals');
    const days = new Map<Account, string[]>();
    for (const m of missing) days.set(m.account, [...(days.get(m.account) ?? []), m.day]);
    for (const [account, list] of days) console.log(`${name(account)}: ${[...new Set(list)].sort().join(', ')}`);
  }
} catch (e) {
  if (!(e instanceof GnucashError)) throw e;
  console.error(`Cannot read this file (${e.code}): ${e.message}`);
  process.exit(1);
}
