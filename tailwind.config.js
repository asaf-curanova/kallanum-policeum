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
        edge: v('edge'),
        leaf: v('leaf'),
        leafink: v('leafink'),
        maroon: v('maroon'),
        gold: v('gold'),
        goldink: v('goldink'),
        maroonink: v('maroonink'),
      },
      borderWidth: { pop: 'var(--bw)' },
      fontFamily: {
        display: ['"Baloo Chettan 2"', 'system-ui', 'sans-serif'],
        body: ['"Baloo Chettan 2"', '"Noto Sans Malayalam"', 'system-ui', 'sans-serif'],
        hand: ['Kalam', '"Baloo Chettan 2"', 'cursive'],
      },
      boxShadow: {
        paper: 'var(--sh-paper)',
        lift: 'var(--sh-lift)',
      },
    },
  },
  plugins: [],
};
