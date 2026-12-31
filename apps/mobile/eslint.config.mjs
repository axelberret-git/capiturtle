import reactNative from '@capiturtle/config/eslint/react-native';

// Colours live in theme/ only (CAP-57): hex, rgb() and hsl() values elsewhere are refused.
const COLOR_MESSAGE = 'Hard-coded colour: use a token from theme/ (useTheme().colors).';

export default [
  ...reactNative,
  {
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    ignores: ['theme/**'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/^\\s*(#[0-9a-fA-F]{3,8}|rgba?\\(|hsla?\\()/]',
          message: COLOR_MESSAGE,
        },
        {
          selector: 'TemplateElement[value.raw=/(#[0-9a-fA-F]{3,8}\\b|rgba?\\(|hsla?\\()/]',
          message: COLOR_MESSAGE,
        },
      ],
    },
  },
];
