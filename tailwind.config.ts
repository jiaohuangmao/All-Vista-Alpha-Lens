import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx}",
    "./components/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        terminal: {
          bg: "#0a0a0f",
          card: "#12121a",
          border: "#1e1e2a",
          muted: "#6b7280",
          green: "#22c55e",
          red: "#ef4444",
          orange: "#f97316",
          yellow: "#eab308",
          cyan: "#22d3ee",
        },
      },
      fontFamily: {
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
    },
  },
  plugins: [],
};
export default config;
