/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        rice: {
          50: '#fdfbf7',
          100: '#faf5ec',
          200: '#f5e8d3',
          300: '#ecd3aa',
          400: '#e0b677',
          500: '#d69a4f',
          600: '#c87f38',
          700: '#a8652e',
          800: '#88522c',
          900: '#6f4429',
          950: '#3f2415',
        },
        wheat: {
          50: '#fbf9f1',
          100: '#f7f1dd',
          200: '#eee1b5',
          300: '#e3ca83',
          400: '#d8af53',
          500: '#cf9a37',
          600: '#ba802c',
          700: '#996128',
          800: '#7c4e27',
          900: '#684024',
          950: '#3b2312',
        },
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        pingSlow: {
          '75%, 100%': { transform: 'scale(1.6)', opacity: '0' },
        },
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-out forwards',
        'scale-in': 'scaleIn 0.4s ease-out forwards',
        shimmer: 'shimmer 1.5s infinite linear',
        'ping-slow': 'pingSlow 2s cubic-bezier(0, 0, 0.2, 1) infinite',
      },
    },
  },
  plugins: [],
};
