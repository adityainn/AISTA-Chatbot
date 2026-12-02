"use client";

import * as React from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Gauge,
  Image as ImageIcon,
  Pencil,
  RefreshCw,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { GeneratedImageMessage } from "@/components/chat/generated-image-message";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { extractMessagePlainText } from "@/lib/persistence/thread-helpers";
import type {
  ClarificationPart,
  ImagePart,
  UnifiedMessage,
  UsageMetadata,
} from "@/types/ai";

interface MessageItemProps {
  message: UnifiedMessage;
  isFixture?: boolean;
  isStreaming?: boolean;
  onEditUserMessage?: (messageId: string, nextText: string) => void;
  onRegenerate?: () => void;
  onRegenerateMessage?: (messageId: string) => void;
  onRetry?: () => void;
  onStop?: () => void;
  onRegenerateImage?: (messageId: string, part: ImagePart) => void;
  onRetryImage?: (messageId: string, part: ImagePart) => void;
  onResolveClarification?: (options: {
    messageId: string;
    clarificationId: string;
    choice: "chat" | "image";
    originalPrompt: string;
    suggestedImagePrompt?: string;
  }) => void;
}

function ClarificationCard({
  part,
  messageId,
  onResolve,
}: {
  part: ClarificationPart;
  messageId: string;
  onResolve?: MessageItemProps["onResolveClarification"];
}) {
  return (
    <div
      data-testid="clarification-card"
      className="mt-2.5 flex flex-wrap items-center gap-2"
    >
      <button
        type="button"
        disabled={Boolean(part.resolvedChoice)}
        onClick={() =>
          onResolve?.({
            messageId,
            clarificationId: part.clarificationId,
            choice: "image",
            originalPrompt: part.originalPrompt,
            suggestedImagePrompt: part.suggestedImagePrompt,
          })
        }
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
          part.resolvedChoice === "image"
            ? "border-brand-accent bg-brand-accent/15 text-foreground"
            : "border-border bg-surface-elevated text-foreground hover:bg-accent"
        } disabled:cursor-default disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-ring`}
      >
        <ImageIcon className="size-3.5" aria-hidden="true" />
        <span>
          {part.resolvedChoice === "image"
            ? "Selected: Generate image"
            : "Generate image"}
        </span>
      </button>

      <button
        type="button"
        disabled={Boolean(part.resolvedChoice)}
        onClick={() =>
          onResolve?.({
            messageId,
            clarificationId: part.clarificationId,
            choice: "chat",
            originalPrompt: part.originalPrompt,
            suggestedImagePrompt: part.suggestedImagePrompt,
          })
        }
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
          part.resolvedChoice === "chat"
            ? "border-brand-accent bg-brand-accent/15 text-foreground"
            : "border-border bg-surface-main text-muted-foreground hover:bg-accent hover:text-foreground"
        } disabled:cursor-default disabled:opacity-75 focus-visible:outline-2 focus-visible:outline-ring`}
      >
        <span>
          {part.resolvedChoice === "chat"
            ? "Selected: Answer in text"
            : "Answer in text"}
        </span>
      </button>
    </div>
  );
}

function ReasoningDisclosure({ text }: { text: string }) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className="mb-3 rounded-xl border border-border/70 bg-surface-sidebar/60">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-1.5 px-3 py-2 text-left text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        {expanded ? (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />
        )}
        <span>Reasoning trace</span>
      </button>
      {expanded ? (
        <div className="border-t border-border/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground whitespace-pre-wrap">
          {text}
        </div>
      ) : null}
    </div>
  );
}

