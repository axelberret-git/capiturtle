// ESLint preset for the Expo / React Native app (iOS, Android, web).
import expo from 'eslint-config-expo/flat.js';
import prettier from 'eslint-config-prettier';

import { commonRules, typescriptRules } from './shared-rules.js';

export default [
  { ignores: ['dist/**', '.expo/**', 'web-build/**', 'ios/**', 'android/**', 'expo-env.d.ts'] },
  ...expo,
  { rules: commonRules },
  {
    // The @typescript-eslint plugin is registered by eslint-config-expo for TS files only.
    files: ['**/*.ts', '**/*.tsx'],
    rules: typescriptRules,
  },
  prettier,
];
