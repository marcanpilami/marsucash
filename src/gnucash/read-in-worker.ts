import type { Book } from './model.ts';
import { GnucashError } from './model.ts';
import type { WorkerReply } from './worker.ts';

/** Same as `readGnucash`, without freezing the screen. */
export function readInWorker(bytes: Uint8Array<ArrayBuffer>): Promise<Book> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Book>((resolve, reject) => {
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if ('book' in data) resolve(data.book);
      else reject(data.code ? new GnucashError(data.code, data.message) : new Error(data.message));
    };
    worker.onerror = (e) => reject(new Error(e.message || 'The worker could not start'));
    worker.postMessage(bytes);
  }).finally(() => worker.terminate());
}
