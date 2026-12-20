/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        amoled: '#000000',
        surface: '#0A0F0D',
        surface2: '#0E1613',
        surface3: '#121D18',
        line: '#1A2B23',
        line2: '#24382E',
        emerald: {
          DEFAULT: '#10B981',
          bright: '#34D399',
          dim: '#059669',
          glow: 'rgba(16,185,129,0.16)',
        },
        ink: {
          DEFAULT: '#E9F7F1',
          muted: '#93AFA4',
          faint: '#5F7A70',
        },
        danger: '#F87171',
        warn: '#FBBF24',
        info: '#60A5FA',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 24px rgba(16,185,129,0.18)',
        card: '0 8px 28px rgba(0,0,0,0.45)',
        pop: '0 16px 48px rgba(0,0,0,0.6)',
      },
      borderRadius: {
        xl2: '1.25rem',
      },
      keyframes: {
        fadeUp: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSoft: {
          '0%,100%': { opacity: '1' },
          '50%': { opacity: '0.55' },
        },
        shimmer: {
          from: { backgroundPosition: '200% 0' },
          to: { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        fadeUp: 'fadeUp 0.35s ease both',
        pulseSoft: 'pulseSoft 2s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
