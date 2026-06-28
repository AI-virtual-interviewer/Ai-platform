import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: "#fbf9f8",
        charcoal: "#1a1a1a",
        lavender: {
          DEFAULT: "#645979",
          light: "#e8d9ff",
          pale: "#f3edff",
          dark: "#4c4260",
        },
        surface: {
          DEFAULT: "#fbf9f8",
          dim: "#dbd9d9",
          container: "#efeded",
          "container-high": "#eae8e7",
        },
        on: {
          surface: "#1b1c1c",
          "surface-variant": "#49454d",
        },
        outline: {
          DEFAULT: "#7a757e",
          variant: "#cbc4cd",
        },
      },
      fontFamily: {
        editorial: ["var(--font-playfair)", "Playfair Display", "Georgia", "serif"],
        body: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
      },
      borderRadius: {},
      borderWidth: {
        editorial: "1.5px",
      },
      spacing: {
        section: "120px",
        gutter: "32px",
      },
      maxWidth: {
        editorial: "1280px",
      },
    },
  },
  plugins: [],
};
export default config;
