import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface AdminAdRow {
  id: string
  title: string
  price: number
  status: string
  is_featured: boolean | null
}

export default function AdminAdsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<AdminAdRow[]>([])
  const [loading, setLoading] = useState(true)

  const loadAds = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('ads')
        .select('id, title, price, status, is_featured')
        .order('created_at', { ascending: false })
        .limit(40)
      setAds((data as AdminAdRow[]) || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAds()
  }, [loadAds])

  const toggleFeatured = async (ad: AdminAdRow) => {
    const next = !ad.is_featured
    await supabase.from('ads').update({ is_featured: next }).eq('id', ad.id)
    setAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, is_featured: next } : a)))
  }

  const removeAd = (adId: string) => {
    Alert.alert('Remove Ad?', 'Delete this listing permanently?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('ads').delete().eq('id', adId)
          setAds((prev) => prev.filter((a) => a.id !== adId))
        },
      },
    ])
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backText, { color: palette.text }]}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: palette.text }]}>Moderate Ads</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={ads}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                {item.title}
              </Text>
              <Text style={[styles.meta, { color: palette.textSecondary }]}>
                {formatPrice(item.price)} · {item.status.toUpperCase()}
              </Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  onPress={() => toggleFeatured(item)}
                  style={[
                    styles.btn,
                    {
                      borderColor: item.is_featured ? BrandColors.primary : palette.border,
                    },
                  ]}
                >
                  <Text style={{ color: BrandColors.primaryLight, fontSize: 12, fontWeight: '700' }}>
                    {item.is_featured ? '★ Featured' : 'Feature'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => removeAd(item.id)}
                  style={[styles.btn, { borderColor: '#E45858' }]}
                >
                  <Text style={{ color: '#E45858', fontSize: 12, fontWeight: '700' }}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 52,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backText: { fontSize: 14, fontWeight: '700' },
  headerTitle: { fontSize: 16, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, gap: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  title: { fontSize: 14, fontWeight: '800' },
  meta: { fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
})
