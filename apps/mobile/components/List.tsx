import { Children, isValidElement } from 'react';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { PRESSED_OPACITY } from './Button';
import { useFocusRing } from './focus';
import { Text } from './Text';
import { useTheme } from '../theme';

/** Rows separated by a 1 line, none above the first. */
export function List({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View>
      {rows.map((row, index) => (
        <View
          key={row.key ?? index}
          style={index === 0 ? null : { borderTopWidth: 1, borderTopColor: colors.border }}
        >
          {row}
        </View>
      ))}
    </View>
  );
}

export interface ListItemProps {
  title: string;
  subtitle?: string;
  /** Right column, first line: an amount, a share. */
  value?: string;
  /** Right column, second line: usually a ChangeIndicator. */
  change?: ReactNode;
  /** A row that opens something is a button. */
  onPress?(): void;
}

/** 12 × 16 inside: title and subtitle on the left, value and change on the right. */
export function ListItem({ title, subtitle, value, change, onPress }: ListItemProps) {
  const { colors, spacing } = useTheme();
  const focus = useFocusRing();
  const content = (
    <>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text variant="body">{title}</Text>
        {subtitle ? <Text variant="caption">{subtitle}</Text> : null}
      </View>
      {value !== undefined || change ? (
        <View style={{ alignItems: 'flex-end', gap: 2 }}>
          {value !== undefined ? <Text variant="body">{value}</Text> : null}
          {change}
        </View>
      ) : null}
    </>
  );
  const layout = {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 44,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  } as const;

  if (!onPress) {
    // One stop for a screen reader: the row is read as a whole.
    return (
      <View accessible style={layout}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={(state) => [
        layout,
        {
          // `hovered` exists on the web only.
          backgroundColor:
            'hovered' in state && state.hovered === true ? colors.surfaceSelected : 'transparent',
          opacity: state.pressed ? PRESSED_OPACITY : 1,
        },
        focus.ringStyle,
      ]}
    >
      {content}
    </Pressable>
  );
}

export interface KeyValue {
  label: string;
  value: string;
}

/** Label 14 / 400 in `textSecondary` on the left, value 14 / 500 on the right, separators. */
export function KeyValueList({ items }: { items: readonly KeyValue[] }) {
  const { colors, spacing } = useTheme();
  return (
    <View>
      {items.map((item, index) => (
        <View
          key={item.label}
          accessible
          accessibilityLabel={`${item.label} : ${item.value}`}
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            gap: spacing.md,
            paddingVertical: spacing.md,
            borderTopWidth: index === 0 ? 0 : 1,
            borderTopColor: colors.border,
          }}
        >
          <Text variant="label" weight="regular" color="textSecondary" style={{ flexShrink: 1 }}>
            {item.label}
          </Text>
          <Text variant="label">{item.value}</Text>
        </View>
      ))}
    </View>
  );
}
