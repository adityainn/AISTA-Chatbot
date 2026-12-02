"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { useTheme } from "next-themes";
import {
  bundledLanguages,
  codeToTokens,
  type BundledLanguage,
  type ThemedToken,
} from "shiki/bundle/web";

interface CodeBlockProps {
  language?: string;
  code: string;
}

const LANGUAGE_ALIASES: Record<string, string> = {
  "c++": "cpp",
  "c#": "csharp",
  py: "python",
  js: "javascript",
  ts: "typescript",
  sh: "bash",
  shell: "bash",
  yml: "yaml",
  md: "markdown",
};

function resolveBundledLanguage(raw?: string): BundledLanguage | null {
  if (!raw) {
    return null;
  }
  const normalized = raw.trim().toLowerCase();
  const mapped = LANGUAGE_ALIASES[normalized] ?? normalized;
  if (Object.prototype.hasOwnProperty.call(bundledLanguages, mapped)) {
    return mapped as BundledLanguage;
  }
  return null;
}

const MAX_HIGHLIGHT_CACHE = 40;
const highlightCache = new Map<string, ThemedToken[][]>();

function setCachedTokens(key: string, tokens: ThemedToken[][]): void {
  if (highlightCache.size >= MAX_HIGHLIGHT_CACHE) {
    const oldestKey = highlightCache.keys().next().value;
    if (oldestKey) {
      highlightCache.delete(oldestKey);
    }
  }
  highlightCache.set(key, tokens);
}

/**
 * Syntax-highlighted code block using Shiki token rendering (no dangerouslySetInnerHTML).
 */
export default function CodeBlock({ language, code }: CodeBlockProps) {
  const { resolvedTheme } = useTheme();
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<number | null>(null);
  const [highlightResult, setHighlightResult] = React.useState<{
    cacheKey: string;
    tokens: ThemedToken[][];
  } | null>(null);

  const displayLang = (language || "text").toLowerCase();
  const shikiTheme =
    resolvedTheme === "light" ? "github-light" : "github-dark-default";
  const bundled = resolveBundledLanguage(language);
  const cacheKey = `${bundled ?? "plain"}:${shikiTheme}:${code}`;
  const cachedTokens = bundled ? highlightCache.get(cacheKey) : undefined;

  React.useEffect(() => {
    if (!bundled || highlightCache.has(cacheKey)) {
      return;
    }
    let cancelled = false;

    const timer = window.setTimeout(() => {
      codeToTokens(code, {
        lang: bundled,
        theme: shikiTheme,
      })
        .then((result) => {
          if (!cancelled) {
            setCachedTokens(cacheKey, result.tokens);
            setHighlightResult({ cacheKey, tokens: result.tokens });
          }
        })
        .catch(() => {
          // Keep plain fallback on highlighter error.
        });
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [bundled, cacheKey, code, shikiTheme]);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const tokenLines =
    cachedTokens ??
    (bundled && highlightResult?.cacheKey === cacheKey
      ? highlightResult.tokens
      : null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border bg-surface-sidebar">
      <div className="flex items-center justify-between border-b border-border/80 bg-surface-elevated/70 px-3.5 py-1.5 text-[11px] text-muted-foreground">
        <span className="font-mono font-medium uppercase tracking-wider">
          {displayLang}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label="Copy code"
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          {copied ? (
            <>
              <Check className="size-3 text-brand-accent" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="size-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <pre className="overflow-x-auto p-3.5 font-mono text-[13px] leading-relaxed text-foreground">
        <code>
          {tokenLines
            ? tokenLines.map((line, lineIdx) => (
                <span key={lineIdx} className="block min-h-[1.25rem]">
                  {line.length === 0
                    ? "\n"
                    : line.map((token, tokenIdx) => (
                        <span
                          key={tokenIdx}
                          style={token.color ? { color: token.color } : undefined}
                        >
                          {token.content}
                        </span>
                      ))}
                </span>
              ))
            : code}
        </code>
      </pre>
    </div>
  );
}
