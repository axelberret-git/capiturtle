import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';

import { interFamilies, ThemeProvider, useTheme } from '../theme';

// Kept until the font and the theme preference are ready: no flash in the wrong theme.
SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** Past this delay, start anyway with the system font rather than keep the splash screen. */
const FONT_TIMEOUT_MS = 4_000;

export default function RootLayout() {
  // Each weight imported on its own: the package root would bundle all 18 faces.
  const [interLoaded, fontError] = useFonts({
    [interFamilies.regular]: Inter_400Regular,
    [interFamilies.medium]: Inter_500Medium,
    [interFamilies.semiBold]: Inter_600SemiBold,
  });
  const [fontTimedOut, setFontTimedOut] = useState(false);

  useEffect(() => {
    if (fontError) console.warn('Inter could not be loaded, using the system font', fontError);
  }, [fontError]);

  useEffect(() => {
    const timer = setTimeout(() => setFontTimedOut(true), FONT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <ThemeProvider interLoaded={interLoaded}>
      <ThemedRoot fontsSettled={interLoaded || fontError !== null || fontTimedOut} />
    </ThemeProvider>
  );
}

function ThemedRoot({ fontsSettled }: { fontsSettled: boolean }) {
  const { colors, scheme, preferenceLoaded } = useTheme();
  const ready = fontsSettled && preferenceLoaded;

  // Native background (seen behind screens and during transitions) follows the theme.
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => undefined);
  }, [colors.background]);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => undefined);
  }, [ready]);

  if (!ready) return null;

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      />
    </>
  );
}
