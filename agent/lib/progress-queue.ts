/** Async push/pull queue bridging callback progress events into an AsyncGenerator. */
export interface AsyncProgressQueue<T> {
  push: (item: T) => void;
  fail: (err: unknown) => void;
  close: () => void;
  [Symbol.asyncIterator]: () => AsyncIterator<T>;
}

export function createAsyncProgressQueue<T>(): AsyncProgressQueue<T> {
  const buffer: T[] = [];
  let closed = false;
  let failure: unknown = null;
  let hasFailure = false;
  let waiter: ((next: IteratorResult<T>) => void) | null = null;
  let rejectWaiter: ((err: unknown) => void) | null = null;

  return {
    push(item: T) {
      if (closed || hasFailure) return;
      if (waiter) {
        const resolve = waiter;
        waiter = null;
        rejectWaiter = null;
        resolve({ value: item, done: false });
      } else {
        buffer.push(item);
      }
    },
    fail(err: unknown) {
      if (closed || hasFailure) return;
      hasFailure = true;
      failure = err;
      if (rejectWaiter) {
        const reject = rejectWaiter;
        waiter = null;
        rejectWaiter = null;
        reject(err);
      }
    },
    close() {
      if (closed || hasFailure) return;
      closed = true;
      if (waiter) {
        const resolve = waiter;
        waiter = null;
        rejectWaiter = null;
        resolve({ value: undefined as never, done: true });
      }
    },
    [Symbol.asyncIterator](): AsyncIterator<T> {
      return {
        next(): Promise<IteratorResult<T>> {
          if (buffer.length > 0) {
            return Promise.resolve({ value: buffer.shift()!, done: false });
          }
          if (hasFailure) return Promise.reject(failure);
          if (closed) return Promise.resolve({ value: undefined as never, done: true });
          return new Promise<IteratorResult<T>>((resolve, reject) => {
            waiter = resolve;
            rejectWaiter = reject;
          });
        },
      };
    },
  };
}
