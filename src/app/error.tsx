"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function AppError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-base p-8 text-center">
      <h1 className="font-display text-xl text-ink">SubSight hit an unexpected error</h1>
      <p className="max-w-md text-sm text-ink-muted">
        No subtitle file was uploaded. You can retry this view or return to the landing page.
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={reset}>
          Try again
        </Button>
        <Button asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
