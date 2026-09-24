import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "hsl(var(--background))",
        surface: "hsl(var(--surface))",
        foreground: "hsl(var(--foreground))",
        muted: "hsl(var(--muted))",
        border: "hsl(var(--border))",
        accent: "hsl(var(--accent))",
        success: "hsl(var(--success))",
        "to-learn": "hsl(var(--to-learn))",
        practiced: "hsl(var(--practiced))",
        learned: "hsl(var(--learned))",
        "icon-blue": "hsl(var(--icon-blue))",
        highlight: "hsl(var(--highlight))",
        "nav-active": "hsl(var(--nav-active))",
      },
      fontFamily: {
        sans: ["var(--font-roboto)", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: {
        soft: "0 4px 16px rgba(31, 41, 55, 0.08)",
        card: "0 8px 24px rgba(31, 41, 55, 0.10)",
      },
      borderRadius: {
        duo: "16px",
      },
    },
  },
  plugins: [],
};

export default config;
