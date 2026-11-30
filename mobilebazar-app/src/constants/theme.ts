/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const BrandColors = {
  primary: '#7657FF',
  primaryHover: '#6343ED',
  primaryLight: '#8A6FFF',
  success: '#159B72',
  featured: '#C7F36B',
} as const;

export const Colors = {
  light: {
    text: '#17152B',
    background: '#F7F6F2',
    card: '#FFFFFF',
    border: '#E9E7EF',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E9E7EF',
    textSecondary: '#77758A',
  },
  dark: {
    text: '#F7F6F2',
    background: '#0E0D1A',
    card: '#17152B',
    border: '#2D2947',
    backgroundElement: '#17152B',
    backgroundSelected: '#211E38',
    textSecondary: '#9B98B2',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
