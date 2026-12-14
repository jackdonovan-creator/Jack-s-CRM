/** @type {import('tailwindcss').Config} */

// Design tokens for the CRM. Brand is a bold paprika orange on warm ink and
// cream neutrals; headings use Bricolage Grotesque, body text Inter.
const brand = {
  50:  '#FFF4EE',
  100: '#FFE4D5',
  200: '#FFC4A6',
  300: '#FF9C6E',
  400: '#F7733D',
  500: '#EA5A1F',
  600: '#D14614',
  700: '#AD3611',
  800: '#8A2D14',
  900: '#702814',
  950: '#3D1207',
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
        display: ['"Bricolage Grotesque Variable"', '"Inter Variable"', 'sans-serif'],
        sans: ['"Inter Variable"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand,
        gray: stone,
        ink: '#1C1917',
        canvas: '#F7F3EC',
        night: '#171412',
        sf: {
          navy:   '#171412',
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
