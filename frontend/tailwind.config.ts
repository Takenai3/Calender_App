import type { Config } from 'tailwindcss';

/*
 * Lindverne design tokens
 * ======================
 * Palette taken from the mascot (public/logo.png):
 *   ink   – her horns. ink-900 = body text + primary buttons (bg-ink-900 text-white).
 *           ink-500 = secondary text, ink-400 = muted labels/placeholders
 *           (darkened to #6C6580 so it passes WCAG AA 4.5:1 on white and on frost).
 *           ink-300 and lighter = decoration / disabled only, never readable text.
 *   frost – her silver hair. App background, input fill, hover wash.
 *   line  – hairlines, card borders, calendar grid.
 *   brand – the Santa hat red. ONLY for "now": today marker, active state,
 *           unread badge/dot, focus ring, links. Not for buttons or decoration.
 *   gold  – her left eye. Tiny highlights only (recurrence icon, auth highlights).
 * Event colours come from the user's calendar; chips always use a tint of the
 * colour with ink text (see .lv-chip in index.css) so any swatch stays readable.
 *
 * Type:   font-display (Baloo 2) – app name, month title, headings, 700–800.
 *         font-sans (Be Vietnam Pro) – everything else, 400–600; 14px base,
 *         12px for meta, never below 11px.
 * Shape:  rounded-lg (8px) buttons/inputs in the app, rounded-xl (12px) auth
 *         inputs and menus, rounded-2xl (16px) cards and sheets, full for avatars,
 *         dots and chips-as-pills.
 * Depth:  shadow-lift for floating surfaces (cards, menus, modals) only; flat
 *         elsewhere — borders do the separating.
 * Focus:  2px brand-400 outline (index.css); inputs use border-brand-400 + ring-brand-100.
 * Motion: transitions on user action only; prefers-reduced-motion disables them.
 */
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        frost: '#F1F3F8',
        line: '#DDE1EA',
        ink: {
          50: '#F5F4F7',
          100: '#E9E7EE',
          200: '#CFCBD9',
          300: '#A9A3B8',
          400: '#6C6580',
          500: '#5C5570',
          600: '#4A4459',
          700: '#3B3548',
          800: '#2F2A3A',
          900: '#262230'
        },
        brand: {
          50: '#FDF1F2',
          100: '#FADDE0',
          200: '#F4B9BF',
          300: '#EA8A94',
          400: '#DC5A67',
          500: '#CB3E4C',
          600: '#B92D3B',
          700: '#9A2431',
          800: '#7C1F2A',
          900: '#661D26'
        },
        gold: {
          100: '#FCEFD2',
          400: '#E9A92B',
          600: '#B07A10'
        }
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Baloo 2"', '"Be Vietnam Pro"', 'ui-sans-serif', 'sans-serif']
      },
      boxShadow: {
        lift: '0 1px 2px rgba(38, 34, 48, 0.06), 0 8px 24px -12px rgba(38, 34, 48, 0.18)'
      }
    }
  },
  plugins: []
};

export default config;
