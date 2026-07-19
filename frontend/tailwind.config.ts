import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: "#512e2e",
          dark: "#3f2323",
          light: "#eae7e9",
        },
        accent: { DEFAULT: "#512e2e", light: "#eae7e9" },
        cream: "#f3f0eb",
        surface: {
          DEFAULT: "#ffffff",
          alt: "#eae7e1",
          sunken: "#e0ddd5",
        },
        ink: {
          DEFAULT: "#2c2a26",
          secondary: "#45464d",
          muted: "#5c5852",
          faint: "#76777d",
        },
        line: {
          DEFAULT: "#d9d6ce",
          soft: "#e4e2e4",
          brand: "rgba(81,46,46,0.2)",
        },
        night: { DEFAULT: "#1e1613", panel: "#2c2a26", edge: "#3a2f2b" },
        rose: { DEFAULT: "#c4a09a", light: "#d9b8ae" },
        success: { DEFAULT: "#4a7c59", light: "#e8efe9" },
        warning: { DEFAULT: "#b45309", light: "#f6ede1" },
        danger: { DEFAULT: "#ba1a1a", light: "#f6e7e7" },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        heading: ["var(--font-geist)", "var(--font-inter)", "sans-serif"],
        brand: ["var(--font-playfair)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0px 8px 15px rgba(0,0,0,0.04)",
        btn: "0px 4px 6px -1px rgba(0,0,0,0.1), 0px 2px 4px -2px rgba(0,0,0,0.1)",
      },
      letterSpacing: {
        label: "0.09em",
      },
      borderRadius: {
        card: "12px",
      },
    },
  },
  plugins: [],
};
export default config;
