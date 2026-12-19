import type { Config } from "tailwindcss";

/**
 * Tailwind design tokens for SubSight.
 *
 * The palette is drawn from broadcast confidence-monitor and
 * waveform-scope conventions rather than generic SaaS defaults:
 * a deep blue-charcoal base, a tally-light amber for primary
 * signal/accent, and a scope-teal for pass/validation states.
 * Red is reserved strictly for error severity — never decoration.
 */
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: {
          DEFAULT: "#0A0D12",
          surface: "#10141B",
          raised: "#161B24",
          border: "#232A36",
        },
        ink: {
          DEFAULT: "#E7EAEE",
          muted: "#8E97A5",
          faint: "#5C6472",
        },
        signal: {
          DEFAULT: "#E8A33D",
          dim: "#8A6A34",
          soft: "#F3C57A",
        },
        scope: {
          DEFAULT: "#3FA7A0",
          dim: "#2A6E69",
          soft: "#7ECFC8",
        },
        severity: {
          error: "#E5484D",
          warning: "#E8A33D",
          info: "#3FA7A0",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "sans-serif"],
        body: ["var(--font-body)", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      borderRadius: {
        sm: "4px",
        DEFAULT: "6px",
        md: "8px",
        lg: "12px",
      },
      backgroundImage: {
        "grain": "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.035'/%3E%3C/svg%3E\")",
      },
      keyframes: {
        "drift-left": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        "drift-right": {
          "0%": { transform: "translateX(-50%)" },
          "100%": { transform: "translateX(0)" },
        },
        "fade-flicker": {
          "0%, 100%": { opacity: "0.15" },
          "50%": { opacity: "0.35" },
        },
      },
      animation: {
        "drift-left": "drift-left var(--drift-duration, 90s) linear infinite",
        "drift-right": "drift-right var(--drift-duration, 90s) linear infinite",
        "fade-flicker": "fade-flicker 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;
