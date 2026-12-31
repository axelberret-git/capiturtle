// Internal building blocks of open lists: the Select list and the Menu.
// Not components of the design system on their own.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type { HostInstance } from 'react-native';

import { PRESSED_OPACITY } from './Button';
import { useFocusRing } from './focus';
import { Icon } from './Icon';
import type { LucideIcon } from './Icon';
import { measureInWindow } from './measure';
import type { Frame } from './measure';
import { Text } from './Text';
import { useTheme } from '../theme';

/** Gap between the anchor and the list, and the margin kept to the screen edges. */
const GAP = 4;
const EDGE = 16;
/** Below this room under the anchor, the list opens above it if there is more room there. */
const MIN_ROOM_BELOW = 200;

export interface PopoverProps {
  visible: boolean;
  /** The element the list opens from; the focus returns to it on close. */
  anchorRef: RefObject<HostInstance | null>;
  onClose(): void;
  accessibilityLabel: string;
  children: ReactNode;
}

/**
 * A list opened over the screen, under its anchor: at least 240 wide, 6 inside,
 * radius 12, border and the menu shadow. Closes on a press outside, Escape
 * (web) and the Android back button.
 */
export function Popover({
  visible,
  anchorRef,
  onClose,
  accessibilityLabel,
  children,
}: PopoverProps) {
  const { colors, radius, menuShadow } = useTheme();
  const window = useWindowDimensions();
  const [frame, setFrame] = useState<Frame | null>(null);
  const wasVisible = useRef(false);

  useEffect(() => {
    if (visible) {
      measureInWindow(anchorRef.current, setFrame);
    } else if (wasVisible.current) {
      setFrame(null);
      // Back to where the user was (keyboard users on the web).
      anchorRef.current?.focus();
    }
    wasVisible.current = visible;
  }, [visible, anchorRef]);

  const width = Math.min(Math.max(frame?.width ?? 0, 240), window.width - 2 * EDGE);
  const left = frame ? Math.max(EDGE, Math.min(frame.x, window.width - width - EDGE)) : EDGE;
  const roomBelow = frame ? window.height - (frame.y + frame.height + GAP) - EDGE : 0;
  const roomAbove = frame ? frame.y - GAP - EDGE : 0;
  const above = roomBelow < MIN_ROOM_BELOW && roomAbove > roomBelow;
  const position = frame
    ? above
      ? { bottom: window.height - frame.y + GAP, maxHeight: roomAbove }
      : { top: frame.y + frame.height + GAP, maxHeight: roomBelow }
    : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fermer la liste"
        focusable={false}
      />
      {position ? (
        <View
          accessibilityRole="menu"
          accessibilityLabel={accessibilityLabel}
          style={[
            menuShadow,
            {
              position: 'absolute',
              left,
              width,
              ...position,
              padding: 6,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            },
          ]}
        >
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

export interface PopoverItemProps {
  label: string;
  onPress(): void;
  /** Current choice: highlighted and announced as selected. */
  selected?: boolean;
  /** Receives the focus when the list opens (web keyboard use). */
  autoFocus?: boolean;
  accessibilityRole?: 'menuitem' | 'radio';
  /** Menus only: an icon of 20 before the label. */
  icon?: LucideIcon | undefined;
}

/** A 44-high row, radius 8; active or hovered: `surfaceSelected`. */
export function PopoverItem({
  label,
  onPress,
  selected = false,
  autoFocus = false,
  accessibilityRole = 'menuitem',
  icon,
}: PopoverItemProps) {
  const { colors, radius, spacing, touchTarget, icon: iconSizes } = useTheme();
  const focus = useFocusRing();
  const ref = useRef<HostInstance>(null);

  useEffect(() => {
    if (autoFocus && Platform.OS === 'web') ref.current?.focus();
  }, [autoFocus]);

  return (
    <Pressable
      ref={ref}
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        selected,
        checked: accessibilityRole === 'radio' ? selected : undefined,
      }}
      onPress={onPress}
      onFocus={focus.onFocus}
      onBlur={focus.onBlur}
      style={(state) => {
        // `hovered` exists on the web only.
        const hovered = 'hovered' in state && state.hovered === true;
        return [
          {
            minHeight: touchTarget,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.md,
            borderRadius: radius.md,
            backgroundColor:
              selected || hovered || focus.focusVisible ? colors.surfaceSelected : 'transparent',
            opacity: state.pressed ? PRESSED_OPACITY : 1,
          },
        ];
      }}
    >
      {icon ? <Icon icon={icon} size={iconSizes.sizeSmall} /> : null}
      <Text variant="body">{label}</Text>
    </Pressable>
  );
}
