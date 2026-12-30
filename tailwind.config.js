/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        page: token('page'), panel: token('panel'), line: token('line'), ink: token('ink'),
        soft: token('soft'), accent: token('accent'), up: token('up'), down: token('down'),
      },
    },
  },
  plugins: [],
};
