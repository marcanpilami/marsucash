# Marsucash

Read-only GnuCash reports in the browser, made for the iPhone. The accounting file is opened and
parsed on the device: it is never sent anywhere, and must never be committed here.

Status: the parser and calculations are done. The import screen and reports come next.

| Command | |
|---|---|
| `npm run dev` | Start the app locally |
| `npm test` / `npm run check` | Run the tests / check the types |
| `npm run totals -- file.gnucash [--as-of 2026-11-30]` | Print the totals, to compare them with GnuCash |
| `npm run fixture` | Regenerate the fictional test file |

Requires Node 24. The GnuCash file must be in XML format (the default), compressed or not.

## GnuCash conventions

- Treasury: accounts of type Bank.
- Real estate: stock accounts whose security has the category (`Type` in the security editor) `IMMOBILIER`.
- Portfolio cash: an asset account in the same parent as shares is counted with the investments.

## Adding a report

Reports live in `src/reports/<name>/`. The calculation (`compute.ts`) is a pure function that takes a
`Ledger` and returns plain data, tested without any UI.
