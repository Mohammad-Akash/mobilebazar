import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Linking,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { AdCard } from '@/components/AdCard'
import { MobileHeader } from '@/components/MobileHeader'
import { ZoomableImageModal } from '@/components/ZoomableImageModal'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatPtaBadge, formatRelativeTime, formatStorage } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const GALLERY_WIDTH = SCREEN_WIDTH - 28

interface AdDetailRow {
  id: string
  seller_id: string
  title: string
  price: number
  status: string | null
  description: string | null
  brand_name: string | null
  brand_slug: string | null
  model_name: string | null
  city_name: string | null
  city_slug: string | null
  area_name: string | null
  storage_gb: number | null
  ram_gb: number | null
  battery_health: number | null
  pta_status: string | null
  condition: string | null
  warranty_type: string | null
  warranty_months_remaining?: number | null
  color: string | null
  has_box: boolean | null
  has_accessories: boolean | null
  is_negotiable: boolean | null
  is_featured: boolean | null
  cover_image_path: string | null
  published_at: string | null
  seller_name: string | null
  seller_phone: string | null
}

interface SellerProfileMeta {
  full_name: string | null
  is_phone_verified: boolean | null
  created_at: string | null
}

export default function AdDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light
  const galleryRef = useRef<any>(null)

  const [ad, setAd] = useState<AdDetailRow | null>(null)
  const [sellerMeta, setSellerMeta] = useState<SellerProfileMeta | null>(null)
  const [images, setImages] = useState<string[]>([])
  const [similarAds, setSimilarAds] = useState<ActiveAd[]>([])
  const [activePhotoIndex, setActivePhotoIndex] = useState(0)
  const [zoomOpen, setZoomOpen] = useState(false)
  const [isFavorited, setIsFavorited] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const loadAdDetail = useCallback(async () => {
    if (!id) return
    try {
      const { data: adData, error } = await supabase
        .from('active_ads_view')
        .select('*')
        .eq('id', id)
        .maybeSingle()

      if (error || !adData) {
        setAd(null)
        return
      }

      const row = adData as AdDetailRow
      setAd(row)

      const [{ data: imgRows }, { data: userData }, { data: simRows }, { data: profData }] =
        await Promise.all([
          supabase
            .from('ad_images')
            .select('storage_path, position')
            .eq('ad_id', id)
            .order('position', { ascending: true }),
          supabase.auth.getUser(),
          supabase
            .from('active_ads_view')
            .select(
              'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
            )
            .neq('id', id)
            .eq('brand_slug', row.brand_slug || '')
            .limit(4),
          supabase
            .from('profiles')
            .select('full_name, is_phone_verified, created_at')
            .eq('id', row.seller_id)
            .maybeSingle(),
        ])

      const paths =
        imgRows && imgRows.length > 0
          ? imgRows.map((i) => getAdImageUrl(i.storage_path))
          : [getAdImageUrl(row.cover_image_path)]
      setImages(paths)
      setSimilarAds((simRows as ActiveAd[]) || [])
      if (profData) setSellerMeta(profData as SellerProfileMeta)

      if (userData.user) {
        setCurrentUserId(userData.user.id)
        const { data: fav } = await supabase
          .from('favorites')
          .select('id')
          .eq('user_id', userData.user.id)
          .eq('ad_id', id)
          .maybeSingle()
        setIsFavorited(Boolean(fav))
      }
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadAdDetail()
  }, [loadAdDetail])

  const toggleFavorite = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/auth')
      return
    }
    if (!id) return

    if (isFavorited) {
      setIsFavorited(false)
      await supabase
        .from('favorites')
        .delete()
        .eq('user_id', userData.user.id)
        .eq('ad_id', id)
    } else {
      setIsFavorited(true)
      await supabase.from('favorites').insert({ user_id: userData.user.id, ad_id: id })
    }
  }

  const handleChat = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/auth')
      return
    }
    if (!ad) return
    if (userData.user.id === ad.seller_id) {
      Alert.alert('Your Ad', 'You cannot chat with yourself on your own listing.')
      return
    }

    const { data: existing } = await supabase
      .from('conversations')
      .select('id')
      .eq('ad_id', ad.id)
      .eq('buyer_id', userData.user.id)
      .maybeSingle()

    if (existing?.id) {
      router.push({ pathname: '/chat/[id]', params: { id: existing.id } })
      return
    }

    const { data: created, error } = await supabase
      .from('conversations')
      .insert({
        ad_id: ad.id,
        buyer_id: userData.user.id,
        seller_id: ad.seller_id,
      })
      .select('id')
      .single()

    if (error || !created) {
      Alert.alert('Chat Error', error?.message || 'Could not start conversation.')
      return
    }
    router.push({ pathname: '/chat/[id]', params: { id: created.id } })
  }

  const fetchVerifiedContact = async (): Promise<{ phone?: string; whatsapp?: string } | null> => {
    if (!ad) return null
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/auth')
      return null
    }
    const { data: rpcData } = await supabase.rpc('get_seller_contact', { p_ad_id: ad.id })
    const row = Array.isArray(rpcData) ? rpcData[0] : rpcData
    return {
      phone: row?.phone || ad.seller_phone || undefined,
      whatsapp: row?.whatsapp_number || row?.phone || ad.seller_phone || undefined,
    }
  }

  const handleCall = async () => {
    const contact = await fetchVerifiedContact()
    if (!contact) return
    if (!contact.phone) {
      Alert.alert('Contact Seller', 'Seller phone number is not verified or hidden. Please use Chat instead.')
      return
    }
    Linking.openURL(`tel:${contact.phone}`)
  }

  const handleWhatsApp = async () => {
    const contact = await fetchVerifiedContact()
    if (!contact) return
    if (!contact.whatsapp) {
      Alert.alert('WhatsApp', 'Seller WhatsApp number is not available. Please use Chat instead.')
      return
    }
    const clean = contact.whatsapp.replace(/[^0-9]/g, '')
    const intl = clean.startsWith('0') ? `92${clean.slice(1)}` : clean
    const text = encodeURIComponent(`Assalam-o-Alaikum, I saw your "${ad?.title}" on MobileBazar.`)
    Linking.openURL(`https://wa.me/${intl}?text=${text}`)
  }

  const handleShare = async () => {
    if (!ad) return
    try {
      await Share.share({
        message: `Check out ${ad.title} for ${formatPrice(ad.price)} on MobileBazar: https://mobilebazar.pk/ad/${ad.id}`,
        title: ad.title,
      })
    } catch {}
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

  if (!ad) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
        <MobileHeader />
        <View style={[styles.center, { padding: 24 }]}>
          <Text style={[styles.notFoundTitle, { color: palette.text }]}>Listing Not Found</Text>
          <TouchableOpacity onPress={() => router.back()} style={styles.backFallbackBtn}>
            <Text style={styles.backFallbackText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  const pta = formatPtaBadge(ad.pta_status)
  const isOwner = Boolean(currentUserId && currentUserId === ad.seller_id)
  const sellerDisplayName = sellerMeta?.full_name || ad.seller_name || 'MobileBazar Seller'
  const memberSince = sellerMeta?.created_at
    ? new Date(sellerMeta.created_at).toLocaleDateString('en-PK', {
        month: 'short',
        year: 'numeric',
      })
    : 'Recently'

  const specs: Array<{
    icon: keyof typeof Ionicons.glyphMap
    label: string
    value: string
    isPtaBadge?: boolean
    ptaApproved?: boolean
    accent?: boolean
  }> = [
    {
      icon: 'phone-portrait-outline',
      label: 'Brand & Model',
      value: `${ad.brand_name || ''} ${ad.model_name || ''}`.trim() || '—',
    },
    {
      icon: 'shield-checkmark-outline',
      label: 'PTA Status',
      value: pta.label,
      isPtaBadge: true,
      ptaApproved: pta.isApproved,
    },
    {
      icon: 'sparkles-outline',
      label: 'Condition',
      value: ad.condition === 'new' ? 'Brand New' : 'Used Phone',
    },
    {
      icon: 'server-outline',
      label: 'Storage',
      value: ad.storage_gb ? formatStorage(ad.storage_gb) : '—',
    },
    {
      icon: 'hardware-chip-outline',
      label: 'RAM',
      value: ad.ram_gb ? `${ad.ram_gb} GB` : '—',
    },
    {
      icon: 'color-palette-outline',
      label: 'Color',
      value: ad.color || '—',
    },
    ...(ad.condition === 'new' && ad.battery_health == null
      ? []
      : [
          {
            icon: 'battery-charging-outline' as keyof typeof Ionicons.glyphMap,
            label: 'Battery Health',
            value: ad.battery_health != null ? `${ad.battery_health}% Maximum Capacity` : '—',
          },
        ]),
    {
      icon: 'cube-outline',
      label: 'Original Box',
      value: ad.has_box ? 'Included' : 'Phone Only',
      accent: Boolean(ad.has_box),
    },
    {
      icon: 'construct-outline',
      label: 'Accessories & Charger',
      value: ad.has_accessories ? 'Original Included' : 'Not Included',
      accent: Boolean(ad.has_accessories),
    },
    {
      icon: 'time-outline',
      label: 'Warranty',
      value: ad.warranty_type || 'No Warranty',
    },
  ]

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.container, { backgroundColor: palette.background }]}
    >
      {/* Same Shared MobileHeader as Website Mobile View */}
      <MobileHeader />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Breadcrumb Strip matching web */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.breadcrumbRow}
        >
          <TouchableOpacity onPress={() => router.navigate('/')}>
            <Text style={[styles.crumbLink, { color: palette.textSecondary }]}>Home</Text>
          </TouchableOpacity>
          {ad.city_name ? (
            <>
              <Ionicons name="chevron-forward" size={12} color={palette.textSecondary} />
              <TouchableOpacity
                onPress={() =>
                  router.push({ pathname: '/(tabs)/explore', params: { city: ad.city_slug || '' } })
                }
              >
                <Text style={[styles.crumbLink, { color: palette.textSecondary }]}>
                  {ad.city_name}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}
          {ad.brand_name ? (
            <>
              <Ionicons name="chevron-forward" size={12} color={palette.textSecondary} />
              <TouchableOpacity
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/explore',
                    params: { brand: ad.brand_slug || '' },
                  })
                }
              >
                <Text style={[styles.crumbLink, { color: palette.textSecondary }]}>
                  {ad.brand_name}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}
          <Ionicons name="chevron-forward" size={12} color={palette.textSecondary} />
          <Text numberOfLines={1} style={[styles.crumbActive, { color: palette.text }]}>
            {ad.title}
          </Text>
        </ScrollView>

        {/* Inactive Ad Warning */}
        {ad.status && ad.status !== 'active' ? (
          <View style={styles.inactiveBanner}>
            <Ionicons name="warning" size={18} color="#D97706" />
            <View style={{ flex: 1 }}>
              <Text style={styles.inactiveTitle}>This Smartphone Listing is No Longer Active</Text>
              <Text style={styles.inactiveSub}>
                This handset has been marked as sold or expired ({ad.status}).
              </Text>
            </View>
          </View>
        ) : null}

        {/* Rounded Gallery Container matching Gallery.tsx (rounded-3xl, contain, top-left counter, top-right zoom, bottom dots) */}
        <View style={styles.galleryOuter}>
          <View
            style={[
              styles.galleryCard,
              { backgroundColor: colorScheme === 'dark' ? '#0F172A' : '#E2E8F0', borderColor: palette.border },
            ]}
          >
            <ScrollView
              ref={galleryRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                const idx = Math.round(e.nativeEvent.contentOffset.x / GALLERY_WIDTH)
                setActivePhotoIndex(idx)
              }}
            >
              {images.map((uri, i) => (
                <TouchableOpacity
                  key={`${uri}-${i}`}
                  activeOpacity={0.95}
                  onPress={() => {
                    setActivePhotoIndex(i)
                    setZoomOpen(true)
                  }}
                  style={{ width: GALLERY_WIDTH, height: '100%' }}
                >
                  <Image source={{ uri }} style={styles.galleryImage} resizeMode="contain" />
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Counter Badge Top Left */}
            {images.length > 1 ? (
              <View style={styles.photoCounter}>
                <Ionicons name="images-outline" size={12} color="#FFFFFF" />
                <Text style={styles.photoCounterText}>
                  {activePhotoIndex + 1} / {images.length}
                </Text>
              </View>
            ) : null}

            {/* Zoom & Favorite Buttons Top Right */}
            <View style={styles.galleryTopRight}>
              <TouchableOpacity
                onPress={toggleFavorite}
                style={styles.galleryIconBtn}
                accessibilityLabel="Save phone"
              >
                <Ionicons
                  name={isFavorited ? 'heart' : 'heart-outline'}
                  size={17}
                  color={isFavorited ? '#EF4444' : '#FFFFFF'}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setZoomOpen(true)}
                style={styles.galleryIconBtn}
                accessibilityLabel="View full screen"
              >
                <Ionicons name="expand-outline" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Dot Indicators Bottom Center */}
            {images.length > 1 ? (
              <View style={styles.dotsRow}>
                {images.map((_, i) => (
                  <View
                    key={i}
                    style={[
                      styles.dot,
                      activePhotoIndex === i ? styles.dotActive : styles.dotInactive,
                    ]}
                  />
                ))}
              </View>
            ) : null}
          </View>
        </View>

        <ZoomableImageModal
          visible={zoomOpen}
          images={images}
          initialIndex={activePhotoIndex}
          onClose={() => setZoomOpen(false)}
        />

        <View style={styles.contentWrap}>
          {/* 1. Verified Phone Specifications Card (matches SpecTable.tsx order & style) */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.specHeaderRow}>
              <View style={styles.headingWithIcon}>
                <Ionicons name="phone-portrait-outline" size={17} color={BrandColors.primary} />
                <Text style={[styles.sectionHeading, { color: palette.text }]}>
                  Verified Phone Specifications
                </Text>
              </View>
              <Text style={{ fontSize: 11, color: palette.textSecondary, fontWeight: '600' }}>
                Smartphone Standard
              </Text>
            </View>

            <View style={styles.specList}>
              {specs.map((spec) => (
                <View
                  key={spec.label}
                  style={[
                    styles.specRowItem,
                    { backgroundColor: palette.background, borderColor: palette.border },
                  ]}
                >
                  <View
                    style={[
                      styles.specIconBox,
                      { backgroundColor: palette.card, borderColor: palette.border },
                    ]}
                  >
                    <Ionicons name={spec.icon} size={16} color={BrandColors.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.specLabel, { color: palette.textSecondary }]}>
                      {spec.label}
                    </Text>
                    {spec.isPtaBadge ? (
                      <View
                        style={[
                          styles.ptaSpecBadge,
                          {
                            backgroundColor: spec.ptaApproved
                              ? 'rgba(21,155,114,0.12)'
                              : 'rgba(245,158,11,0.12)',
                          },
                        ]}
                      >
                        <Ionicons
                          name="checkmark-circle"
                          size={12}
                          color={spec.ptaApproved ? BrandColors.success : '#D97706'}
                        />
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '800',
                            color: spec.ptaApproved ? BrandColors.success : '#D97706',
                          }}
                        >
                          {spec.value}
                        </Text>
                      </View>
                    ) : (
                      <Text
                        style={[
                          styles.specValue,
                          { color: spec.accent ? BrandColors.success : palette.text },
                        ]}
                      >
                        {spec.value}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* 2. Seller Note & Condition Details */}
          {ad.description ? (
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.headingWithIcon}>
                <Ionicons name="document-text-outline" size={18} color={BrandColors.primary} />
                <Text style={[styles.sectionHeading, { color: palette.text }]}>
                  Seller Note &amp; Condition Details
                </Text>
              </View>
              <Text style={[styles.descText, { color: palette.textSecondary }]}>
                {ad.description}
              </Text>
            </View>
          ) : null}

          {/* 3. Asking Price & Primary Info Card */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.priceRow}>
              <View>
                <Text style={[styles.askingLabel, { color: palette.textSecondary }]}>
                  ASKING PRICE
                </Text>
                <Text style={[styles.priceText, { color: BrandColors.primary }]}>
                  {formatPrice(ad.price)}
                </Text>
              </View>
              <View
                style={[
                  styles.negBadge,
                  { borderColor: palette.border, backgroundColor: palette.background },
                ]}
              >
                <Text style={[styles.negBadgeText, { color: palette.text }]}>
                  {ad.is_negotiable ? 'Negotiable' : 'Fixed Price'}
                </Text>
              </View>
            </View>

            <View style={[styles.titleDivider, { borderTopColor: palette.border }]}>
              <Text style={[styles.adTitle, { color: palette.text }]}>{ad.title}</Text>
              <View style={styles.metaRow}>
                <View style={styles.metaItem}>
                  <Ionicons name="location-outline" size={13} color={BrandColors.primary} />
                  <Text style={[styles.locationLine, { color: palette.textSecondary }]}>
                    {[ad.city_name, ad.area_name].filter(Boolean).join(', ') || 'Pakistan'}
                  </Text>
                </View>
                <Text style={{ color: palette.textSecondary }}>•</Text>
                <View style={styles.metaItem}>
                  <Ionicons name="time-outline" size={13} color={palette.textSecondary} />
                  <Text style={[styles.locationLine, { color: palette.textSecondary }]}>
                    {formatRelativeTime(ad.published_at)}
                  </Text>
                </View>
              </View>
            </View>

            <View style={[styles.quickBadges, { borderTopColor: palette.border }]}>
              <View style={[styles.qBadge, { backgroundColor: palette.background }]}>
                <Text style={[styles.qBadgeText, { color: palette.text }]}>
                  {ad.condition === 'new' ? '✨ Brand New' : '📱 Used Phone'}
                </Text>
              </View>
              <View
                style={[
                  styles.qBadge,
                  {
                    backgroundColor: pta.isApproved
                      ? 'rgba(21,155,114,0.14)'
                      : 'rgba(245,158,11,0.14)',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.qBadgeText,
                    { color: pta.isApproved ? BrandColors.success : '#D97706' },
                  ]}
                >
                  {pta.label}
                </Text>
              </View>
              {ad.storage_gb ? (
                <View style={[styles.qBadge, { backgroundColor: 'rgba(118,87,255,0.12)' }]}>
                  <Text style={[styles.qBadgeText, { color: BrandColors.primary }]}>
                    {ad.storage_gb} GB Storage
                  </Text>
                </View>
              ) : null}
              {ad.battery_health != null ? (
                <View style={[styles.qBadge, { backgroundColor: 'rgba(21,155,114,0.14)' }]}>
                  <Text style={[styles.qBadgeText, { color: BrandColors.success }]}>
                    🔋 {ad.battery_health}% Battery
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* 4. Contact Seller / Owner Actions Card */}
          <View
            style={[
              styles.sectionCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {isOwner ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.ownerBadgeText}>✓ This is your listing</Text>
                <View style={styles.ownerActionsRow}>
                  <TouchableOpacity
                    onPress={() => router.push({ pathname: '/edit-ad/[id]', params: { id: ad.id } })}
                    style={[styles.contactPrimaryBtn, { flex: 1 }]}
                  >
                    <Ionicons name="pricetag-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.contactPrimaryText}>Edit Handset Ad</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => router.push('/manage-ads')}
                    style={[styles.contactOutlineBtn, { borderColor: palette.border, paddingHorizontal: 14 }]}
                  >
                    <Text style={[styles.contactOutlineText, { color: palette.text }]}>Manage</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <TouchableOpacity onPress={handleChat} style={styles.contactPrimaryBtn}>
                  <Ionicons name="chatbubble-ellipses-outline" size={18} color="#FFFFFF" />
                  <Text style={styles.contactPrimaryText}>Chat with Seller</Text>
                </TouchableOpacity>
                <View style={styles.secondaryContactRow}>
                  <TouchableOpacity
                    onPress={handleCall}
                    style={[styles.contactOutlineBtn, { borderColor: palette.border, flex: 1 }]}
                  >
                    <Ionicons name="call-outline" size={16} color={palette.text} />
                    <Text style={[styles.contactOutlineText, { color: palette.text }]}>Call</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleWhatsApp}
                    style={[styles.whatsappBtn, { flex: 1 }]}
                  >
                    <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                    <Text style={styles.whatsappBtnText}>WhatsApp</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* 5. Seller Profile Card */}
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() =>
              router.push({ pathname: '/seller/[id]', params: { id: ad.seller_id } })
            }
            style={[
              styles.sectionCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={styles.sellerRow}>
              <View style={styles.sellerAvatar}>
                <Text style={styles.sellerAvatarText}>
                  {sellerDisplayName.charAt(0).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.sellerNameRow}>
                  <Text numberOfLines={1} style={[styles.sellerName, { color: palette.text }]}>
                    {sellerDisplayName}
                  </Text>
                  {sellerMeta?.is_phone_verified ? (
                    <View style={styles.verifiedPhonePill}>
                      <Ionicons name="shield-checkmark" size={11} color={BrandColors.success} />
                      <Text style={styles.verifiedPhoneText}>Verified Phone</Text>
                    </View>
                  ) : (
                    <View style={[styles.unverifiedPill, { backgroundColor: palette.background }]}>
                      <Text style={{ fontSize: 10, fontWeight: '600', color: palette.textSecondary }}>
                        Unverified
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.sellerHint, { color: palette.textSecondary }]}>
                  Member since {memberSince} • Tap to view listings
                </Text>
              </View>
            </View>
          </TouchableOpacity>

          {/* 6. MobileBazar Buyer Safety Checklist + Share & Report (matches SafetyTips.tsx) */}
          <View style={styles.safetyBox}>
            <View style={styles.headingWithIcon}>
              <Ionicons name="shield-outline" size={17} color="#D97706" />
              <Text style={[styles.safetyTitle, { color: colorScheme === 'dark' ? '#FCD34D' : '#78350F' }]}>
                MobileBazar Buyer Safety Checklist
              </Text>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[styles.safetyLine, { color: colorScheme === 'dark' ? '#FDE68A' : '#78350F' }]}>
                • Meet the seller in a busy, well-lit public place (e.g. coffee shop or mall).
              </Text>
              <Text style={[styles.safetyLine, { color: colorScheme === 'dark' ? '#FDE68A' : '#78350F' }]}>
                • Verify IMEI and PTA status by dialing *#06# on the dial pad.
              </Text>
              <Text style={[styles.safetyLine, { color: colorScheme === 'dark' ? '#FDE68A' : '#78350F' }]}>
                • Never send advance bank or JazzCash payments before inspecting the handset.
              </Text>
            </View>
          </View>

          <View style={styles.shareReportRow}>
            <TouchableOpacity
              onPress={handleShare}
              style={[
                styles.shareBtn,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons name="share-social-outline" size={16} color={palette.textSecondary} />
              <Text style={[styles.shareBtnText, { color: palette.text }]}>Share Phone</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                router.push({
                  pathname: '/report-ad',
                  params: { adId: ad.id, title: ad.title },
                })
              }
              style={styles.reportOutlineBtn}
            >
              <Ionicons name="flag-outline" size={16} color="#EF4444" />
              <Text style={styles.reportOutlineText}>Report</Text>
            </TouchableOpacity>
          </View>

          {/* 7. Similar Smartphones */}
          {similarAds.length > 0 ? (
            <View style={[styles.similarSection, { borderTopColor: palette.border }]}>
              <View style={styles.similarHead}>
                <View>
                  <Text style={[styles.similarHeading, { color: palette.text }]}>
                    Similar Smartphones
                  </Text>
                  <Text style={{ fontSize: 11, color: palette.textSecondary }}>
                    Compare other {ad.brand_name || 'phone'} listings
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/explore',
                      params: { brand: ad.brand_slug || '' },
                    })
                  }
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: BrandColors.primary }}>
                    Explore All ›
                  </Text>
                </TouchableOpacity>
              </View>
              <View style={styles.similarGrid}>
                {similarAds.map((sim) => (
                  <View key={sim.id} style={styles.similarCell}>
                    <AdCard
                      ad={sim}
                      onPress={(item) =>
                        router.push({ pathname: '/ad/[id]', params: { id: item.id } })
                      }
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Bar matching web */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: palette.card, borderTopColor: palette.border },
        ]}
      >
        <View style={{ minWidth: 95 }}>
          <Text style={[styles.bottomPriceLabel, { color: palette.textSecondary }]}>PRICE</Text>
          <Text numberOfLines={1} style={[styles.bottomPriceVal, { color: palette.text }]}>
            {formatPrice(ad.price)}
          </Text>
        </View>

        {isOwner ? (
          <TouchableOpacity
            onPress={() => router.push({ pathname: '/edit-ad/[id]', params: { id: ad.id } })}
            style={[styles.bottomPrimaryBtn, { flex: 1 }]}
          >
            <Text style={styles.bottomPrimaryBtnText}>Edit Handset Ad</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.bottomBtns}>
            <TouchableOpacity onPress={handleChat} style={[styles.bottomPrimaryBtn, { flex: 1 }]}>
              <Ionicons name="chatbubble-ellipses-outline" size={16} color="#FFFFFF" />
              <Text style={styles.bottomPrimaryBtnText}>Chat</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleCall}
              style={[styles.bottomIconBtn, { borderColor: palette.border }]}
            >
              <Ionicons name="call-outline" size={18} color={palette.text} />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleWhatsApp} style={styles.bottomWaBtn}>
              <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  notFoundTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  backFallbackBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
  },
  backFallbackText: { color: '#FFFFFF', fontWeight: '700' },
  scrollContent: { paddingBottom: 24 },
  breadcrumbRow: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  crumbLink: { fontSize: 11, fontWeight: '600' },
  crumbActive: { fontSize: 11, fontWeight: '700', maxWidth: 160 },
  inactiveBanner: {
    marginHorizontal: 14,
    marginBottom: 10,
    padding: 12,
    borderRadius: 20,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inactiveTitle: { fontSize: 13, fontWeight: '800', color: '#D97706' },
  inactiveSub: { fontSize: 11, color: '#B45309', marginTop: 2 },
  galleryOuter: { paddingHorizontal: 14 },
  galleryCard: {
    width: GALLERY_WIDTH,
    aspectRatio: 4 / 3,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  galleryImage: { width: '100%', height: '100%' },
  photoCounter: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(15,23,42,0.75)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  photoCounterText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  galleryTopRight: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    gap: 8,
  },
  galleryIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15,23,42,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    position: 'absolute',
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  dot: { height: 6, borderRadius: 3 },
  dotActive: { width: 16, backgroundColor: BrandColors.primary },
  dotInactive: { width: 6, backgroundColor: 'rgba(255,255,255,0.7)' },
  contentWrap: { padding: 14, gap: 14 },
  sectionCard: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  specHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  specList: { gap: 8 },
  specRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  specIconBox: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specLabel: { fontSize: 11, fontWeight: '600' },
  specValue: { fontSize: 13, fontWeight: '800', marginTop: 1 },
  ptaSpecBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 3,
  },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  askingLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  priceText: { fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  negBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, borderWidth: 1 },
  negBadgeText: { fontSize: 11, fontWeight: '700' },
  titleDivider: { paddingTop: 12, borderTopWidth: 1, gap: 6 },
  adTitle: { fontSize: 19, fontWeight: '900', lineHeight: 24 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  locationLine: { fontSize: 12, fontWeight: '500' },
  quickBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingTop: 10, borderTopWidth: 1 },
  qBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  qBadgeText: { fontSize: 11, fontWeight: '700' },
  ownerBadgeText: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: BrandColors.primary },
  ownerActionsRow: { flexDirection: 'row', gap: 8 },
  contactPrimaryBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  contactPrimaryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryContactRow: { flexDirection: 'row', gap: 8 },
  contactOutlineBtn: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  contactOutlineText: { fontSize: 13, fontWeight: '700' },
  whatsappBtn: {
    height: 44,
    borderRadius: 14,
    backgroundColor: '#159B72',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  whatsappBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  headingWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionHeading: { fontSize: 15, fontWeight: '800' },
  descText: { fontSize: 13, lineHeight: 20 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sellerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sellerAvatarText: { color: BrandColors.primary, fontSize: 18, fontWeight: '900' },
  sellerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  sellerName: { fontSize: 15, fontWeight: '800' },
  verifiedPhonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(21,155,114,0.15)',
  },
  verifiedPhoneText: { fontSize: 10, fontWeight: '800', color: BrandColors.success },
  unverifiedPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 },
  sellerHint: { fontSize: 11, marginTop: 2 },
  safetyBox: {
    borderRadius: 24,
    backgroundColor: 'rgba(245,158,11,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.25)',
    padding: 16,
    gap: 8,
  },
  safetyTitle: { fontSize: 13, fontWeight: '800' },
  safetyLine: { fontSize: 12, lineHeight: 17 },
  shareReportRow: { flexDirection: 'row', gap: 10 },
  shareBtn: {
    flex: 1,
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareBtnText: { fontSize: 12, fontWeight: '700' },
  reportOutlineBtn: {
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  reportOutlineText: { fontSize: 12, fontWeight: '700', color: '#EF4444' },
  similarSection: { gap: 12, marginTop: 6, paddingTop: 18, borderTopWidth: 1 },
  similarHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  similarHeading: { fontSize: 18, fontWeight: '900' },
  similarGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  similarCell: { width: '48.5%' },
  bottomBar: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bottomPriceLabel: { fontSize: 9, fontWeight: '800' },
  bottomPriceVal: { fontSize: 16, fontWeight: '900' },
  bottomBtns: { flex: 1, flexDirection: 'row', gap: 8 },
  bottomPrimaryBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  bottomPrimaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  bottomIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomWaBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#159B72',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
