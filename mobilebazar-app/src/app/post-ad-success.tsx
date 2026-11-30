import { StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'

export default function PostAdSuccessScreen() {
  const { id, title } = useLocalSearchParams<{ id?: string; title?: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <View style={styles.checkBadge}>
          <Text style={styles.checkIcon}>✓</Text>
        </View>

        <Text style={[styles.kicker, { color: BrandColors.success }]}>LISTING PUBLISHED</Text>
        <Text style={[styles.title, { color: palette.text }]}>Your Ad is Live!</Text>
        <Text style={[styles.sub, { color: palette.textSecondary }]}>
          {title
            ? `"${title}" is now visible to smartphone buyers across Pakistan.`
            : 'Your smartphone listing is now live on MobileBazar.'}
        </Text>

        <View style={styles.btnGroup}>
          {id ? (
            <TouchableOpacity
              onPress={() => router.replace({ pathname: '/ad/[id]', params: { id } })}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryText}>View My Listing</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => router.replace('/')}
            style={[styles.secondaryBtn, { borderColor: palette.border }]}
          >
            <Text style={[styles.secondaryText, { color: palette.text }]}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 20 },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 10,
  },
  checkBadge: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: 'rgba(21,155,114,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  checkIcon: { color: BrandColors.success, fontSize: 30, fontWeight: '900' },
  kicker: { fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  title: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  sub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  btnGroup: { width: '100%', gap: 10, marginTop: 10 },
  primaryBtn: {
    backgroundColor: BrandColors.primary,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 14, fontWeight: '700' },
})
