/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fef3e2',
          100: '#fde6c4',
          200: '#fbca8a',
          300: '#f9ae50',
          400: '#f79216',
          500: '#dc7c08',
          600: '#b56206',
          700: '#8e4d05',
          800: '#673803',
          900: '#402302',
        },
      },
    },
  },
  plugins: [],
};
