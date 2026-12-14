/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          900: "#0F172A",
          800: "#1E293B",
          700: "#1E3A8A",
        },
        tealaccent: {
          600: "#0D9488",
          700: "#0F766E",
        },
      },
    },
  },
  plugins: [],
};
