/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Design tokens backed by CSS variables — supports opacity modifiers (bg-fl-accent/10)
        fl: {
          bg:       'rgb(var(--fl-bg)      / <alpha-value>)',
          surface:  'rgb(var(--fl-surface) / <alpha-value>)',
          elevated: 'rgb(var(--fl-elev)    / <alpha-value>)',
          border:   'rgb(var(--fl-border)  / <alpha-value>)',
          accent:   'rgb(var(--fl-accent)  / <alpha-value>)',
          1:        'rgb(var(--fl-t1)      / <alpha-value>)',
          2:        'rgb(var(--fl-t2)      / <alpha-value>)',
          3:        'rgb(var(--fl-t3)      / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      fontSize: {
        // Strict scale — 12 / 14 / 16 / 20 / 24 / 32 / 48 only
        xs:   ['12px', { lineHeight: '1.5' }],
        sm:   ['14px', { lineHeight: '1.6' }],
        base: ['16px', { lineHeight: '1.6' }],
        lg:   ['20px', { lineHeight: '1.3' }],
        xl:   ['24px', { lineHeight: '1.25' }],
        '2xl':['32px', { lineHeight: '1.15' }],
        '3xl':['48px', { lineHeight: '1.0' }],
      },
      spacing: {
        // Spec scale — 4 / 8 / 12 / 16 / 24 / 32 / 48 / 64
        1: '4px',
        2: '8px',
        3: '12px',
        4: '16px',
        6: '24px',
        8: '32px',
        12: '48px',
        16: '64px',
      },
      borderRadius: {
        // Spec — 4 / 8 / 12 / 16 / 24, primary 16
        sm: '4px',
        md: '8px',
        lg: '12px',
        xl: '16px',
        '2xl': '24px',
      },
      boxShadow: {
        // Subtle only — never aggressive
        sm:    '0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
        card:  '0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
        md:    '0 4px 24px rgba(0,0,0,0.16), 0 0 0 1px rgba(255,255,255,0.06)',
        modal: '0 8px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06)',
        lg:    '0 8px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06)',
        float: '0 16px 48px rgba(0,0,0,0.40), 0 0 0 1px rgba(255,255,255,0.06)',
      },
      transitionDuration: {
        hover: '100ms',
        reveal: '160ms',
        page: '200ms',
      },
      animation: {
        'spin-slow': 'spin-slow 0.8s linear infinite',
        'fade-in':   'fade-in 0.15s ease',
        'slide-in':  'slide-in 0.20s cubic-bezier(0.32,0.72,0,1)',
      },
      keyframes: {
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
        'fade-in':   { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in':  { from: { opacity: '0', transform: 'translateY(4px)' }, to: { opacity: '1', transform: 'translateY(0)' } },
      },
    },
  },
  plugins: [],
}
