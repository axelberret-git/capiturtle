import type { RefObject } from 'react';
import type { HostInstance } from 'react-native';

import type { LucideIcon } from './Icon';
import { Popover, PopoverItem } from './Popover';

export interface MenuItem {
  label: string;
  onPress(): void;
  icon?: LucideIcon;
}

export interface MenuProps {
  visible: boolean;
  /** The button that opens the menu; the focus returns to it on close. */
  anchorRef: RefObject<HostInstance | null>;
  onClose(): void;
  accessibilityLabel: string;
  items: readonly MenuItem[];
}

/**
 * Actions under a button ("Modifier", "Supprimer"): at least 240 wide, 6
 * inside, radius 12, border and shadow; 44-high rows. Closes on a choice, a
 * press outside, Escape (web) and the Android back button.
 */
export function Menu({ visible, anchorRef, onClose, accessibilityLabel, items }: MenuProps) {
  return (
    <Popover
      visible={visible}
      anchorRef={anchorRef}
      onClose={onClose}
      accessibilityLabel={accessibilityLabel}
    >
      {items.map((item, index) => (
        <PopoverItem
          key={item.label}
          label={item.label}
          icon={item.icon}
          autoFocus={index === 0}
          onPress={() => {
            onClose();
            item.onPress();
          }}
        />
      ))}
    </Popover>
  );
}
