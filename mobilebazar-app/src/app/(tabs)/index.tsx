import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

const SMARTPHONE_BRANDS = [
  { name: 'Apple iPhone', slug: 'apple', subText: 'Pro Max & Base' },
  { name: 'Samsung', slug: 'samsung', subText: 'Galaxy S & Z Series' },
  { name: 'Google Pixel', slug: 'google', subText: 'Pixel 8, 9 & Fold' },
  { name: 'Xiaomi', slug: 'xiaomi', subText: 'Flagship & HyperOS' },
  { name: 'OnePlus', slug: 'oneplus', subText: 'Flagship & Open' },
  { name: 'Nothing', slug: 'nothing', subText: 'Phone (2) & Glyph' },
  { name: 'Redmi', slug: 'redmi', subText: 'Note & Turbo' },
  { name: 'Vivo', slug: 'vivo', subText: 'X-Series & V Zeiss' },
  { name: 'Oppo', slug: 'oppo', subText: 'Find & Reno Series' },
  { name: 'Realme', slug: 'realme', subText: 'GT & Number Series' },
  { name: 'Tecno', slug: 'tecno', subText: 'Phantom & Camon' },
  { name: 'Infinix', slug: 'infinix', subText: 'Zero & GT Gaming' },
  { name: 'Motorola', slug: 'motorola', subText: 'Razr Flip & Edge' },
  { name: 'Huawei', slug: 'huawei', subText: 'Pura & Mate Series' },
]

interface CityOption {
  id: string
  name: string
  slug: string
}

