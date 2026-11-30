import { useCallback, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useRouter } from 'expo-router'
import { AdCard } from '@/components/AdCard'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

export default function FavoritesScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ActiveAd[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadFavorites = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        setAds([])
        return
      }
      const { data: favs } = await supabase
        .from('favorites')
        .select('ad_id')
        .eq('user_id', userData.user.id)
        .order('created_at', { ascending: false })

      if (favs && favs.length > 0) {
        const ids = favs.map((f) => f.ad_id)
        const { data: adRows } = await supabase
          .from('active_ads_view')
          .select(
            'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
          )
          .in('id', ids)
        setAds((adRows as ActiveAd[]) || [])
      } else {
        setAds([])
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      loadFavorites()
    }, [loadFavorites])
  )

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {/* Header matching app/favorites/page.tsx */}
      <View style={[styles.headerBlock, { borderBottomColor: palette.border }]}>
        <View style={styles.savedPill}>
          <Ionicons name="heart" size={12} color="#EF4444" />
          <Text style={styles.savedPillText}>Saved Listings</Text>
        </View>
        <Text style={[styles.title, { color: palette.text }]}>My Favorite Smartphones</Text>
        <Text style={[styles.sub, { color: palette.textSecondary }]}>
          Keep track of phones you are interested in and compare prices before buying.
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/(tabs)/explore')}
          style={styles.exploreBtn}
        >
          <Text style={styles.exploreBtnText}>Explore All Phones</Text>
          <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
        </TouchableOpacity>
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
          contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                loadFavorites()
              }}
              tintColor={BrandColors.primary}
            />
          }
          ListHeaderComponent={
            ads.length > 0 ? (
              <Text style={[styles.countText, { color: palette.textSecondary }]}>
                Showing {ads.length} saved phone(s)
              </Text>
            ) : undefined
          }
          renderItem={({ item }) => (
            <AdCard
              ad={item}
              initialFavorited={true}
              onPress={(ad) => router.push({ pathname: '/ad/[id]', params: { id: ad.id } })}
            />
          )}
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons name="heart-outline" size={38} color={BrandColors.primary} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No Saved Smartphones Yet
              </Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Tap the heart icon on any listing to save it here for quick comparison.
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/explore')}
                style={styles.exploreBtn}
              >
                <Text style={styles.exploreBtnText}>Browse Smartphones</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerBlock: { padding: 14, borderBottomWidth: 1, gap: 8 },
  savedPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.28)',
  },
  savedPillText: { fontSize: 11, fontWeight: '800', color: '#EF4444' },
  title: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  sub: { fontSize: 12, lineHeight: 17 },
  exploreBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 16,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  exploreBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  countText: { paddingHorizontal: 14, paddingBottom: 10, fontSize: 11, fontWeight: '600' },
  gridRow: { paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  emptyCard: {
    margin: 14,
    borderRadius: 22,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
})
