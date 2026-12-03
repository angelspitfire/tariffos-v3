'use client';

import { useMemo } from 'react';
import { MessagePrimitive, type ThreadMessage, useAuiState } from '@assistant-ui/react';
import { AlertCircle, FileText } from 'lucide-react';
import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import { extractContextSources } from '@/lib/workspace/context-sources';
import { applyApprovalPolicyToEnvelope } from '@/lib/workspace/dossier-approval-policy';
import { parseEveUserDisplay } from '@/lib/workspace/eve-attachments';
import { extractMessagePlainText, toWorkspaceMessageFromEve } from '@/lib/workspace/eve-message-mapper';
import { extractReasoningText, extractToolActivityItems, formatTurnError } from '@/lib/workspace/eve-turn-helpers';
import { formatShortTime } from '@/lib/workspace/format-time';
import type { WorkspaceMessage } from '@/lib/workspace/types';
import { ContextSourcePills } from '../atoms/ContextSourcePills';
import { MarkdownProse } from '../atoms/MarkdownProse';
import { AgentThinkingChain } from '../molecules/AgentThinkingChain';
import { FollowUpChips } from '../molecules/FollowUpChips';
import { ThreadInlineCards, type InlineCardActions } from './ThreadInlineCards';

export interface EveMessageItemProps {
  message: ThreadMessage;
  jurisdictionId: string;
  approvalWorkflowMode: ApprovalWorkflowMode;
  inlineActions: InlineCardActions;
  authorName?: string;
}

function collectUserAttachmentNames(message: ThreadMessage, parsedNames: readonly string[]): string[] {
  const filePartNames = message.content
    .filter((part): part is Extract<typeof part, { type: 'file' }> & { filename?: string } => part.type === 'file')
    .map((part) => part.filename?.trim())
    .filter((name): name is string => Boolean(name));
  const attachmentNames = (message.attachments ?? [])
    .map((att) => att.name?.trim())
    .filter((name): name is string => Boolean(name));
  return Array.from(new Set([...parsedNames, ...filePartNames, ...attachmentNames]));
}

function EveUserBubble({
  displayText,
  attachmentNames,
  authorName,
  timestamp,
  dateTime,
}: {
  displayText: string;
  attachmentNames: readonly string[];
  authorName?: string;
  timestamp: string;
  dateTime?: string;
}) {
  return (
    <MessagePrimitive.Root className="mx-auto flex w-full max-w-2xl justify-end">
      <div className="max-w-[85%] space-y-2 rounded-[22px] rounded-br-md bg-surface-inverted px-4 py-3 text-ink-on-inverted shadow-sm dark:border dark:border-border-subtle">
        {authorName ? (
          <div className="text-[10px] font-semibold tracking-wide text-ink-on-inverted/75">{authorName}</div>
        ) : null}
        {displayText ? <p className="whitespace-pre-wrap text-xs leading-relaxed sm:text-sm">{displayText}</p> : null}
        {attachmentNames.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {attachmentNames.map((name) => (
              <span key={name} className="inline-flex items-center gap-1 rounded-md bg-white/15 px-2 py-0.5 text-[11px]">
                <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[200px] truncate">{name}</span>
              </span>
            ))}
          </div>
        ) : null}
        {timestamp ? (
          <time dateTime={dateTime} suppressHydrationWarning className="block text-right font-mono text-[10px] text-ink-on-inverted/85 tabular-nums">
            {timestamp}
          </time>
        ) : null}
      </div>
    </MessagePrimitive.Root>
  );
}

