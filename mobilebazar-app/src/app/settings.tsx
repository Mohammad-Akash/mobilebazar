import { useEffect, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { loadThemePreference, saveThemePreference, type ThemeMode } from '@/lib/theme-preference'

export default function SettingsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light
  const [themeMode, setThemeMode] = useState<ThemeMode>('system')

  useEffect(() => {
    loadThemePreference().then(setThemeMode)
  }, [])

  const handleThemeChange = async (mode: ThemeMode) => {
    setThemeMode(mode)
    await saveThemePreference(mode)
  }

  const rows: Array<{
    title: string
    sub: string
    icon: keyof typeof Ionicons.glyphMap
    onPress: () => void
  }> = [
    {
      title: 'Seller Profile & Phone',
      sub: 'Update your name, city, and WhatsApp contact number',
      icon: 'person-outline',
      onPress: () => router.push('/edit-profile'),
    },
    {
      title: 'Phone Verification (SMS OTP)',
      sub: 'Verify your number to unlock Verified Seller badge',
      icon: 'shield-checkmark-outline',
      onPress: () => router.push('/verification'),
    },
    {
      title: 'Saved Smartphones',
      sub: 'View and compare your favorite phone listings',
      icon: 'heart-outline',
      onPress: () => router.push('/favorites'),
    },
    {
      title: 'Marketplace Rules',
      sub: 'Smartphones only · 0% commission · No spam',
      icon: 'document-text-outline',
      onPress: () =>
        Alert.alert(
          'Marketplace Rules',
          '1. Only genuine smartphones & tablets.\n2. Mention exact PTA status and battery health.\n3. Inspect hardware in person before paying.'
        ),
    },
  ]

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.pageTitle, { color: palette.text }]}>Settings &amp; Info</Text>
        <Text style={[styles.pageSub, { color: palette.textSecondary }]}>
          Manage your MobileBazar appearance, verification, and safety guidelines.
        </Text>

        {/* Appearance / Dark Mode Selector */}
        <View
          style={[
            styles.themeCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.themeHead}>
            <Ionicons
              name={colorScheme === 'dark' ? 'moon' : 'sunny'}
              size={18}
              color={BrandColors.primary}
            />
            <Text style={[styles.themeTitle, { color: palette.text }]}>Appearance (Dark Mode)</Text>
          </View>

          <View style={styles.themeBtnRow}>
            {(
              [
                { id: 'system', label: 'System', icon: 'phone-portrait-outline' },
                { id: 'light', label: 'Light', icon: 'sunny-outline' },
                { id: 'dark', label: 'Dark', icon: 'moon-outline' },
              ] as const
            ).map((opt) => {
              const active = themeMode === opt.id
              return (
                <TouchableOpacity
                  key={opt.id}
                  onPress={() => handleThemeChange(opt.id)}
                  style={[
                    styles.themeOptBtn,
                    {
                      backgroundColor: active ? BrandColors.primary : palette.background,
                      borderColor: active ? BrandColors.primary : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={15}
                    color={active ? '#FFFFFF' : palette.textSecondary}
                  />
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: active ? '#FFFFFF' : palette.text,
                    }}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>
        </View>

        {/* Menu Rows */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          {rows.map((row, idx) => (
            <TouchableOpacity
              key={row.title}
              activeOpacity={0.8}
              onPress={row.onPress}
              style={[
                styles.rowItem,
                idx < rows.length - 1 && { borderBottomWidth: 1, borderBottomColor: palette.border },
              ]}
            >
              <View style={[styles.iconBox, { backgroundColor: palette.background }]}>
                <Ionicons name={row.icon} size={18} color={BrandColors.primary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.rowTitle, { color: palette.text }]}>{row.title}</Text>
                <Text style={[styles.rowSub, { color: palette.textSecondary }]}>{row.sub}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
            </TouchableOpacity>
          ))}
        </View>

        <Text style={[styles.versionText, { color: palette.textSecondary }]}>
          MobileBazar App · v1.0.0
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  pageTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.4 },
  pageSub: { fontSize: 12, marginBottom: 4 },
  themeCard: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 12 },
  themeHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  themeTitle: { fontSize: 14, fontWeight: '800' },
  themeBtnRow: { flexDirection: 'row', gap: 8 },
  themeOptBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  card: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  rowItem: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { fontSize: 14, fontWeight: '800' },
  rowSub: { fontSize: 11 },
  versionText: { textAlign: 'center', fontSize: 11, marginTop: 12 },
})
