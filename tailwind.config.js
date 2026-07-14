/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './src/**/*.{ts,tsx,html}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Main brand green — used as `green-primary` throughout the codebase
        'green-primary': '#22c55e',

        // Full surface scale for dark UI
        surface: {
          50:  '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          850: '#172033',
          900: '#0f172a',
          950: '#080e1a',
        },

        // Legacy primary scale (keep for compatibility)
        primary: {
          50:  '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },

        // Accent colors
        accent: {
          blue:   '#3b82f6',
          purple: '#a855f7',
          amber:  '#f59e0b',
          rose:   '#f43f5e',
          cyan:   '#06b6d4',
        },
      },

      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },

      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
      },

      backdropBlur: {
        xs: '2px',
      },

      animation: {
        'fade-in':    'fadeIn 0.3s ease-out',
        'slide-up':   'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'scale-in':   'scaleIn 0.2s ease-out',
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'bounce-in':  'bounceIn 0.5s ease-out',
        'glow':       'glow 2s ease-in-out infinite alternate',
        'streak':     'streakFlame 1.5s ease-in-out infinite',
      },

      keyframes: {
        fadeIn: {
          from: { opacity: '0' },
          to:   { opacity: '1' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          from: { opacity: '0', transform: 'translateY(-10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          from: { opacity: '0', transform: 'scale(0.95)' },
          to:   { opacity: '1', transform: 'scale(1)' },
        },
        bounceIn: {
          '0%':   { transform: 'scale(0.8)', opacity: '0' },
          '60%':  { transform: 'scale(1.05)', opacity: '1' },
          '100%': { transform: 'scale(1)' },
        },
        glow: {
          from: { boxShadow: '0 0 5px #22c55e40, 0 0 10px #22c55e20' },
          to:   { boxShadow: '0 0 15px #22c55e60, 0 0 30px #22c55e40' },
        },
        streakFlame: {
          '0%, 100%': { transform: 'scaleY(1) rotate(-2deg)' },
          '50%':      { transform: 'scaleY(1.1) rotate(2deg)' },
        },
      },

      boxShadow: {
        glass:        '0 8px 32px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1)',
        'glass-lg':   '0 16px 48px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.1)',
        'glow-green': '0 0 20px rgba(34,197,94,0.35)',
        glow:         '0 0 20px rgba(34,197,94,0.3)',
        'glow-lg':    '0 0 40px rgba(34,197,94,0.4)',
        inner:        'inset 0 2px 4px rgba(0,0,0,0.3)',
      },
    },
  },
  plugins: [],
};
