// Development-only design system screen (CAP-57). Never imported statically:
// see app/design-system.tsx. Its texts must not appear in production bundles.
import Calendar from 'lucide-react-native/icons/calendar';
import Ellipsis from 'lucide-react-native/icons/ellipsis';
import Inbox from 'lucide-react-native/icons/inbox';
import Pencil from 'lucide-react-native/icons/pencil';
import Plus from 'lucide-react-native/icons/plus';
import Trash from 'lucide-react-native/icons/trash-2';
import X from 'lucide-react-native/icons/x';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { HostInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AddTile,
  AlertBanner,
  Button,
  Card,
  ChangeIndicator,
  Checkbox,
  ConfirmationMessage,
  EmptyState,
  FreshnessIndicator,
  IconButton,
  KeyValueList,
  LinkButton,
  List,
  ListItem,
  Menu,
  NetworkErrorBanner,
  PeriodSelector,
  SegmentedControl,
  Select,
  ShareBar,
  Sheet,
  Skeleton,
  Tag,
  Text,
  TextField,
} from '../../components';
import {
  formatAmount,
  formatAmountChange,
  formatCloseDate,
  formatOrderDateTime,
  formatPercentChange,
  formatQuantity,
  normalizeDecimalInput,
} from '../../format';
import type { Period } from '../../components';
import type { FormattedChange } from '../../format';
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
  { variant: 'display', sample: formatAmount('4964.9'), spec: 'display, 32, 600' },
  { variant: 'title', sample: formatAmount('3181.5'), spec: 'title, 24, 600' },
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

        <Section title="Formatage français">
          <FormattingDemo wide={wide} />
        </Section>

        <Section title="Actions">
          <ActionsDemo />
        </Section>

        <Section title="Saisie">
          <InputsDemo wide={wide} />
        </Section>

        <Section title="Affichage">
          <DisplayDemo wide={wide} />
        </Section>

        <Section title="Navigation et retours">
          <FeedbackDemo wide={wide} />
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

function PreferencePicker() {
  const { preference, setPreference } = useTheme();
  return (
    <SegmentedControl
      accessibilityLabel="Thème"
      segments={THEME_PREFERENCES.map((option) => ({
        value: option,
        label: PREFERENCE_LABELS[option],
      }))}
      value={preference}
      onChange={setPreference}
    />
  );
}

function ActionsDemo() {
  const { spacing } = useTheme();
  const [presses, setPresses] = useState(0);
  const press = () => setPresses((count) => count + 1);
  return (
    <View style={{ gap: spacing.lg }}>
      <View style={[styles.row, styles.wrap, { gap: spacing.md, alignItems: 'center' }]}>
        <Button label="Ajouter un ordre" onPress={press} />
        <Button label="Annuler" variant="secondary" onPress={press} />
        <LinkButton label="Voir les 12 ordres" onPress={press} />
      </View>
      <View style={[styles.row, styles.wrap, { gap: spacing.md, alignItems: 'center' }]}>
        <Button label="Saisir un ordre" icon={Plus} onPress={press} />
        <IconButton icon={Calendar} accessibilityLabel="Choisir une date" onPress={press} />
        <IconButton icon={X} accessibilityLabel="Fermer" bordered onPress={press} />
      </View>
      <Text variant="label">Désactivés</Text>
      <View style={[styles.row, styles.wrap, { gap: spacing.md, alignItems: 'center' }]}>
        <Button label="Ajouter un ordre" disabled onPress={press} />
        <Button label="Annuler" variant="secondary" disabled onPress={press} />
        <LinkButton label="Voir les 12 ordres" disabled onPress={press} />
        <IconButton icon={X} accessibilityLabel="Fermer" bordered disabled onPress={press} />
      </View>
      <Text variant="caption" accessibilityLiveRegion="polite">
        Appuis enregistrés : {presses}
      </Text>
    </View>
  );
}

