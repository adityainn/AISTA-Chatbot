import type { ConversationThread } from "@/types/ai";

/**
 * Clearly labeled UI development & visual audit fixtures.
 * Never persisted into user conversation history and never presented as real AI output.
 */
export const FIXTURE_THREAD_ID = "__aista_ui_fixture__";

const SAMPLE_ARCHITECTURAL_SVG_DATA_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" fill="none">
    <rect width="960" height="540" fill="#141517"/>
    <rect x="40" y="40" width="880" height="460" rx="16" stroke="#35373D" fill="#1C1D20"/>
    <circle cx="480" cy="270" r="145" stroke="#8FA5BA" stroke-width="2" stroke-dasharray="6 6"/>
    <circle cx="480" cy="270" r="88" fill="#25272B" stroke="#F1F1EF" stroke-width="1.5"/>
    <path d="M480 155L498 252L595 270L498 288L480 385L462 288L365 270L462 252L480 155Z" stroke="#F1F1EF" stroke-width="1.5"/>
    <text x="480" y="460" text-anchor="middle" fill="#A1A1AA" font-family="sans-serif" font-size="18">SAMPLE LAYOUT PREVIEW — NOT AN AI-GENERATED IMAGE</text>
  </svg>`
)}`;

export const RICH_CONVERSATION_FIXTURE: ConversationThread = {
  id: FIXTURE_THREAD_ID,
  title: "UI Fixture: Binary Search & Multimodal Layout",
  pinned: false,
  createdAt: "2026-12-02T10:00:00.000Z",
  updatedAt: "2026-12-02T10:02:00.000Z",
  preferredChatModelId: "llama-3.3-70b-versatile",
  messages: [
    {
      id: "fixture_msg_1",
      threadId: FIXTURE_THREAD_ID,
      role: "user",
      status: "completed",
      createdAt: "2026-12-02T10:00:00.000Z",
      parts: [
        {
          kind: "text",
          text: "Explain binary search with a clean C++ example, its time complexity, and a comparison table.",
        },
      ],
    },
    {
      id: "fixture_msg_2",
      threadId: FIXTURE_THREAD_ID,
      role: "assistant",
      status: "completed",
      createdAt: "2026-12-02T10:00:10.000Z",
      parts: [
        {
          kind: "text",
          text: `### Binary Search Overview

Binary search locates a target value inside a **sorted** array by repeatedly halving the search interval.

> **Invariant:** If the target exists, it always lies within \`[left, right]\`.

#### Key Properties
1. Requires random-access sorted input.
2. Uses overflow-safe midpoint calculation: \`mid = left + (right - left) / 2\`.
3. Achieves logarithmic worst-case time complexity of $O(\\log n)$ and $O(1)$ auxiliary space.

$$
T(n) = T\\left(\\frac{n}{2}\\right) + O(1) \\implies T(n) = \\Theta(\\log n)
$$

#### Complexity Comparison

| Algorithm | Best Case | Average Case | Worst Case | Extra Space |
| :--- | :--- | :--- | :--- | :--- |
| Linear Search | $O(1)$ | $O(n)$ | $O(n)$ | $O(1)$ |
| Binary Search | $O(1)$ | $O(\\log n)$ | $O(\\log n)$ | $O(1)$ |

\`\`\`cpp
#include <vector>

int binarySearch(const std::vector<int>& nums, int target) {
    int left = 0;
    int right = static_cast<int>(nums.size()) - 1;

    while (left <= right) {
        int mid = left + (right - left) / 2;
        if (nums[mid] == target) return mid;
        if (nums[mid] < target) {
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }
    return -1;
}
\`\`\``,
        },
      ],
    },
    {
      id: "fixture_msg_3",
      threadId: FIXTURE_THREAD_ID,
      role: "user",
      status: "completed",
      createdAt: "2026-12-02T10:01:00.000Z",
      parts: [
        {
          kind: "text",
          text: "Show how an inline generated image card looks in this conversation.",
        },
      ],
    },
    {
      id: "fixture_msg_4",
      threadId: FIXTURE_THREAD_ID,
      role: "assistant",
      status: "completed",
      createdAt: "2026-12-02T10:01:20.000Z",
      parts: [
        {
          kind: "text",
          text: "Sample multimodal image slot layout (placeholder diagram — real Cloudflare Workers AI generation connects in Milestone D):",
        },
        {
          kind: "image",
          imageId: "fixture_img_1",
          prompt: "Minimalist architectural star prism diagram on dark graphite",
          status: "ready",
          url: SAMPLE_ARCHITECTURAL_SVG_DATA_URL,
          mimeType: "image/png",
          width: 960,
          height: 540,
          aspectRatio: "16:9",
          modelId: "Sample UI Fixture (Milestone D preview)",
        },
      ],
    },
  ],
};

export interface SampleGalleryItem {
  id: string;
  title: string;
  prompt: string;
  aspectRatio: "1:1" | "16:9" | "4:3" | "3:4";
  dataUrl: string;
  label: string;
}

function buildSampleSvg(
  bg: string,
  accent: string,
  title: string,
  w: number,
  h: number
): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none">
      <rect width="${w}" height="${h}" fill="${bg}"/>
      <rect x="24" y="24" width="${w - 48}" height="${h - 48}" rx="12" stroke="#35373D" stroke-width="1.5"/>
      <circle cx="${w / 2}" cy="${h / 2 - 12}" r="${Math.min(w, h) * 0.2}" stroke="${accent}" stroke-width="2"/>
      <path d="M${w / 2} ${h * 0.25} L${w * 0.62} ${h * 0.58} L${w * 0.38} ${h * 0.58} Z" stroke="#F1F1EF" stroke-width="1.5"/>
      <text x="${w / 2}" y="${h - 42}" text-anchor="middle" fill="#A1A1AA" font-family="sans-serif" font-size="14">${title} · Sample Layout</text>
    </svg>`
  )}`;
}

export const SAMPLE_IMAGE_GALLERY_FIXTURES: readonly SampleGalleryItem[] = [
  {
    id: "sample_1",
    title: "Monolith Study I",
    prompt: "Minimalist basalt architectural study in soft twilight",
    aspectRatio: "3:4",
    dataUrl: buildSampleSvg("#181A1E", "#8FA5BA", "Monolith Study I", 600, 800),
    label: "Sample Layout",
  },
  {
    id: "sample_2",
    title: "Horizon Blueprint",
    prompt: "Wide minimalist geometric horizon line study",
    aspectRatio: "16:9",
    dataUrl: buildSampleSvg("#141517", "#8FA5BA", "Horizon Blueprint", 800, 450),
    label: "Sample Layout",
  },
  {
    id: "sample_3",
    title: "Equilibrium Sphere",
    prompt: "Balanced matte ceramic sphere under studio north light",
    aspectRatio: "1:1",
    dataUrl: buildSampleSvg("#1C1D20", "#F1F1EF", "Equilibrium Sphere", 640, 640),
    label: "Sample Layout",
  },
  {
    id: "sample_4",
    title: "Editorial Grid",
    prompt: "Classic Swiss typographic composition in graphite",
    aspectRatio: "4:3",
    dataUrl: buildSampleSvg("#202226", "#8FA5BA", "Editorial Grid", 800, 600),
    label: "Sample Layout",
  },
];
