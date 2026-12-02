"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Info, Sparkles } from "lucide-react";
import { MessageItem } from "@/components/chat/message-item";
import { PromptComposer } from "@/components/chat/prompt-composer";
import { WelcomeScreen } from "@/components/chat/welcome-screen";
import { RICH_CONVERSATION_FIXTURE } from "@/lib/persistence/fixtures";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function ChatWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const scrollEndRef = React.useRef<HTMLDivElement>(null);

  const threads = useWorkspaceStore((s) => s.threads);
  const activeThreadId = useWorkspaceStore((s) => s.activeThreadId);
  const viewingFixture = useWorkspaceStore((s) => s.viewingFixture);
  const setViewingFixture = useWorkspaceStore((s) => s.setViewingFixture);
  const startNewChat = useWorkspaceStore((s) => s.startNewChat);
  const submitUserMessage = useWorkspaceStore((s) => s.submitUserMessage);
  const editUserMessage = useWorkspaceStore((s) => s.editUserMessage);
  const imageMode = useWorkspaceStore((s) => s.imageMode);

  React.useEffect(() => {
    if (searchParams.get("fixture") === "active") {
      setViewingFixture(true);
    }
  }, [searchParams, setViewingFixture]);

  const activeThread = viewingFixture
    ? RICH_CONVERSATION_FIXTURE
    : threads.find((t) => t.id === activeThreadId) ?? null;

  React.useEffect(() => {
    if (activeThread && !viewingFixture) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [activeThread?.id, activeThread?.messages.length, activeThread, viewingFixture]);

  const handleSubmitPrompt = async (text: string) => {
    await submitUserMessage(text);
  };

  if (!activeThread) {
    return <WelcomeScreen onSubmitPrompt={handleSubmitPrompt} />;
  }

  return (
    <div className="flex h-full flex-col">
      {viewingFixture ? (
        <div className="border-b border-border bg-surface-elevated/80 px-4 py-2">
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-foreground">
              <Sparkles className="size-3.5 text-brand-accent" aria-hidden="true" />
              <span>
                <strong>Sample UI Fixture</strong> — Verifies Markdown, code
                highlighting, KaTeX math, tables, and image cards without fake AI
                replies in real threads.
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                startNewChat();
                router.replace("/");
              }}
              className="rounded-md border border-border bg-surface-main px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
            >
              Exit fixture
            </button>
          </div>
        </div>
      ) : null}

      {/* Scrollable Conversation Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-4">
          {activeThread.messages.map((message) => (
            <MessageItem
              key={message.id}
              message={message}
              isFixture={viewingFixture}
              onEditUserMessage={
                viewingFixture
                  ? undefined
                  : (msgId, nextText) =>
                      void editUserMessage(activeThread.id, msgId, nextText)
              }
            />
          ))}

          {!viewingFixture ? (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-border/80 bg-surface-sidebar/70 px-4 py-3 text-xs text-muted-foreground"
            >
              <Info
                className="mt-0.5 size-4 shrink-0 text-brand-accent"
                aria-hidden="true"
              />
              <p className="leading-relaxed">
                {imageMode
                  ? "Prompt saved locally in IndexedDB with Image mode selected. Real Cloudflare Workers AI generation activates in Milestone D."
                  : "Message saved locally in IndexedDB. Real Groq streaming responses activate in Milestone C (no simulated AI replies are generated in Milestone B)."}
              </p>
            </div>
          ) : null}

          <div ref={scrollEndRef} />
        </div>
      </div>

      {/* Fixed-Bottom Composer */}
      <div className="shrink-0 border-t border-border/50 bg-surface-main/95 px-4 pt-3 pb-4 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <PromptComposer
            scopeKey={viewingFixture ? "home" : activeThread.id}
            onSubmit={handleSubmitPrompt}
            variant="docked"
          />
        </div>
      </div>
    </div>
  );
}
