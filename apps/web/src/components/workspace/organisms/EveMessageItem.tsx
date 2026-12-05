'use client';

import { useMemo } from 'react';
import { MessagePrimitive, type ThreadMessage, useAuiState } from '@assistant-ui/react';
import type { ApprovalWorkflowMode } from '@tariffos/shared-types';
import { extractContextSources } from '@/lib/workspace/context-sources';
import { parseEveUserDisplay } from '@/lib/workspace/eve-attachments';
import { extractMessagePlainText, projectEveAssistantTurn } from '@/lib/workspace/eve-message-mapper';
import { formatTurnError } from '@/lib/workspace/eve-turn-helpers';
import { formatShortTime } from '@/lib/workspace/format-time';
import { ContextSourcePills } from '../atoms/ContextSourcePills';
import { HaforisSealAvatar } from '../atoms/HaforisSealAvatar';
import { MarkdownProse } from '../atoms/MarkdownProse';
import { AgentThinkingChain } from '../molecules/AgentThinkingChain';
import { AssistantMessageActions } from '../molecules/AssistantMessageActions';
import { EveUserBubble, TurnErrorBanner } from '../molecules/EveMessageParts';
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

function findPreviousUserPrompt(messages: readonly ThreadMessage[], currentId: string): string {
  const idx = messages.findIndex((m) => m.id === currentId);
  for (let i = idx - 1; i >= 0; i -= 1) {
    const candidate = messages[i];
    if (candidate?.role === 'user') {
      return parseEveUserDisplay(extractMessagePlainText(candidate.content)).displayText;
    }
  }
  return '';
}

function EveAssistantFooter({
  mappedAssistant,
  visibleText,
  contextSources,
  isLastSettled,
  inlineActions,
  onRetry,
}: {
  mappedAssistant: ReturnType<typeof projectEveAssistantTurn>['mappedMessage'];
  visibleText: string;
  contextSources: ReturnType<typeof extractContextSources>;
  isLastSettled: boolean;
  inlineActions: InlineCardActions;
  onRetry?: () => void;
}) {
  return (
    <>
      <ThreadInlineCards message={mappedAssistant} actions={inlineActions} isHistorical={!isLastSettled} />
      {visibleText || contextSources.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <AssistantMessageActions text={visibleText} onRetry={onRetry} />
          <ContextSourcePills sources={contextSources} />
        </div>
      ) : null}
      {isLastSettled && inlineActions.onSendFollowUp ? (
        <FollowUpChips
          message={{ ...mappedAssistant, text: visibleText }}
          onSendPrompt={inlineActions.onSendFollowUp}
          onOpenTab={(tab) => inlineActions.onOpenCanvasTab(mappedAssistant, tab)}
        />
      ) : null}
    </>
  );
}

function EveAssistantTurn({
  message, jurisdictionId, approvalWorkflowMode, inlineActions, timestamp,
}: Omit<EveMessageItemProps, 'authorName'> & { timestamp: string }) {
  const { mappedMessage: mappedAssistant, plainText, toolItems, reasoningText } = useMemo(
    () => projectEveAssistantTurn({ id: message.id, createdAt: message.createdAt, content: message.content, jurisdictionId, approvalWorkflowMode }),
    [approvalWorkflowMode, jurisdictionId, message.content, message.createdAt, message.id],
  );

  const isRunning = message.status?.type === 'running';
  const isThreadRunning = useAuiState((s) => s.thread.isRunning);
  const isLastSettled = useAuiState(
    (s) => !s.thread.isRunning && !isRunning && s.thread.messages[s.thread.messages.length - 1]?.id === message.id,
  );
  const previousUserPrompt = useAuiState((s) => findPreviousUserPrompt(s.thread.messages, message.id));
  const contextSources = useMemo(
    () => (isRunning ? [] : extractContextSources({ toolItems, envelope: mappedAssistant.envelope, jurisdictionId })),
    [isRunning, jurisdictionId, mappedAssistant.envelope, toolItems],
  );
  const visibleText = plainText || mappedAssistant.text || '';
  const turnError =
    message.status?.type === 'incomplete' && message.status.reason === 'error'
      ? formatTurnError(message.status.error)
      : null;
  const handleRetry =
    !isThreadRunning && previousUserPrompt && inlineActions.onSendFollowUp
      ? () => inlineActions.onSendFollowUp?.(previousUserPrompt)
      : undefined;

  return (
    <MessagePrimitive.Root className="tos-msg-in mx-auto flex w-full max-w-2xl items-start gap-3">
      <HaforisSealAvatar state={isRunning ? 'thinking' : 'idle'} size="sm" className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <span translate="no" className="font-display font-semibold tracking-[-0.02em] text-ink-primary">
            haforis<span className="text-accent-brand">.</span>
          </span>
          {timestamp ? (
            <time dateTime={message.createdAt?.toISOString()} suppressHydrationWarning className="font-mono text-[11px] text-ink-subtle tabular-nums">
              {timestamp}
            </time>
          ) : null}
        </div>
        <AgentThinkingChain isRunning={isRunning} reasoningText={reasoningText} toolItems={toolItems} hasVisibleText={Boolean(visibleText)} />
        {turnError && !visibleText ? <TurnErrorBanner error={turnError} onRetry={handleRetry} /> : null}
        {visibleText ? <div className="max-w-[65ch]"><MarkdownProse text={visibleText} /></div> : null}
        {!isRunning ? (
          <EveAssistantFooter
            mappedAssistant={mappedAssistant}
            visibleText={visibleText}
            contextSources={contextSources}
            isLastSettled={isLastSettled}
            inlineActions={inlineActions}
            onRetry={handleRetry}
          />
        ) : null}
      </div>
    </MessagePrimitive.Root>
  );
}

export function EveMessageItem({
  message, jurisdictionId, approvalWorkflowMode, inlineActions, authorName,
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
