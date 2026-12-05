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
        chip: '2px',
        panel: '6px',
      },
    },
  },
  plugins: [],
};