function MetricsPopover({ usage }: { usage: UsageMetadata }) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) {
      return;
    }
    const onOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  if (!usage.measured) {
    return null;
  }

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Response telemetry"
        title="Measured response metrics"
        className="inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Gauge className="size-3" aria-hidden="true" />
        <span>Metrics</span>
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Measured response metrics"
          className="absolute bottom-full left-0 z-30 mb-1.5 w-64 rounded-xl border border-border bg-surface-elevated p-3 text-[11px] text-foreground shadow-lg"
        >
          <p className="font-semibold text-foreground">Measured Telemetry</p>
          <dl className="mt-2 space-y-1 text-muted-foreground">
            {usage.modelId ? (
              <div className="flex justify-between gap-2">
                <dt>Model</dt>
                <dd className="truncate font-mono text-foreground">
                  {usage.modelId}
                </dd>
              </div>
            ) : null}
            {typeof usage.clientVisibleTtftMs === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Client visible TTFT</dt>
                <dd className="font-mono text-foreground">
                  {usage.clientVisibleTtftMs} ms
                </dd>
              </div>
            ) : null}
            {typeof usage.providerTtftMs === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Provider first token</dt>
                <dd className="font-mono text-foreground">
                  {usage.providerTtftMs} ms
                </dd>
              </div>
            ) : null}
            {typeof usage.totalDurationMs === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Total duration</dt>
                <dd className="font-mono text-foreground">
                  {usage.totalDurationMs} ms
                </dd>
              </div>
            ) : null}
            {typeof usage.inputTokens === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Input tokens</dt>
                <dd className="font-mono text-foreground">{usage.inputTokens}</dd>
              </div>
            ) : null}
            {typeof usage.outputTokens === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Output tokens</dt>
                <dd className="font-mono text-foreground">
                  {usage.outputTokens}
                </dd>
              </div>
            ) : null}
            {typeof usage.tokensPerSecond === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Output throughput</dt>
                <dd className="font-mono text-foreground">
                  {usage.tokensPerSecond} tok/s
                </dd>
              </div>
            ) : null}
            {typeof usage.routingDurationMs === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Intent routing</dt>
                <dd className="font-mono text-foreground">
                  {usage.routingDurationMs} ms
                </dd>
              </div>
            ) : null}
            {typeof usage.estimatedNeurons === "number" ? (
              <div className="flex justify-between gap-2">
                <dt>Est. compute</dt>
                <dd className="font-mono text-foreground">
                  ~{usage.estimatedNeurons} Neurons
                </dd>
              </div>
            ) : null}
            {usage.finishReason || usage.cancelled ? (
              <div className="flex justify-between gap-2">
                <dt>Outcome</dt>
                <dd className="font-mono text-foreground">
                  {usage.cancelled ? "stopped" : usage.finishReason}
                </dd>
              </div>
            ) : null}
          </dl>
        </div>
      ) : null}
    </div>
  );
}

