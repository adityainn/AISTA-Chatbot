"use client";

import * as React from "react";
import {
  Code2,
  GraduationCap,
  Image as ImageIcon,
  Lightbulb,
  PenLine,
} from "lucide-react";
import { AistaLogo } from "@/components/brand/aista-logo";
import { PromptComposer } from "@/components/chat/prompt-composer";
import { useWorkspaceStore } from "@/stores/workspace-store";

interface SuggestedAction {
  id: string;
  label: string;
  prompt: string;
  enableImageMode?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const SUGGESTED_ACTIONS: readonly SuggestedAction[] = [
  {
    id: "create-image",
    label: "Create an image",
    prompt:
      "Generate a cinematic architectural photograph of a minimalist glass library overlooking a misty fjord at dawn",
    enableImageMode: true,
    icon: ImageIcon,
  },
  {
    id: "write",
    label: "Write something",
    prompt:
      "Draft a crisp, clear release note announcing improved streaming performance for a developer platform.",
    icon: PenLine,
  },
  {
    id: "explain-code",
    label: "Explain code",
    prompt:
      "Explain binary search with a clean C++ example and derive its time and space complexity.",
    icon: Code2,
  },
  {
    id: "brainstorm",
    label: "Brainstorm ideas",
    prompt:
      "Brainstorm five practical weekend developer tools that run entirely locally in the browser.",
    icon: Lightbulb,
  },
  {
    id: "learn",
    label: "Help me learn",
    prompt:
      "Teach me how HTTP server-sent event streaming works using a concise step-by-step mental model.",
    icon: GraduationCap,
  },
];

interface WelcomeScreenProps {
  onSubmitPrompt: (promptText: string) => void | Promise<void>;
}

export function WelcomeScreen({ onSubmitPrompt }: WelcomeScreenProps) {
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const setDraft = useWorkspaceStore((s) => s.setDraft);
  const setImageMode = useWorkspaceStore((s) => s.setImageMode);

  const handleSuggestion = (action: SuggestedAction) => {
    setImageMode(Boolean(action.enableImageMode));
    setDraft("home", action.prompt);
    textareaRef.current?.focus();
  };

  return (
    <div className="flex h-full flex-col items-center justify-center overflow-y-auto px-4 py-10 sm:px-6">
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center text-center">
        <AistaLogo size={36} showWordmark={false} className="mb-5" />

        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          What can I help you with?
        </h1>
        <p className="mt-2 text-sm text-muted-foreground sm:text-[15px]">
          Think, create and explore with AISTA.
        </p>

        <div className="mt-7 w-full text-left">
          <PromptComposer
            scopeKey="home"
            onSubmit={onSubmitPrompt}
            variant="centered"
            textareaRef={textareaRef}
          />
        </div>

        <div
          aria-label="Suggested prompt actions"
          className="mt-4 flex flex-wrap items-center justify-center gap-2"
        >
          {SUGGESTED_ACTIONS.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={() => handleSuggestion(action)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-surface-elevated/70 px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-ring/60 hover:bg-surface-elevated hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Icon className="size-3.5 text-brand-accent" aria-hidden="true" />
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
