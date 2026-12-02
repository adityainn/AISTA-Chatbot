"use client";

import dynamic from "next/dynamic";

export const DynamicCodeBlock = dynamic(() => import("./code-block"), {
  ssr: false,
  loading: () => (
    <pre className="my-3 overflow-x-auto rounded-xl border border-border bg-surface-sidebar p-3.5 font-mono text-[13px] leading-relaxed text-muted-foreground">
      <code>Loading syntax highlighting...</code>
    </pre>
  ),
});
