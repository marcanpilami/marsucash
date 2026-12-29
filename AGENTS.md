# Instructions for agents

Read `README.md` first: commands, conventions, how to add a report. Only what it does not say is here.

## Working rules

- Talk to the user in French. Code, comments and documentation are in English, interface texts in French
  (`src/i18n/fr.ts`), ready for an English version.
- Commit messages: a single line, no body, no co-author or other trailer.
- Commit when asked. Never push without explicit agreement: a push to `master` updates the public site.
- Commit with the GitHub `noreply` address set in the local Git configuration: the repository is public.
- Never commit real accounting data or amounts. Tests use fictional data, with expected amounts worked out
  by hand, not copied from the output.
- Before a commit, `npm run check`, `npm test` and `npm run build` must pass. Check interface changes in
  WebKit and Chromium at phone size, in light and dark mode, and look at the screenshots.

## Decisions to keep

- No server, no request to another site (enforced by the Content Security Policy in `vite.config.ts`), and no
  Microsoft Graph: the user picks the file by hand, which avoids a daily sign-in.
- Amounts are exact fractions (`src/core/fraction.ts`). Convert to `number` only to display or draw.
- Valuation uses the latest price known at the end of each period. The user wants this, even when it is
  mostly the purchase price: no warning about old prices.
- Never assume calendar years: use `ledger.calendar`. The app may be used for a company later.
- Balance sheet laid out as in French accounting: assets, then equity and debts as positive amounts, equal totals.
- Treasury flows ignore transfers between the accounts shown. Changes of the valuation are by category, so a
  transfer between categories shows on both sides: the user chose this.
- Two reports on flows, both wanted: in the treasury, money moving in or out of the bank accounts; in "Flux", what
  enters or leaves everything owned, so transfers and investments do not count. The user wants accounts of type
  LIABILITY to be outside in this one: loan capital paid back goes out, money borrowed comes in.
  Realized gains and losses are left out by their structure (a split of zero shares with the opposite value), never
  by a list of accounts.
- Portfolio: every asset but the bank accounts, one position per account. The average price (PAMP) is in euros and leaves
  out fees, which the user records as expenses. The gain of each sale is computed, whether or not it is in the file,
  and those that are not recorded yet are marked: the user asked for both the mark and the note on fees.
- Dividends are found by the empty split on the security, never by the description: the user adds it to all of them.
  Returns are before fees and taxes: internal rate of return, not made yearly under one year. A history follows the shares
  when they change account.
- "Others" groups the smallest items of the period shown. The whole history only decides colors.
- The report date (now, or the end of an accounting period) is the same control in every report. A report that
  needs something finer, such as the month of the expenses, adds its own control below it.
- Icon: a bill caught by a spotted tail, a wink at the Marsupilami. `public/icon.svg` is the source of the PNG files.
- Budget: loans and savings are rough estimates for the user, so their gaps have no color. Overruns under 10 € are
  put together. Irregular expenses are planned in their own period: nothing is spread over the year.
- Budget signs in the file: natural since GnuCash 4 (a feature flag tells), guessed as GnuCash does before that.
- Income and expenses share everything in `src/reports/operations/`: only `kind` differs. Keep it so.
- Phones have no hover: touching a graph updates the legend below it instead of opening a popup.

## Known limits

- Flows treat any transaction with an equity account as an opening balance. A company's capital
  contributions and dividends would need another rule.
- Only one file is kept on the device.

## Next

Nothing pending. Published on GitHub Pages and confirmed on the real iPhone: import, reports, offline use and updates.
