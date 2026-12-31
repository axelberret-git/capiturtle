import { APP_NAME, APP_SLOGAN } from '@capiturtle/shared';
import { Link } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Text } from '../components/Text';
import { useTheme } from '../theme';

export default function HomeScreen() {
  const { colors, spacing, touchTarget } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Text variant="display">{APP_NAME}</Text>
      <Text color="accentText" style={{ marginTop: spacing.sm }}>
        {APP_SLOGAN}
      </Text>
      {/* Development only: the constant __DEV__ removes this link from production builds. */}
      {__DEV__ ? (
        <Link
          href="/design-system"
          style={{ marginTop: spacing.xxxl, minHeight: touchTarget, paddingVertical: spacing.md }}
        >
          <Text variant="label" color="accentText">
            Design system (développement)
          </Text>
        </Link>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
