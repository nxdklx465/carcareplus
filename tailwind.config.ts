import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-anuphan)', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          bg: '#F8FAFC',
          ink: '#0F172A',
          cobalt: '#1D4ED8',
          cobaltHover: '#1E40AF',
        },
      },
    },
  },
  plugins: [],
};

export default config;
