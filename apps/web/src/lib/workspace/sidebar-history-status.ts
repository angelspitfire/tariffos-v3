import { deriveThreadProcessSnapshot, groupThreadsForSidebar } from './thread-process-meta';
import type { WorkspaceThread } from './types';

export function countVisibleSidebarStatuses(
  threads: readonly WorkspaceThread[],
  runningTaskThreadIds: ReadonlySet<string>,
): { needsInput: number; inReview: number } {
  const runningThreads = threads.filter((thread) => runningTaskThreadIds.has(thread.id));
  const grouped = groupThreadsForSidebar(threads.filter((thread) => !runningTaskThreadIds.has(thread.id)));
  const visibleThreads = [
    ...runningThreads,
    ...grouped.buckets.today,
    ...grouped.buckets.yesterday,
    ...grouped.buckets.older,
    ...grouped.recentQuickLookups,
  ];

  let needsInput = 0;
  let inReview = 0;
  for (const thread of visibleThreads) {
    const { operationalStatus } = deriveThreadProcessSnapshot(thread);
    if (operationalStatus === 'needs_input') needsInput += 1;
    else if (operationalStatus === 'in_review') inReview += 1;
  }
  return { needsInput, inReview };
}
