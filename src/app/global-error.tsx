"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ background: "#0b0d10", color: "#e8edf2", fontFamily: "sans-serif" }}>
        <main style={{ padding: 32, textAlign: "center" }}>
          <h1>SubSight hit an unexpected error</h1>
          <p>No subtitle file was uploaded. Retry this view to continue.</p>
          <button type="button" onClick={reset}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
