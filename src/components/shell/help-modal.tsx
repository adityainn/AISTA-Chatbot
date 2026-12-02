"use client";

import { Keyboard, Sparkles } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { useWorkspaceStore } from "@/stores/workspace-store";

const SHORTCUTS = [
  { keys: "Enter", description: "Submit prompt" },
  { keys: "Shift + Enter", description: "Insert new line" },
  { keys: "⌘ / Ctrl + B", description: "Toggle left sidebar" },
  { keys: "⌘ / Ctrl + K", description: "Focus conversation search" },
  { keys: "Esc", description: "Close open dialogs or drawers" },
] as const;

export function HelpModal() {
  const open = useWorkspaceStore((s) => s.helpOpen);
  const setOpen = useWorkspaceStore((s) => s.setHelpOpen);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Help & Platform Overview"
      description="Keyboard shortcuts and current Milestone C capabilities."
    >
      <div className="space-y-5 text-sm">
        <div>
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Keyboard className="size-4 text-brand-accent" aria-hidden="true" />
            <span>Keyboard Shortcuts</span>
          </div>
          <ul className="mt-2.5 space-y-2">
            {SHORTCUTS.map((item) => (
              <li
                key={item.keys}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface-main px-3 py-2 text-xs"
              >
                <span className="text-muted-foreground">{item.description}</span>
                <kbd className="rounded border border-border bg-surface-elevated px-2 py-0.5 font-mono text-[11px] text-foreground">
                  {item.keys}
                </kbd>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-border/70 pt-4">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Sparkles className="size-4 text-brand-accent" aria-hidden="true" />
            <span>Multimodal Engine (Milestone D)</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            Real-time Groq conversational streaming (
            <code className="font-mono text-foreground">GROQ_API_KEY</code>) and
            Cloudflare Workers AI image generation (
            <code className="font-mono text-foreground">
              CLOUDFLARE_ACCOUNT_ID
            </code>{" "}
            and{" "}
            <code className="font-mono text-foreground">
              CLOUDFLARE_API_TOKEN
            </code>
            ) run server-side from{" "}
            <code className="font-mono text-foreground">.env.local</code>.
            Conversations, generated image Blobs, and My Creations persist
            locally in IndexedDB.
          </p>
        </div>
      </div>
    </Modal>
  );
}
