// Runs on `git commit` (see .husky/pre-commit), only on staged files.
// `v10_config_lookup_from_file` makes ESLint use the config of the package each file belongs to.
export default {
  '*.{js,mjs,cjs,ts,tsx}': [
    'eslint --flag v10_config_lookup_from_file --fix --max-warnings=0 --no-warn-ignored',
    'prettier --write',
  ],
  '*.{json,md,yml,yaml}': 'prettier --write',
};
