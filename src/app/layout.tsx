import type { Metadata } from "next";
import { headers } from "next/headers";
import { Space_Grotesk, Inter, IBM_Plex_Mono } from "next/font/google";
import { ErrorBoundary } from "@/components/common/error-boundary";
import "@/styles/globals.css";

const displayFont = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-display",
  weight: ["500", "600", "700"],
});

const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  weight: ["400", "500", "600"],
});

const monoFont = IBM_Plex_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500"],
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SubSight — Subtitle Quality Control",
  description:
    "Enterprise subtitle and caption quality control for media post-production.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Nonce CSP requires a request-time render so Next can stamp scripts.
  await headers();
  return (
    <html
      lang="en"
      className={`${displayFont.variable} ${bodyFont.variable} ${monoFont.variable} dark`}
    >
      <body>
        <ErrorBoundary title="SubSight could not render this page">{children}</ErrorBoundary>
      </body>
    </html>
  );
}