function EveAssistantTurn({
  message,
  jurisdictionId,
  approvalWorkflowMode,
  inlineActions,
  timestamp,
}: Omit<EveMessageItemProps, 'authorName'> & { timestamp: string }) {
  const text = useMemo(() => extractMessagePlainText(message.content), [message.content]);
  const toolItems = useMemo(() => extractToolActivityItems(message.content), [message.content]);
  const reasoningText = useMemo(() => extractReasoningText(message.content), [message.content]);
  const mappedAssistant: WorkspaceMessage = useMemo(() => {
    const raw = toWorkspaceMessageFromEve({
      id: message.id, role: 'assistant', createdAt: message.createdAt, content: message.content, jurisdictionId,
    });
    return raw.envelope
      ? { ...raw, envelope: applyApprovalPolicyToEnvelope(raw.envelope, approvalWorkflowMode) }
      : raw;
  }, [approvalWorkflowMode, jurisdictionId, message.content, message.createdAt, message.id]);

  const isRunning = message.status?.type === 'running';
  const isLastSettledAssistant = useAuiState((s) => {
    if (s.thread.isRunning || isRunning) return false;
    const msgs = s.thread.messages;
    return msgs[msgs.length - 1]?.id === message.id;
  });
  const contextSources = useMemo(
    () => (isRunning ? [] : extractContextSources({ toolItems, envelope: mappedAssistant.envelope, jurisdictionId })),
    [isRunning, jurisdictionId, mappedAssistant.envelope, toolItems],
  );
  const visibleText = text || mappedAssistant.text || '';
  const turnError =
    message.status?.type === 'incomplete' && message.status.reason === 'error'
      ? formatTurnError(message.status.error)
      : null;

  return (
    <MessagePrimitive.Root className="mx-auto flex w-full max-w-2xl items-start gap-3">
      <div aria-hidden="true" className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-inverted text-xs font-semibold text-ink-on-inverted">
        H
      </div>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span className="font-semibold text-ink-primary">Haforis</span>
          {timestamp ? (
            <time dateTime={message.createdAt?.toISOString()} suppressHydrationWarning className="font-mono text-[11px] text-ink-subtle tabular-nums">
              {timestamp}
            </time>
          ) : null}
        </div>
        <AgentThinkingChain isRunning={isRunning} reasoningText={reasoningText} toolItems={toolItems} hasVisibleText={Boolean(visibleText)} />
        {turnError && !visibleText ? (
          <div role="alert" className="inline-flex items-start gap-2 rounded-field border border-rose-500/30 bg-rose-500/5 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{turnError}</span>
          </div>
        ) : null}
        {visibleText ? <div className="max-w-[65ch]"><MarkdownProse text={visibleText} /></div> : null}
        {!isRunning ? <ThreadInlineCards message={mappedAssistant} actions={inlineActions} /> : null}
        {!isRunning ? <ContextSourcePills sources={contextSources} /> : null}
        {!isRunning && isLastSettledAssistant && inlineActions.onSendFollowUp ? (
          <FollowUpChips
            message={{ ...mappedAssistant, text: visibleText }}
            onSendPrompt={inlineActions.onSendFollowUp}
            onOpenTab={(tab) => inlineActions.onOpenCanvasTab(mappedAssistant, tab)}
          />
        ) : null}
      </div>
    </MessagePrimitive.Root>
  );
}

export function EveMessageItem({
  message,
  jurisdictionId,
  approvalWorkflowMode,
  inlineActions,
  authorName,
}: EveMessageItemProps) {
  const timestamp = formatShortTime(message.createdAt);

  if (message.role === 'user') {
    const parsed = parseEveUserDisplay(extractMessagePlainText(message.content));
    return (
      <EveUserBubble
        displayText={parsed.displayText}
        attachmentNames={collectUserAttachmentNames(message, parsed.attachmentNames)}
        authorName={authorName}
        timestamp={timestamp}
        dateTime={message.createdAt?.toISOString()}
      />
    );
  }

  return (
    <EveAssistantTurn
      message={message}
      jurisdictionId={jurisdictionId}
      approvalWorkflowMode={approvalWorkflowMode}
      inlineActions={inlineActions}
      timestamp={timestamp}
    />
  );
}
