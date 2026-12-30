import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Core palette (preserves existing midnight/gold/burgundy/ivory names)
        midnight: "#080808",
        obsidian: "var(--cv-obsidian)",
        charcoal: "var(--cv-charcoal)",
        gold: {
          DEFAULT: "#C6A36B",
          muted: "var(--cv-gold-muted)",
        },
        burgundy: {
          DEFAULT: "#650E24",
          hover: "var(--cv-burgundy-hover)",
          active: "var(--cv-burgundy-active)",
        },
        ivory: "#F4EEE4",
        stone: "var(--cv-stone)",

        // Semantic tokens
        surface: {
          DEFAULT: "var(--cv-bg-primary)",
          elevated: "var(--cv-bg-elevated)",
          subtle: "var(--cv-bg-subtle)",
          overlay: "var(--cv-bg-overlay)",
        },
        content: {
          primary: "var(--cv-text-primary)",
          secondary: "var(--cv-text-secondary)",
          muted: "var(--cv-text-muted)",
          accent: "var(--cv-text-accent)",
        },
        line: {
          subtle: "var(--cv-border-subtle)",
          DEFAULT: "var(--cv-border-default)",
          strong: "var(--cv-border-strong)",
          accent: "var(--cv-border-accent)",
        },
        status: {
          success: "var(--cv-status-success)",
          "success-bg": "var(--cv-status-success-bg)",
          error: "var(--cv-status-error)",
          "error-bg": "var(--cv-status-error-bg)",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        hero: ["var(--cv-text-hero)", { lineHeight: "0.96", letterSpacing: "0.02em" }],
        "page-title": ["var(--cv-text-page-title)", { lineHeight: "1.02", letterSpacing: "0.02em" }],
        section: ["var(--cv-text-section)", { lineHeight: "1.08", letterSpacing: "0.015em" }],
        "card-title": ["var(--cv-text-card-title)", { lineHeight: "1.2", letterSpacing: "0.01em" }],
        body: ["var(--cv-text-body)", { lineHeight: "1.65" }],
        nav: ["var(--cv-text-nav)", { lineHeight: "1", letterSpacing: "0.14em" }],
        meta: ["var(--cv-text-meta)", { lineHeight: "1.4", letterSpacing: "0.08em" }],
        caption: ["var(--cv-text-caption)", { lineHeight: "1.35", letterSpacing: "0.18em" }],
        button: ["var(--cv-text-button)", { lineHeight: "1", letterSpacing: "0.14em" }],
      },
      spacing: {
        gutter: "var(--cv-gutter)",
        section: "var(--cv-section-space)",
        "section-compact": "var(--cv-section-space-compact)",
      },
      maxWidth: {
        editorial: "var(--cv-container-max)",
        "editorial-narrow": "var(--cv-container-narrow)",
        "editorial-wide": "var(--cv-container-wide)",
      },
      transitionDuration: {
        fast: "var(--cv-duration-fast)",
        normal: "var(--cv-duration-normal)",
        slow: "var(--cv-duration-slow)",
        cinematic: "var(--cv-duration-cinematic)",
      },
      transitionTimingFunction: {
        standard: "var(--cv-ease-standard)",
        cinematic: "var(--cv-ease-cinematic)",
        exit: "var(--cv-ease-exit)",
      },
      borderRadius: {
        editorial: "2px",
        subtle: "4px",
      },
    },
  },
  plugins: [],
};

export default config;
