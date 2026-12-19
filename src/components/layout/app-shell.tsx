import type { ReactNode } from "react";
import { Sidebar } from "@/components/layout/sidebar";
import { ErrorBoundary } from "@/components/common/error-boundary";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-screen bg-base">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-base-surface focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <Sidebar />
      <div id="main-content" tabIndex={-1} className="relative flex flex-1 flex-col overflow-hidden outline-none">
        <ErrorBoundary>{children}</ErrorBoundary>
      </div>
    </div>
  );
}
