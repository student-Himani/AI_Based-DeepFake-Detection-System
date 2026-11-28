import forms from "@tailwindcss/forms";

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        app: "#F8FAFC",
        surface: "#FFFFFF",
        brand: {
          50: "#EEF2FF",
          100: "#E0E7FF",
          200: "#C7D2FE",
          300: "#A5B4FC",
          400: "#818CF8",
          500: "#6366F1",
          600: "#4F46E5",
          700: "#4338CA",
          800: "#3730A3",
          900: "#312E81",
        },
        cyber: {
          DEFAULT: "#0D9488",
          light: "#14B8A6",
          dark: "#0F766E",
        },
        neon: {
          indigo: "#4F46E5",
          cyan: "#06B6D4",
          violet: "#8B5CF6",
          emerald: "#10B981",
          rose: "#F43F5E",
        },
        alert: "#F43F5E",
        glow: "#6366F1",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Plus Jakarta Sans", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px 0 rgba(15, 23, 42, 0.06), 0 1px 2px -1px rgba(15, 23, 42, 0.04)",
        cardHover: "0 12px 28px -6px rgba(15, 23, 42, 0.09), 0 8px 12px -6px rgba(15, 23, 42, 0.04)",
        glass: "0 4px 20px -2px rgba(15, 23, 42, 0.05)",
        glowIndigo: "0 0 25px -3px rgba(79, 70, 229, 0.25)",
        glowTeal: "0 0 25px -3px rgba(13, 148, 136, 0.25)",
      },
    },
  },
  plugins: [forms],
};
