/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          950: 'var(--bg-banner)',
          900: 'var(--bg-canvas)',
          800: 'var(--bg-panel)',
          700: 'var(--bg-elevated)',
          600: 'var(--bg-hover)',
        },
        border: {
          DEFAULT: 'var(--border-main)',
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        accent: {
          blue: 'var(--accent)',
          'blue-hover': 'var(--accent-hover)',
          cyan: 'var(--accent-secondary)',
          purple: 'var(--accent-text)',
          green: '#24A148',
          amber: '#F1C21B',
          orange: '#FF832B',
          red: '#DA1E28',
          'red-text': '#FA4D56',
        },
        background: 'var(--bg-canvas)',
        foreground: 'var(--text-primary)',
        muted: 'var(--text-muted)',
      },
      fontFamily: {
        sans: ['var(--font-active)', 'system-ui', 'sans-serif'],
        display: ['var(--font-active)', 'system-ui', 'sans-serif'],
        mono: ['"Cascadia Mono"', '"Consolas"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        none: '0px',
        sm: '4px',
        DEFAULT: 'var(--radius-active)',
        md: 'var(--radius-active)',
        lg: 'calc(var(--radius-active) + 2px)',
        xl: 'calc(var(--radius-active) + 4px)',
        '2xl': 'calc(var(--radius-active) + 8px)',
        full: '9999px',
      },
      backgroundImage: {
        'tactical-grid':
          'linear-gradient(to right, rgba(38, 48, 61, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(38, 48, 61, 0.28) 1px, transparent 1px)',
      },
    },
  },
  plugins: [],
};
