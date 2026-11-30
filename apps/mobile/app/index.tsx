import { APP_NAME, APP_SLOGAN } from '@capiturtle/shared';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{APP_NAME}</Text>
      <Text style={styles.slogan}>{APP_SLOGAN}</Text>
      <StatusBar style="auto" />
    </View>
  );
}

// Temporary styles: the design system (CAP-11) will provide the theme tokens.
const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7F4EE',
  },
  title: {
    fontSize: 32,
    fontWeight: '600',
    color: '#0F2A44',
  },
  slogan: {
    marginTop: 8,
    fontSize: 16,
    color: '#8A5E1A',
  },
});
