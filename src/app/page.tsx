import { SubtitleDriftBackground } from "@/components/landing/subtitle-drift-background";
import { SiteHeader } from "@/components/landing/site-header";
import { Hero } from "@/components/landing/hero";
import { FeatureGrid } from "@/components/landing/feature-grid";

export default function LandingPage() {
  return (
    <main id="main-content" className="relative min-h-screen overflow-hidden bg-base">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-base-surface focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <SubtitleDriftBackground />
      <div className="grain-overlay" />
      <SiteHeader />
      <Hero />
      <FeatureGrid />
    </main>
  );
}