const ENVELOPE_OPTIONS = [
  { value: 'pea', label: 'PEA' },
  { value: 'cto', label: 'CTO' },
  { value: 'life', label: 'Assurance-vie' },
] as const;

type Envelope = (typeof ENVELOPE_OPTIONS)[number]['value'];

/** Demo only: a French amount, up to 2 decimals ("140", "140,5", "140,00"). */
const DEMO_AMOUNT = /^\d+(,\d{1,2})?$/;

function InputsDemo({ wide }: { wide: boolean }) {
  const { spacing } = useTheme();
  const [quantity, setQuantity] = useState('10');
  const [amount, setAmount] = useState('abc');
  const [envelope, setEnvelope] = useState<Envelope | null>('pea');
  const [emptyEnvelope, setEmptyEnvelope] = useState<Envelope | null>(null);
  const [fees, setFees] = useState(true);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const column = { width: wide ? '48%' : '100%' } as const;
  return (
    <View style={{ gap: spacing.xl }}>
      <SegmentedControl
        accessibilityLabel="Type d'ordre"
        segments={[
          { value: 'buy', label: 'Achat' },
          { value: 'sell', label: 'Vente' },
        ]}
        value={side}
        onChange={setSide}
      />
      <View style={[styles.row, styles.wrap, { gap: spacing.xl }]}>
        <View style={column}>
          <TextField
            label="Quantité"
            value={quantity}
            onChangeText={(text) => setQuantity(normalizeDecimalInput(text))}
            keyboardType="decimal-pad"
            help="Nombre de parts, décimales acceptées."
          />
        </View>
        <View style={column}>
          <TextField
            label="Montant total"
            value={amount}
            onChangeText={(text) => setAmount(normalizeDecimalInput(text))}
            keyboardType="decimal-pad"
            error={
              DEMO_AMOUNT.test(amount) ? undefined : 'Saisissez un montant, par exemple 140,00.'
            }
          />
        </View>
        <View style={column}>
          <TextField label="Frais" value="0,00" disabled help="Champ désactivé." />
        </View>
        <View style={column}>
          <TextField label="Note" placeholder="Facultatif" />
        </View>
        <View style={column}>
          <Select
            label="Enveloppe"
            options={ENVELOPE_OPTIONS}
            value={envelope}
            onChange={setEnvelope}
          />
        </View>
        <View style={column}>
          <Select
            label="Enveloppe de destination"
            options={ENVELOPE_OPTIONS}
            value={emptyEnvelope}
            onChange={setEmptyEnvelope}
            error={emptyEnvelope ? undefined : 'Choisissez une enveloppe.'}
          />
        </View>
        <View style={column}>
          <Select
            label="Enveloppe (désactivée)"
            options={ENVELOPE_OPTIONS}
            value="cto"
            onChange={() => undefined}
            disabled
          />
        </View>
      </View>
      <View>
        <Checkbox label="Inclure les frais" checked={fees} onChange={setFees} />
        <Checkbox label="Case désactivée" checked={false} onChange={() => undefined} disabled />
        <Checkbox label="Case cochée désactivée" checked onChange={() => undefined} disabled />
      </View>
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

type FormatSample = { label: string; input: string; output: string | FormattedChange };

/** Fictitious data from the brief; no broker or issuer name. */
const FORMAT_SAMPLES: FormatSample[] = [
  { label: 'Montant', input: '4964.9', output: formatAmount('4964.9') },
  { label: 'Grand montant', input: '1234567.891', output: formatAmount('1234567.891') },
  { label: 'PEA', input: '3181.5', output: formatAmount('3181.5') },
  { label: 'Variation PEA', input: '319.5', output: formatAmountChange('319.5') },
  { label: 'Variation PEA en %', input: '11.2', output: formatPercentChange('11.2') },
  { label: 'CTO', input: '1161.4', output: formatAmount('1161.4') },
  { label: 'Variation CTO', input: '46.4', output: formatAmountChange('46.4') },
  { label: 'Variation CTO en %', input: '4.2', output: formatPercentChange('4.2') },
  { label: 'ETF Marchés émergents', input: '351', output: formatAmount('351') },
  { label: 'Variation', input: '-24', output: formatAmountChange('-24') },
  { label: 'Variation en %', input: '-6.4', output: formatPercentChange('-6.4') },
  { label: 'Arrondi de %', input: '8.4749', output: formatPercentChange('8.4749') },
  { label: 'Presque zéro', input: '-0.001', output: formatAmountChange('-0.001') },
  { label: 'Quantité', input: '120', output: formatQuantity('120') },
  { label: 'Quantité décimale', input: '12.50', output: formatQuantity('12.50') },
  { label: 'Clôture', input: '2026-12-23', output: formatCloseDate('2026-12-23') },
  {
    label: 'Ordre, heure d’hiver',
    input: '2026-12-07T08:12:00Z',
    output: formatOrderDateTime('2026-12-07T08:12:00Z'),
  },
  {
    label: 'Ordre, heure d’été',
    input: '2026-07-15T07:12:00Z',
    output: formatOrderDateTime('2026-07-15T07:12:00Z'),
  },
  {
    label: 'Ordre, minuit',
    input: '2026-12-31T23:00:00Z',
    output: formatOrderDateTime('2026-12-31T23:00:00Z'),
  },
  { label: 'Entrée invalide', input: 'abc', output: formatAmount('abc') },
];

const DIRECTION_COLORS = {
  up: 'positive',
  down: 'negative',
  flat: 'textSecondary',
} as const;

/**
 * Formatting samples, coloured by direction. The ChangeIndicator of the
 * "Affichage" section carries the same colours and the screen reader phrase.
 */
function FormattingDemo({ wide }: { wide: boolean }) {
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
      {FORMAT_SAMPLES.map((sample, index) => {
        const output = typeof sample.output === 'string' ? sample.output : sample.output.text;
        const color =
          typeof sample.output === 'string'
            ? 'textPrimary'
            : DIRECTION_COLORS[sample.output.direction];
        return (
          <View
            key={sample.label}
            style={[
              styles.row,
              {
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.lg,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.border,
              },
            ]}
          >
            <View style={{ flexShrink: 1, gap: 2 }}>
              <Text variant="label">{sample.label}</Text>
              <Text variant="caption">{sample.input}</Text>
            </View>
            <Text variant={wide ? 'section' : 'body'} color={color}>
              {output}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

// Fictitious data of the brief: no broker or issuer name.
const ENVELOPES = [
  {
    name: 'PEA',
    kind: 'Plan d’épargne en actions',
    value: '3181.5',
    change: '319.5',
    percent: '11.2',
  },
  { name: 'CTO', kind: 'Compte-titres ordinaire', value: '1161.4', change: '46.4', percent: '4.2' },
] as const;

const SHARES = [
  { name: 'ETF S&P 500', value: '1782', share: '35.9' },
  { name: 'ETF MSCI World', value: '1399.5', share: '28.2' },
  { name: 'ETF Nasdaq-100', value: '810.4', share: '16.3' },
  { name: 'ETF MSCI World (UC)', value: '622', share: '12.5' },
  { name: 'ETF Marchés émergents', value: '351', share: '7.1' },
] as const;

function shareLabel(share: string): string {
  // "35.9" → "35,9 %": a share is shown like a percentage, without sign.
  return `${share.replace('.', ',')}\u00A0%`;
}

function DisplayDemo({ wide }: { wide: boolean }) {
  const { spacing } = useTheme();
  const [opened, setOpened] = useState<string | null>(null);
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Variations (hausse, baisse, nulle, pourcentage seul)</Text>
        <View style={[styles.row, styles.wrap, { gap: spacing.lg, alignItems: 'center' }]}>
          <ChangeIndicator amount="387.9" percent="8.4749" />
          <ChangeIndicator amount="-24" percent="-6.4" />
          <ChangeIndicator amount="0" percent="0" />
          <ChangeIndicator percent="11.2" />
          <FreshnessIndicator closeDate="2026-12-23" />
        </View>
      </View>

      <View style={[wide ? [styles.row, { alignItems: 'flex-start' }] : null, { gap: spacing.lg }]}>
        <Card padded={false} style={wide ? styles.fill : null}>
          <List>
            {ENVELOPES.map((envelope) => (
              <ListItem
                key={envelope.name}
                title={envelope.name}
                subtitle={envelope.kind}
                value={formatAmount(envelope.value)}
                change={
                  <ChangeIndicator
                    amount={envelope.change}
                    percent={envelope.percent}
                    variant="caption"
                  />
                }
                onPress={() => setOpened(envelope.name)}
              />
            ))}
            <ListItem
              title="ETF Marchés émergents"
              subtitle={`${formatQuantity('12.50')} parts`}
              value={formatAmount('351')}
              change={<ChangeIndicator amount="-24" percent="-6.4" variant="caption" />}
            />
          </List>
        </Card>

        <Card style={wide ? styles.fill : null}>
          <View
            style={[
              styles.row,
              { justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
            ]}
          >
            <Text variant="section" style={styles.shrink}>
              Détail d’une position
            </Text>
            <Tag label="ETF" />
          </View>
          <KeyValueList
            items={[
              { label: 'Quantité', value: formatQuantity('12.5') },
              { label: 'Prix de revient unitaire', value: formatAmount('14') },
              { label: 'Montant investi', value: formatAmount('175') },
              { label: 'Dernier ordre', value: formatOrderDateTime('2026-12-07T08:12:00Z') },
            ]}
          />
        </Card>
      </View>
      <Text variant="caption" accessibilityLiveRegion="polite">
        {opened ? `Ligne ouverte : ${opened}` : 'Les lignes PEA et CTO s’ouvrent au toucher.'}
      </Text>

      <Card>
        <Text variant="section">Répartition par actif</Text>
        <View style={{ gap: spacing.md, marginTop: spacing.md }}>
          {SHARES.map((item) => (
            <View key={item.name} style={{ gap: spacing.xs }}>
              <View style={[styles.row, { justifyContent: 'space-between', gap: spacing.md }]}>
                <Text variant="body" style={styles.shrink}>
                  {item.name}
                </Text>
                <Text variant="body">{shareLabel(item.share)}</Text>
              </View>
              <ShareBar percent={item.share} />
              <Text variant="caption">{formatAmount(item.value)}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Étiquettes</Text>
        <View style={[styles.row, styles.wrap, { gap: spacing.sm }]}>
          <Tag label="ETF" />
          <Tag label="PEA" />
          <Tag label="Assurance-vie" />
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Tuiles d’ajout (normale, désactivée)</Text>
        <AddTile label="Ajouter une enveloppe" onPress={() => setOpened('Ajouter une enveloppe')} />
        <AddTile label="Ajouter une enveloppe" disabled />
      </View>
    </View>
  );
}

function FeedbackDemo({ wide }: { wide: boolean }) {
  const { spacing } = useTheme();
  const [period, setPeriod] = useState<Period>('1Y');
  const [menuOpen, setMenuOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [retries, setRetries] = useState(0);
  const [amount, setAmount] = useState('');
  const menuAnchor = useRef<HostInstance>(null);

  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Sélecteur de période (358 points de large au plus)</Text>
        <View style={{ maxWidth: 358 }}>
          <PeriodSelector value={period} onChange={setPeriod} />
        </View>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Menu et feuille</Text>
        <View style={[styles.row, styles.wrap, { gap: spacing.md, alignItems: 'center' }]}>
          <IconButton
            ref={menuAnchor}
            icon={Ellipsis}
            accessibilityLabel="Actions de l’ordre"
            bordered
            onPress={() => setMenuOpen(true)}
          />
          <Button label="Ouvrir la feuille" onPress={() => setSheetOpen(true)} />
        </View>
        <Text variant="caption" accessibilityLiveRegion="polite">
          {lastAction ? `Dernière action : ${lastAction}` : 'Aucune action choisie.'}
        </Text>
        <Menu
          visible={menuOpen}
          anchorRef={menuAnchor}
          onClose={() => setMenuOpen(false)}
          accessibilityLabel="Actions de l’ordre"
          items={[
            { label: 'Modifier', icon: Pencil, onPress: () => setLastAction('Modifier') },
            { label: 'Supprimer', icon: Trash, onPress: () => setLastAction('Supprimer') },
          ]}
        />
        <Sheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          title="Nouvel ordre"
          footer={
            <View style={[styles.row, { gap: spacing.md, justifyContent: 'flex-end' }]}>
              <Button label="Annuler" variant="secondary" onPress={() => setSheetOpen(false)} />
              <Button
                label="Enregistrer"
                onPress={() => {
                  setSheetOpen(false);
                  setConfirmation('Ordre enregistré.');
                }}
              />
            </View>
          }
        >
          <Text color="textSecondary">
            Une feuille en bas de l’écran sur téléphone, une fenêtre centrée dès 640 points. Le
            clavier ne doit pas masquer le champ.
          </Text>
          <TextField
            label="Montant total"
            value={amount}
            onChangeText={(text) => setAmount(normalizeDecimalInput(text))}
            keyboardType="decimal-pad"
            placeholder="140,00"
          />
          <TextField label="Note" placeholder="Facultatif" />
        </Sheet>
        {confirmation ? <ConfirmationMessage message={confirmation} /> : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label">Bandeaux</Text>
        <AlertBanner
          title="Symbole à vérifier."
          message="Le dernier cours de cet actif n’a pas pu être rattaché."
        />
        <NetworkErrorBanner onRetry={() => setRetries((count) => count + 1)} />
        <NetworkErrorBanner />
        <Text variant="caption" accessibilityLiveRegion="polite">
          Nouvelles tentatives : {retries}
        </Text>
      </View>

      <View style={[wide ? [styles.row, { alignItems: 'flex-start' }] : null, { gap: spacing.lg }]}>
        <Card style={wide ? styles.fill : null}>
          <EmptyState
            icon={Inbox}
            title="Aucun ordre"
            text="Ajoutez votre premier achat pour suivre la valeur de cette enveloppe."
            action={{ label: 'Ajouter un ordre', onPress: () => setSheetOpen(true) }}
          />
        </Card>

        <Card style={wide ? styles.fill : null}>
          <View
            style={[
              styles.row,
              { justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
            ]}
          >
            <Text variant="section">Chargement</Text>
            <Button
              label={loading ? 'Afficher les données' : 'Recharger'}
              variant="secondary"
              onPress={() => setLoading((value) => !value)}
            />
          </View>
          {loading ? (
            <View
              accessible
              accessibilityLabel="Chargement des enveloppes"
              style={{ gap: spacing.md, marginTop: spacing.lg }}
            >
              <Skeleton width="40%" height={14} />
              <Skeleton width="70%" height={28} />
              <Skeleton width="55%" height={14} />
              <Skeleton width="100%" height={56} borderRadius={12} />
            </View>
          ) : (
            <View style={{ gap: spacing.xs, marginTop: spacing.lg }}>
              <Text variant="caption">Valeur des enveloppes</Text>
              <Text variant="title">{formatAmount('4342.9')}</Text>
              <ChangeIndicator amount="365.9" percent="9.2" />
            </View>
          )}
        </Card>
      </View>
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
  shrink: { flexShrink: 1 },
});
