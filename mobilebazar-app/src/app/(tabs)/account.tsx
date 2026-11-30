import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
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
import { AdCard } from '@/components/AdCard'
import { MobileHeader } from '@/components/MobileHeader'
import { BottomTabInset, BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatRelativeTime } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'
import type { User } from '@supabase/supabase-js'

interface ManagedAdItem {
  id: string
  title: string
  price: number
  status: string
  views_count: number | null
  favorites_count: number | null
  cover_image_path: string | null
  published_at: string | null
}

type MainSection = 'my_ads' | 'favorites' | 'profile'
type AdStatusTab = 'active' | 'under_review' | 'sold' | 'expired'

export default function AccountScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [user, setUser] = useState<User | null>(null)
  const [fullName, setFullName] = useState('')
  const [isVerified, setIsVerified] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [myAds, setMyAds] = useState<ManagedAdItem[]>([])
  const [savedAds, setSavedAds] = useState<ActiveAd[]>([])
  const [mainSection, setMainSection] = useState<MainSection>('my_ads')
  const [statusTab, setStatusTab] = useState<AdStatusTab>('active')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadAccount = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      const currentUser = userData.user
      setUser(currentUser)

      if (!currentUser) {
        setSavedAds([])
        setMyAds([])
        return
      }

      const [{ data: profile }, { data: priv }, { data: ownAds }, { data: favRows }] =
        await Promise.all([
          supabase
            .from('profiles')
            .select('full_name, is_phone_verified')
            .eq('id', currentUser.id)
            .maybeSingle(),
          supabase
            .from('profile_private')
            .select('role')
            .eq('id', currentUser.id)
            .maybeSingle(),
          supabase
            .from('ads')
            .select('id, title, price, status, views_count, favorites_count, cover_image_path, published_at')
            .eq('seller_id', currentUser.id)
            .neq('status', 'deleted')
            .order('created_at', { ascending: false }),
          supabase.from('favorites').select('ad_id').eq('user_id', currentUser.id),
        ])

      setFullName(profile?.full_name || currentUser.email?.split('@')[0] || 'MobileBazar User')
      setIsVerified(Boolean(profile?.is_phone_verified))
      setIsAdmin(priv?.role === 'admin' || priv?.role === 'moderator')
      setMyAds((ownAds as ManagedAdItem[]) || [])

      if (favRows && favRows.length > 0) {
        const ids = favRows.map((f) => f.ad_id)
        const { data: favAds } = await supabase
          .from('active_ads_view')
          .select(
            'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
          )
          .in('id', ids)
        setSavedAds((favAds as ActiveAd[]) || [])
      } else {
        setSavedAds([])
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      loadAccount()
    }, [loadAccount])
  )

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadAccount()
    })
    return () => sub.subscription.unsubscribe()
  }, [loadAccount])

  const counts = useMemo(
    () => ({
      active: myAds.filter((a) => a.status === 'active').length,
      under_review: myAds.filter((a) => a.status === 'under_review').length,
      sold: myAds.filter((a) => a.status === 'sold').length,
      expired: myAds.filter((a) => a.status === 'expired' || a.status === 'paused').length,
    }),
    [myAds]
  )

  const filteredMyAds = useMemo(() => {
    if (statusTab === 'expired') {
      return myAds.filter((a) => a.status === 'expired' || a.status === 'paused')
    }
    return myAds.filter((a) => a.status === statusTab)
  }, [myAds, statusTab])

  const handleMarkSold = (ad: ManagedAdItem) => {
    Alert.alert('Mark as Sold?', `Mark "${ad.title}" as SOLD?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark Sold',
        onPress: async () => {
          await supabase.from('ads').update({ status: 'sold' }).eq('id', ad.id)
          setMyAds((prev) => prev.map((a) => (a.id === ad.id ? { ...a, status: 'sold' } : a)))
        },
      },
    ])
  }

  const handleDeleteAd = (ad: ManagedAdItem) => {
    Alert.alert('Delete Ad?', `Are you sure you want to delete "${ad.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('ads').update({ status: 'deleted' }).eq('id', ad.id)
          setMyAds((prev) => prev.filter((a) => a.id !== ad.id))
        },
      },
    ])
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    setUser(null)
    setSavedAds([])
    setMyAds([])
  }

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
        <MobileHeader />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      </SafeAreaView>
    )
  }

  if (!user) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
        <MobileHeader />
        <View style={styles.guestWrap}>
          <View style={[styles.guestCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.guestIcon}>
              <Ionicons name="person-circle-outline" size={38} color={BrandColors.primary} />
            </View>
            <Text style={[styles.guestTitle, { color: palette.text }]}>
              Your MobileBazar Dashboard
            </Text>
            <Text style={[styles.guestSub, { color: palette.textSecondary }]}>
              Sign in to manage your smartphone listings, view saved phones, and update your seller profile.
            </Text>
            <TouchableOpacity onPress={() => router.push('/auth')} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Sign In / Create Account</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    )
  }

  const statusTabs: Array<{ key: AdStatusTab; label: string; count: number }> = [
    { key: 'active', label: 'Active Ads', count: counts.active },
    { key: 'under_review', label: 'Under Review', count: counts.under_review },
    { key: 'sold', label: 'Sold Ads', count: counts.sold },
    { key: 'expired', label: 'Expired Ads', count: counts.expired },
  ]

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      <ScrollView
        contentContainerStyle={{ padding: 14, gap: 14, paddingBottom: BottomTabInset + 28 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadAccount()
            }}
            tintColor={BrandColors.primary}
          />
        }
      >
        {/* User Header Summary Card matching app/dashboard/layout.tsx */}
        <View
          style={[
            styles.summaryCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={styles.summaryTopRow}>
            <View style={styles.avatarBox}>
              <Text style={styles.avatarLetter}>{fullName.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.nameBadgeRow}>
                <Text numberOfLines={1} style={[styles.userName, { color: palette.text }]}>
                  {fullName}
                </Text>
                <View style={styles.verifiedSellerPill}>
                  <Ionicons name="shield-checkmark" size={11} color={BrandColors.primary} />
                  <Text style={styles.verifiedSellerText}>
                    {isVerified ? 'Verified Seller' : 'Seller'}
                  </Text>
                </View>
              </View>
              <Text numberOfLines={1} style={[styles.userEmail, { color: palette.textSecondary }]}>
                {user.email}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/post-ad')}
            activeOpacity={0.9}
            style={styles.sellSmartphoneBtn}
          >
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text style={styles.sellSmartphoneText}>Sell Smartphone</Text>
          </TouchableOpacity>
        </View>

        {/* Dashboard Primary Tabs matching layout.tsx */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.mainTabsRow, { borderBottomColor: palette.border }]}
        >
          {[
            { id: 'my_ads', label: 'My Smartphone Ads', icon: 'phone-portrait-outline' },
            { id: 'favorites', label: `Saved Favorites (${savedAds.length})`, icon: 'heart-outline' },
            { id: 'profile', label: 'Profile & Settings', icon: 'person-outline' },
          ].map((t) => {
            const active = mainSection === t.id
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setMainSection(t.id as MainSection)}
                style={[
                  styles.mainTabBtn,
                  active && { borderBottomColor: BrandColors.primary, borderBottomWidth: 2 },
                ]}
              >
                <Ionicons
                  name={t.icon as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={active ? BrandColors.primary : palette.textSecondary}
                />
                <Text
                  style={[
                    styles.mainTabText,
                    { color: active ? BrandColors.primary : palette.textSecondary },
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>

        {/* SECTION 1: MY SMARTPHONE ADS */}
        {mainSection === 'my_ads' ? (
          <View style={{ gap: 12 }}>
            {/* Status Sub-Tabs matching app/dashboard/ads/page.tsx */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subTabsRow}
            >
              {statusTabs.map((st) => {
                const active = statusTab === st.key
                return (
                  <TouchableOpacity
                    key={st.key}
                    onPress={() => setStatusTab(st.key)}
                    style={[
                      styles.subTabPill,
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
                      {st.label}
                    </Text>
                    <View
                      style={[
                        styles.subTabCount,
                        {
                          backgroundColor: active
                            ? 'rgba(255,255,255,0.22)'
                            : palette.background,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 10,
                          fontWeight: '800',
                          color: active ? '#FFFFFF' : palette.text,
                        }}
                      >
                        {st.count}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>

            {filteredMyAds.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <View style={styles.emptyIconBox}>
                  <Ionicons name="phone-portrait-outline" size={28} color={BrandColors.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: palette.text }]}>
                  No {statusTab.replace('_', ' ').toUpperCase()} Smartphones Found
                </Text>
                <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                  {statusTab === 'active'
                    ? 'You do not have any active phone listings. List your mobile now!'
                    : `You have no ${statusTab.replace('_', ' ')} phone ads.`}
                </Text>
                {statusTab === 'active' ? (
                  <TouchableOpacity
                    onPress={() => router.push('/post-ad')}
                    style={styles.emptyActionBtn}
                  >
                    <Ionicons name="add-circle-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.emptyActionText}>Post a Smartphone Ad</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {filteredMyAds.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.adManageCard,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => router.push({ pathname: '/ad/[id]', params: { id: item.id } })}
                      style={styles.adManageTop}
                    >
                      <Image
                        source={{ uri: getAdImageUrl(item.cover_image_path) }}
                        style={styles.adThumb}
                      />
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text numberOfLines={1} style={[styles.adTitle, { color: palette.text }]}>
                          {item.title}
                        </Text>
                        <Text style={styles.adPrice}>{formatPrice(item.price)}</Text>
                        <View style={styles.adStatsRow}>
                          <Text style={[styles.adStatText, { color: palette.textSecondary }]}>
                            👁 {item.views_count || 0} views
                          </Text>
                          <Text style={[styles.adStatText, { color: palette.textSecondary }]}>
                            ♥ {item.favorites_count || 0} saves
                          </Text>
                          {item.published_at ? (
                            <Text style={[styles.adStatText, { color: palette.textSecondary }]}>
                              · {formatRelativeTime(item.published_at)}
                            </Text>
                          ) : null}
                        </View>
                      </View>
                    </TouchableOpacity>

                    <View style={[styles.adActionsRow, { borderTopColor: palette.border }]}>
                      <TouchableOpacity
                        onPress={() =>
                          router.push({ pathname: '/edit-ad/[id]', params: { id: item.id } })
                        }
                        style={[styles.adActionBtn, { borderColor: palette.border }]}
                      >
                        <Ionicons name="create-outline" size={14} color={palette.text} />
                        <Text style={[styles.adActionText, { color: palette.text }]}>Edit</Text>
                      </TouchableOpacity>

                      {item.status === 'active' ? (
                        <TouchableOpacity
                          onPress={() => handleMarkSold(item)}
                          style={[
                            styles.adActionBtn,
                            { borderColor: 'rgba(21,155,114,0.35)', backgroundColor: 'rgba(21,155,114,0.08)' },
                          ]}
                        >
                          <Ionicons name="checkmark-circle-outline" size={14} color={BrandColors.success} />
                          <Text style={[styles.adActionText, { color: BrandColors.success }]}>
                            Mark Sold
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        onPress={() => handleDeleteAd(item)}
                        style={[
                          styles.adActionBtn,
                          { borderColor: 'rgba(239,68,68,0.35)', backgroundColor: 'rgba(239,68,68,0.08)' },
                        ]}
                      >
                        <Ionicons name="trash-outline" size={14} color="#EF4444" />
                        <Text style={[styles.adActionText, { color: '#EF4444' }]}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* SECTION 2: SAVED FAVORITES */}
        {mainSection === 'favorites' ? (
          savedAds.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.emptyIconBox}>
                <Ionicons name="heart-outline" size={28} color={BrandColors.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No Saved Smartphones Yet
              </Text>
              <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
                Tap the heart icon on any listing to save it here for quick comparison.
              </Text>
            </View>
          ) : (
            <View style={styles.favGrid}>
              {savedAds.map((ad) => (
                <View key={ad.id} style={styles.favCol}>
                  <AdCard
                    ad={ad}
                    initialFavorited={true}
                    onPress={(item) => router.push({ pathname: '/ad/[id]', params: { id: item.id } })}
                  />
                </View>
              ))}
            </View>
          )
        ) : null}

        {/* SECTION 3: PROFILE & SETTINGS LINKS */}
        {mainSection === 'profile' ? (
          <View
            style={[
              styles.menuCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => router.push('/edit-profile')}
              style={[styles.menuRow, { borderBottomColor: palette.border }]}
            >
              <Ionicons name="person-outline" size={18} color={BrandColors.primary} />
              <Text style={[styles.menuLabel, { color: palette.text }]}>
                Seller Profile &amp; Contact Settings
              </Text>
              <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/verification')}
              style={[styles.menuRow, { borderBottomColor: palette.border }]}
            >
              <Ionicons name="shield-checkmark-outline" size={18} color={BrandColors.success} />
              <Text style={[styles.menuLabel, { color: palette.text }]}>
                Phone Verification (SMS OTP)
              </Text>
              <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push('/settings')}
              style={[styles.menuRow, { borderBottomColor: palette.border }]}
            >
              <Ionicons name="settings-outline" size={18} color={palette.textSecondary} />
              <Text style={[styles.menuLabel, { color: palette.text }]}>App Settings</Text>
              <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
            </TouchableOpacity>

            {isAdmin ? (
              <TouchableOpacity
                onPress={() => router.push('/admin')}
                style={[styles.menuRow, { borderBottomColor: palette.border }]}
              >
                <Ionicons name="lock-closed-outline" size={18} color={BrandColors.primary} />
                <Text style={[styles.menuLabel, { color: BrandColors.primary }]}>
                  Admin Control Center
                </Text>
                <Ionicons name="chevron-forward" size={16} color={BrandColors.primary} />
              </TouchableOpacity>
            ) : null}

            <TouchableOpacity onPress={handleSignOut} style={styles.menuRow}>
              <Ionicons name="log-out-outline" size={18} color="#EF4444" />
              <Text style={[styles.menuLabel, { color: '#EF4444' }]}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guestWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  guestCard: { borderRadius: 24, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  guestIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestTitle: { fontSize: 19, fontWeight: '900' },
  guestSub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  primaryBtn: {
    marginTop: 6,
    width: '100%',
    height: 46,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  summaryCard: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 14 },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(118,87,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(118,87,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { fontSize: 22, fontWeight: '900', color: BrandColors.primary },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  userName: { fontSize: 18, fontWeight: '900' },
  verifiedSellerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(118,87,255,0.12)',
  },
  verifiedSellerText: { fontSize: 10, fontWeight: '800', color: BrandColors.primary },
  userEmail: { fontSize: 11, marginTop: 2 },
  sellSmartphoneBtn: {
    height: 44,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  sellSmartphoneText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  mainTabsRow: { flexDirection: 'row', gap: 16, borderBottomWidth: 1 },
  mainTabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 4,
  },
  mainTabText: { fontSize: 12, fontWeight: '800' },
  subTabsRow: { gap: 8, paddingVertical: 2 },
  subTabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  subTabCount: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  emptyCard: { borderRadius: 22, borderWidth: 1, padding: 26, alignItems: 'center', gap: 10 },
  emptyIconBox: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', textAlign: 'center' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  emptyActionBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emptyActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  adManageCard: { borderRadius: 18, borderWidth: 1, padding: 12, gap: 10 },
  adManageTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  adThumb: { width: 72, height: 72, borderRadius: 12, backgroundColor: '#211E38' },
  adTitle: { fontSize: 14, fontWeight: '800' },
  adPrice: { fontSize: 15, fontWeight: '900', color: BrandColors.primary },
  adStatsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  adStatText: { fontSize: 11, fontWeight: '600' },
  adActionsRow: { flexDirection: 'row', gap: 8, paddingTop: 10, borderTopWidth: 1 },
  adActionBtn: {
    flex: 1,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  adActionText: { fontSize: 11, fontWeight: '800' },
  favGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  favCol: { width: '48.5%' },
  menuCard: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderBottomWidth: 1,
  },
  menuLabel: { flex: 1, fontSize: 13, fontWeight: '700' },
})
