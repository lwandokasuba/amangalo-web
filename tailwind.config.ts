import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    screens: { sm: '480px', md: '768px', lg: '1024px', xl: '1280px' },
    extend: {
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        elevated: 'var(--elevated)',
        hover: 'var(--hover)',
        border: { DEFAULT: 'var(--border)', strong: 'var(--border-strong)', control: 'var(--border-control)' },
        fg: { DEFAULT: 'var(--text)', 2: 'var(--text-2)', 3: 'var(--text-3)' },
        accent: {
          DEFAULT: 'var(--accent)', hover: 'var(--accent-hover)', fg: 'var(--accent-fg)',
          soft: 'var(--accent-soft)', text: 'var(--accent-text)',
        },
        live: 'var(--live)',
        success: 'var(--success)',
        warning: 'var(--warning)',
        info: 'var(--info)',
      },
      borderRadius: { sm: '4px', DEFAULT: '6px', md: '8px', lg: '12px' },
      fontFamily: {
        sans: ['var(--font-sans)'],
        display: ['var(--font-heading)'],
        mono: ['ui-monospace', 'SFMono-Regular', '"Roboto Mono"', 'Menlo', 'monospace'],
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '16px', letterSpacing: '0.04em' }],
        xs: ['12px', { lineHeight: '16px', letterSpacing: '0.01em' }],
        sm: ['13px', { lineHeight: '20px', letterSpacing: '-0.005em' }],
        base: ['14px', { lineHeight: '21px', letterSpacing: '-0.01em' }],
        md: ['16px', { lineHeight: '24px', letterSpacing: '-0.011em' }],
        lg: ['20px', { lineHeight: '28px', letterSpacing: '-0.017em' }],
        xl: ['24px', { lineHeight: '32px', letterSpacing: '-0.02em' }],
        '2xl': ['32px', { lineHeight: '38px', letterSpacing: '-0.025em' }],
      },
      fontWeight: { normal: '400', medium: '500', semibold: '600', bold: '700' },
      transitionDuration: { fast: '100ms', DEFAULT: '150ms', sheet: '220ms' },
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.25,0.46,0.45,0.94)',
        sheet: 'cubic-bezier(0.16,1,0.3,1)',
      },
      // Flat: nothing floats on a blur. Overlays separate with a hairline; focus is a solid ring.
      boxShadow: {
        pop: '0 0 0 1px var(--border-strong)',
        glow: '0 0 0 1px var(--accent)',
      },
      keyframes: {
        flash: { '0%': { backgroundColor: 'var(--accent-soft)' }, '100%': { backgroundColor: 'transparent' } },
        pulseDot: { '0%,100%': { boxShadow: '0 0 0 0 rgba(235,87,87,0.5)' }, '50%': { boxShadow: '0 0 0 4px rgba(235,87,87,0)' } },
        sheetUp: { from: { transform: 'translateY(16px)', opacity: '0' }, to: { transform: 'translateY(0)', opacity: '1' } },
        fadeIn: { from: { opacity: '0' }, to: { opacity: '1' } },
      },
      animation: {
        flash: 'flash 600ms ease-out',
        'pulse-dot': 'pulseDot 1.6s ease-in-out infinite',
        'sheet-up': 'sheetUp 220ms cubic-bezier(0.16,1,0.3,1)',
        'fade-in': 'fadeIn 150ms ease-out',
      },
    },
  },
  // Hover styles only on devices that hover, so taps don't leave cells looking selected.
  future: { hoverOnlyWhenSupported: true },
  plugins: [],
};

export default config;
