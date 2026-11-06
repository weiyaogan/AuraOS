/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Light theme colors from reference
        page: '#e9ece7',
        sidebar: '#dce3db',
        panel: '#f2f4ef',
        card: '#f5f6f2',
        border: '#d7dfd6',
        ink: '#2e4037',
        muted: '#7d8d82',
        green: '#496957',
        'green-soft': '#c9d7cc',
        'green-light': '#d6e4d8',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      spacing: {
        '18': '4.5rem',
      },
    },
  },
  plugins: [],
}