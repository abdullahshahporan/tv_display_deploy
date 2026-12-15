import type { Config } from "tailwindcss";

// Every color is a CSS variable (RGB channels) declared once in src/app/globals.css,
// so light/dark themes swap in one place and `bg-brand/10` style alpha still works.
const token = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/Auth/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/modules/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/Home/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/contexts/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/services/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'Inter', '"Nirmala UI"', 'system-ui', 'sans-serif'],
      },
      colors: {
        background: "var(--background)",
        foreground: "var(--foreground)",
        canvas: token('canvas'),
        surface: {
          DEFAULT: token('surface'),
          muted: token('surface-muted'),
          sunken: token('surface-sunken'),
        },
        line: {
          DEFAULT: token('line'),
          strong: token('line-strong'),
        },
        ink: {
          DEFAULT: token('ink'),
          muted: token('ink-muted'),
          subtle: token('ink-subtle'),
        },
        brand: {
          DEFAULT: token('brand'),
          hover: token('brand-hover'),
          soft: token('brand-soft'),
          strong: token('brand-strong'),
          fg: token('brand-fg'),
        },
        accent: {
          DEFAULT: token('accent'),
          soft: token('accent-soft'),
        },
        success: { DEFAULT: token('success'), soft: token('success-soft') },
        warning: { DEFAULT: token('warning'), soft: token('warning-soft') },
        danger: { DEFAULT: token('danger'), soft: token('danger-soft'), fg: token('danger-fg') },
        info: { DEFAULT: token('info'), soft: token('info-soft') },
        sidebar: {
          DEFAULT: token('sidebar'),
          line: token('sidebar-line'),
          ink: token('sidebar-ink'),
          muted: token('sidebar-muted'),
          active: token('sidebar-active'),
          indicator: token('sidebar-indicator'),
        },
      },
      borderColor: {
        DEFAULT: token('line'),
      },
      transitionTimingFunction: {
        std: 'cubic-bezier(0.2, 0, 0, 1)',
      },
      transitionDuration: {
        quick: '150ms',
        fast: '250ms',
      },
      animation: {
        'marquee': 'marquee 30s linear infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
      boxShadow: {
        card: '0 1px 2px rgb(var(--c-shadow) / 0.06), 0 1px 3px rgb(var(--c-shadow) / 0.04)',
        pop: '0 12px 32px -8px rgb(var(--c-shadow) / 0.22), 0 2px 6px rgb(var(--c-shadow) / 0.08)',
        // Used only by the legacy public pages (redirected to sign-in).
        'warm': '0 10px 40px -10px rgba(93, 64, 55, 0.15)',
        'warm-lg': '0 20px 60px -20px rgba(93, 64, 55, 0.2)',
      },
    },
  },
  plugins: [],
} satisfies Config;
