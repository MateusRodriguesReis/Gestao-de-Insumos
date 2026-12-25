/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#eef4fc',
          100: '#d6e4f7',
          200: '#b8cce4',
          300: '#7ba3d4',
          400: '#3a7bd5',
          500: '#1e5aa8',
          600: '#1a4480',
          700: '#153a6e',
          800: '#0d2247',
          900: '#071630',
        },
        ete: {
          navy: '#071630',
          text: '#1a2b45',
          muted: '#4a6080',
          surface: '#eef4fc',
          border: '#d1dde9',
        },
      },
      fontFamily: {
        sans: ['"Sora"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Source Serif 4"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
}
