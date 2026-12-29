/** Prints the totals of a GnuCash file, to compare them with GnuCash. Read-only; nothing leaves the computer. */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { toDay } from '../src/core/dates.ts';
import type { Fraction } from '../src/core/fraction.ts';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import type { Account } from '../src/gnucash/model.ts';
import { GnucashError } from '../src/gnucash/model.ts';
import { readGnucash } from '../src/gnucash/read.ts';
import { balanceTable, type MissingPrice } from '../src/reports/balances.ts';
import { SECTIONS, budgetOn, computeBudget, figures } from '../src/reports/budget/compute.ts';
import { computeOperations } from '../src/reports/operations/compute.ts';
import { computeGlobalFlows } from '../src/reports/flows/compute.ts';
import { computeOverview } from '../src/reports/overview/compute.ts';
import { averagePrice, computePortfolio, unrealizedGain } from '../src/reports/portfolio/compute.ts';
import { computePerformance, computeYield, dividendsByYear } from '../src/reports/portfolio/performance.ts';
import { computeTreasury } from '../src/reports/treasury/compute.ts';
import { computeFlows } from '../src/reports/treasury/flows.ts';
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
  const { book, calendar } = ledger;
  const name = (a: Account) => ledger.path(a).map((x) => x.name).join(':');
  console.log(`${book.accounts.length} accounts, ${book.transactions.length} transactions, ${book.prices.length} prices, read in ${Math.round(performance.now() - started)} ms`);
  console.log(`Transactions from ${ledger.firstDay ?? '-'} to ${ledger.lastDay ?? '-'}. Totals as of ${asOf}, in EUR.`);

  title('Accounting periods');
  const { source } = calendar;
  console.log(`Deduced from ${source.kind === 'closing' ? 'the closing entries' : source.kind === 'budget' ? `the budget "${source.budget.name}" (${source.budget.start} to ${source.budget.end})` : 'nothing in the file: calendar years by default'}.`);
  for (const p of calendar.allPeriods(asOf, 'year')) console.log(`${p.label.padEnd(10)}${p.start} to ${p.end}${p.running ? ' (running)' : ''}`);

  title('Account balances (own currency or number of shares, then EUR)');
  const now = calendar.lastPeriods(asOf, 'month', 1);
  const held = ledger.accountsOfType('BANK', 'CASH', 'STOCK', 'MUTUAL', 'ASSET', 'RECEIVABLE', 'LIABILITY', 'PAYABLE', 'CREDIT');
  for (const { account, balances, values } of balanceTable(ledger, held, now).series) {
    const unit = account.commodity?.split('::')[1] ?? '';
    console.log(`${units.format(toNumber(balances[0]!, 6)).padStart(15)} ${unit.padEnd(12)} ${show(values[0]!)}  ${account.type.padEnd(10)} ${name(account)}`);
  }

  title('Portfolio (shares, average price, value, unrealized gain, realized gain)');
  const portfolio = computePortfolio(ledger, asOf);
  for (const p of [...portfolio.groups.flatMap((g) => g.positions), ...portfolio.closed]) {
    const average = p.inShares ? averagePrice(p) : undefined;
    const cells = [p.quantity, average, p.value, p.inShares ? unrealizedGain(p) : undefined, p.inShares ? p.realized : undefined];
    console.log(`${cells.map((f, i) => (f ? (i < 2 ? units.format(toNumber(f, 6)).padStart(15) : show(f)) : ''.padStart(15))).join('')}  ${name(p.account)}${p.unrecorded.size > 0 ? ` (sales without a recorded gain: ${[...p.unrecorded].map((m) => m.transaction.date).join(', ')})` : ''}`);
  }
  title('Dividends and returns, before fees and taxes');
  const percent = (x: number | undefined) => (x === undefined ? '-' : `${(x * 100).toFixed(1)} %`);
  for (const p of [...portfolio.groups.flatMap((g) => g.positions), ...portfolio.closed]) {
    const performance = computePerformance(p, asOf);
    if (!performance) continue;
    const { rate, total } = performance;
    const { onPrice } = computeYield(p, asOf);
    console.log(`${show(total)} in all, ${percent(rate?.value)}${rate && !rate.yearly ? ' in less than a year' : ' a year'}, yield ${percent(onPrice && toNumber(onPrice, 6))}  ${name(p.account)}`);
    for (const { period, total: received } of dividendsByYear(ledger, p, asOf)) console.log(`    ${show(received)}  dividends ${period.label}`);
  }
  missing.push(...portfolio.missing);

  for (const [label, periods] of [['month', calendar.lastPeriods(asOf, 'month', 13)], ['year', calendar.allPeriods(asOf, 'year')]] as const) {
    const treasury = computeTreasury(ledger, periods);
    title(`Treasury by ${label}`);
    periods.forEach((p, i) => console.log(`${p.label.padEnd(10)}${show(treasury.totals[i]!)}`));

    title(`Cash flows by ${label}`);
    console.log(`${''.padEnd(10)}${['in', 'out', 'net', 'rates, opening'].map((h) => h.padStart(15)).join('')}`);
    for (const f of computeFlows(ledger, ledger.accountsOfType('BANK'), periods)) {
      console.log(f.period.label.padEnd(10) + [f.inflow, f.outflow, f.net, f.other].map(show).join(''));
    }

    title(`Global flows by ${label}`);
    console.log(`${''.padEnd(10)}${['in', 'out', 'net'].map((h) => h.padStart(15)).join('')}`);
    for (const f of computeGlobalFlows(ledger, periods).flows) console.log(f.period.label.padEnd(10) + [f.inflow, f.outflow, f.net].map(show).join(''));

    const valuation = computeValuation(ledger, periods);
    title(`Valuation by ${label}`);
    console.log(`${''.padEnd(10)}${[...CATEGORIES, 'NET'].map((h) => h.padStart(15)).join('')}`);
    periods.forEach((p, i) => console.log(p.label.padEnd(10) + CATEGORIES.map((c) => show(valuation.categories[c].totals[i]!)).join('') + show(valuation.net[i]!)));
    for (const c of Object.values(valuation.categories)) missing.push(...c.missing);
  }

  title('Change of the net valuation per month');
  const overview = computeOverview(ledger, asOf, 12);
  overview.months.forEach((m, i) => console.log(`${m.label.padEnd(10)}${show(overview.changes[i]!)}`));

  for (const kind of ['income', 'expense'] as const) for (const period of [calendar.lastComplete(asOf, 'month'), calendar.current(asOf, 'year')]) {
    const operations = computeOperations(ledger, kind, period);
    title(`${kind === 'income' ? 'Income' : 'Expenses'} from ${period.start} to ${period.end}`);
    for (const g of operations.groups) {
      console.log(`${show(g.total)}  ${g.account.name}`);
      for (const a of g.accounts) if (a.account !== g.account) console.log(`${' '.repeat(4)}${show(a.total)}  ${name(a.account)}`);
    }
    console.log(`${show(operations.total)}  TOTAL`);
    missing.push(...operations.missing);
  }

  const month = calendar.lastComplete(asOf, 'month');
  const budget = budgetOn(ledger, month.end);
  if (budget) {
    const { periods, lines, missing: unknown } = computeBudget(ledger, budget, asOf);
    const index = periods.findIndex((p) => p.start <= month.end && month.end <= p.end);
    for (const [from, to] of [[index, index], [0, index]] as const) {
      title(`Budget "${budget.name}" from ${periods[from]!.start} to ${periods[to]!.end}`);
      console.log(['planned', 'actual', 'gap'].map((h) => h.padStart(15)).join(''));
      for (const section of SECTIONS) {
        const own = lines.filter((l) => l.section === section);
        if (own.length === 0) continue;
        for (const line of own) {
          const f = figures([line], from, to);
          console.log(`${[f.planned, f.actual, f.gap].map(show).join('')}  ${name(line.account)}${line.remainder ? ' (rest)' : line.unplanned ? ' (unplanned)' : ''}`);
        }
        const f = figures(own, from, to);
        console.log(`${[f.planned, f.actual, f.gap].map(show).join('')}  TOTAL ${section}`);
      }
    }
    missing.push(...unknown);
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
