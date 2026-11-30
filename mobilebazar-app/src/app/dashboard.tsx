import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'

interface DashboardAd {
  id: string
  title: string
  price: number
  status: string
  views_count: number | null
  cover_image_path: string | null
}

export default function DashboardScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [loading, setLoading] = useState(true)
  const [ads, setAds] = useState<DashboardAd[]>([])
  const [favCount, setFavCount] = useState(0)
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'sold'>('all')

  const loadDashboard = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        router.replace('/auth')
        return
      }

      const [{ data: myAds }, { count: savedCount }] = await Promise.all([
        supabase
          .from('ads')
          .select('id, title, price, status, views_count, cover_image_path')
          .eq('seller_id', userData.user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('favorites')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userData.user.id),
      ])

      setAds((myAds as DashboardAd[]) || [])
      setFavCount(savedCount || 0)
    } finally {
      setLoading(false)
    }
  }, [router])

  useFocusEffect(
    useCallback(() => {
      loadDashboard()
    }, [loadDashboard])
  )

  const activeCount = ads.filter((a) => a.status === 'active').length
  const soldCount = ads.filter((a) => a.status === 'sold').length
  const totalViews = ads.reduce((sum, a) => sum + Number(a.views_count || 0), 0)

  const filteredAds = useMemo(() => {
    if (statusFilter === 'all') return ads
    return ads.filter((a) => a.status === statusFilter)
  }, [ads, statusFilter])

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
        <Text style={[styles.headerTitle, { color: palette.text }]}>Seller Dashboard</Text>
        <TouchableOpacity onPress={() => router.push('/post-ad')}>
          <Text style={{ color: BrandColors.primary, fontWeight: '800', fontSize: 13 }}>+ New</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.statsGrid}>
            <View style={[styles.statCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>ACTIVE ADS</Text>
              <Text style={[styles.statVal, { color: BrandColors.primaryLight }]}>{activeCount}</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>SOLD</Text>
              <Text style={[styles.statVal, { color: BrandColors.success }]}>{soldCount}</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>TOTAL VIEWS</Text>
              <Text style={[styles.statVal, { color: palette.text }]}>{totalViews}</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>SAVED</Text>
              <Text style={[styles.statVal, { color: palette.text }]}>{favCount}</Text>
            </View>
          </View>

          {/* Status Filter Pills */}
          <View style={styles.filterRow}>
            {(['all', 'active', 'sold'] as const).map((s) => {
              const active = statusFilter === s
              return (
                <TouchableOpacity
                  key={s}
                  onPress={() => setStatusFilter(s)}
                  style={[
                    styles.filterPill,
                    {
                      backgroundColor: active ? BrandColors.primary : palette.card,
                      borderColor: active ? BrandColors.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFF' : palette.text,
                      fontSize: 12,
                      fontWeight: '700',
                      textTransform: 'capitalize',
                    }}
                  >
                    {s}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </View>

          <View style={styles.sectionHeadRow}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Listings ({filteredAds.length})
            </Text>
            <TouchableOpacity onPress={() => router.push('/manage-ads')}>
              <Text style={{ color: BrandColors.primaryLight, fontSize: 12, fontWeight: '700' }}>
                Manage All Ads →
              </Text>
            </TouchableOpacity>
          </View>
          {filteredAds.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No Listings Found</Text>
              <TouchableOpacity onPress={() => router.push('/post-ad')} style={styles.postBtn}>
                <Text style={styles.postBtnText}>+ Post Smartphone Ad</Text>
              </TouchableOpacity>
            </View>
          ) : (
            filteredAds.map((ad) => (
              <TouchableOpacity
                key={ad.id}
                activeOpacity={0.85}
                onPress={() => router.push({ pathname: '/edit-ad/[id]', params: { id: ad.id } })}
                style={[styles.adRow, { backgroundColor: palette.card, borderColor: palette.border }]}
              >
                <Image
                  source={{ uri: getAdImageUrl(ad.cover_image_path) }}
                  style={styles.adThumb}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={1} style={[styles.adTitle, { color: palette.text }]}>
                    {ad.title}
                  </Text>
                  <Text style={[styles.adMeta, { color: palette.textSecondary }]}>
                    {formatPrice(ad.price)} · {ad.views_count || 0} views
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    {
                      backgroundColor:
                        ad.status === 'active'
                          ? 'rgba(21,155,114,0.16)'
                          : 'rgba(119,117,138,0.16)',
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color: ad.status === 'active' ? BrandColors.success : palette.textSecondary,
                      textTransform: 'uppercase',
                    }}
                  >
                    {ad.status}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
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
  content: { padding: 14, gap: 12, paddingBottom: 40 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { width: '48%', borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  statLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  statVal: { fontSize: 22, fontWeight: '900' },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  sectionHeadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '900' },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  postBtn: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  postBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  adRow: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  adThumb: { width: 46, height: 46, borderRadius: 10, backgroundColor: '#211E38' },
  adTitle: { fontSize: 14, fontWeight: '800' },
  adMeta: { fontSize: 12 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
})
