import { useEffect } from 'react'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { useColorScheme } from 'react-native'

import { AnimatedSplashOverlay } from '@/components/animated-icon'
import { loadThemePreference } from '@/lib/theme-preference'

SplashScreen.preventAutoHideAsync()

export default function RootLayout() {
  const colorScheme = useColorScheme()

  useEffect(() => {
    loadThemePreference()
  }, [])
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AnimatedSplashOverlay />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="ad/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="manage-ads" options={{ presentation: 'card' }} />
        <Stack.Screen name="edit-ad/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="report-ad" options={{ presentation: 'modal' }} />
        <Stack.Screen name="chat/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="post-ad" options={{ presentation: 'modal' }} />
        <Stack.Screen name="post-ad-success" options={{ presentation: 'card' }} />
        <Stack.Screen name="dashboard" options={{ presentation: 'card' }} />
        <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="favorites" options={{ presentation: 'card' }} />
        <Stack.Screen name="locations" options={{ presentation: 'card' }} />
        <Stack.Screen name="listings" options={{ presentation: 'card' }} />
        <Stack.Screen name="model-listings" options={{ presentation: 'card' }} />
        <Stack.Screen name="seller/[id]" options={{ presentation: 'card' }} />
        <Stack.Screen name="notifications" options={{ presentation: 'card' }} />
        <Stack.Screen name="settings" options={{ presentation: 'card' }} />
        <Stack.Screen name="verification" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin-reports" options={{ presentation: 'card' }} />
        <Stack.Screen name="admin-ads" options={{ presentation: 'card' }} />
        <Stack.Screen name="auth" options={{ presentation: 'modal' }} />
        <Stack.Screen name="forgot-password" options={{ presentation: 'modal' }} />
      </Stack>
    </ThemeProvider>
  )
}
