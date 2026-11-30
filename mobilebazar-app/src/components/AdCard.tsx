import { useEffect, useState } from 'react'
import { Image, StyleSheet, Text, TouchableOpacity, View, useColorScheme } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatPtaBadge, formatRelativeTime, formatStorage } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

interface AdCardProps {
  ad: ActiveAd
  onPress?: (ad: ActiveAd) => void
  compact?: boolean
  initialFavorited?: boolean
}

export function AdCard({ ad, onPress, compact = false, initialFavorited = false }: AdCardProps) {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light
  const pta = formatPtaBadge(ad.pta_status)
  const relTime = formatRelativeTime(ad.published_at)

  const [favorited, setFavorited] = useState(initialFavorited)

  useEffect(() => {
    setFavorited(initialFavorited)
  }, [initialFavorited])

  const handleToggleFavorite = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      router.push('/auth')
      return
    }
    const nextState = !favorited
    setFavorited(nextState)
    try {
      if (nextState) {
        await supabase.from('favorites').insert({ user_id: userData.user.id, ad_id: ad.id })
      } else {
        await supabase
          .from('favorites')
          .delete()
          .eq('user_id', userData.user.id)
          .eq('ad_id', ad.id)
      }
    } catch {
      setFavorited(!nextState)
    }
  }

  const specs: string[] = []
  if (ad.storage_gb) specs.push(formatStorage(ad.storage_gb))
  if (ad.ram_gb) specs.push(`${ad.ram_gb}GB RAM`)
  if (ad.battery_health) specs.push(`${ad.battery_health}% Batt`)

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => onPress?.(ad)}
      style={[
        styles.card,
        compact && styles.compactCard,
        { backgroundColor: palette.card, borderColor: palette.border },
      ]}
    >
      <View style={styles.imageWrapper}>
        <Image
          source={{ uri: getAdImageUrl(ad.cover_image_path) }}
          style={styles.cardImage}
          resizeMode="cover"
        />
        {ad.is_featured ? (
          <View style={styles.featuredBadge}>
            <Ionicons name="sparkles" size={10} color="#17152B" />
            <Text style={styles.featuredText}>Featured</Text>
          </View>
        ) : (
          <View style={styles.conditionBadge}>
            <Text style={styles.conditionText}>
              {ad.condition === 'new' ? 'Brand New' : 'Verified Used'}
            </Text>
          </View>
        )}

        {/* Favorite Heart Button matching web FavoriteButton */}
        <TouchableOpacity
          onPress={handleToggleFavorite}
          activeOpacity={0.75}
          accessibilityLabel={favorited ? 'Remove from favorites' : 'Save smartphone'}
          style={styles.favBtn}
        >
          <Ionicons
            name={favorited ? 'heart' : 'heart-outline'}
            size={16}
            color={favorited ? '#EF4444' : '#FFFFFF'}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        <View style={styles.brandRow}>
          <Text numberOfLines={1} style={[styles.brandLabel, { color: palette.textSecondary }]}>
            {(ad.brand_name || 'Smartphone').toUpperCase()}
          </Text>
          {ad.is_negotiable ? <Text style={styles.negotiableText}>negotiable</Text> : null}
        </View>

        <Text numberOfLines={1} style={[styles.title, { color: palette.text }]}>
          {ad.title}
        </Text>

        <View style={styles.specsRow}>
          <Text numberOfLines={1} style={[styles.specs, { color: palette.textSecondary }]}>
            {specs.join(' · ')}
            {specs.length > 0 ? ' · ' : ''}
          </Text>
          <View style={styles.ptaInline}>
            {pta.isApproved ? (
              <Ionicons name="shield-checkmark" size={11} color={BrandColors.success} />
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                fontSize: 10,
                color: pta.isApproved ? BrandColors.success : palette.textSecondary,
                fontWeight: '700',
              }}
            >
              {pta.label}
            </Text>
          </View>
        </View>

        <View style={[styles.footer, { borderTopColor: palette.border }]}>
          <View style={styles.priceBlock}>
            <Text style={[styles.priceCaption, { color: palette.textSecondary }]}>PRICE</Text>
            <Text numberOfLines={1} style={[styles.price, { color: palette.text }]}>
              {formatPrice(ad.price)}
            </Text>
          </View>
          <View style={styles.metaBlock}>
            {ad.city_name ? (
              <View style={styles.cityRow}>
                <Ionicons name="location-sharp" size={10} color={BrandColors.primary} />
                <Text numberOfLines={1} style={[styles.city, { color: palette.textSecondary }]}>
                  {ad.city_name}
                </Text>
              </View>
            ) : null}
            {relTime ? (
              <Text style={[styles.time, { color: palette.textSecondary }]}>{relTime}</Text>
            ) : null}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  compactCard: {
    width: 195,
    flex: 0,
  },
  imageWrapper: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: '#211E38',
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  featuredBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: BrandColors.featured,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  featuredText: {
    color: '#17152B',
    fontSize: 9,
    fontWeight: '800',
  },
  conditionBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(23, 21, 43, 0.82)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  conditionText: {
    color: '#F7F6F2',
    fontSize: 9,
    fontWeight: '600',
  },
  favBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(23, 21, 43, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 10,
    gap: 4,
    flex: 1,
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  brandLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    flex: 1,
  },
  negotiableText: {
    fontSize: 10,
    color: BrandColors.primary,
    fontWeight: '600',
  },
  title: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 17,
  },
  specsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  specs: {
    fontSize: 10,
    fontWeight: '500',
  },
  ptaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  footer: {
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 6,
  },
  priceBlock: {
    flex: 1,
    minWidth: 0,
  },
  priceCaption: {
    fontSize: 8,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  price: {
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  metaBlock: {
    alignItems: 'flex-end',
    maxWidth: 85,
  },
  cityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  city: {
    fontSize: 10,
    fontWeight: '600',
  },
  time: {
    fontSize: 9,
    opacity: 0.85,
  },
})
