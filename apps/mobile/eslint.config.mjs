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
  {
    // big.js lives in one module (ADR 0010); icons are imported one by one (CAP-57).
    files: ['**/*.{js,jsx,ts,tsx,mjs,cjs}'],
    ignores: ['format/number.ts', 'format/number.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'big.js', message: 'Use the helpers of format/ (ADR 0010).' },
            {
              name: 'lucide-react-native',
              message:
                "Import each icon by its path: 'lucide-react-native/icons/<name>' (types may come from the root).",
              allowTypeImports: true,
            },
          ],
        },
      ],
    },
  },
];