export const MessageItem = React.memo(function MessageItem({
  message,
  isFixture = false,
  isStreaming = false,
  onEditUserMessage,
  onRegenerate,
  onRegenerateMessage,
  onRetry,
  onStop,
  onRegenerateImage,
  onRetryImage,
  onResolveClarification,
}: MessageItemProps) {
  const [copied, setCopied] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  const plainText = React.useMemo(
    () => extractMessagePlainText(message),
    [message]
  );
  const [editValue, setEditValue] = React.useState(plainText);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  if (message.role === "user") {
    return (
      <article
        aria-label="User message"
        className="group flex flex-col items-end"
      >
        {editing ? (
          <div className="w-full max-w-xl rounded-2xl border border-ring/70 bg-surface-elevated p-3">
            <textarea
              rows={3}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              aria-label="Edit user message"
              className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-foreground focus:outline-none"
              autoFocus
            />
            <div className="mt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditValue(plainText);
                  setEditing(false);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-border px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                disabled={!editValue.trim()}
                onClick={() => {
                  onEditUserMessage?.(message.id, editValue.trim());
                  setEditing(false);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                <Check className="size-3" aria-hidden="true" />
                <span>Save &amp; Resubmit</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-[85%] rounded-2xl border border-border/80 bg-surface-elevated px-4 py-2.5 text-[15px] leading-relaxed text-foreground whitespace-pre-wrap sm:max-w-[75%]">
            {plainText}
          </div>
        )}

        <div className="mt-1 flex items-center gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="Copy message"
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {copied ? (
              <Check className="size-3 text-brand-accent" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          {onEditUserMessage && !isFixture && !isStreaming ? (
            <button
              type="button"
              onClick={() => {
                setEditValue(plainText);
                setEditing(true);
              }}
              aria-label="Edit message"
              className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Pencil className="size-3" aria-hidden="true" />
              <span>Edit</span>
            </button>
          ) : null}
        </div>
      </article>
    );
  }

  const hasTextOrImage = message.parts.some(
    (p) => (p.kind === "text" && p.text.trim().length > 0) || p.kind === "image"
  );
  const hasCopyableText = message.parts.some(
    (p) =>
      (p.kind === "text" && p.text.trim().length > 0) ||
      p.kind === "code" ||
      p.kind === "math"
  );
  const imageParts = message.parts.filter(
    (p): p is ImagePart => p.kind === "image"
  );
  const hasPendingImage = imageParts.some((p) => p.status === "pending");
  const isPureImageMessage =
    imageParts.length > 0 && message.parts.every((p) => p.kind === "image");

  return (
    <article aria-label="Assistant message" className="group flex gap-3.5">
      <div className="mt-0.5 shrink-0">
        <AistaLogo size={24} showWordmark={false} />
      </div>

      <div className="min-w-0 flex-1">
        {message.status === "routing" ||
        (message.status === "streaming" && !hasTextOrImage) ? (
          <div className="mb-2 inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span className="size-1.5 animate-pulse rounded-full bg-brand-accent" />
            <span>
              {message.status === "routing"
                ? "Connecting to Groq..."
                : "Thinking..."}
            </span>
          </div>
        ) : null}

        {message.parts.map((part, idx) => {
          if (part.kind === "reasoning") {
            return <ReasoningDisclosure key={idx} text={part.text} />;
          }
          if (part.kind === "text") {
            return <MarkdownRenderer key={idx} content={part.text} />;
          }
          if (part.kind === "code") {
            return (
              <MarkdownRenderer
                key={idx}
                content={`\`\`\`${part.language}\n${part.code}\n\`\`\``}
              />
            );
          }
          if (part.kind === "image") {
            return (
              <GeneratedImageMessage
                key={part.imageId}
                part={part}
                onCancel={part.status === "pending" ? onStop : undefined}
                onRegenerate={
                  onRegenerateImage
                    ? (p) => onRegenerateImage(message.id, p)
                    : undefined
                }
                onRetry={
                  onRetryImage ? (p) => onRetryImage(message.id, p) : undefined
                }
              />
            );
          }
          if (part.kind === "clarification") {
            return (
              <ClarificationCard
                key={part.clarificationId}
                part={part}
                messageId={message.id}
                onResolve={onResolveClarification}
              />
            );
          }
          return null;
        })}

        {message.status === "aborted" && !isPureImageMessage ? (
          <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-elevated px-2 py-0.5 text-[11px] text-muted-foreground">
            <span>Generation stopped · partial response preserved</span>
          </div>
        ) : null}

        {message.status === "error" && message.error && !isPureImageMessage ? (
          <div className="mt-2.5 flex items-center justify-between gap-3 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs text-foreground">
            <span className="inline-flex items-center gap-2">
              <AlertCircle
                className="size-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <span>{message.error.message}</span>
            </span>
            {onRetry ? (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-surface-elevated px-2.5 text-xs font-medium hover:bg-accent"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Assistant Action Bar */}
        {(!isStreaming || message.status === "streaming") &&
        !isPureImageMessage &&
        !hasPendingImage ? (
          <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
            {hasCopyableText ? (
              <button
                type="button"
                onClick={() => void handleCopy()}
                aria-label="Copy response"
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                {copied ? (
                  <Check
                    className="size-3 text-brand-accent"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            ) : null}

            {!isStreaming ? (
              <button
                type="button"
                onClick={
                  onRegenerateMessage
                    ? () => onRegenerateMessage(message.id)
                    : onRegenerate
                }
                disabled={!onRegenerate && !onRegenerateMessage}
                title={
                  onRegenerate || onRegenerateMessage
                    ? "Regenerate response"
                    : "Regenerate is unavailable for fixtures"
                }
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                <span>Regenerate</span>
              </button>
            ) : null}

            {isStreaming && onStop ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-foreground hover:bg-accent"
              >
                <Square className="size-3 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </button>
            ) : null}

            {!isStreaming && message.usage?.measured ? (
              <MetricsPopover usage={message.usage} />
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
});
