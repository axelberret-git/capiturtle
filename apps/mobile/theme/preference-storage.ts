import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Where device preferences are kept. AsyncStorage for now, because the app runs
 * in Expo Go; MMKV, the stack's target, will replace it with CAP-47 without
 * changing this interface.
 */
export interface PreferenceStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export const THEME_PREFERENCE_KEY = 'capiturtle.theme-preference';

export const asyncPreferenceStorage: PreferenceStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  setItem: (key, value) => AsyncStorage.setItem(key, value),
};
