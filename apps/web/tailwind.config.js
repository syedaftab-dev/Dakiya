/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--paper)',
        sheet: 'var(--sheet)',
        ink: 'var(--ink)',
        'ink-muted': 'var(--ink-muted)',
        stamp: 'var(--stamp)',
        postmark: 'var(--postmark)',
        rule: 'var(--rule)',
        ok: 'var(--ok)',
      },
      fontFamily: {
        sans: ['"Hanken Grotesk"', 'system-ui', 'sans-serif'],
        serif: ['"Newsreader"', 'Georgia', 'serif'],
      },
      borderRadius: {
        chip: '9999px',
        input: '12px',
        panel: '16px',
        card: '16px',
      },
      boxShadow: {
        card: '0 1px 2px rgba(14, 26, 43, 0.04), 0 10px 30px rgba(14, 26, 43, 0.06)',
      },
    },
  },
  plugins: [],
};
