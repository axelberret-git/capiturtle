import X from 'lucide-react-native/icons/x';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from './Button';
import { motion, useNativeDriver, useReducedMotion } from './motion';
import { Text } from './Text';
import { breakpoints, useTheme } from '../theme';

export interface SheetProps {
  visible: boolean;
  onClose(): void;
  /** Shown at the top and read as the window's name. */
  title: string;
  children: ReactNode;
  /** Actions kept visible under the scrolling content ("Enregistrer"). */
  footer?: ReactNode;
}

/**
 * One adaptive component. Under 640: a sheet at the bottom, top corners 16,
 * limited height, scrolling content. From 640: a centred window, 480 to 520
 * wide, radius 16. `background` panel over the `scrim`. Closes with its
 * button, a press on the scrim, the Android back button and Escape (web).
 * The focus stays inside (modal), and the keyboard does not cover fields.
 */
export function Sheet({ visible, onClose, title, children, footer }: SheetProps) {
  const { colors, spacing, radius } = useTheme();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const dialog = window.width >= breakpoints.dialog;

  // Stays mounted while the closing animation plays.
  const [mounted, setMounted] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));

  // Opening mounts at once; without animation, closing unmounts at once too.
  if (visible && !mounted) setMounted(true);
  if (!visible && mounted && reducedMotion) setMounted(false);

  useEffect(() => {
    if (!mounted) return;
    if (reducedMotion) {
      progress.setValue(visible ? 1 : 0);
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? motion.enter : motion.exit,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
    return () => animation.stop();
  }, [visible, mounted, reducedMotion, progress]);

  const panelMotion = dialog
    ? {
        opacity: progress,
        transform: [
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
        ],
      }
    : {
        transform: [
          {
            translateY: progress.interpolate({
              inputRange: [0, 1],
              outputRange: [window.height * 0.5, 0],
            }),
          },
        ],
      };

  const panelShape = dialog
    ? {
        width: Math.min(Math.max(window.width - 160, 480), 520),
        maxHeight: window.height - 2 * spacing.xxl,
        borderRadius: radius.xl,
        borderWidth: 1,
      }
    : {
        maxHeight: (window.height - insets.top) * 0.9,
        borderTopLeftRadius: radius.xl,
        borderTopRightRadius: radius.xl,
        borderWidth: 1,
        borderBottomWidth: 0,
      };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.fill,
          dialog ? { justifyContent: 'center', alignItems: 'center' } : styles.bottom,
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: progress }]}>
          <Pressable
            testID="sheet-scrim"
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim }]}
            onPress={onClose}
            // The close button is the accessible way out: the scrim is not a stop.
            accessible={false}
            importantForAccessibility="no"
            focusable={false}
          />
        </Animated.View>

        <Animated.View
          accessibilityViewIsModal
          accessibilityLabel={title}
          role="dialog"
          aria-modal
          style={[
            panelShape,
            { backgroundColor: colors.background, borderColor: colors.border, overflow: 'hidden' },
            panelMotion,
          ]}
        >
          <View
            style={[
              styles.header,
              { paddingLeft: spacing.xl, paddingRight: spacing.sm, paddingTop: spacing.sm },
            ]}
          >
            <Text variant="heading" accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <IconButton icon={X} accessibilityLabel="Fermer" onPress={onClose} />
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              paddingHorizontal: spacing.xl,
              paddingTop: spacing.sm,
              paddingBottom: footer ? spacing.lg : spacing.xl + (dialog ? 0 : insets.bottom),
              gap: spacing.lg,
            }}
          >
            {children}
          </ScrollView>
          {footer ? (
            <View
              style={{
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.md,
                paddingBottom: spacing.xl + (dialog ? 0 : insets.bottom),
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              {footer}
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bottom: { justifyContent: 'flex-end' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1 },
});
