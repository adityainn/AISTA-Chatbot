import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AuthProvider } from "@/components/auth/auth-provider";
import { WorkspaceShell } from "@/components/shell/workspace-shell";
import { ThemeProvider } from "@/components/theme/theme-provider";
import { getProviderReadiness } from "@/lib/ai/config";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "AISTA — Think. Create. Explore.",
    template: "%s · AISTA",
  },
  description:
    "AISTA is an intelligent, minimalist multimodal AI assistant for fast conversations and real AI image generation.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#141517" },
    { media: "(prefers-color-scheme: light)", color: "#FAFAF8" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const readiness = getProviderReadiness();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-background font-sans text-foreground antialiased">
        <ThemeProvider>
          <AuthProvider
            supabaseConfigured={Boolean(readiness.supabaseConfigured)}
          >
            <WorkspaceShell readiness={readiness}>{children}</WorkspaceShell>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
