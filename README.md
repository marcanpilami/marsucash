# Marsucash

Read-only GnuCash reports in the browser, made for the iPhone. The accounting file is opened and
parsed on the device: it is never sent anywhere, and must never be committed here.

Use it at <https://marcanpilami.github.io/marsucash/>. On an iPhone, open it in Safari, add it to the home
screen, then import the file from that icon. It works offline afterwards.

Every push to `master` runs the tests, then updates the site (`.github/workflows/deploy.yml`).

| Command | |
|---|---|
| `npm run dev` | Start the app locally |
| `npm run dev -- --host` | Same, reachable from a phone on the same Wi-Fi |
| `npm test` / `npm run check` | Run the tests / check the types |
| `npm run totals -- file.gnucash [--as-of 2026-11-30]` | Print the totals, to compare them with GnuCash |
| `npm run fixture` | Regenerate the fictional test file |

Requires Node 24. The GnuCash file must be in XML format (the default), compressed or not.

## GnuCash conventions

- Treasury: accounts of type Bank.
- Real estate: stock accounts whose security has the category (`Type` in the security editor) `IMMOBILIER`.
- Portfolio cash: an asset account in the same parent as shares is counted with the investments.
- Average purchase price: shares moved between two accounts in one transaction keep their cost. More shares for
  no money are free shares or a split; fewer for no money are a reverse split.
- Gain of a sale: a split of zero shares, balanced by an income or expense split of exactly the opposite value. It
  changes neither the average price nor the global flows. Any other split of zero shares changes the purchase cost.
- Dividend of a security: the income of a transaction that has one empty split (no share, no value) on the account of that
  security. The whole income counts, so taxes withheld are an expense of the same transaction. With empty splits
  on two securities, it is given to neither.
- Accounting periods: GnuCash keeps them in the preferences of the computer, not in the file. They are
  deduced from the closing entries, or else from the end of the active budget (or of the budget ending
  last), repeated every year, or else are calendar years. `npm run totals` prints the result.

- Budget: the one covering the period shown, the active one first. Accounts are compared at the level where
  amounts were typed in. If both a group and some of its accounts have amounts, the group shows what remains.
  Loans and savings are the change of their accounts, with shares at their purchase cost.

## Cache

The original file and the parsed book are kept in IndexedDB, on the device only. After changing the
`Book` type or the parser, increase `BOOK_VERSION`: the book is then rebuilt from the cached file.

## Offline use and updates

A service worker keeps the app on the device. It only exists in the build: use `npm run build` then
`npm run preview` to try it. A new version is downloaded in the background, then waits for a tap.
On iOS, the app on the home screen and Safari do not share their data: import the file in the former.

## Adding a report

Reports live in `src/reports/<name>/`. The calculation (`compute.ts`) is a pure function that takes a
`Ledger` and returns plain data, tested without any UI. `View.svelte` receives `ledger` and `asOf`. Add it
to the list in `src/reports/index.ts`, and it appears in the navigation. `src/ui/Evolution.svelte` draws
any set of amounts over time, with its legend and table.
