/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f7ff",
          100: "#e0effe",
          200: "#b9ddfd",
          300: "#7cc0fb",
          400: "#369ef7",
          500: "#0c80eb",
          600: "#0265c9",
          700: "#0351a2",
          800: "#074585",
          900: "#0c3b6f",
        },
      },
    },
  },
  plugins: [],
};
