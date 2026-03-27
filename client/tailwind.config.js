/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#EFF5FB',
          100: '#D8EDFF',
          200: '#9DC8F0',
          300: '#5BA3D9',
          400: '#1589EE',
          500: '#0176D3',
          600: '#0B5CAB',
          700: '#032D60',
          800: '#022049',
          900: '#011432',
        },
        sf: {
          navy:   '#032D60',
          blue:   '#0176D3',
          'blue-light': '#1589EE',
          'blue-bg':    '#EFF5FB',
          border: '#DDDBDA',
          'text-primary': '#3E3E3C',
          'text-muted':   '#706E6B',
        },
      },
    },
  },
  plugins: [],
};
