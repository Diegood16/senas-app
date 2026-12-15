/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      bg: 'rgb(var(--bg) / <alpha-value>)',
      surface: 'rgb(var(--surface) / <alpha-value>)',
      elevated: 'rgb(var(--elevated) / <alpha-value>)',
      border: 'rgb(var(--border) / <alpha-value>)',
      'border-strong': 'rgb(var(--border-strong) / <alpha-value>)',
      camera: 'rgb(var(--camera) / <alpha-value>)',
      text: 'rgb(var(--text) / <alpha-value>)',
      'text-soft': 'rgb(var(--text-soft) / <alpha-value>)',
      'text-muted': 'rgb(var(--text-muted) / <alpha-value>)',
      inactive: 'rgb(var(--inactive) / <alpha-value>)',
      accent: 'rgb(var(--accent) / <alpha-value>)',
      'accent-hover': 'rgb(var(--accent-hover) / <alpha-value>)',
      'accent-pressed': 'rgb(var(--accent-pressed) / <alpha-value>)',
      'on-accent': 'rgb(var(--on-accent) / <alpha-value>)',
      'accent-text': 'rgb(var(--accent-text) / <alpha-value>)',
      'danger-surface': 'rgb(var(--danger-surface) / <alpha-value>)',
      danger: 'rgb(var(--danger) / <alpha-value>)',
      'danger-icon': 'rgb(var(--danger-icon) / <alpha-value>)',
      'danger-text': 'rgb(var(--danger-text) / <alpha-value>)',
      success: 'rgb(var(--success) / <alpha-value>)',
      'success-surface': 'rgb(var(--success-surface) / <alpha-value>)',
      'illustration-surface': 'rgb(var(--illustration-surface) / <alpha-value>)',
      'illustration-trace': 'rgb(var(--illustration-trace) / <alpha-value>)',
    },
    extend: {
      borderColor: {
        DEFAULT: 'rgb(var(--border) / <alpha-value>)',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Figtree"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '18px',
        panel: '26px',
      },
      fontSize: {
        label: ['0.8125rem', { lineHeight: '1.35' }], // 13px
        'label-md': ['0.875rem', { lineHeight: '1.4' }], // 14px
        body: ['1.0625rem', { lineHeight: '1.55' }], // 17px
      },
    },
  },
  plugins: [],
};
