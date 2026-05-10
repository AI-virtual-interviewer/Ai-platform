import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: "#2563eb", dark: "#1d4ed8", light: "#dbeafe" },
        accent: { DEFAULT: "#7c3aed", light: "#ede9fe" },
      },
    },
  },
  plugins: [],
};
export default config;
