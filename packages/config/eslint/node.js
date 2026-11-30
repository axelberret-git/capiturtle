// ESLint preset for Node.js packages (API, worker, shared libraries).
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import { commonRules, typescriptRules } from './shared-rules.js';

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', '.turbo/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: globals.node },
    rules: { ...commonRules, ...typescriptRules },
  },
  prettier,
);
