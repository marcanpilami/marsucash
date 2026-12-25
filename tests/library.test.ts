import 'fake-indexeddb/auto';
import { clear, set } from 'idb-keyval';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readGnucash } from '../src/gnucash/read.ts';
import type { Library } from '../src/storage/library.ts';
import { isOlder, load, save } from '../src/storage/library.ts';
import { demoBytes } from './helpers.ts';

let library: Library;
beforeEach(async () => {
  await clear();
  const bytes = await demoBytes();
  library = { file: { name: 'demo.gnucash', modified: 1000, bytes }, book: await readGnucash(bytes) };
});

describe('cache', () => {
  it('is empty at first', async () => {
    expect(await load(readGnucash)).toBeUndefined();
  });
  it('gives back the book without reading the file again', async () => {
    await save(library);
    const read = vi.fn(readGnucash);
    expect(await load(read)).toEqual(library);
    expect(read).not.toHaveBeenCalled();
  });
  it('rebuilds a book cached by another version, once', async () => {
    await save(library);
    await set('book', { version: -1, book: 'outdated' });
    const read = vi.fn(readGnucash);
    expect(await load(read)).toEqual(library);
    expect(await load(read)).toEqual(library);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('older copies', () => {
  const variant = (entered: number, modified: number): Library => ({
    file: { ...library.file, modified }, book: { ...library.book, lastEntered: entered },
  });
  it('are found from their content first, then from the file date', () => {
    expect(isOlder(variant(1, 9), variant(2, 5))).toBe(true);
    expect(isOlder(variant(3, 1), variant(2, 5))).toBe(false);
    expect(isOlder(variant(2, 4), variant(2, 5))).toBe(true);
    expect(isOlder(variant(2, 5), variant(2, 5))).toBe(false);
  });
});
