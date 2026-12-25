import type { Book, GnucashErrorCode } from './model.ts';
import { GnucashError } from './model.ts';
import { readGnucash } from './read.ts';

export type WorkerReply = { book: Book } | { code: GnucashErrorCode | null; message: string };

self.onmessage = async ({ data }: MessageEvent<Uint8Array<ArrayBuffer>>) => {
  let reply: WorkerReply;
  try {
    reply = { book: await readGnucash(data) };
  } catch (e) {
    // Custom errors lose their type when they leave a worker.
    reply = { code: e instanceof GnucashError ? e.code : null, message: e instanceof Error ? e.message : String(e) };
  }
  self.postMessage(reply);
};
