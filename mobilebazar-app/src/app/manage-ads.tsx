import { useCallback, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatRelativeTime } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'

interface ManagedAd {
  id: string
  title: string
  price: number
  status: string
  views_count: number | null
  favorites_count: number | null
  cover_image_path: string | null
  published_at: string | null
}

type StatusTab = 'active' | 'under_review' | 'sold' | 'expired'

export default function ManageAdsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ManagedAd[]>([])
  const [statusTab, setStatusTab] = useState<StatusTab>('active')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadAds = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        router.replace('/auth')
        return
      }
      const { data } = await supabase
        .from('ads')
        .select('id, title, price, status, views_count, favorites_count, cover_image_path, published_at')
        .eq('seller_id', userData.user.id)
        .neq('status', 'deleted')
        .order('created_at', { ascending: false })

      setAds((data as ManagedAd[]) || [])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [router])

  useFocusEffect(
    useCallback(() => {
      loadAds()
    }, [loadAds])
  )

  const counts = useMemo(
    () => ({
      active: ads.filter((a) => a.status === 'active').length,
      under_review: ads.filter((a) => a.status === 'under_review').length,
      sold: ads.filter((a) => a.status === 'sold').length,
      expired: ads.filter((a) => a.status === 'expired' || a.status === 'paused').length,
    }),
    [ads]
  )

  const filtered = useMemo(() => {
    if (statusTab === 'expired') {
      return ads.filter((a) => a.status === 'expired' || a.status === 'paused')
    }
    return ads.filter((a) => a.status === statusTab)
  }, [ads, statusTab])

  const updateStatus = async (adId: string, nextStatus: 'active' | 'sold') => {
    await supabase.from('ads').update({ status: nextStatus }).eq('id', adId)
    setAds((prev) => prev.map((a) => (a.id === adId ? { ...a, status: nextStatus } : a)))
  }

  const handleDelete = (adId: string) => {
    Alert.alert('Delete Listing?', 'Are you sure you want to delete this smartphone ad?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('ads').update({ status: 'deleted' }).eq('id', adId)
          setAds((prev) => prev.filter((a) => a.id !== adId))
        },
      },
    ])
  }

  const tabs: Array<{ key: StatusTab; label: string; count: number }> = [
    { key: 'active', label: 'Active Ads', count: counts.active },
    { key: 'under_review', label: 'Under Review', count: counts.under_review },
    { key: 'sold', label: 'Sold Ads', count: counts.sold },
    { key: 'expired', label: 'Expired Ads', count: counts.expired },
  ]

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {/* Sub-Tabs matching app/dashboard/ads/page.tsx */}
      <View style={[styles.tabsWrap, { borderBottomColor: palette.border }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {tabs.map((tab) => {
            const active = statusTab === tab.key
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setStatusTab(tab.key)}
                style={[
                  styles.tabPill,
                  {
                    backgroundColor: active ? BrandColors.primary : palette.card,
                    borderColor: active ? BrandColors.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: active ? '#FFFFFF' : palette.textSecondary,
                  }}
                >
                  {tab.label}
                </Text>
                <View
                  style={[
                    styles.tabCount,
                    { backgroundColor: active ? 'rgba(255,255,255,0.2)' : palette.background },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '800',
                      color: active ? '#FFFFFF' : palette.text,
                    }}
                  >
                    {tab.count}
                  </Text>
                </View>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: 32 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                loadAds()
              }}
              tintColor={BrandColors.primary}
            />
          }
          renderItem={({ item }) => (
            <View
              style={[
                styles.adCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/ad/[id]', params: { id: item.id } })}
                style={styles.adTop}
              >
                <Image
                  source={{ uri: getAdImageUrl(item.cover_image_path) }}
                  style={styles.thumb}
                />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
                    {item.title}
                  </Text>
                  <Text style={styles.price}>{formatPrice(item.price)}</Text>
                  <Text style={[styles.stats, { color: palette.textSecondary }]}>
                    👁 {item.views_count || 0} views · ♥ {item.favorites_count || 0} saves
                    {item.published_at ? ` · ${formatRelativeTime(item.published_at)}` : ''}
                  </Text>
                </View>
              </TouchableOpacity>

              <View style={[styles.actionsRow, { borderTopColor: palette.border }]}>
                <TouchableOpacity
                  onPress={() =>
                    router.push({ pathname: '/edit-ad/[id]', params: { id: item.id } })
                  }
                  style={[styles.actionBtn, { borderColor: palette.border }]}
                >
                  <Ionicons name="create-outline" size={14} color={palette.text} />
                  <Text style={[styles.actionText, { color: palette.text }]}>Edit</Text>
                </TouchableOpacity>

                {item.status === 'active' ? (
                  <TouchableOpacity
                    onPress={() => updateStatus(item.id, 'sold')}
                    style={[
                      styles.actionBtn,
                      { borderColor: 'rgba(21,155,114,0.35)', backgroundColor: 'rgba(21,155,114,0.08)' },
                    ]}
                  >
                    <Ionicons name="checkmark-circle-outline" size={14} color={BrandColors.success} />
                    <Text style={[styles.actionText, { color: BrandColors.success }]}>Mark Sold</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => updateStatus(item.id, 'active')}
                    style={[
                      styles.actionBtn,
                      { borderColor: 'rgba(118,87,255,0.35)', backgroundColor: 'rgba(118,87,255,0.08)' },
                    ]}
                  >
                    <Ionicons name="refresh-outline" size={14} color={BrandColors.primary} />
                    <Text style={[styles.actionText, { color: BrandColors.primary }]}>Reactivate</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={() => handleDelete(item.id)}
                  style={[
                    styles.actionBtn,
                    { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.08)' },
                  ]}
                >
                  <Ionicons name="trash-outline" size={14} color="#EF4444" />
                  <Text style={[styles.actionText, { color: '#EF4444' }]}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons name="phone-portrait-outline" size={34} color={BrandColors.primary} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No {statusTab.replace('_', ' ').toUpperCase()} Smartphones Found
              </Text>
              <TouchableOpacity onPress={() => router.push('/post-ad')} style={styles.postBtn}>
                <Text style={styles.postBtnText}>+ Post a Smartphone Ad</Text>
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
  tabsWrap: { paddingVertical: 10, borderBottomWidth: 1 },
  tabsRow: { paddingHorizontal: 14, gap: 8 },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  tabCount: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  adCard: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  adTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 70, height: 70, borderRadius: 12, backgroundColor: '#211E38' },
  title: { fontSize: 14, fontWeight: '800' },
  price: { fontSize: 15, fontWeight: '900', color: BrandColors.primary },
  stats: { fontSize: 11, fontWeight: '600' },
  actionsRow: { flexDirection: 'row', gap: 8, paddingTop: 10, borderTopWidth: 1 },
  actionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  actionText: { fontSize: 11, fontWeight: '800' },
  emptyCard: { borderRadius: 22, borderWidth: 1, padding: 28, alignItems: 'center', gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  postBtn: {
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
  },
  postBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
})
