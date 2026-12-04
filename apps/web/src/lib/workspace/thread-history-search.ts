import { getThreadMeta } from './thread-meta';
import type { WorkspaceThread } from './types';

export function matchThreadSearch(thread: WorkspaceThread, cleanQuery: string): boolean {
  return (
    thread.title.toLowerCase().includes(cleanQuery) ||
    (thread.clientRef ?? '').toLowerCase().includes(cleanQuery) ||
    (getThreadMeta(thread).headline ?? '').toLowerCase().includes(cleanQuery) ||
    thread.messages.some((message) => message.text.toLowerCase().includes(cleanQuery))
  );
}
