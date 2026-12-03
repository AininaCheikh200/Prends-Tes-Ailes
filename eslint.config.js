// ESLint flat config. Dev-only: nothing here reaches the browser.
// Beyond the recommended rules, two project rules encode measured or promised constraints:
// - matchMedia() only at module level: calling it per mount leaked MediaQuery objects
//   (docs/memoire.md, section 6).
// - no browser storage: the privacy page states the site uses none.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'src/img/**', '.serena/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.browser },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: ':function CallExpression[callee.name="matchMedia"]',
          message:
            'Appelez matchMedia() une seule fois au niveau du module : chaque appel reste en mémoire (docs/memoire.md, section 6).',
        },
      ],
      'no-restricted-globals': [
        'error',
        {
          name: 'localStorage',
          message: "La politique de confidentialité indique que le site n'utilise aucun stockage local.",
        },
        {
          name: 'sessionStorage',
          message: "La politique de confidentialité indique que le site n'utilise aucun stockage local.",
        },
        {
          name: 'indexedDB',
          message: "La politique de confidentialité indique que le site n'utilise aucun stockage local.",
        },
      ],
    },
  },
  {
    files: ['server/**/*.mjs', 'scripts/**/*.mjs', 'test/**/*.mjs', 'eslint.config.js', '.claude/hooks/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node },
  },
  {
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
];
