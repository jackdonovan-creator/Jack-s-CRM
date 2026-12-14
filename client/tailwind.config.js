/** @type {import('tailwindcss').Config} */

// Design tokens for the CRM: a clean "blueprint" look. White surfaces, sage
// green accent, Space Grotesk headlines, JetBrains Mono for small labels and
// Inter for body text.
const brand = {
  50:  '#F0F7F3',
  100: '#DDEFE5',
  200: '#BCDECB',
  300: '#92C7AA',
  400: '#65AB87',
  500: '#4A9B73',
  600: '#3B8060',
  700: '#30674E',
  800: '#285240',
  900: '#214335',
  950: '#11251C',
};

const neutral = {
  50:  '#FAFAFA',
  100: '#F4F5F4',
  200: '#E6E8E6',
  300: '#D3D6D3',
  400: '#A3A8A4',
  500: '#737975',
  600: '#555B57',
  700: '#3F4441',
  800: '#262A28',
  900: '#161918',
  950: '#0E100F',
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk Variable"', '"Inter Variable"', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono Variable"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        brand,
        gray: neutral,
        ink: neutral[900],
        canvas: '#F7F8F7',
        night: neutral[900],
        sf: {
          navy:   neutral[900],
          blue:   brand[600],
          'blue-light': brand[400],
          'blue-bg':    brand[50],
          border: neutral[200],
          'text-primary': neutral[800],
          'text-muted':   neutral[500],
        },
      },
      borderRadius: {
        DEFAULT: '0.375rem',
        md: '0.375rem',
        lg: '0.5rem',
        xl: '0.75rem',
        '2xl': '1rem',
      },
      boxShadow: {
        sm: '0 1px 2px 0 rgb(22 25 24 / 0.04)',
        DEFAULT: '0 1px 3px 0 rgb(22 25 24 / 0.06), 0 1px 2px -1px rgb(22 25 24 / 0.04)',
        md: '0 4px 12px -2px rgb(22 25 24 / 0.07), 0 2px 4px -2px rgb(22 25 24 / 0.04)',
        lg: '0 12px 28px -6px rgb(22 25 24 / 0.10), 0 4px 8px -4px rgb(22 25 24 / 0.05)',
        xl: '0 20px 40px -8px rgb(22 25 24 / 0.14), 0 8px 16px -8px rgb(22 25 24 / 0.06)',
        '2xl': '0 28px 56px -12px rgb(22 25 24 / 0.22)',
      },
    },
  },
  plugins: [],
};
