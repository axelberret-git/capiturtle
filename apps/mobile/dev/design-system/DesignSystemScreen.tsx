// Development-only design system screen (CAP-57). Never imported statically:
// see app/design-system.tsx. Its texts must not appear in production bundles.
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '../../components/Text';
import { THEME_PREFERENCES, useTheme } from '../../theme';
import type { ColorTokens, TextVariant, ThemePreference } from '../../theme';

/** Wide layout from this width (web at 1 440 px, tablets). */
const WIDE = 760;

const PREFERENCE_LABELS: Record<ThemePreference, string> = {
  system: 'Système',
  light: 'Clair',
  dark: 'Sombre',
};

const SCHEME_LABELS = { light: 'clair', dark: 'sombre' } as const;

const TYPE_SAMPLES: { variant: TextVariant; sample: string; spec: string }[] = [
  { variant: 'display', sample: '4\u202F964,90\u00A0€', spec: 'display, 32, 600' },
  { variant: 'title', sample: '3\u202F181,50\u00A0€', spec: 'title, 24, 600' },
  { variant: 'heading', sample: "Détail d'une enveloppe", spec: 'heading, 20, 600' },
  { variant: 'section', sample: 'Répartition par actif', spec: 'section, 16, 500' },
  { variant: 'body', sample: 'ETF MSCI World', spec: 'body, 16, 400' },
  { variant: 'label', sample: 'Montant total', spec: 'label, 14, 500' },
  { variant: 'caption', sample: 'Clôture du 23/12', spec: 'caption, 12, 400' },
];

export function DesignSystemScreen() {
  const { colors, spacing, scheme, preference } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;

  return (
    <SafeAreaView style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { padding: wide ? spacing.xxxl : spacing.lg, gap: spacing.xxxl },
        ]}
      >
        <View style={{ gap: spacing.sm }}>
          <Text variant="title" accessibilityRole="header">
            Design system
          </Text>
          <Text variant="caption">
            Écran de développement, absent des builds de production. Thème affiché :{' '}
            {SCHEME_LABELS[scheme]} (préférence : {PREFERENCE_LABELS[preference].toLowerCase()}).
          </Text>
          <PreferencePicker />
        </View>

        <Section title="Couleurs">
          <ColorSwatches wide={wide} />
        </Section>

        <Section title="Palettes de données">
          <DataPalettesDemo />
        </Section>

        <Section title="Typographie : Inter, chiffres tabulaires">
          <TypographyDemo wide={wide} />
        </Section>

        <Section title="Espacements, rayons et ombre">
          <DimensionsDemo />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.lg }}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/**
 * Temporary System / Light / Dark picker, until the SegmentedControl component
 * (commit 3) replaces it.
 */
function PreferencePicker() {
  const { colors, spacing, radius, touchTarget, preference, setPreference } = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Thème"
      style={[
        styles.row,
        {
          gap: spacing.xs,
          padding: 3,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: radius.md,
          backgroundColor: colors.background,
          alignSelf: 'flex-start',
        },
      ]}
    >
      {THEME_PREFERENCES.map((option) => {
        const selected = option === preference;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            onPress={() => setPreference(option)}
            style={{
              minHeight: touchTarget,
              minWidth: 88,
              paddingHorizontal: spacing.lg,
              justifyContent: 'center',
              alignItems: 'center',
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: selected ? colors.accent : 'transparent',
              backgroundColor: selected ? colors.surface : 'transparent',
            }}
          >
            <Text variant="label" color={selected ? 'textPrimary' : 'textSecondary'}>
              {PREFERENCE_LABELS[option]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ColorSwatches({ wide }: { wide: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const tokens = Object.keys(colors) as (keyof ColorTokens)[];
  return (
    <View style={[styles.row, styles.wrap, { gap: spacing.md }]}>
      {tokens.map((token) => (
        <View key={token} style={{ width: wide ? '23%' : '47%', gap: spacing.xs }}>
          <View
            style={{
              height: 56,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors[token],
            }}
          />
          <Text variant="label">{token}</Text>
          <Text variant="caption">{colors[token]}</Text>
        </View>
      ))}
    </View>
  );
}

function DataPalettesDemo() {
  const { dataPalettes, spacing, radius } = useTheme();
  const rows = [
    { name: 'Anneau de répartition (CAP-78)', values: dataPalettes.ring },
    { name: 'Carte, de « aucun » au plus fort (CAP-72)', values: dataPalettes.map },
  ];
  return (
    <View style={{ gap: spacing.lg }}>
      {rows.map((row) => (
        <View key={row.name} style={{ gap: spacing.sm }}>
          <Text variant="label">{row.name}</Text>
          <View style={[styles.row, { gap: spacing.sm }]}>
            {row.values.map((value, index) => (
              <View
                key={`${value}-${index}`}
                style={{ flex: 1, height: 28, borderRadius: radius.sm, backgroundColor: value }}
              />
            ))}
          </View>
          <Text variant="caption">{row.values.join(' · ')}</Text>
        </View>
      ))}
    </View>
  );
}

function TypographyDemo({ wide }: { wide: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
      }}
    >
      {TYPE_SAMPLES.map((item, index) => (
        <View
          key={item.variant}
          style={[
            wide ? styles.row : null,
            {
              justifyContent: 'space-between',
              alignItems: wide ? 'center' : 'flex-start',
              gap: spacing.xs,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.lg,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.border,
            },
          ]}
        >
          <Text variant={item.variant}>{item.sample}</Text>
          <Text variant="caption">{item.spec}</Text>
        </View>
      ))}
    </View>
  );
}

function DimensionsDemo() {
  const { colors, spacing, radius, menuShadow, touchTarget } = useTheme();
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Espacements</Text>
        <View style={[styles.row, styles.wrap, { gap: spacing.lg, alignItems: 'flex-end' }]}>
          {Object.values(spacing).map((value) => (
            <View key={value} style={{ alignItems: 'center', gap: spacing.xs }}>
              <View style={{ width: value, height: value, backgroundColor: colors.accent }} />
              <Text variant="caption">{value}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Rayons</Text>
        <View style={[styles.row, styles.wrap, { gap: spacing.lg }]}>
          {Object.entries(radius).map(([name, value]) => (
            <View key={name} style={{ alignItems: 'center', gap: spacing.xs }}>
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: value,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                }}
              />
              <Text variant="caption">{value}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Ombre des menus et listes ouvertes</Text>
        <View
          style={[
            menuShadow,
            {
              alignSelf: 'flex-start',
              minWidth: 240,
              padding: 6,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        >
          {['Modifier', 'Supprimer'].map((label, index) => (
            <View
              key={label}
              style={{
                minHeight: touchTarget,
                justifyContent: 'center',
                paddingHorizontal: spacing.md,
                borderRadius: radius.md,
                backgroundColor: index === 0 ? colors.surfaceSelected : 'transparent',
              }}
            >
              <Text variant="body">{label}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { width: '100%', maxWidth: 1200, alignSelf: 'center' },
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap' },
});
