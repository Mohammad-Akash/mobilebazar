import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  ScrollView,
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

const PTA_TABS = [
  { id: 'all', label: 'All' },
  { id: 'pta_approved', label: 'PTA Approved' },
  { id: 'cpid_approved', label: 'CPID' },
  { id: 'non_pta', label: 'Non-PTA' },
]

export default function FilteredListingsScreen() {
  const { citySlug, cityName, brandSlug, brandName } = useLocalSearchParams<{
    citySlug?: string
    cityName?: string
    brandSlug?: string
    brandName?: string
  }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ActiveAd[]>([])
  const [ptaFilter, setPtaFilter] = useState('all')
  const [sortBy, setSortBy] = useState<'newest' | 'price_asc' | 'price_desc'>('newest')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const pageTitle = brandName
    ? `${brandName} Smartphones`
    : cityName
      ? `Phones in ${cityName}`
      : 'Filtered Smartphones'

  const loadListings = useCallback(async () => {
    try {
      let query = supabase
        .from('active_ads_view')
        .select(
          'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
        )
        .order('published_at', { ascending: false })
        .limit(60)

      if (citySlug) query = query.eq('city_slug', citySlug)
      if (brandSlug) query = query.eq('brand_slug', brandSlug)

      const { data } = await query
      setAds((data as ActiveAd[]) || [])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [citySlug, brandSlug])

  useEffect(() => {
    loadListings()
  }, [loadListings])

  const filteredAds = useMemo(() => {
    const list =
      ptaFilter === 'all' ? ads : ads.filter((a) => a.pta_status === ptaFilter)
    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0))
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0))
    }
    return list
  }, [ads, ptaFilter, sortBy])

  const prices = ads.map((a) => Number(a.price || 0)).filter((p) => p > 0)
  const minPrice = prices.length ? Math.min(...prices) : 0
  const maxPrice = prices.length ? Math.max(...prices) : 0
  const avgPrice = prices.length
    ? Math.round(prices.reduce((acc, p) => acc + p, 0) / prices.length)
    : 0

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
          {pageTitle}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredAds}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                loadListings()
              }}
              tintColor={BrandColors.primary}
            />
          }
          ListHeaderComponent={
            <View style={styles.headerContent}>
              {/* 4-Card Market Stats Grid matching web LandingPageLayout */}
              <View style={styles.statsGrid}>
                <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>ACTIVE UNITS</Text>
                  <Text style={[styles.statValue, { color: palette.text }]}>{ads.length}</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>STARTING FROM</Text>
                  <Text style={[styles.statValue, { color: BrandColors.success }]}>
                    {minPrice > 0 ? formatPrice(minPrice) : '—'}
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>AVG PRICE</Text>
                  <Text style={[styles.statValue, { color: BrandColors.primaryLight }]}>
                    {avgPrice > 0 ? formatPrice(avgPrice) : '—'}
                  </Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
                  <Text style={[styles.statLabel, { color: palette.textSecondary }]}>TOP FLAGSHIP</Text>
                  <Text style={[styles.statValue, { color: palette.text }]}>
                    {maxPrice > 0 ? formatPrice(maxPrice) : '—'}
                  </Text>
                </View>
              </View>

              {/* PTA + Sort Chips */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {PTA_TABS.map((t) => {
                  const active = ptaFilter === t.id
                  return (
                    <TouchableOpacity
                      key={t.id}
                      onPress={() => setPtaFilter(t.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.card,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
                <TouchableOpacity
                  onPress={() =>
                    setSortBy((s) =>
                      s === 'newest' ? 'price_asc' : s === 'price_asc' ? 'price_desc' : 'newest'
                    )
                  }
                  style={[styles.chip, { backgroundColor: palette.card, borderColor: palette.border }]}
                >
                  <Text style={{ color: BrandColors.primaryLight, fontSize: 11, fontWeight: '700' }}>
                    Sort:{' '}
                    {sortBy === 'newest' ? 'Newest' : sortBy === 'price_asc' ? 'Low → High' : 'High → Low'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            </View>
          }
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No Ads Found</Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                No active smartphones listed for this selection yet.
              </Text>
              <TouchableOpacity
                onPress={() => router.replace('/(tabs)/explore')}
                style={styles.browseBtn}
              >
                <Text style={styles.browseBtnText}>View All Filtered Smartphones →</Text>
              </TouchableOpacity>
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
  headerContent: { gap: 10, marginBottom: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statBox: { width: '48.5%', padding: 12, borderRadius: 16, borderWidth: 1, gap: 2 },
  statLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  statValue: { fontSize: 15, fontWeight: '900' },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, borderWidth: 1 },
  gridRow: { gap: 10, marginBottom: 10 },
  emptyCard: {
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 14,
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptySub: { fontSize: 12, textAlign: 'center' },
  browseBtn: {
    marginTop: 6,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  browseBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
})
