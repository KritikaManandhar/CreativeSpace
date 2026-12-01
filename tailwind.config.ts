import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "-apple-system", "BlinkMacSystemFont", "sans-serif"],
        serif: ["var(--font-serif)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        editorial: {
          cream: "#F6F3EB",
          linen: "#EFECE2",
          paper: "#FAF8F3",
          forest: "#203B35",
          forestDark: "#162A26",
          sage: "#9DB5A5",
          lavender: "#C8BDE0",
          charcoal: "#282B2A",
          muted: "#92958F",
          mutedDark: "#5D635F",
        },
        /* Semantic Atelier mapping aligned with Editorial Landing Palette */
        atelier: {
          bg: "#F6F3EB",
          surface: "#FAF8F3",
          elevated: "#FAF8F3",
          card: "#FAF8F3",
          ink: "#282B2A",
          muted: "#5D635F",
          subtle: "#92958F",
          ochre: "#203B35",
          sage: "#9DB5A5",
        },
        brand: {
          50: "#FAF8F3",
          100: "#F6F3EB",
          200: "#EFECE2",
          300: "#C8BDE0",
          400: "#9DB5A5",
          500: "#203B35",
          600: "#162A26",
          700: "#162A26",
          800: "#162A26",
          900: "#282B2A",
          950: "#151311",
        },
      },
      boxShadow: {
        editorial: "0 2px 8px rgba(32, 59, 53, 0.04)",
        "editorial-hover": "0 12px 32px -12px rgba(32, 59, 53, 0.12)",
        "editorial-modal": "0 24px 60px -24px rgba(32, 59, 53, 0.16), 0 2px 8px rgba(32, 59, 53, 0.04)",
      },
      keyframes: {
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(14px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "0.55" },
          "50%": { opacity: "1" },
        },
      },
      animation: {
        "fade-up": "fade-up 0.6s cubic-bezier(0.16, 1, 0.3, 1) forwards",
        "pulse-soft": "pulse-soft 3.5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
export default config;
