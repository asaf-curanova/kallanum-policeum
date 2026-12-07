/** @type {import('tailwindcss').Config} */
const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: v('paper'),
        paper2: v('paper2'),
        card: v('card'),
        ink: v('ink'),
        muted: v('muted'),
        line: v('line'),
        leaf: v('leaf'),
        leafink: v('leafink'),
        maroon: v('maroon'),
        gold: v('gold'),
      },
      fontFamily: {
        display: ['"Baloo Chettan 2"', 'system-ui', 'sans-serif'],
        body: ['"Baloo Chettan 2"', '"Noto Sans Malayalam"', 'system-ui', 'sans-serif'],
        hand: ['Kalam', '"Baloo Chettan 2"', 'cursive'],
      },
      boxShadow: {
        paper: '0 1px 0 rgb(0 0 0 / 0.04), 0 6px 16px -6px rgb(60 40 10 / 0.25)',
        lift: '0 2px 0 rgb(0 0 0 / 0.05), 0 18px 36px -12px rgb(60 40 10 / 0.35)',
      },
    },
  },
  plugins: [],
};
