import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AdCard } from '@/components/AdCard'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

interface SellerProfile {
  id: string
  full_name: string | null
  is_phone_verified: boolean | null
  created_at: string | null
  cities?: { name?: string } | null
}

export default function SellerProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [seller, setSeller] = useState<SellerProfile | null>(null)
  const [ads, setAds] = useState<ActiveAd[]>([])
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)

  const loadSeller = useCallback(async () => {
    if (!id) return
    try {
      const [{ data: profile }, { data: sellerAds }, { data: userData }] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, is_phone_verified, created_at, cities(name)')
          .eq('id', id)
          .maybeSingle(),
        supabase
          .from('active_ads_view')
          .select(
            'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
          )
          .eq('seller_id', id)
          .order('published_at', { ascending: false }),
        supabase.auth.getUser(),
      ])
      setSeller((profile as unknown as SellerProfile) || null)
      setAds((sellerAds as ActiveAd[]) || [])

      if (userData?.user) {
        const { data: favs } = await supabase
          .from('favorites')
          .select('ad_id')
          .eq('user_id', userData.user.id)
        if (favs) setFavoriteIds(new Set(favs.map((f) => f.ad_id)))
      }
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadSeller()
  }, [loadSeller])

  const memberSince = seller?.created_at
    ? new Date(seller.created_at).toLocaleDateString('en-PK', {
        month: 'short',
        year: 'numeric',
      })
    : null

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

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
                styles.sellerCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {(seller?.full_name || 'S').charAt(0).toUpperCase()}
                </Text>
              </View>
              <Text style={[styles.sellerName, { color: palette.text }]}>
                {seller?.full_name || 'MobileBazar Seller'}
              </Text>
              <View style={styles.badgeRow}>
                {seller?.is_phone_verified ? (
                  <View style={styles.verifiedPill}>
                    <Ionicons name="shield-checkmark" size={12} color={BrandColors.success} />
                    <Text style={styles.verifiedText}>Verified Phone</Text>
                  </View>
                ) : null}
                <Text style={[styles.countText, { color: palette.textSecondary }]}>
                  {ads.length} active listing{ads.length === 1 ? '' : 's'}
                </Text>
              </View>
              <Text style={[styles.metaLine, { color: palette.textSecondary }]}>
                {[
                  seller?.cities?.name ? `📍 ${seller.cities.name}` : null,
                  memberSince ? `Member since ${memberSince}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <AdCard
              ad={item}
              initialFavorited={favoriteIds.has(item.id)}
              onPress={(ad) => router.push({ pathname: '/ad/[id]', params: { id: ad.id } })}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="phone-portrait-outline" size={34} color={palette.textSecondary} />
              <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
                No active listings from this seller right now.
              </Text>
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
  listContent: { paddingBottom: 30 },
  sellerCard: {
    margin: 14,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(118,87,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 26, fontWeight: '900', color: BrandColors.primary },
  sellerName: { fontSize: 20, fontWeight: '900', marginTop: 2 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(21,155,114,0.15)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  verifiedText: { color: BrandColors.success, fontSize: 11, fontWeight: '800' },
  countText: { fontSize: 12, fontWeight: '700' },
  metaLine: { fontSize: 12 },
  gridRow: { paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  emptyBox: { padding: 36, alignItems: 'center', gap: 8 },
})
