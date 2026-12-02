"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Code2,
  Eye,
  GraduationCap,
  Image as ImageIcon,
  Lightbulb,
  PenLine,
} from "lucide-react";
import { useWorkspaceStore } from "@/stores/workspace-store";

const EXPLORE_STARTERS = [
  {
    title: "Algorithm & Code Walkthrough",
    description: "Explore algorithms with annotated code and complexity tables.",
    prompt:
      "Explain binary search with a clean C++ example and compare it with linear search.",
    imageMode: false,
    icon: Code2,
  },
  {
    title: "Technical Writing",
    description: "Draft crisp documentation, changelogs, or product specs.",
    prompt:
      "Draft an architectural decision record comparing IndexedDB and server storage for offline-first AI chat.",
    imageMode: false,
    icon: PenLine,
  },
  {
    title: "Concept Mastery",
    description: "Build clear mental models using math and structured examples.",
    prompt:
      "Explain Bayes' theorem with an intuitive intuition and a concrete diagnostic test example.",
    imageMode: false,
    icon: GraduationCap,
  },
  {
    title: "Product Brainstorming",
    description: "Generate focused ideas with practical trade-offs.",
    prompt:
      "Brainstorm five lightweight developer utilities that protect privacy by running client-side.",
    imageMode: false,
    icon: Lightbulb,
  },
  {
    title: "Visual Scene Prompting",
    description: "Compose structured prompts with Image generation mode active.",
    prompt:
      "Generate a minimalist architectural photograph of a concrete courtyard under diffused overcast light",
    imageMode: true,
    icon: ImageIcon,
  },
] as const;

export default function ExplorePage() {
  const router = useRouter();
  const startNewChat = useWorkspaceStore((s) => s.startNewChat);
  const setDraft = useWorkspaceStore((s) => s.setDraft);
  const setImageMode = useWorkspaceStore((s) => s.setImageMode);
  const setViewingFixture = useWorkspaceStore((s) => s.setViewingFixture);

  return (
    <div className="h-full overflow-y-auto px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Explore
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Starter prompts and UI rendering inspection tools.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setViewingFixture(true);
              router.push("/?fixture=active");
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface-elevated px-3.5 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
          >
            <Eye className="size-3.5 text-brand-accent" aria-hidden="true" />
            <span>Inspect Rich UI Fixture</span>
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {EXPLORE_STARTERS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => {
                  startNewChat();
                  setImageMode(item.imageMode);
                  setDraft("home", item.prompt);
                  router.push("/");
                }}
                className="group flex flex-col items-start rounded-xl border border-border bg-surface-elevated p-4 text-left transition-colors hover:border-ring/70 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div className="flex w-full items-center justify-between">
                  <Icon
                    className="size-4 text-brand-accent"
                    aria-hidden="true"
                  />
                  <ArrowUpRight
                    className="size-3.5 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
                <h2 className="mt-3 text-sm font-semibold text-foreground">
                  {item.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
