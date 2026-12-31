import { Redirect } from 'expo-router';
import type { ComponentType } from 'react';

import type { DesignSystemScreen as Screen } from '../dev/design-system/DesignSystemScreen';

// Development only. With __DEV__ false, Metro folds this expression to null before
// collecting dependencies: the screen and its texts are not in production bundles.
// The route itself stays (Expo Router bundles every file of app/) and redirects home.
const DesignSystemScreen: ComponentType | null = __DEV__
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- a static import would always bundle the screen
    (require('../dev/design-system/DesignSystemScreen') as { DesignSystemScreen: typeof Screen })
      .DesignSystemScreen
  : null;

export default function DesignSystemRoute() {
  if (!DesignSystemScreen) return <Redirect href="/" />;
  return <DesignSystemScreen />;
}
