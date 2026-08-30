/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // Dark-first tokens — mirror desktop CSS vars
        fl: {
          bg:       '#0F1115',
          surface:  '#13161C',
          elevated: '#171B22',
          accent:   '#6366F1', // single accent
          1:        '#F0F2F5',
          2:        '#8B919E',
          3:        '#5A6070',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        xs:   ['12px', { lineHeight: '1.5' }],
        sm:   ['14px', { lineHeight: '1.6' }],
        base: ['16px', { lineHeight: '1.6' }],
        lg:   ['20px', { lineHeight: '1.3' }],
        xl:   ['24px', { lineHeight: '1.25' }],
        '2xl':['32px', { lineHeight: '1.15' }],
        '3xl':['48px', { lineHeight: '1.0' }],
      },
      spacing: {
        1: '4px', 2: '8px', 3: '12px', 4: '16px',
        6: '24px', 8: '32px', 12: '48px', 16: '64px',
      },
      borderRadius: {
        sm: '4px', md: '8px', lg: '12px', xl: '16px', '2xl': '24px',
      },
    },
  },
  plugins: [],
}
