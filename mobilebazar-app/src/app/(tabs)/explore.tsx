import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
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
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router'
import { AdCard } from '@/components/AdCard'
import { MobileHeader } from '@/components/MobileHeader'
import { BottomTabInset, BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'
import type { ActiveAd } from '@/types/ad'

const PTA_OPTIONS = [
  { id: 'all', label: 'All PTA Status' },
  { id: 'pta_approved', label: 'PTA Approved' },
  { id: 'cpid_approved', label: 'CPID Approved' },
  { id: 'non_pta_sim_working', label: 'Non-PTA (SIM)' },
  { id: 'non_pta', label: 'Non-PTA' },
  { id: 'jv_locked', label: 'JV Locked' },
]

const CONDITION_OPTIONS = [
  { id: 'all', label: 'Any Condition' },
  { id: 'new', label: 'Brand New' },
  { id: 'used', label: 'Used' },
]

const RAM_OPTIONS = [4, 6, 8, 12, 16]
const STORAGE_OPTIONS = [64, 128, 256, 512, 1024]
const BATTERY_OPTIONS = [80, 85, 90, 95]

const SORT_OPTIONS = [
  { id: 'newest', label: 'Newest First' },
  { id: 'price_asc', label: 'Price: Low to High' },
  { id: 'price_desc', label: 'Price: High to Low' },
]

interface RefOption {
  id: string
  name: string
  slug: string
}

export default function ExploreScreen() {
  const params = useLocalSearchParams<{
    q?: string
    pta?: string
    brand?: string
    city?: string
    min_price?: string
  }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [ads, setAds] = useState<ActiveAd[]>([])
  const [brands, setBrands] = useState<RefOption[]>([])
  const [cities, setCities] = useState<RefOption[]>([])
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filterModalOpen, setFilterModalOpen] = useState(false)
  const [sortModalOpen, setSortModalOpen] = useState(false)

  // Filters matching web FilterSidebar + SortDropdown
  const [query, setQuery] = useState(params.q || '')
  const [brandSlug, setBrandSlug] = useState(params.brand || 'all')
  const [citySlug, setCitySlug] = useState(params.city || 'all')
  const [minPrice, setMinPrice] = useState(params.min_price || '')
  const [maxPrice, setMaxPrice] = useState('')
  const [ptaFilter, setPtaFilter] = useState(params.pta || 'all')
  const [conditionFilter, setConditionFilter] = useState('all')
  const [ramFilter, setRamFilter] = useState<number | null>(null)
  const [storageFilter, setStorageFilter] = useState<number | null>(null)
  const [batteryFilter, setBatteryFilter] = useState<number | null>(null)
  const [sortBy, setSortBy] = useState('newest')

  // Sync incoming search params when navigated from Home / Drawer
  useEffect(() => {
    if (params.q !== undefined) setQuery(params.q)
    if (params.brand !== undefined) setBrandSlug(params.brand || 'all')
    if (params.city !== undefined) setCitySlug(params.city || 'all')
    if (params.pta !== undefined) setPtaFilter(params.pta || 'all')
    if (params.min_price !== undefined) setMinPrice(params.min_price || '')
  }, [params.q, params.brand, params.city, params.pta, params.min_price])

  const fetchCatalog = useCallback(async () => {
    try {
      const [{ data: adRows }, { data: brandRows }, { data: cityRows }, { data: userData }] =
        await Promise.all([
          supabase
            .from('active_ads_view')
            .select(
              'id, title, price, brand_name, brand_slug, model_name, city_name, city_slug, storage_gb, ram_gb, battery_health, pta_status, condition, is_featured, is_negotiable, cover_image_path, published_at'
            )
            .order('published_at', { ascending: false })
            .limit(80),
          supabase.from('brands').select('id, name, slug').order('name').limit(25),
          supabase.from('cities').select('id, name, slug').eq('is_active', true).order('name').limit(30),
          supabase.auth.getUser(),
        ])

      if (adRows) setAds(adRows as ActiveAd[])
      if (brandRows) setBrands(brandRows as RefOption[])
      if (cityRows) setCities(cityRows as RefOption[])

      if (userData?.user) {
        const { data: favs } = await supabase
          .from('favorites')
          .select('ad_id')
          .eq('user_id', userData.user.id)
        if (favs) setFavoriteIds(new Set(favs.map((f) => f.ad_id)))
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchCatalog()
  }, [fetchCatalog])

  useFocusEffect(
    useCallback(() => {
      fetchCatalog()
    }, [fetchCatalog])
  )

  const filteredAds = useMemo(() => {
    const q = query.trim().toLowerCase()
    const minP = minPrice ? Number(minPrice.replace(/[^0-9]/g, '')) : 0
    const maxP = maxPrice ? Number(maxPrice.replace(/[^0-9]/g, '')) : 0

    const list = ads.filter((ad) => {
      if (brandSlug !== 'all' && ad.brand_slug !== brandSlug) return false
      if (citySlug !== 'all' && ad.city_slug !== citySlug) return false
      if (ptaFilter !== 'all' && ad.pta_status !== ptaFilter) return false
      if (conditionFilter !== 'all' && ad.condition !== conditionFilter) return false
      if (ramFilter && ad.ram_gb !== ramFilter) return false
      if (storageFilter && ad.storage_gb !== storageFilter) return false
      if (batteryFilter && Number(ad.battery_health || 0) < batteryFilter) return false
      if (minP > 0 && Number(ad.price || 0) < minP) return false
      if (maxP > 0 && Number(ad.price || 0) > maxP) return false
      if (q) {
        const hay = `${ad.title} ${ad.brand_name || ''} ${ad.model_name || ''} ${ad.city_name || ''}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => Number(a.price || 0) - Number(b.price || 0))
    }
    if (sortBy === 'price_desc') {
      return [...list].sort((a, b) => Number(b.price || 0) - Number(a.price || 0))
    }
    return list
  }, [
    ads,
    query,
    brandSlug,
    citySlug,
    ptaFilter,
    conditionFilter,
    ramFilter,
    storageFilter,
    batteryFilter,
    minPrice,
    maxPrice,
    sortBy,
  ])

  const activeFilterCount = [
    brandSlug !== 'all',
    citySlug !== 'all',
    ptaFilter !== 'all',
    conditionFilter !== 'all',
    ramFilter !== null,
    storageFilter !== null,
    batteryFilter !== null,
    minPrice.length > 0,
    maxPrice.length > 0,
  ].filter(Boolean).length

  const resetFilters = () => {
    setQuery('')
    setBrandSlug('all')
    setCitySlug('all')
    setMinPrice('')
    setMaxPrice('')
    setPtaFilter('all')
    setConditionFilter('all')
    setRamFilter(null)
    setStorageFilter(null)
    setBatteryFilter(null)
    setSortBy('newest')
  }

  const activeChips: Array<{ key: string; label: string; onClear: () => void }> = []
  if (query.trim()) {
    activeChips.push({ key: 'q', label: `"${query.trim()}"`, onClear: () => setQuery('') })
  }
  if (brandSlug !== 'all') {
    const bName = brands.find((b) => b.slug === brandSlug)?.name || brandSlug
    activeChips.push({ key: 'brand', label: bName, onClear: () => setBrandSlug('all') })
  }
  if (citySlug !== 'all') {
    const cName = cities.find((c) => c.slug === citySlug)?.name || citySlug
    activeChips.push({ key: 'city', label: cName, onClear: () => setCitySlug('all') })
  }
  if (ptaFilter !== 'all') {
    const pName = PTA_OPTIONS.find((p) => p.id === ptaFilter)?.label || ptaFilter
    activeChips.push({ key: 'pta', label: pName, onClear: () => setPtaFilter('all') })
  }
  if (conditionFilter !== 'all') {
    activeChips.push({
      key: 'cond',
      label: conditionFilter === 'new' ? 'Brand New' : 'Used',
      onClear: () => setConditionFilter('all'),
    })
  }
  if (minPrice) {
    activeChips.push({ key: 'minP', label: `Min Rs ${minPrice}`, onClear: () => setMinPrice('') })
  }
  if (maxPrice) {
    activeChips.push({ key: 'maxP', label: `Max Rs ${maxPrice}`, onClear: () => setMaxPrice('') })
  }
  if (ramFilter) {
    activeChips.push({ key: 'ram', label: `${ramFilter}GB RAM`, onClear: () => setRamFilter(null) })
  }
  if (storageFilter) {
    activeChips.push({
      key: 'storage',
      label: `${storageFilter === 1024 ? '1TB' : `${storageFilter}GB`}`,
      onClear: () => setStorageFilter(null),
    })
  }
  if (batteryFilter) {
    activeChips.push({
      key: 'batt',
      label: `${batteryFilter}%+ Batt`,
      onClear: () => setBatteryFilter(null),
    })
  }

  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === sortBy)?.label || 'Newest First'

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {/* Page Header matching /ads */}
      <View style={[styles.pageHeader, { borderBottomColor: palette.border }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.pageTitle, { color: palette.text }]}>Smartphones for Sale</Text>
          <View style={styles.verifiedBadge}>
            <Text style={styles.verifiedBadgeText}>Verified Listings</Text>
          </View>
        </View>
        <Text style={[styles.pageSub, { color: palette.textSecondary }]}>
          Browse verified smartphones with certified PTA status and transparent battery health
        </Text>

        {/* Search & Controls Row */}
        <View style={styles.controlsRow}>
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons name="search" size={16} color={palette.textSecondary} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search model, brand, city..."
              placeholderTextColor={palette.textSecondary}
              style={[styles.searchInput, { color: palette.text }]}
            />
            {query.length > 0 ? (
              <TouchableOpacity onPress={() => setQuery('')}>
                <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Filter Drawer Trigger + Sort Dropdown */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={() => setFilterModalOpen(true)}
            style={[
              styles.actionBtn,
              {
                backgroundColor: activeFilterCount > 0 ? BrandColors.primary : palette.card,
                borderColor: activeFilterCount > 0 ? BrandColors.primary : palette.border,
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={15}
              color={activeFilterCount > 0 ? '#FFFFFF' : palette.text}
            />
            <Text
              style={[
                styles.actionBtnText,
                { color: activeFilterCount > 0 ? '#FFFFFF' : palette.text },
              ]}
            >
              Filters {activeFilterCount > 0 ? `(${activeFilterCount})` : ''}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setSortModalOpen(true)}
            style={[
              styles.actionBtn,
              { backgroundColor: palette.card, borderColor: palette.border, flex: 1 },
            ]}
          >
            <Ionicons name="swap-vertical-outline" size={15} color={palette.textSecondary} />
            <Text numberOfLines={1} style={[styles.actionBtnText, { color: palette.text, flex: 1 }]}>
              {activeSortLabel}
            </Text>
            <Ionicons name="chevron-down" size={14} color={palette.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Active Filter Chips */}
        {activeChips.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
          >
            {activeChips.map((chip) => (
              <TouchableOpacity
                key={chip.key}
                onPress={chip.onClear}
                style={[styles.activeChip, { backgroundColor: palette.card, borderColor: BrandColors.primary }]}
              >
                <Text style={styles.activeChipText}>{chip.label}</Text>
                <Ionicons name="close" size={12} color={BrandColors.primary} />
              </TouchableOpacity>
            ))}
            <TouchableOpacity onPress={resetFilters} style={styles.clearAllBtn}>
              <Text style={styles.clearAllText}>Clear All</Text>
            </TouchableOpacity>
          </ScrollView>
        ) : null}
      </View>

      {/* Results Grid */}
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
          contentContainerStyle={{ paddingTop: 12, paddingBottom: BottomTabInset + 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true)
                fetchCatalog()
              }}
              tintColor={BrandColors.primary}
            />
          }
          ListHeaderComponent={
            <Text style={[styles.resultsCount, { color: palette.textSecondary }]}>
              Showing {filteredAds.length} verified smartphone{filteredAds.length === 1 ? '' : 's'}
            </Text>
          }
          renderItem={({ item }) => (
            <AdCard
              ad={item}
              onPress={(ad) => router.push({ pathname: '/ad/[id]', params: { id: ad.id } })}
              initialFavorited={favoriteIds.has(item.id)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="search-outline" size={38} color={BrandColors.primary} />
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                No smartphones match your filters
              </Text>
              <TouchableOpacity onPress={resetFilters} style={styles.resetBtn}>
                <Text style={styles.resetBtnText}>Reset All Filters</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      {/* Sort Picker Modal */}
      <Modal
        visible={sortModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSortModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.sortSheet, { backgroundColor: palette.card }]}>
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Sort By</Text>
              <TouchableOpacity onPress={() => setSortModalOpen(false)}>
                <Ionicons name="close" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>
            {SORT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt.id}
                onPress={() => {
                  setSortBy(opt.id)
                  setSortModalOpen(false)
                }}
                style={[styles.sortOption, { borderBottomColor: palette.border }]}
              >
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: sortBy === opt.id ? '800' : '600',
                    color: sortBy === opt.id ? BrandColors.primary : palette.text,
                  }}
                >
                  {opt.label}
                </Text>
                {sortBy === opt.id ? (
                  <Ionicons name="checkmark" size={18} color={BrandColors.primary} />
                ) : null}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

      {/* Full Filter Drawer Modal matching FilterSidebar */}
      <Modal
        visible={filterModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: palette.card }]}>
            <View style={[styles.modalHeader, { borderBottomColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Filter Smartphones</Text>
              <TouchableOpacity onPress={() => setFilterModalOpen(false)}>
                <Ionicons name="close" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Brand */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>Brand</Text>
              <View style={styles.wrapRow}>
                <TouchableOpacity
                  onPress={() => setBrandSlug('all')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: brandSlug === 'all' ? BrandColors.primary : palette.background,
                      borderColor: brandSlug === 'all' ? BrandColors.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: brandSlug === 'all' ? '#FFF' : palette.text,
                    }}
                  >
                    All Brands
                  </Text>
                </TouchableOpacity>
                {brands.map((b) => {
                  const active = brandSlug === b.slug
                  return (
                    <TouchableOpacity
                      key={b.id}
                      onPress={() => setBrandSlug(active ? 'all' : b.slug)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {b.name}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* City */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>City</Text>
              <View style={styles.wrapRow}>
                <TouchableOpacity
                  onPress={() => setCitySlug('all')}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: citySlug === 'all' ? BrandColors.primary : palette.background,
                      borderColor: citySlug === 'all' ? BrandColors.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: citySlug === 'all' ? '#FFF' : palette.text,
                    }}
                  >
                    All Pakistan
                  </Text>
                </TouchableOpacity>
                {cities.map((c) => {
                  const active = citySlug === c.slug
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setCitySlug(active ? 'all' : c.slug)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Price Range */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>Price Range (PKR)</Text>
              <View style={styles.priceRow}>
                <TextInput
                  value={minPrice}
                  onChangeText={setMinPrice}
                  keyboardType="numeric"
                  placeholder="Min Price"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.priceInput,
                    {
                      backgroundColor: palette.background,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
                <TextInput
                  value={maxPrice}
                  onChangeText={setMaxPrice}
                  keyboardType="numeric"
                  placeholder="Max Price"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.priceInput,
                    {
                      backgroundColor: palette.background,
                      borderColor: palette.border,
                      color: palette.text,
                    },
                  ]}
                />
              </View>

              {/* PTA Status */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>PTA Status</Text>
              <View style={styles.wrapRow}>
                {PTA_OPTIONS.map((p) => {
                  const active = ptaFilter === p.id
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => setPtaFilter(p.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Condition */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>Condition</Text>
              <View style={styles.wrapRow}>
                {CONDITION_OPTIONS.map((c) => {
                  const active = conditionFilter === c.id
                  return (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setConditionFilter(c.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* RAM */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>RAM</Text>
              <View style={styles.wrapRow}>
                {RAM_OPTIONS.map((r) => {
                  const active = ramFilter === r
                  return (
                    <TouchableOpacity
                      key={r}
                      onPress={() => setRamFilter(active ? null : r)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {r}GB
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Storage */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>Storage</Text>
              <View style={styles.wrapRow}>
                {STORAGE_OPTIONS.map((s) => {
                  const active = storageFilter === s
                  return (
                    <TouchableOpacity
                      key={s}
                      onPress={() => setStorageFilter(active ? null : s)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {s === 1024 ? '1TB' : `${s}GB`}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Battery Health */}
              <Text style={[styles.filterLabel, { color: palette.text }]}>
                Minimum Battery Health
              </Text>
              <View style={styles.wrapRow}>
                {BATTERY_OPTIONS.map((b) => {
                  const active = batteryFilter === b
                  return (
                    <TouchableOpacity
                      key={b}
                      onPress={() => setBatteryFilter(active ? null : b)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '700',
                          color: active ? '#FFF' : palette.text,
                        }}
                      >
                        {b}%+
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              <View style={{ height: 24 }} />
            </ScrollView>

            <View style={[styles.modalFooter, { borderTopColor: palette.border }]}>
              <TouchableOpacity
                onPress={resetFilters}
                style={[styles.footerBtn, { borderColor: palette.border, borderWidth: 1 }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: palette.text }}>
                  Reset All
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setFilterModalOpen(false)}
                style={[styles.footerBtn, { backgroundColor: BrandColors.primary, flex: 2 }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#FFFFFF' }}>
                  Show {filteredAds.length} Phones
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pageHeader: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  pageTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  verifiedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(118,87,255,0.12)',
  },
  verifiedBadgeText: { fontSize: 10, fontWeight: '800', color: BrandColors.primary },
  pageSub: { fontSize: 12, lineHeight: 16 },
  controlsRow: { flexDirection: 'row', gap: 8 },
  searchWrap: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, fontWeight: '500' },
  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionBtnText: { fontSize: 12, fontWeight: '700' },
  chipsScroll: { gap: 6, paddingTop: 2 },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  activeChipText: { fontSize: 11, fontWeight: '700', color: BrandColors.primary },
  clearAllBtn: { paddingHorizontal: 8, justifyContent: 'center' },
  clearAllText: { fontSize: 11, fontWeight: '700', color: '#EF4444' },
  resultsCount: { paddingHorizontal: 14, paddingBottom: 10, fontSize: 11, fontWeight: '600' },
  gridRow: { paddingHorizontal: 14, gap: 10, marginBottom: 10 },
  emptyBox: { padding: 48, alignItems: 'center', gap: 10 },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  resetBtn: {
    marginTop: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
  },
  resetBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'flex-end',
  },
  sortSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  sortOption: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '85%',
  },
  modalHeader: {
    padding: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '800' },
  modalScroll: { paddingHorizontal: 16 },
  filterLabel: { fontSize: 13, fontWeight: '800', marginTop: 14, marginBottom: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  priceRow: { flexDirection: 'row', gap: 10 },
  priceInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
  },
  footerBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
