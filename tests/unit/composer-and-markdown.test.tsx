import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MarkdownRenderer } from "@/components/chat/markdown-renderer";
import { PromptComposer } from "@/components/chat/prompt-composer";
import { useWorkspaceStore } from "@/stores/workspace-store";

describe("PromptComposer", () => {
  beforeEach(() => {
    useWorkspaceStore.setState({
      drafts: {},
      imageMode: false,
    });
  });

  it("submits non-empty prompt on Enter and inserts newline on Shift+Enter", () => {
    const onSubmit = vi.fn();
    render(<PromptComposer scopeKey="test-scope" onSubmit={onSubmit} />);

    const textarea = screen.getByLabelText("Message prompt");
    const sendButton = screen.getByRole("button", { name: "Send message" });
    expect(sendButton).toBeDisabled();

    // Prevent empty submission
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSubmit).not.toHaveBeenCalled();

    // Shift+Enter should NOT submit
    fireEvent.change(textarea, { target: { value: "Line 1" } });
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(onSubmit).not.toHaveBeenCalled();

    // Plain Enter submits trimmed content
    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("Line 1");
  });

  it("toggles image mode and keeps unsupported tools visibly disabled", () => {
    render(<PromptComposer scopeKey="test-scope" onSubmit={vi.fn()} />);

    expect(
      screen.getByRole("button", { name: "Attachments unavailable" })
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Voice input unavailable" })
    ).toBeDisabled();

    const imageToggle = screen.getByRole("button", { name: "Image" });
    expect(imageToggle).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(imageToggle);
    expect(imageToggle).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByPlaceholderText("Describe the image you want to create...")
    ).toBeInTheDocument();
  });
});

describe("MarkdownRenderer", () => {
  it("renders headings, GFM tables, KaTeX math, and blocks unsafe javascript links", () => {
    const sample = `
## Heading Two

Inline math: $O(\\log n)$

| Name | Value |
| :--- | :--- |
| Alpha | 42 |

[Safe](https://example.com) and [Unsafe](javascript:alert(1))
`;
    const { container } = render(<MarkdownRenderer content={sample} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Heading Two" })
    ).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("Alpha")).toBeInTheDocument();
    expect(container.querySelector(".katex")).not.toBeNull();

    const safeLink = screen.getByRole("link", { name: "Safe" });
    expect(safeLink).toHaveAttribute("href", "https://example.com");
    expect(screen.queryByRole("link", { name: "Unsafe" })).toBeNull();
  });

  it("strips raw HTML script, img onerror, and data: URI vectors", () => {
    const xssPayload = [
      `# Security Check`,
      `<script>window.__xssExecuted = true;</script>`,
      `<img src="x" onerror="window.__xssExecuted = true" />`,
      `[Data link](data:text/html,<script>alert(1)</script>)`,
    ].join("\n\n");

    const { container } = render(<MarkdownRenderer content={xssPayload} />);
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("link", { name: "Data link" })).toBeNull();
  });
});
