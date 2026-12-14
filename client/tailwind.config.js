/** @type {import('tailwindcss').Config} */

// Design tokens for the CRM. Brand is a deep "fresh herb" teal; neutrals are
// warm stone greys so the app feels lighter than the old Salesforce look.
const brand = {
  50:  '#EEF8F6',
  100: '#D4EEEA',
  200: '#A8DDD5',
  300: '#72C4B9',
  400: '#3DA699',
  500: '#16877B',
  600: '#0E6F66',
  700: '#0D5953',
  800: '#0E4844',
  900: '#0C3936',
  950: '#082624',
};

const stone = {
  50:  '#FAFAF9',
  100: '#F4F3F1',
  200: '#E8E6E3',
  300: '#D7D4D0',
  400: '#A9A49F',
  500: '#78726C',
  600: '#58534E',
  700: '#45403B',
  800: '#2A2622',
  900: '#1C1917',
  950: '#0F0D0B',
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand,
        gray: stone,
        ink: '#1C1917',
        canvas: '#F6F5F3',
        sf: {
          navy:   brand[900],
          blue:   brand[600],
          'blue-light': brand[400],
          'blue-bg':    brand[50],
          border: stone[200],
          'text-primary': stone[800],
          'text-muted':   stone[500],
        },
      },
      borderRadius: {
        DEFAULT: '0.5rem',
        md: '0.5rem',
        lg: '0.625rem',
        xl: '0.875rem',
        '2xl': '1.125rem',
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgb(28 25 23 / 0.04), 0 1px 3px 0 rgb(28 25 23 / 0.05)',
        DEFAULT: '0 1px 3px 0 rgb(28 25 23 / 0.06), 0 2px 6px -1px rgb(28 25 23 / 0.06)',
        md: '0 4px 12px -2px rgb(28 25 23 / 0.08), 0 2px 4px -2px rgb(28 25 23 / 0.05)',
        lg: '0 12px 28px -6px rgb(28 25 23 / 0.12), 0 4px 8px -4px rgb(28 25 23 / 0.06)',
        xl: '0 20px 40px -8px rgb(28 25 23 / 0.16), 0 8px 16px -8px rgb(28 25 23 / 0.08)',
        '2xl': '0 28px 56px -12px rgb(28 25 23 / 0.25)',
      },
    },
  },
  plugins: [],
};
