// @ts-check
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import security from 'eslint-plugin-security';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

// Lampstand's rules (strict type-checked + security), plus React hooks rules for the studio UI.
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/out/**',
      '**/dist/**',
      '**/release/**',
      '**/test-results/**',
      'scripts/**',
      'resources/**',
      'reference/**',
      '**/*.worklet.js',
      '**/*.config.*',
      'eslint.config.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  security.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': 'off',
      // `void promise` is the explicit "fire and forget" marker.
      'no-void': 'off',
      // Object-key access is pervasive and typed; this rule is noise for TS code.
      'security/detect-object-injection': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[property.name='innerHTML']",
          message: 'Never use innerHTML.',
        },
        { selector: "CallExpression[callee.name='eval']", message: 'No eval.' },
      ],
      'no-new-func': 'error',
    },
  },
  {
    files: ['src/renderer/**/*.tsx', 'src/renderer/**/*.ts'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // A store hook called without a selector re-renders on every change: always select.
      'no-restricted-syntax': [
        'error',
        {
          selector: 'CallExpression[callee.name=/^use[A-Z].*Store$/][arguments.length=0]',
          message: 'Select from the store: useXStore((s) => s.part).',
        },
        {
          selector: "MemberExpression[property.name='innerHTML']",
          message: 'Never use innerHTML.',
        },
        { selector: "CallExpression[callee.name='eval']", message: 'No eval.' },
      ],
    },
  },
  {
    files: ['**/*.test.ts'],
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      'security/detect-non-literal-fs-filename': 'off',
    },
  },
  {
    // Main-process file access is rooted in folders resolved at start-up.
    files: ['src/engine/**', 'src/electron/**'],
    rules: { 'security/detect-non-literal-fs-filename': 'off' },
  },
);
