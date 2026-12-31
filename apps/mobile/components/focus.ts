import { useCallback, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import type { ViewStyle } from 'react-native';

import { useTheme } from '../theme';

// Web only: a focus reached with the keyboard shows the ring, one given by a
// mouse click or a touch does not (the behaviour of CSS :focus-visible).
let keyboardModality = false;

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      if (!event.metaKey && !event.altKey && !event.ctrlKey) keyboardModality = true;
    },
    true,
  );
  document.addEventListener('pointerdown', () => (keyboardModality = false), true);
}

interface FocusRingOptions {
  /** Text fields show the ring on any focus, as browsers do for inputs. */
  always?: boolean;
}

/**
 * The keyboard focus ring: 2 px, 2 px away from the element, in the `focus`
 * colour. Spread the handlers on the focusable element and add `ringStyle`.
 */
export function useFocusRing({ always = false }: FocusRingOptions = {}) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);

  const onFocus = useCallback(() => {
    setVisible(Platform.OS === 'web' && (always || keyboardModality));
  }, [always]);
  const onBlur = useCallback(() => setVisible(false), []);

  const ringStyle = useMemo<ViewStyle | null>(
    () =>
      visible
        ? { outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2, outlineColor: colors.focus }
        : null,
    [visible, colors.focus],
  );

  return { onFocus, onBlur, ringStyle, focusVisible: visible };
}
