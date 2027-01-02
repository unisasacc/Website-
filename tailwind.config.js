// Theme-aware colour tokens: each maps to a CSS variable set in src/styles/globals.css for
// light (:root) and dark (.dark). Use them instead of fixed greys so pages work in both modes:
//   bg-canvas (page) · bg-canvas-2 · bg-surface (cards) · bg-surface-2 · text-ink (headings) · text-ink-2
//   text-body · text-muted · text-subtle · text-faint · border-line/10 (hairlines; also bg-line/5 tints)
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
const config = {
  content: ['./src/**/*.{js,jsx}', './app/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' },
    },
    extend: {
      screens: { '3xl': '1920px' },
      // Shared card radius/shadow so public + dashboard cards match
      borderRadius: { card: '1rem' },
      boxShadow: {
        card: '0 1px 2px rgb(0 0 0 / 0.05)',
        'card-hover': '0 0 30px -10px rgb(249 115 22 / 0.55)',
      },
      colors: {
        canvas: { DEFAULT: token('canvas'), 2: token('canvas-2') },
        surface: { DEFAULT: token('surface'), 2: token('surface-2') },
        ink: { DEFAULT: token('ink'), 2: token('ink-2') },
        body: token('body'),
        muted: token('muted'),
        subtle: token('subtle'),
        faint: token('faint'),
        line: token('line'),
        // Dashboard primary = the public site's orange/red brand family
        // (600/700 are dark enough for white button text at WCAG AA).
        primary: {
          50: '#fff7ed',
          100: '#ffedd5',
          300: '#fdba74',
          400: '#fb923c',
          500: '#ea580c',
          600: '#c2410c',
          700: '#9a3412',
        },
      },
    },
  },
  plugins: [],
};

export default config;
