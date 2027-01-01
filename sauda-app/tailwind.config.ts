import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        // Brand (RMC navy) - use these instead of hard-coded hex values
        brand: { DEFAULT: "#0f2942", hover: "#16385a", soft: "#1b4a73" },
      },
    },
  },
  plugins: [],
};
export default config;
