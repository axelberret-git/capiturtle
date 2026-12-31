import { formatCloseDate } from '../format';
import { Text } from './Text';

/** "Clôture du 23/12" in `caption`: the date of the last close shown. */
export function FreshnessIndicator({ closeDate }: { closeDate: string }) {
  return <Text variant="caption">{formatCloseDate(closeDate)}</Text>;
}
