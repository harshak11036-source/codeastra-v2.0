/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: "#0f172a",
          soft: "#1e293b",
        },
        accent: {
          DEFAULT: "#6366f1",
          soft: "#eef2ff",
        },
        confirmed: {
          DEFAULT: "#059669",
          soft: "#d1fae5",
        },
        unclear: {
          DEFAULT: "#d97706",
          soft: "#fef3c7",
        },
        missing: {
          DEFAULT: "#e11d48",
          soft: "#ffe4e6",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
