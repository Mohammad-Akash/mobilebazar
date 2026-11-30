import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AdCard } from '@/components/AdCard'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

export default function ModelListingsScreen() {
  const { modelName, brandName } = useLocalSearchParams<{
    modelName?: string
    brandName?: string
  }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ActiveAd[]>([])
  const [loading, setLoading] = useState(true)

  const loadModelAds = useCallback(async () => {
    try {
      let query = supabase
        .from('active_ads_view')
        .select(
          'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
        )
        .order('price', { ascending: true })
        .limit(40)

      if (modelName) {
        query = query.ilike('title', `%${modelName}%`)
      } else if (brandName) {
        query = query.ilike('brand_name', `%${brandName}%`)
      }

      const { data } = await query
      setAds((data as ActiveAd[]) || [])
    } finally {
      setLoading(false)
    }
  }, [modelName, brandName])

  useEffect(() => {
    loadModelAds()
  }, [loadModelAds])

  const prices = ads.map((a) => Number(a.price || 0)).filter((p) => p > 0)
  const minPrice = prices.length ? Math.min(...prices) : 0
  const maxPrice = prices.length ? Math.max(...prices) : 0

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
        <Text numberOfLines={1} style={[styles.headerTitle, { color: palette.text }]}>
          {modelName || brandName || 'Model Market'}
        </Text>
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
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
          ListHeaderComponent={
            <View
              style={[
                styles.rangeCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.rangeKicker, { color: BrandColors.primaryLight }]}>
                MARKET PRICE RANGE
              </Text>
              <Text style={[styles.rangeTitle, { color: palette.text }]}>
                {prices.length > 0
                  ? `${formatPrice(minPrice)} – ${formatPrice(maxPrice)}`
                  : 'No Active Listings'}
              </Text>
              <Text style={[styles.rangeSub, { color: palette.textSecondary }]}>
                Comparing {ads.length} verified unit(s) sorted lowest to highest price
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <AdCard
              ad={item}
              onPress={(ad) => router.push({ pathname: '/ad/[id]', params: { id: ad.id } })}
            />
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
  headerTitle: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 12 },
  rangeCard: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 4, marginBottom: 12 },
  rangeKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  rangeTitle: { fontSize: 18, fontWeight: '900' },
  rangeSub: { fontSize: 11 },
  gridRow: { gap: 10, marginBottom: 10 },
})
