import { cn } from "@/lib/utils";

interface AistaLogoProps {
  className?: string;
  size?: number;
  showWordmark?: boolean;
}

/**
 * Original minimalist AISTA geometric emblem and optional wordmark.
 */
export function AistaLogo({
  className,
  size = 24,
  showWordmark = true,
}: AistaLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 28 28"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-foreground"
      >
        <rect
          x="1.25"
          y="1.25"
          width="25.5"
          height="25.5"
          rx="7"
          className="stroke-border fill-surface-elevated"
          strokeWidth="1.25"
        />
        <path
          d="M14 5.8L16.1 11.9L22.2 14L16.1 16.1L14 22.2L11.9 16.1L5.8 14L11.9 11.9L14 5.8Z"
          className="stroke-foreground"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <circle cx="14" cy="14" r="1.75" className="fill-brand-accent" />
      </svg>
      {showWordmark ? (
        <span className="text-[15px] font-semibold tracking-[0.14em] text-foreground">
          AISTA
        </span>
      ) : null}
    </span>
  );
}
