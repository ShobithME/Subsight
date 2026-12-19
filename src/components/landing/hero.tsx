"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { LiveClock } from "@/components/common/live-clock";
import { Button } from "@/components/ui/button";
import { useDocumentStore } from "@/store/document-store";
import { ArrowRight, PlayCircle } from "lucide-react";

export function Hero() {
  const router = useRouter();
  const loadSample = useDocumentStore((state) => state.loadSample);

  function handleSeeSampleScan() {
    loadSample();
    router.push("/overview");
  }

  return (
    <section className="relative z-10 flex flex-col items-center px-6 pt-20 text-center md:pt-28">
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-[560px] w-[860px] -translate-x-1/2 [background:radial-gradient(ellipse_at_center,rgba(10,13,18,0.9)_0%,rgba(10,13,18,0.4)_45%,transparent_75%)]"
        aria-hidden
      />

      <h1 className="relative max-w-3xl text-balance font-display text-4xl font-semibold leading-[1.08] tracking-tight text-ink md:text-6xl">
        Every subtitle,
        <br />
        checked frame by frame.
      </h1>

      <p className="relative mt-6 max-w-md text-balance text-base text-ink-muted md:text-lg">
        Broadcast-grade QC for captions and subtitles — reviewed the way a QC bay reviews a master.
      </p>

      <div className="relative mt-9 flex flex-col items-center gap-4 sm:flex-row">
        <Button size="lg" asChild>
          <Link href="/overview">
            Open console <ArrowRight className="h-4 w-4" />
          </Link>
        </Button>
        <Button size="lg" variant="secondary" onClick={handleSeeSampleScan}>
          <PlayCircle className="h-4 w-4" />
          See sample scan
        </Button>
      </div>

      <div className="relative mt-16 w-full max-w-2xl overflow-hidden rounded-lg border border-base-border bg-base-surface/80 backdrop-blur-sm">
        <div className="flex items-center justify-between border-b border-base-border px-4 py-2.5">
          <span className="font-mono text-[11px] text-ink-faint">
            reel_02_ep114_en.ttml
          </span>
          <LiveClock />
        </div>
        <div className="space-y-px p-4 text-left">
          {[
            { tc: "00:14:22.180", text: "— we lost the signal at the ridge.", state: "pass" },
            { tc: "00:14:24.900", text: "Say that again, slower this time.", state: "pass" },
            { tc: "00:14:26.010", text: "There's no time. Move.", state: "warn" },
            { tc: "00:14:28.760", text: "[ static crackling ]", state: "pass" },
          ].map((row) => (
            <div
              key={row.tc}
              className="flex items-center gap-4 rounded-md px-2 py-2 hover:bg-base-raised/60"
            >
              <span className="font-mono text-xs text-scope-soft">{row.tc}</span>
              <span className="flex-1 truncate text-sm text-ink">{row.text}</span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  row.state === "warn" ? "bg-signal" : "bg-scope"
                }`}
                aria-hidden
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
