import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        espresso: "#0B0908",
        smoked: "#151210",
        "smoked-2": "#1E1915",
        "smoked-3": "#2A221C",
        ivory: "#F6F0E6",
        "ivory-dim": "#D8CDBD",
        taupe: "#A3988C",
        "taupe-soft": "#BBAE9E",
        "taupe-dim": "#7E7368",
        coral: "#EB5E47",
        "coral-soft": "#F07A63",
        "coral-deep": "#C94A36",
        "coral-pale": "#F3B7A6",
        champagne: "#DFBA86",
        "champagne-soft": "#EAD3AC",
        "champagne-deep": "#C49A5E",
        sage: "#9DB38A",
        "sage-soft": "#C4D2B2",
        "sage-deep": "#7C9470",
      },
      fontFamily: {
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        display: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      boxShadow: {
        warm: "0 24px 60px -24px rgba(0,0,0,0.8), 0 8px 28px -12px rgba(235,94,71,0.18)",
        "warm-lg": "0 36px 90px -28px rgba(0,0,0,0.88), 0 12px 36px -14px rgba(223,186,134,0.16)",
        coral: "0 14px 34px -12px rgba(235,94,71,0.55)",
      },
      borderRadius: { "4xl": "2rem", "5xl": "2.5rem" },
    },
  },
  plugins: [],
};

export default config;
