import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#11110f",
        paper: "#f4f0e8",
        ember: "#e96b48",
        citron: "#dcf985",
      },
    },
  },
  plugins: [],
};

export default config;
