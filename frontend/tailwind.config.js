/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#070d1e',
          900: '#0b1329',
          850: '#0f1a38',
          800: '#15244c',
          750: '#1b2e60',
          700: '#223974',
          600: '#2c4994',
          500: '#3a5ebc',
        },
        gov: {
          blue: '#0d3b66',
          navy: '#001e3d',
          gold: '#c59b27',
          gray: '#f4f6f8',
        },
        rail: {
          600: '#1d4ed8',
          500: '#2563eb',
          400: '#3b82f6',
          300: '#60a5fa',
        },
        alert: {
          700: '#b91c1c',
          600: '#dc2626',
          500: '#ef4444',
          100: '#fee2e2',
        },
        warn: {
          700: '#b45309',
          600: '#d97706',
          500: '#f59e0b',
          100: '#fef3c7',
        },
        safe: {
          700: '#15803d',
          600: '#16a34a',
          500: '#10b981',
          100: '#dcfce7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'SF Mono', 'Segoe UI Mono', 'Roboto Mono', 'monospace'],
      },
      boxShadow: {
        'subtle': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        'enterprise': '0 1px 3px 0 rgba(0, 0, 0, 0.06), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'enterprise-lg': '0 4px 6px -1px rgba(0, 0, 0, 0.07), 0 2px 4px -2px rgba(0, 0, 0, 0.04)',
        'modal': '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
      },
      transitionDuration: {
        '150': '150ms',
        '200': '200ms',
        '300': '300ms',
      },
    },
  },
  plugins: [],
}
