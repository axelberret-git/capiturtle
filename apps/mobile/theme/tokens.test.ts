import { darkColors, darkDataPalettes, lightColors, lightDataPalettes } from './colors';
import { parseThemePreference, resolveColorScheme } from './preference';
import { createTypography, interFamilies } from './typography';

describe('colour tokens', () => {
  it('match the CAP-57 acceptance criteria, in light', () => {
    expect(lightColors).toEqual({
      background: '#F7F4EE',
      surface: '#FFFFFF',
      surfaceSelected: '#FBF6EC',
      border: '#E2DCCF',
      fieldBorder: '#E2DCCF',
      textPrimary: '#0F2A44',
      textSecondary: '#5B6472',
      primary: '#0F2A44',
      onPrimary: '#F7F4EE',
      accent: '#C8963E',
      accentText: '#8A5E1A',
      positive: '#1F7A52',
      negative: '#B83A33',
      warning: '#8A5A00',
      warningSurface: '#FBF1DF',
      scrim: 'rgba(15,42,68,0.45)',
      focus: '#8A5E1A',
    });
  });

  it('match the CAP-57 acceptance criteria, in dark (graphite)', () => {
    expect(darkColors).toEqual({
      background: '#0F1114',
      surface: '#181B20',
      surfaceSelected: '#21252B',
      border: '#2B2F36',
      fieldBorder: '#2B2F36',
      textPrimary: '#ECEDEF',
      textSecondary: '#A0A6B0',
      primary: '#E9EAEC',
      onPrimary: '#14171B',
      accent: '#D4A54A',
      accentText: '#DDB566',
      positive: '#4CB782',
      negative: '#EB7A72',
      warning: '#E6B25C',
      warningSurface: '#2A2519',
      scrim: 'rgba(0,0,0,0.65)',
      focus: '#D4A54A',
    });
  });

  it('give the ring and the map six colours in each scheme', () => {
    for (const palettes of [lightDataPalettes, darkDataPalettes]) {
      expect(palettes.ring).toHaveLength(6);
      expect(palettes.map).toHaveLength(6);
    }
  });
});

describe('theme preference', () => {
  it.each([
    ['system', 'system'],
    ['light', 'light'],
    ['dark', 'dark'],
    [null, 'system'],
    ['', 'system'],
    ['Dark', 'system'],
    ['sepia', 'system'],
  ])('reads %j as %s', (stored, expected) => {
    expect(parseThemePreference(stored)).toBe(expected);
  });

  it.each([
    ['system', 'dark', 'dark'],
    ['system', 'light', 'light'],
    ['system', null, 'light'],
    ['system', 'unspecified', 'light'],
    ['light', 'dark', 'light'],
    ['dark', 'light', 'dark'],
  ] as const)('draws %s with a %s system as %s', (preference, system, expected) => {
    expect(resolveColorScheme(preference, system)).toBe(expected);
  });
});

describe('typography', () => {
  const typography = createTypography(true);

  it.each([
    ['display', 32, 38.4, interFamilies.semiBold],
    ['title', 24, 28.8, interFamilies.semiBold],
    ['heading', 20, 26, interFamilies.semiBold],
    ['section', 16, 22.4, interFamilies.medium],
    ['body', 16, 22.4, interFamilies.regular],
    ['label', 14, 19.6, interFamilies.medium],
    ['caption', 12, 16.8, interFamilies.regular],
  ] as const)('%s: %d pt, line height %d pt, %s', (variant, size, lineHeight, family) => {
    expect(typography[variant]).toMatchObject({ fontSize: size, lineHeight, fontFamily: family });
    expect(typography[variant].fontVariant).toEqual(['tabular-nums']);
    expect(typography[variant].fontWeight).toBeUndefined();
  });

  it('tightens the display letter spacing only', () => {
    expect(typography.display.letterSpacing).toBe(-0.32);
    expect(typography.body.letterSpacing).toBeUndefined();
  });

  it('falls back to the system font with its own weights when Inter is missing', () => {
    const fallback = createTypography(false);
    expect(fallback.display.fontFamily).toBeUndefined();
    expect(fallback.display.fontWeight).toBe('600');
    expect(fallback.label.fontWeight).toBe('500');
    expect(fallback.body.fontWeight).toBe('400');
    expect(fallback.body.fontVariant).toEqual(['tabular-nums']);
  });
});
