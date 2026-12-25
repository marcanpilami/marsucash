import { getMany, setMany } from 'idb-keyval';
import type { Book } from '../gnucash/model.ts';
import { BOOK_VERSION } from '../gnucash/model.ts';

export interface SourceFile {
  readonly name: string;
  /** Last modification according to the file system, in ms since 1970. */
  readonly modified: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

export interface Library {
  readonly file: SourceFile;
  readonly book: Book;
}

type Reader = (bytes: Uint8Array<ArrayBuffer>) => Promise<Book>;

const FILE = 'file';
const BOOK = 'book';

export async function save({ file, book }: Library): Promise<void> {
  // A single transaction: the file and the book can never disagree.
  await setMany([[FILE, file], [BOOK, { version: BOOK_VERSION, book }]]);
}

/** The last imported file, or undefined. A book cached by another version of the app is read again. */
export async function load(read: Reader): Promise<Library | undefined> {
  const [file, cached] = (await getMany([FILE, BOOK])) as [SourceFile?, { version: number; book: Book }?];
  if (!file) return undefined;
  if (cached?.version === BOOK_VERSION) return { file, book: cached.book };
  const library = { file, book: await read(file.bytes) };
  await save(library);
  return library;
}

/** Whether `candidate` looks like an older copy than `current`, such as a GnuCash backup. */
export function isOlder(candidate: Library, current: Library): boolean {
  const difference = candidate.book.lastEntered - current.book.lastEntered;
  // File dates are less reliable, as copying or downloading may change them.
  return difference < 0 || (difference === 0 && candidate.file.modified < current.file.modified);
}
