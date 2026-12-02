"use client";

import * as React from "react";
import Markdown, { type Components } from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { DynamicCodeBlock } from "@/components/chat/code-block-dynamic";

function isSafeHref(href?: string): boolean {
  if (!href) {
    return false;
  }
  const trimmed = href.trim();
  if (trimmed.startsWith("#") || trimmed.startsWith("/")) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === "https:" ||
      parsed.protocol === "http:" ||
      parsed.protocol === "mailto:"
    );
  } catch {
    return false;
  }
}

const markdownComponents: Components = {
  h1: ({ children }) => (
    <h1 className="mt-5 mb-2.5 text-xl font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h1>
  ),
  h2: ({ children }) => (
    <h2 className="mt-5 mb-2 text-lg font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 className="mt-4 mb-1.5 text-base font-semibold tracking-tight text-foreground first:mt-0">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="mt-3.5 mb-1 text-sm font-semibold text-foreground first:mt-0">
      {children}
    </h4>
  ),
  p: ({ children }) => (
    <p className="my-2.5 text-[15px] leading-7 text-foreground/95 first:mt-0 last:mb-0">
      {children}
    </p>
  ),
  ul: ({ children }) => (
    <ul className="my-2.5 list-disc space-y-1.5 pl-5 text-[15px] leading-7 text-foreground/95">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="my-2.5 list-decimal space-y-1.5 pl-5 text-[15px] leading-7 text-foreground/95">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1">{children}</li>,
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-brand-accent/70 pl-4 text-sm text-muted-foreground italic">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-5 border-border" />,
  a: ({ href, children }) => {
    if (!isSafeHref(href)) {
      return <span className="text-muted-foreground">{children}</span>;
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium text-brand-accent underline underline-offset-3 hover:opacity-85"
      >
        {children}
      </a>
    );
  },
  table: ({ children }) => (
    <div className="my-3.5 w-full overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-[13px]">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-border bg-surface-elevated/80 text-xs font-medium text-foreground">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-border/70 bg-surface-main">
      {children}
    </tbody>
  ),
  th: ({ children }) => <th className="px-3.5 py-2.5 font-semibold">{children}</th>,
  td: ({ children }) => (
    <td className="px-3.5 py-2.5 text-foreground/90">{children}</td>
  ),
  pre: ({ children }) => <>{children}</>,
  code: ({ className, children }) => {
    const match = /language-([^\s]+)/.exec(className || "");
    const rawCode = String(children).replace(/\n$/, "");
    const isBlock = Boolean(match) || rawCode.includes("\n");

    if (isBlock) {
      return <DynamicCodeBlock language={match?.[1]} code={rawCode} />;
    }

    return (
      <code className="rounded-md border border-border/70 bg-surface-elevated px-1.5 py-0.5 font-mono text-[0.875em] text-foreground">
        {children}
      </code>
    );
  },
};

const REMARK_PLUGINS = [remarkGfm, remarkMath];
const REHYPE_PLUGINS = [rehypeKatex];

export const MarkdownRenderer = React.memo(function MarkdownRenderer({
  content,
}: {
  content: string;
}) {
  return (
    <div className="min-w-0 break-words">
      <Markdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={markdownComponents}
      >
        {content}
      </Markdown>
    </div>
  );
});
