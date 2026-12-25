import type { Book } from './model.ts';
import { GnucashError } from './model.ts';
import { BookParser } from './parser.ts';

const startsWith = (bytes: Uint8Array, prefix: string) =>
  [...prefix].every((c, i) => bytes[i] === c.charCodeAt(0));

/** Reads a GnuCash XML file, compressed or not. Works in browsers, workers and Node. */
export async function readGnucash(bytes: Uint8Array<ArrayBuffer>): Promise<Book> {
  if (startsWith(bytes, 'SQLite format 3')) {
    throw new GnucashError('sqlite', 'This file uses the SQLite format, not XML');
  }
  const gzipped = bytes[0] === 0x1f && bytes[1] === 0x8b;
  let stream: ReadableStream<Uint8Array> = new Blob([bytes]).stream();
  if (gzipped) {
    stream = stream.pipeThrough(new DecompressionStream('gzip') as ReadableWritablePair<Uint8Array, Uint8Array>);
  }

  const parser = new BookParser();
  const decoder = new TextDecoder('utf-8');
  const reader = stream.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parser.write(decoder.decode(value, { stream: true }));
    }
    parser.write(decoder.decode());
    return parser.close();
  } catch (e) {
    await reader.cancel().catch(() => {});
    if (e instanceof GnucashError) throw e;
    throw new GnucashError('corrupt', e instanceof Error ? e.message : String(e), { cause: e });
  }
}
