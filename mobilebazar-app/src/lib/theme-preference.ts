import AsyncStorage from '@react-native-async-storage/async-storage'
import { Appearance } from 'react-native'

export type ThemeMode = 'system' | 'light' | 'dark'

const THEME_STORAGE_KEY = 'mb_theme_mode'

export async function loadThemePreference(): Promise<ThemeMode> {
  try {
    const saved = await AsyncStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      applyThemeMode(saved)
      return saved
    }
  } catch {}
  return 'system'
}

export async function saveThemePreference(mode: ThemeMode): Promise<void> {
  applyThemeMode(mode)
  try {
    await AsyncStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {}
}

export function applyThemeMode(mode: ThemeMode): void {
  try {
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode)
  } catch {}
}
