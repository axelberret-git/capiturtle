import { formatAmountChange, formatPercentChange, speakChange } from '../format';
import type { FormattedChange } from '../format';
import type { TextVariant } from '../theme';
import { Text } from './Text';

const DIRECTION_COLORS = {
  up: 'positive',
  down: 'negative',
  flat: 'textSecondary',
} as const;

export interface ChangeIndicatorProps {
  /** A change in euros, as an exact decimal string ("387.9"). */
  amount?: string;
  /** A change already in percent ("8.4749" means 8.4749 %). */
  percent?: string;
  variant?: TextVariant;
}

/**
 * "+387,90 € (+8,5 %)", "−24,00 €" or "+8,5 %". Always a sign besides the
 * colour; each part is signed on its own rounded value, and the colour follows
 * the euros (the percentage when shown alone). Zero: no sign, `textSecondary`.
 * Read as one sentence: "en hausse de 387,90 euros, soit 8,5 %".
 */
export function ChangeIndicator({ amount, percent, variant = 'body' }: ChangeIndicatorProps) {
  const amountChange = amount === undefined ? undefined : formatAmountChange(amount);
  const percentChange = percent === undefined ? undefined : formatPercentChange(percent);
  const lead: FormattedChange | undefined = amountChange ?? percentChange;
  if (!lead) return null;

  const text =
    amountChange && percentChange ? `${amountChange.text} (${percentChange.text})` : lead.text;
  return (
    <Text
      variant={variant}
      color={DIRECTION_COLORS[lead.direction]}
      accessibilityLabel={speakChange(amountChange, percentChange)}
    >
      {text}
    </Text>
  );
}
