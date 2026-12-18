import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './providers/**/*.{ts,tsx}',
    '../../packages/ui/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'var(--border)',
        input: 'var(--input)',
        ring: 'var(--ring)',
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        primary: {
          DEFAULT: 'var(--primary)',
          foreground: 'var(--primary-foreground)',
        },
        secondary: {
          DEFAULT: 'var(--secondary)',
          foreground: 'var(--secondary-foreground)',
        },
        muted: {
          DEFAULT: 'var(--muted)',
          foreground: 'var(--muted-foreground)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          foreground: 'var(--accent-foreground)',
        },
        destructive: {
          DEFAULT: 'var(--destructive)',
          foreground: 'var(--destructive-foreground)',
        },
        card: {
          DEFAULT: 'var(--card)',
          foreground: 'var(--card-foreground)',
        },
        // FlowForge Brand colors
        brand: {
          primary: 'var(--brand-primary)',
          'on-primary': 'var(--brand-on-primary)',
          secondary: 'var(--brand-secondary)',
          'on-secondary': 'var(--brand-on-secondary)',
          accent: 'var(--brand-accent)',
          'on-accent': 'var(--brand-on-accent)',
          success: 'var(--brand-success)',
          'on-success': 'var(--brand-on-success)',
          warning: 'var(--brand-warning)',
          'on-warning': 'var(--brand-on-warning)',
          danger: 'var(--brand-danger)',
          'on-danger': 'var(--brand-on-danger)',
          surface: 'var(--brand-surface)',
          'surface-muted': 'var(--brand-surface-muted)',
          'surface-highlight': 'var(--brand-surface-highlight)',
          background: 'var(--brand-background)',
          foreground: 'var(--brand-foreground)',
          'foreground-strong': 'var(--brand-foreground-strong)',
          muted: 'var(--brand-muted)',
          border: 'var(--brand-border)',
          'border-subtle': 'var(--brand-border-subtle)',
          'success-surface': 'var(--brand-success-surface)',
          'success-foreground': 'var(--brand-success-foreground)',
          'warning-surface': 'var(--brand-warning-surface)',
          'warning-foreground': 'var(--brand-warning-foreground)',
          'danger-surface': 'var(--brand-danger-surface)',
          'danger-foreground': 'var(--brand-danger-foreground)',
          'accent-surface': 'var(--brand-accent-surface)',
          'accent-foreground': 'var(--brand-accent-foreground)',
        },
      },
      borderRadius: {
        DEFAULT: '3px',
        xs: '1px',
        sm: '2px',
        md: '3px',
        lg: '4px',
        xl: '4px',
        '2xl': '4px',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Menlo', 'monospace'],
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' },
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
