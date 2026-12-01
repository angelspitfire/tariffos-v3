import { ReadableStream, TransformStream, WritableStream } from 'node:stream/web';
import '@testing-library/jest-dom';
import '@testing-library/jest-dom/vitest';

if (!globalThis.TransformStream) {
  Object.assign(globalThis, { ReadableStream, TransformStream, WritableStream });
}