export default function HomeScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ActiveAd[]>([])
  const [cities, setCities] = useState<CityOption[]>([])
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCity, setSelectedCity] = useState('')
  const [selectedCityName, setSelectedCityName] = useState('All Pakistan')
  const [cityModalOpen, setCityModalOpen] = useState(false)

  const fetchHomeData = useCallback(async () => {
    try {
      const [{ data: adRows }, { data: cityRows }, { data: userData }] = await Promise.all([
        supabase
          .from('active_ads_view')
          .select(
            'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
          )
          .order('published_at', { ascending: false })
          .limit(12),
        supabase
          .from('cities')
          .select('id, name, slug')
          .eq('is_active', true)
          .order('name')
          .limit(20),
        supabase.auth.getUser(),
      ])

      if (adRows) setAds(adRows as ActiveAd[])
      if (cityRows) setCities(cityRows as CityOption[])

      if (userData?.user) {
        const { data: favs } = await supabase
          .from('favorites')
          .select('ad_id')
          .eq('user_id', userData.user.id)
        if (favs) {
          setFavoriteIds(new Set(favs.map((f) => f.ad_id)))
        }
      } else {
        setFavoriteIds(new Set())
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchHomeData()
  }, [fetchHomeData])

  useFocusEffect(
    useCallback(() => {
      fetchHomeData()
    }, [fetchHomeData])
  )

  const flagshipPhones = useMemo(
    () => ads.filter((ad) => Number(ad.price || 0) >= 150000).slice(0, 4),
    [ads]
  )

  const handleExploreSubmit = () => {
    const params: Record<string, string> = {}
    if (searchQuery.trim()) params.q = searchQuery.trim()
    if (selectedCity) params.city = selectedCity
    router.push({ pathname: '/(tabs)/explore', params })
  }

  const openAd = (ad: ActiveAd) => {
    router.push({ pathname: '/ad/[id]', params: { id: ad.id } })
  }

  const renderHeader = () => (
    <View style={styles.containerInner}>
      {/* ── 1. Editorial Hero Section ─────────────────────────────────────── */}
      <View style={styles.heroSection}>
        {/* Kicker */}
        <View style={styles.kickerRow}>
          <View style={styles.kickerDot} />
          <Text style={styles.kickerText}>01 / THE SMARTPHONE EXCHANGE OF PAKISTAN</Text>
        </View>

        {/* Expressive Headline */}
        <Text style={[styles.heroHeadline, { color: palette.text }]}>
          The Dedicated Exchange for{' '}
          <Text style={{ color: BrandColors.primary }}>Certified Smartphones</Text>.
        </Text>

        {/* Subtitle */}
        <Text style={[styles.heroSubtitle, { color: palette.textSecondary }]}>
          Zero unrelated classifieds, zero clutter. Buy and sell authentic iPhones, Galaxies, and flagship smartphones with certified PTA status, transparent battery health, and verified local sellers.
        </Text>

        {/* Refined Search Card */}
        <View
          style={[
            styles.searchCard,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          {/* City Selector */}
          <TouchableOpacity
            onPress={() => setCityModalOpen(true)}
            activeOpacity={0.8}
            style={[
              styles.citySelectBtn,
              { backgroundColor: palette.background, borderColor: palette.border },
            ]}
          >
            <Ionicons name="location-outline" size={16} color={BrandColors.primary} />
            <Text style={[styles.citySelectText, { color: palette.text }]} numberOfLines={1}>
              {selectedCityName}
            </Text>
            <Ionicons name="chevron-down" size={14} color={palette.textSecondary} />
          </TouchableOpacity>

          {/* Query Input */}
          <View style={[styles.queryRow, { borderColor: palette.border }]}>
            <Ionicons name="search" size={16} color={palette.textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search iPhone 16 Pro, S24 Ultra, Pixel..."
              placeholderTextColor={palette.textSecondary}
              style={[styles.queryInput, { color: palette.text }]}
              returnKeyType="search"
              onSubmitEditing={handleExploreSubmit}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Primary CTA */}
          <TouchableOpacity
            onPress={handleExploreSubmit}
            activeOpacity={0.9}
            style={styles.exploreCtaBtn}
          >
            <Text style={styles.exploreCtaText}>Explore Market</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Curated Quick Queries */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.curatedRow}
          >
            <Text style={[styles.curatedLabel, { color: palette.text }]}>CURATED:</Text>
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { q: 'iPhone 16' } })
              }
            >
              <Text style={[styles.curatedLink, { color: palette.textSecondary }]}>iPhone 16</Text>
            </TouchableOpacity>
            <Text style={{ color: palette.textSecondary }}>·</Text>
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { q: 'Galaxy S24' } })
              }
            >
              <Text style={[styles.curatedLink, { color: palette.textSecondary }]}>
                Galaxy S24 Ultra
              </Text>
            </TouchableOpacity>
            <Text style={{ color: palette.textSecondary }}>·</Text>
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { q: 'Pixel 9' } })
              }
            >
              <Text style={[styles.curatedLink, { color: palette.textSecondary }]}>Pixel 9 Pro</Text>
            </TouchableOpacity>
            <Text style={{ color: palette.textSecondary }}>·</Text>
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { pta: 'pta_approved' } })
              }
            >
              <Text style={[styles.curatedLink, { color: BrandColors.success, fontWeight: '700' }]}>
                Official PTA Approved
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* 3 Trust Indicators */}
        <View style={styles.trustStack}>
          <View
            style={[
              styles.trustCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.trustTop}>
              <Ionicons name="shield-checkmark-outline" size={18} color={BrandColors.success} />
              <Text style={[styles.trustNum, { color: palette.textSecondary }]}>01</Text>
            </View>
            <Text style={[styles.trustTitle, { color: palette.text }]}>PTA Certified</Text>
            <Text style={[styles.trustDesc, { color: palette.textSecondary }]}>
              Every handset displays official tax registration
            </Text>
          </View>

          <View
            style={[
              styles.trustCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.trustTop}>
              <Ionicons name="phone-portrait-outline" size={18} color={BrandColors.primary} />
              <Text style={[styles.trustNum, { color: palette.textSecondary }]}>02</Text>
            </View>
            <Text style={[styles.trustTitle, { color: palette.text }]}>100% Smartphone Focus</Text>
            <Text style={[styles.trustDesc, { color: palette.textSecondary }]}>
              Zero cars, zero appliances, zero spam
            </Text>
          </View>

          <View
            style={[
              styles.trustCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.trustTop}>
              <Ionicons name="lock-closed-outline" size={18} color={BrandColors.primary} />
              <Text style={[styles.trustNum, { color: palette.textSecondary }]}>03</Text>
            </View>
            <Text style={[styles.trustTitle, { color: palette.text }]}>In-Hand Inspection</Text>
            <Text style={[styles.trustDesc, { color: palette.textSecondary }]}>
              Inspect physical hardware before paying
            </Text>
          </View>
        </View>

        {/* Spotlight Card */}
        <View style={styles.spotlightCard}>
          <View style={styles.spotlightTopRow}>
            <View style={styles.instantPill}>
              <Ionicons name="sparkles" size={12} color={BrandColors.featured} />
              <Text style={styles.instantPillText}>INSTANT PEER-TO-PEER</Text>
            </View>
            <View style={styles.liveRow}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>Live Marketplace</Text>
            </View>
          </View>

          <Text style={styles.spotlightKicker}>VERIFIED HANDSETS · 0% COMMISSION</Text>
          <Text style={styles.spotlightTitle}>Sell Your Mobile Today. Get Instant Cash.</Text>
          <Text style={styles.spotlightSub}>
            Connect directly with verified buyers across Pakistan. No middleman cuts, in-person cash inspection.
          </Text>

          <View style={styles.showcaseImgWrap}>
            <Image
              source={require('../../../assets/images/hero-smartphones.jpg')}
              style={styles.showcaseImg}
              resizeMode="cover"
            />
            <View style={styles.showcaseTopBadge}>
              <Ionicons name="shield-checkmark" size={13} color="#10B981" />
              <Text style={styles.showcaseTopBadgeText}>PTA Certified</Text>
            </View>
            <View style={styles.showcaseBottomBar}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="phone-portrait-outline" size={13} color={BrandColors.primary} />
                <Text style={styles.showcaseBottomLeft}>Direct Chat & Offers</Text>
              </View>
              <Text style={styles.showcaseBottomRight}>Free Listing</Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>LIST IN</Text>
              <Text style={styles.metricVal}>{'< 2 Minutes'}</Text>
            </View>
            <View style={[styles.metricCell, styles.metricMid]}>
              <Text style={styles.metricLabel}>COMMISSION</Text>
              <Text style={[styles.metricVal, { color: BrandColors.featured }]}>Rs 0 Free</Text>
            </View>
            <View style={styles.metricCell}>
              <Text style={styles.metricLabel}>DEAL SAFETY</Text>
              <Text style={styles.metricVal}>In-Hand Cash</Text>
            </View>
          </View>

          <View style={styles.spotlightBtns}>
            <TouchableOpacity
              onPress={() => router.push('/post-ad')}
              activeOpacity={0.9}
              style={styles.spotlightPrimaryBtn}
            >
              <Ionicons name="add" size={16} color="#FFFFFF" />
              <Text style={styles.spotlightPrimaryBtnText}>Post Smartphone Ad</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push('/(tabs)/explore')}
              activeOpacity={0.85}
              style={styles.spotlightSecondaryBtn}
            >
              <Text style={styles.spotlightSecondaryBtnText}>Browse Handsets</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* ── 2. Manufacturers Directory ────────────────────────────────────── */}
      <View style={styles.sectionBlock}>
        <View style={[styles.sectionHead, { borderBottomColor: palette.border }]}>
          <View>
            <Text style={styles.sectionKicker}>MANUFACTURERS DIRECTORY</Text>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Browse by Smartphone Brand
            </Text>
          </View>
          <TouchableOpacity onPress={() => router.push('/(tabs)/explore')}>
            <Text style={styles.sectionLink}>View All Brands →</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.brandsScroll}
        >
          {SMARTPHONE_BRANDS.map((b) => (
            <TouchableOpacity
              key={b.slug}
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { brand: b.slug } })
              }
              activeOpacity={0.85}
              style={[
                styles.brandCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={[styles.brandCardIcon, { backgroundColor: palette.background }]}>
                <Ionicons name="phone-portrait-outline" size={16} color={palette.text} />
              </View>
              <Text numberOfLines={1} style={[styles.brandCardName, { color: palette.text }]}>
                {b.name}
              </Text>
              <Text numberOfLines={1} style={[styles.brandCardSub, { color: palette.textSecondary }]}>
                {b.subText}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* ── 3. Flagship Tier Spotlight ────────────────────────────────────── */}
      {flagshipPhones.length > 0 ? (
        <View style={styles.flagshipSection}>
          <View style={styles.flagshipHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="sparkles" size={13} color={BrandColors.featured} />
              <Text style={styles.flagshipKicker}>EXECUTIVE HARDWARE COLLECTION</Text>
            </View>
            <Text style={styles.flagshipTitle}>Flagship Smartphones (150K+ PKR)</Text>
            <Text style={styles.flagshipSub}>
              High-performance iPhone Pro, Galaxy Ultra, and Foldable series with verified battery health and official PTA clearance.
            </Text>
            <TouchableOpacity
              onPress={() =>
                router.push({ pathname: '/(tabs)/explore', params: { min_price: '150000' } })
              }
              style={styles.flagshipBtn}
            >
              <Text style={styles.flagshipBtnText}>Explore All Flagships</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.flagshipGrid}>
            {flagshipPhones.slice(0, 2).map((phone) => (
              <View key={phone.id} style={styles.flagshipCol}>
                <AdCard
                  ad={phone}
                  onPress={openAd}
                  initialFavorited={favoriteIds.has(phone.id)}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* ── 4. Latest Smartphone Arrivals Heading ─────────────────────────── */}
      <View style={[styles.sectionHead, { borderBottomColor: palette.border, marginTop: 8 }]}>
        <View>
          <Text style={styles.sectionKicker}>LIVE FEED</Text>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Latest Smartphone Arrivals
          </Text>
        </View>
        <TouchableOpacity onPress={() => router.push('/(tabs)/explore')}>
          <Text style={styles.sectionLink}>Explore All {ads.length}+ Phones →</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  const renderFooter = () => (
    <View style={styles.footerSections}>
      {/* ── 5. Verification Manifesto ─────────────────────────────────────── */}
      <View
        style={[
          styles.manifestoCard,
          { backgroundColor: palette.card, borderColor: palette.border },
        ]}
      >
        <Text style={styles.sectionKicker}>THE MARKETPLACE STANDARD</Text>
        <Text style={[styles.manifestoTitle, { color: palette.text }]}>
          Why MobileBazar is Built Differently.
        </Text>
        <Text style={[styles.manifestoSub, { color: palette.textSecondary }]}>
          Traditional classified platforms are cluttered with fake ads, hidden faults, and confusing tax status. MobileBazar enforces smartphone-native transparency from day one.
        </Text>

        <View style={[styles.manifestoItems, { borderTopColor: palette.border }]}>
          <View style={styles.manifestoItem}>
            <View style={styles.manifestoNumBox}>
              <Text style={styles.manifestoNum}>01</Text>
            </View>
            <Text style={[styles.manifestoItemTitle, { color: palette.text }]}>
              PTA Status Clarity
            </Text>
            <Text style={[styles.manifestoItemDesc, { color: palette.textSecondary }]}>
              Clear distinction between PTA Approved, Non-PTA, JV, or Gevey SIM configurations so you never face unexpected cellular blocking.
            </Text>
          </View>

          <View style={styles.manifestoItem}>
            <View style={styles.manifestoNumBox}>
              <Text style={styles.manifestoNum}>02</Text>
            </View>
            <Text style={[styles.manifestoItemTitle, { color: palette.text }]}>
              Battery &amp; Spec Honesty
            </Text>
            <Text style={[styles.manifestoItemDesc, { color: palette.textSecondary }]}>
              Every listing reports genuine battery health percentage, storage capacity, RAM, and repair status without marketing exaggeration.
            </Text>
          </View>

          <View style={styles.manifestoItem}>
            <View style={styles.manifestoNumBox}>
              <Text style={styles.manifestoNum}>03</Text>
            </View>
            <Text style={[styles.manifestoItemTitle, { color: palette.text }]}>
              Verified Seller Verification
            </Text>
            <Text style={[styles.manifestoItemDesc, { color: palette.textSecondary }]}>
              Seller contact details require SMS phone verification. Connect directly via call or WhatsApp without middleman commission.
            </Text>
          </View>
        </View>
      </View>

      {/* ── 6. Editorial CTA Banner ───────────────────────────────────────── */}
      <View style={styles.ctaBanner}>
        <Text style={styles.ctaKicker}>FREE SELLER PUBLISHING</Text>
        <Text style={styles.ctaTitle}>Ready to Upgrade or Sell Your Handset?</Text>
        <Text style={styles.ctaSub}>
          Publish your device on Pakistan&apos;s verified smartphone exchange in under 2 minutes. Receive direct offers on WhatsApp or call from buyers in your neighborhood.
        </Text>
        <TouchableOpacity
          onPress={() => router.push('/post-ad')}
          activeOpacity={0.9}
          style={styles.ctaBtn}
        >
          <Text style={styles.ctaBtnText}>Post Your Smartphone Free</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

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
          contentContainerStyle={{ paddingBottom: BottomTabInset + 28 }}
          ListHeaderComponent={renderHeader}
          ListFooterComponent={renderFooter}
          renderItem={({ item }) => (
            <AdCard ad={item} onPress={openAd} initialFavorited={favoriteIds.has(item.id)} />
          )}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                fetchHomeData()
              }}
              tintColor={BrandColors.primary}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="phone-portrait-outline" size={38} color={BrandColors.primary} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No phone listings published yet
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/post-ad')}
                style={styles.emptyBtn}
              >
                <Text style={styles.emptyBtnText}>+ Post Free Phone Ad</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* City Picker Modal */}
      <Modal
        visible={cityModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCityModalOpen(false)}
      >
        <View style={styles.cityModalOverlay}>
          <View style={[styles.citySheet, { backgroundColor: palette.card }]}>
            <View style={[styles.citySheetHead, { borderBottomColor: palette.border }]}>
              <Text style={[styles.citySheetTitle, { color: palette.text }]}>Select City</Text>
              <TouchableOpacity onPress={() => setCityModalOpen(false)}>
                <Ionicons name="close" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              <TouchableOpacity
                onPress={() => {
                  setSelectedCity('')
                  setSelectedCityName('All Pakistan')
                  setCityModalOpen(false)
                }}
                style={[styles.cityOption, { borderBottomColor: palette.border }]}
              >
                <Text
                  style={[
                    styles.cityOptionText,
                    {
                      color: selectedCity === '' ? BrandColors.primary : palette.text,
                      fontWeight: selectedCity === '' ? '800' : '600',
                    },
                  ]}
                >
                  All Pakistan
                </Text>
                {selectedCity === '' ? (
                  <Ionicons name="checkmark" size={18} color={BrandColors.primary} />
                ) : null}
              </TouchableOpacity>
              {cities.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => {
                    setSelectedCity(c.slug)
                    setSelectedCityName(c.name)
                    setCityModalOpen(false)
                  }}
                  style={[styles.cityOption, { borderBottomColor: palette.border }]}
                >
                  <Text
                    style={[
                      styles.cityOptionText,
                      {
                        color: selectedCity === c.slug ? BrandColors.primary : palette.text,
                        fontWeight: selectedCity === c.slug ? '800' : '600',
                      },
                    ]}
                  >
                    {c.name}
                  </Text>
                  {selectedCity === c.slug ? (
                    <Ionicons name="checkmark" size={18} color={BrandColors.primary} />
                  ) : null}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  containerInner: { paddingHorizontal: 14, paddingTop: 16, gap: 22 },
  heroSection: { gap: 14 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kickerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: BrandColors.primary },
  kickerText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: BrandColors.primary,
  },
  heroHeadline: {
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: -0.9,
    lineHeight: 34,
  },
  heroSubtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  searchCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  citySelectBtn: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  citySelectText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  queryRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
  },
  queryInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  exploreCtaBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  exploreCtaText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  curatedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  curatedLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  curatedLink: {
    fontSize: 11,
    fontWeight: '600',
  },
  trustStack: { gap: 10 },
  trustCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  trustTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  trustNum: { fontSize: 10, fontWeight: '700' },
  trustTitle: { fontSize: 13, fontWeight: '800' },
  trustDesc: { fontSize: 11, marginTop: 2 },
  spotlightCard: {
    borderRadius: 24,
    backgroundColor: '#17152B',
    borderWidth: 1,
    borderColor: '#2D2947',
    padding: 18,
    gap: 12,
  },
  spotlightTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  instantPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(118,87,255,0.2)',
    borderWidth: 1,
    borderColor: 'rgba(118,87,255,0.4)',
  },
  instantPillText: {
    color: BrandColors.featured,
    fontSize: 10,
    fontWeight: '800',
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#10B981' },
  liveText: { color: '#9B98B2', fontSize: 11, fontWeight: '600' },
  spotlightKicker: {
    color: BrandColors.primaryLight,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  spotlightTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
    lineHeight: 25,
  },
  spotlightSub: {
    color: '#B5B3C7',
    fontSize: 12,
    lineHeight: 17,
  },
  showcaseImgWrap: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0E0D1A',
    position: 'relative',
  },
  showcaseImg: { width: '100%', height: '100%' },
  showcaseTopBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(23,21,43,0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  showcaseTopBadgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  showcaseBottomBar: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(23,21,43,0.94)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  showcaseBottomLeft: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  showcaseBottomRight: { color: BrandColors.featured, fontSize: 11, fontWeight: '800' },
  metricsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    paddingVertical: 10,
  },
  metricCell: { flex: 1, alignItems: 'center' },
  metricMid: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  metricLabel: { color: '#9B98B2', fontSize: 9, fontWeight: '700', letterSpacing: 0.6 },
  metricVal: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginTop: 2 },
  spotlightBtns: { gap: 8 },
  spotlightPrimaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  spotlightPrimaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  spotlightSecondaryBtn: {
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  spotlightSecondaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  sectionBlock: { gap: 12 },
  sectionHead: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 10,
  },
  sectionKicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: BrandColors.primary,
  },
  sectionTitle: { fontSize: 19, fontWeight: '900', marginTop: 2 },
  sectionLink: { fontSize: 12, fontWeight: '700', color: BrandColors.primary },
  brandsScroll: { gap: 10, paddingVertical: 4 },
  brandCard: {
    width: 142,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  brandCardIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  brandCardName: { fontSize: 13, fontWeight: '800' },
  brandCardSub: { fontSize: 10, fontWeight: '500' },
  flagshipSection: {
    borderRadius: 24,
    backgroundColor: '#17152B',
    borderWidth: 1,
    borderColor: '#2D2947',
    padding: 18,
    gap: 16,
  },
  flagshipHeader: { gap: 6 },
  flagshipKicker: { color: BrandColors.featured, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  flagshipTitle: { color: '#F7F6F2', fontSize: 22, fontWeight: '900' },
  flagshipSub: { color: '#9B98B2', fontSize: 12, lineHeight: 17 },
  flagshipBtn: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
  },
  flagshipBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  flagshipGrid: { flexDirection: 'row', gap: 10 },
  flagshipCol: { flex: 1 },
  gridRow: { paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  footerSections: { paddingHorizontal: 14, paddingTop: 18, gap: 20 },
  manifestoCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 10 },
  manifestoTitle: { fontSize: 20, fontWeight: '900' },
  manifestoSub: { fontSize: 12, lineHeight: 18 },
  manifestoItems: { marginTop: 8, paddingTop: 14, borderTopWidth: 1, gap: 16 },
  manifestoItem: { gap: 4 },
  manifestoNumBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  manifestoNum: { color: BrandColors.primary, fontSize: 11, fontWeight: '800' },
  manifestoItemTitle: { fontSize: 14, fontWeight: '800' },
  manifestoItemDesc: { fontSize: 12, lineHeight: 17 },
  ctaBanner: {
    borderRadius: 24,
    backgroundColor: '#17152B',
    borderWidth: 1,
    borderColor: '#2D2947',
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  ctaKicker: { color: BrandColors.featured, fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  ctaTitle: { color: '#F7F6F2', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  ctaSub: { color: '#9B98B2', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  ctaBtn: {
    marginTop: 6,
    width: '100%',
    height: 46,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  emptyBox: { padding: 36, alignItems: 'center', gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  emptyBtn: {
    marginTop: 4,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
  },
  emptyBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  cityModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  citySheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  citySheetHead: {
    padding: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  citySheetTitle: { fontSize: 16, fontWeight: '800' },
  cityOption: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cityOptionText: { fontSize: 14 },
})
