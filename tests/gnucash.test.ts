import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readGnucash } from '../src/gnucash/read.ts';
import { timestampToDay } from '../src/gnucash/timestamp.ts';
import { demoBytes } from './helpers.ts';

const encode = (s: string) => new TextEncoder().encode(s);

describe('timestamps', () => {
  it.each([
    ['2025-11-13 10:59:00 +0000', '2025-11-13'],
    ['2025-11-13 00:00:00 +0100', '2025-11-13'],
    ['2025-11-12 23:00:00 +0000', '2025-11-13'], // winter time
    ['2025-07-12 22:00:00 +0000', '2025-07-13'], // summer time
    ['2025-11-12 22:00:00 +0000', '2025-11-12'],
    ['2025-11-13', '2025-11-13'],
  ])('%s is %s', (text, day) => expect(timestampToDay(text)).toBe(day));
});

describe('reading a file', () => {
  it('reads accounts, transactions and prices', async () => {
    const book = await readGnucash(await demoBytes());
    expect(book.accounts).toHaveLength(24);
    expect(book.prices.map((p) => p.date)).toContain('2025-11-13');
    expect(book.accounts.map((a) => a.name)).toContain('PEA & titres');
    expect(book.lastEntered).toBe(Date.UTC(2026, 11, 10, 18));
    expect(book.transactions[0]!.description).toBe('Soldes initiaux');
    expect(book.transactions.filter((t) => t.closing)).toHaveLength(1);
  });

  it('reads budgets, and which one is active', async () => {
    const book = await readGnucash(await demoBytes());
    expect(book.budgets.map((b) => [b.name, b.start, b.end])).toEqual([
      ['Budget 2026', '2026-01-01', '2026-12-31'],
      ['Essai trimestriel', '2026-07-01', '2027-06-30'],
      ['Essai hebdomadaire', '2026-01-05', '2026-02-01'],
    ]);
    expect(book.defaultBudgetId).toBe(book.budgets[0]!.id);
  });

  it('ignores scheduled transaction templates', async () => {
    const book = await readGnucash(await demoBytes());
    expect(book.accounts.some((a) => a.name === 'Template Root')).toBe(false);
    expect(book.transactions.some((t) => t.description.startsWith('Modèle'))).toBe(false);
  });

  it('gives the same result when the file is not compressed', async () => {
    const plain = new Uint8Array(gunzipSync(await demoBytes()));
    expect(await readGnucash(plain)).toEqual(await readGnucash(await demoBytes()));
  });

  it('survives caching', async () => {
    const book = await readGnucash(await demoBytes());
    expect(structuredClone(book)).toEqual(book);
  });

  it('explains what is wrong with a file', async () => {
    const bytes = await demoBytes();
    const xml = gunzipSync(bytes).toString();
    const fails = (b: Uint8Array<ArrayBuffer>, code: string) => expect(readGnucash(b)).rejects.toMatchObject({ code });
    await fails(encode('SQLite format 3\0'), 'sqlite');
    await fails(encode('hello'), 'not-gnucash');
    await fails(encode('<html></html>'), 'not-gnucash');
    await fails(new Uint8Array(), 'not-gnucash');
    await fails(bytes.slice(0, bytes.length / 2), 'corrupt');
    await fails(new Uint8Array(gzipSync(xml.slice(0, xml.length / 2))), 'corrupt');
    await fails(encode(xml.replace('cd:type="price">7', 'cd:type="price">8')), 'incomplete');
  });
});
