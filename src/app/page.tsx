import { Suspense } from "react";
import { ChatWorkspace } from "@/components/chat/chat-workspace";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
          Loading workspace...
        </div>
      }
    >
      <ChatWorkspace />
    </Suspense>
  );
}
