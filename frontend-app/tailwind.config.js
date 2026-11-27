/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Host Grotesk"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Host Grotesk"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ground: 'var(--p-bg)',
        surface: 'var(--p-surface)',
        frag: 'var(--p-frag)',
        ink: 'var(--p-ink)',
        muted: 'var(--p-muted)',
        accent: 'var(--p-accent)',
      },
      borderRadius: {
        lg: 'var(--r-lg)',
        md: 'var(--r-md)',
        sm: 'var(--r-sm)',
      },
    },
  },
  plugins: [],
};
