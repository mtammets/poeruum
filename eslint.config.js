import js from '@eslint/js'
import reactHooks from 'eslint-plugin-react-hooks'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  {
    ignores: ['.private/**', '.local-backups/**', 'test-results/**', 'playwright-report/**', 'coverage/**', 'dist/**', 'dist-server/**', 'dist-company-preview/**', 'node_modules/**', 'output/**', 'vite.config.d.ts', 'vite.config.js', 'public/kaubamaja3d/vendor/**', 'public/kaubamaja3d/atrium/**'],
  },
  {
    ...js.configs.recommended,
    files: ['**/*.{js,mjs,ts,tsx}'],
  },
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
    },
  },
  {
    files: ['public/admin-push-sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['public/closed-storefront.js', 'tools/character-viewer/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['scripts/**/*.mjs', 'tools/character-viewer/*.mjs', 'shared/mall-live-server.mjs', 'shared/mall-lift-led-server.mjs', 'previews/company-homepage/server.mjs', 'server.mjs', 'eslint.config.js', 'vite.config.ts', 'playwright*.config.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['supabase/functions/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
        Deno: 'readonly',
      },
    },
  },
  {
    files: ['documents/seo-audit-2026-12-28/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
)
