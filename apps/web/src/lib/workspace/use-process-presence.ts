'use client';

import { useEffect, useState } from 'react';
import type { AgencyMemberSummary } from '@tariffos/shared-types';
import { isCloudModeEnabled } from '@/lib/runtime-config';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { getInitials } from './thread-meta';

export interface ProcessPresencePeer {
  userId: string;
  fullName: string;
  initials: string;
}

export interface UseProcessPresenceParams {
  threadId: string | null;
  currentUser: AgencyMemberSummary | null;
}

function subscribeProcessPresenceChannel(
  threadId: string,
  currentUser: Pick<AgencyMemberSummary, 'userId' | 'fullName'>,
  onPeersChange: (peers: ProcessPresencePeer[]) => void,
): (() => void) | null {
  let supabase: ReturnType<typeof createSupabaseBrowserClient>;
  try {
    supabase = createSupabaseBrowserClient();
  } catch {
    return null;
  }

  let active = true;
  const ch = supabase.channel(`process:${threadId}`, {
    config: { presence: { key: currentUser.userId } },
  });

  ch.on('presence', { event: 'sync' }, () => {
    if (!active) return;
    const state = ch.presenceState<ProcessPresencePeer>();
    const list: ProcessPresencePeer[] = [];
    for (const [key, entries] of Object.entries(state)) {
      if (key === currentUser.userId || !Array.isArray(entries) || entries.length === 0) continue;
      const first = entries[0];
      if (first?.fullName) {
        list.push({
          userId: key,
          fullName: first.fullName,
          initials: first.initials || getInitials(first.fullName),
        });
      }
    }
    onPeersChange(list);
  });

  ch.subscribe((status) => {
    if (active && status === 'SUBSCRIBED') {
      void ch.track({
        userId: currentUser.userId,
        fullName: currentUser.fullName,
        initials: getInitials(currentUser.fullName),
      });
    }
  });

  return () => {
    active = false;
    onPeersChange([]);
    void ch.unsubscribe();
    void supabase.removeChannel(ch);
  };
}

/**
 * Joins a lightweight Supabase Realtime Presence channel (`process:<id>`)
 * to show non-blocking awareness badges when another agency member views the same process.
 */
export function useProcessPresence({
  threadId,
  currentUser,
}: UseProcessPresenceParams): ProcessPresencePeer[] {
  const [peers, setPeers] = useState<ProcessPresencePeer[]>([]);
  const cloud = isCloudModeEnabled();

  useEffect(() => {
    if (!cloud || !threadId || !currentUser?.userId) {
      setPeers([]);
      return;
    }

    const unsubscribe = subscribeProcessPresenceChannel(
      threadId,
      { userId: currentUser.userId, fullName: currentUser.fullName },
      setPeers,
    );
    if (!unsubscribe) {
      setPeers([]);
      return;
    }
    return unsubscribe;
  }, [cloud, currentUser?.fullName, currentUser?.userId, threadId]);

  return peers;
}
