import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { formatStorage } from '@/lib/format'
import { supabase } from '@/lib/supabase'

// ─── Constants ───────────────────────────────────────────────────────────────

interface OptionRow {
  id: string
  name: string
  slug?: string
}

const PTA_OPTIONS = [
  { id: 'pta_approved', label: 'PTA Approved' },
  { id: 'cpid_approved', label: 'CPID Approved' },
  { id: 'non_pta', label: 'Non-PTA' },
  { id: 'jv', label: 'JV / Gevey' },
]

const STATUS_OPTIONS = [
  { id: 'active', label: '🟢 Active' },
  { id: 'sold', label: '✅ Sold' },
  { id: 'paused', label: '⏸ Paused' },
]

const WARRANTY_OPTIONS = ['None', 'Checking Warranty', '3 Months', '6 Months', 'Official 1 Year']
const STORAGE_OPTIONS = [64, 128, 256, 512, 1024]
const RAM_OPTIONS = [4, 6, 8, 12, 16]

// Sections that mirror web's EditAdForm sections
const SECTIONS = [
  { title: 'Brand & Model', icon: 'phone-portrait-outline' },
  { title: 'Specifications', icon: 'hardware-chip-outline' },
  { title: 'Price & Notes', icon: 'cash-outline' },
  { title: 'Photos', icon: 'camera-outline' },
  { title: 'Location', icon: 'location-outline' },
] as const

// ─── Component ────────────────────────────────────────────────────────────────

export default function EditAdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Section 1 – Brand & Model
  const [brandId, setBrandId] = useState('')
  const [brandName, setBrandName] = useState('')
  const [modelId, setModelId] = useState<string | null>(null)
  const [modelName, setModelName] = useState('')
  const [modelSearch, setModelSearch] = useState('')
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState('active')
  const [brands, setBrands] = useState<OptionRow[]>([])
  const [models, setModels] = useState<OptionRow[]>([])

  // Section 2 – Specifications
  const [condition, setCondition] = useState<'used' | 'new'>('used')
  const [ptaStatus, setPtaStatus] = useState('pta_approved')
  const [storageGb, setStorageGb] = useState(128)
  const [ramGb, setRamGb] = useState(8)
  const [color, setColor] = useState('')
  const [batteryHealth, setBatteryHealth] = useState('')
  const [warranty, setWarranty] = useState('None')
  const [boxAvailable, setBoxAvailable] = useState(true)
  const [chargerAvailable, setChargerAvailable] = useState(true)

  // Section 3 – Price & Notes
  const [price, setPrice] = useState('')
  const [isNegotiable, setIsNegotiable] = useState(true)
  const [description, setDescription] = useState('')

  // Section 4 – Photos
  const [existingImages, setExistingImages] = useState<{ path: string; url: string }[]>([])
  const [newPhotoUris, setNewPhotoUris] = useState<string[]>([])
  const [deletedPaths, setDeletedPaths] = useState<string[]>([])

  // Section 5 – Location
  const [cityId, setCityId] = useState('')
  const [cityName, setCityName] = useState('')
  const [citySearch, setCitySearch] = useState('')
  const [areaId, setAreaId] = useState<string | null>(null)
  const [areaName, setAreaName] = useState('')
  const [areaSearch, setAreaSearch] = useState('')
  const [cities, setCities] = useState<OptionRow[]>([])
  const [areas, setAreas] = useState<OptionRow[]>([])
  const [customAreaMode, setCustomAreaMode] = useState(false)
  const [customAreaName, setCustomAreaName] = useState('')
  const [contactPreference, setContactPreference] = useState<'both' | 'whatsapp' | 'phone'>('both')

  // ── Load reference lists ───────────────────────────────────────────────────
  useEffect(() => {
    async function loadMeta() {
      const [{ data: bData }, { data: cData }] = await Promise.all([
        supabase.from('brands').select('id, name, slug').order('name').limit(30),
        supabase.from('cities').select('id, name, slug').eq('is_active', true).order('name').limit(30),
      ])
      if (bData) setBrands(bData as OptionRow[])
      if (cData) setCities(cData as OptionRow[])
    }
    loadMeta()
  }, [])

  // ── Load models when brandId changes ───────────────────────────────────────
  useEffect(() => {
    if (!brandId) return
    supabase
      .from('models')
      .select('id, name')
      .eq('brand_id', brandId)
      .order('name')
      .limit(60)
      .then(({ data }) => setModels((data as OptionRow[]) || []))
  }, [brandId])

  // ── Load areas when cityId changes ─────────────────────────────────────────
  useEffect(() => {
    if (!cityId) return
    supabase
      .from('areas')
      .select('id, name')
      .eq('city_id', cityId)
      .eq('is_active', true)
      .order('name')
      .limit(30)
      .then(({ data }) => {
        setAreas((data as OptionRow[]) || [])
      })
  }, [cityId])

  // ── Load existing ad ───────────────────────────────────────────────────────
  useEffect(() => {
    async function loadAd() {
      if (!id) return
      try {
        const { data } = await supabase
          .from('ads')
          .select(
            `title, price, status, condition, pta_status, storage_gb, ram_gb, color,
             battery_health, has_box, has_accessories, is_negotiable, description,
             warranty_type, warranty_months_remaining, contact_preference,
             brand_id, model_id, city_id, area_id,
             brands(id, name), models(id, name),
             cities(id, name), areas(id, name),
             ad_images(storage_path, position)`
          )
          .eq('id', id)
          .maybeSingle()

        if (data) {
          setTitle(data.title || '')
          setPrice(String(data.price || ''))
          setStatus(data.status || 'active')
          setCondition(data.condition === 'new' ? 'new' : 'used')
          setPtaStatus(data.pta_status || 'pta_approved')
          if (data.storage_gb) setStorageGb(data.storage_gb)
          if (data.ram_gb) setRamGb(data.ram_gb)
          setColor(data.color || '')
          setBatteryHealth(data.battery_health ? String(data.battery_health) : '')
          setBoxAvailable(Boolean(data.has_box))
          setChargerAvailable(Boolean(data.has_accessories))
          setIsNegotiable(Boolean(data.is_negotiable))
          setDescription(data.description || '')
          setContactPreference((data.contact_preference as 'both' | 'whatsapp' | 'phone') || 'both')

          // warranty
          const wMonths = data.warranty_months_remaining ?? 0
          if (wMonths === 0) setWarranty('None')
          else if (wMonths === 1) setWarranty('Checking Warranty')
          else if (wMonths === 3) setWarranty('3 Months')
          else if (wMonths === 6) setWarranty('6 Months')
          else if (wMonths === 12) setWarranty('Official 1 Year')

          // brand / model
          if (data.brand_id) {
            setBrandId(data.brand_id)
            const b = data.brands as unknown as { id: string; name: string } | null
            if (b) setBrandName(b.name)
          }
          if (data.model_id) {
            setModelId(data.model_id)
            const m = data.models as unknown as { id: string; name: string } | null
            if (m) setModelName(m.name)
          }

          // city / area
          if (data.city_id) {
            setCityId(data.city_id)
            const c = data.cities as unknown as { id: string; name: string } | null
            if (c) setCityName(c.name)
          }
          if (data.area_id) {
            setAreaId(data.area_id)
            const a = data.areas as unknown as { id: string; name: string } | null
            if (a) setAreaName(a.name)
          }

          // images
          const imgs = (data.ad_images as { storage_path: string; position: number }[]) || []
          const sorted = [...imgs].sort((a, b) => a.position - b.position)
          const withUrls = sorted.map((img) => {
            const { data: urlData } = supabase.storage
              .from('ad-images')
              .getPublicUrl(img.storage_path)
            return { path: img.storage_path, url: urlData.publicUrl }
          })
          setExistingImages(withUrls)
        }
      } finally {
        setLoading(false)
      }
    }
    loadAd()
  }, [id])

  // ── Helpers ────────────────────────────────────────────────────────────────

  const pickPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow photo library access to upload photos.')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, 6 - existingImages.length - newPhotoUris.length),
      quality: 0.75,
    })
    if (!result.canceled && result.assets.length > 0) {
      const picked = result.assets.map((a) => a.uri)
      setNewPhotoUris((prev) => [...prev, ...picked].slice(0, 6))
    }
  }

  const takePhoto = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow camera access to take photos.')
      return
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.75 })
    if (!result.canceled && result.assets.length > 0) {
      setNewPhotoUris((prev) => [...prev, result.assets[0].uri].slice(0, 6))
    }
  }

  const removeExistingImage = (path: string) => {
    setExistingImages((prev) => prev.filter((img) => img.path !== path))
    setDeletedPaths((prev) => [...prev, path])
  }

  const removeNewPhoto = (index: number) => {
    setNewPhotoUris((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSave = useCallback(async () => {
    const numericPrice = Number(price.replace(/[^0-9]/g, ''))
    if (!title.trim()) {
      Alert.alert('Invalid Input', 'Please enter a listing title.')
      return
    }
    if (!numericPrice || numericPrice < 1000) {
      Alert.alert('Invalid Price', 'Please enter a valid price (min Rs 1,000).')
      return
    }

    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      Alert.alert('Sign In Required', 'Please sign in to save changes.')
      return
    }

    setSaving(true)
    try {
      // ── 1. Upload new photos ─────────────────────────────────────────────
      const uploadedPaths: string[] = []
      for (let i = 0; i < newPhotoUris.length; i++) {
        try {
          const uri = newPhotoUris[i]
          const response = await fetch(uri)
          const blob = await response.blob()
          const ext = uri.split('.').pop()?.toLowerCase() || 'jpg'
          const filePath = `${userData.user.id}/${Date.now()}_${i}.${ext}`
          const { error: upErr } = await supabase.storage
            .from('ad-images')
            .upload(filePath, blob, { contentType: `image/${ext === 'png' ? 'png' : 'jpeg'}` })
          if (!upErr) uploadedPaths.push(filePath)
        } catch {}
      }

      // ── 2. Delete removed existing images ─────────────────────────────────
      if (deletedPaths.length > 0) {
        await supabase.from('ad_images').delete().eq('ad_id', id).in('storage_path', deletedPaths)
        await supabase.storage.from('ad-images').remove(deletedPaths)
      }

      // ── 3. Insert new ad_images rows ──────────────────────────────────────
      if (uploadedPaths.length > 0) {
        const startPos = existingImages.length
        await supabase.from('ad_images').insert(
          uploadedPaths.map((p, idx) => ({
            ad_id: id,
            storage_path: p,
            position: startPos + idx,
          }))
        )
      }

      // ── 4. warranty mapping ────────────────────────────────────────────────
      const warrantyMonthsMap: Record<string, number> = {
        None: 0,
        'Checking Warranty': 1,
        '3 Months': 3,
        '6 Months': 6,
        'Official 1 Year': 12,
      }
      const warrantyMonths = warrantyMonthsMap[warranty] ?? 0
      const resolvedWarrantyType = warrantyMonths > 0 ? 'in_warranty' : 'none'

      // ── 5. Update ad row ──────────────────────────────────────────────────
      const { error } = await supabase
        .from('ads')
        .update({
          title: title.trim(),
          price: numericPrice,
          status,
          condition,
          pta_status: ptaStatus,
          storage_gb: storageGb,
          ram_gb: ramGb,
          color: color.trim() || null,
          battery_health: batteryHealth ? Number(batteryHealth) : null,
          has_box: boxAvailable,
          has_accessories: chargerAvailable,
          is_negotiable: isNegotiable,
          description: description.trim() || null,
          warranty_type: resolvedWarrantyType,
          warranty_months_remaining: warrantyMonths,
          contact_preference: contactPreference,
          ...(brandId ? { brand_id: brandId } : {}),
          ...(modelId ? { model_id: modelId } : {}),
          ...(cityId ? { city_id: cityId } : {}),
          area_id: areaId,
        })
        .eq('id', id)

      if (error) {
        Alert.alert('Error', error.message)
        return
      }

      Alert.alert('Updated ✅', 'Your smartphone listing has been updated.', [
        { text: 'OK', onPress: () => router.back() },
      ])
    } finally {
      setSaving(false)
    }
  }, [
    id, title, price, status, condition, ptaStatus, storageGb, ramGb, color, batteryHealth,
    boxAvailable, chargerAvailable, isNegotiable, description, warranty, contactPreference,
    brandId, modelId, cityId, areaId, newPhotoUris, deletedPaths, existingImages,
    router,
  ])

  const filteredModels = models.filter((m) =>
    m.name.toLowerCase().includes(modelSearch.trim().toLowerCase())
  )

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.scroll}>
            {/* ── Page Hero – same as web Edit Ad header ── */}
            <View style={styles.pageHero}>
              <View style={styles.heroPill}>
                <Ionicons name="create-outline" size={12} color={BrandColors.primary} />
                <Text style={styles.heroPillText}>Editing Your Listing</Text>
              </View>
              <Text style={[styles.heroTitle, { color: palette.text }]}>Edit Smartphone Ad</Text>
              <Text style={[styles.heroSub, { color: palette.textSecondary }]}>
                Update pricing, condition, photos, and location details.
              </Text>
            </View>

            {/* ═══════════════════════════════════════════════════════════════
                SECTION 1 · Brand & Model  (matches web Step1Phone)
            ═══════════════════════════════════════════════════════════════ */}
            <SectionCard
              icon="phone-portrait-outline"
              title="Brand & Model"
              palette={palette}
            >
              {/* Listing Status */}
              <Text style={[styles.label, { color: palette.text }]}>Listing Status</Text>
              <View style={styles.wrapRow}>
                {STATUS_OPTIONS.map((st) => {
                  const active = status === st.id
                  return (
                    <TouchableOpacity
                      key={st.id}
                      onPress={() => setStatus(st.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                        {st.label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Brand chips */}
              <Text style={[styles.label, { color: palette.text }]}>Brand</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
              >
                {brands.map((b) => {
                  const active = brandId === b.id
                  return (
                    <TouchableOpacity
                      key={b.id}
                      onPress={() => {
                        setBrandId(b.id)
                        setBrandName(b.name)
                        setModelId(null)
                        setModelName('')
                        setModelSearch('')
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                        {b.name}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </ScrollView>

              {/* Model search + chips */}
              {models.length > 0 && (
                <>
                  <Text style={[styles.label, { color: palette.text }]}>Model</Text>
                  <View style={[styles.inputRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                    <Ionicons name="search" size={16} color={palette.textSecondary} />
                    <TextInput
                      value={modelSearch}
                      onChangeText={setModelSearch}
                      placeholder={`Filter ${brandName} models...`}
                      placeholderTextColor={palette.textSecondary}
                      style={{ flex: 1, fontSize: 13, color: palette.text }}
                    />
                    {modelSearch.length > 0 && (
                      <TouchableOpacity onPress={() => setModelSearch('')}>
                        <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
                      </TouchableOpacity>
                    )}
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                  >
                    {filteredModels.slice(0, 25).map((m) => {
                      const active = modelId === m.id
                      return (
                        <TouchableOpacity
                          key={m.id}
                          onPress={() => {
                            setModelId(m.id)
                            setModelName(m.name)
                            setTitle(`${brandName} ${m.name}`.trim())
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? BrandColors.primary : palette.background,
                              borderColor: active ? BrandColors.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                            {m.name}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </ScrollView>
                </>
              )}

              {/* Custom model name */}
              <Text style={[styles.label, { color: palette.text }]}>Or Type Model Name</Text>
              <TextInput
                value={modelName}
                onChangeText={(val) => {
                  setModelId(null)
                  setModelName(val)
                  setTitle(`${brandName} ${val}`.trim())
                }}
                placeholder="e.g. iPhone 16 Pro Max"
                placeholderTextColor={palette.textSecondary}
                style={[styles.input, { backgroundColor: palette.background, borderColor: palette.border, color: palette.text }]}
              />

              {/* Title */}
              <Text style={[styles.label, { color: palette.text }]}>Ad Listing Title *</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="e.g. iPhone 15 Pro 256GB PTA"
                placeholderTextColor={palette.textSecondary}
                style={[styles.input, { backgroundColor: palette.background, borderColor: palette.border, color: palette.text }]}
              />
            </SectionCard>

            {/* ═══════════════════════════════════════════════════════════════
                SECTION 2 · Specifications  (matches web Step2Specs)
            ═══════════════════════════════════════════════════════════════ */}
            <SectionCard icon="hardware-chip-outline" title="Specifications" palette={palette}>
              {/* Condition */}
              <Text style={[styles.label, { color: palette.text }]}>Condition</Text>
              <View style={styles.row}>
                {(['used', 'new'] as const).map((c) => {
                  const active = condition === c
                  return (
                    <TouchableOpacity
                      key={c}
                      onPress={() => setCondition(c)}
                      style={[
                        styles.halfBtn,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontWeight: '800', fontSize: 12 }}>
                        {c === 'new' ? '✨ Brand New' : '📱 Used Phone'}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* PTA Status */}
              <Text style={[styles.label, { color: palette.text }]}>PTA Compliance Status</Text>
              <View style={styles.wrapRow}>
                {PTA_OPTIONS.map((p) => {
                  const active = ptaStatus === p.id
                  return (
                    <TouchableOpacity
                      key={p.id}
                      onPress={() => setPtaStatus(p.id)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {p.label}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Storage */}
              <Text style={[styles.label, { color: palette.text }]}>Internal Storage</Text>
              <View style={styles.wrapRow}>
                {STORAGE_OPTIONS.map((gb) => {
                  const active = storageGb === gb
                  return (
                    <TouchableOpacity
                      key={gb}
                      onPress={() => setStorageGb(gb)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {formatStorage(gb)}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* RAM */}
              <Text style={[styles.label, { color: palette.text }]}>RAM</Text>
              <View style={styles.wrapRow}>
                {RAM_OPTIONS.map((ram) => {
                  const active = ramGb === ram
                  return (
                    <TouchableOpacity
                      key={ram}
                      onPress={() => setRamGb(ram)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {ram}GB
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Color + Battery */}
              <View style={styles.row}>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[styles.label, { color: palette.text }]}>Color</Text>
                  <TextInput
                    value={color}
                    onChangeText={setColor}
                    placeholder="e.g. Titanium Black"
                    placeholderTextColor={palette.textSecondary}
                    style={[styles.input, { backgroundColor: palette.background, borderColor: palette.border, color: palette.text }]}
                  />
                </View>
                <View style={{ width: 115, gap: 6 }}>
                  <Text style={[styles.label, { color: palette.text }]}>Battery %</Text>
                  <TextInput
                    value={batteryHealth}
                    onChangeText={setBatteryHealth}
                    keyboardType="numeric"
                    maxLength={3}
                    placeholder="92"
                    placeholderTextColor={palette.textSecondary}
                    style={[styles.input, { backgroundColor: palette.background, borderColor: palette.border, color: palette.text }]}
                  />
                </View>
              </View>

              {/* Warranty */}
              <Text style={[styles.label, { color: palette.text }]}>Warranty</Text>
              <View style={styles.wrapRow}>
                {WARRANTY_OPTIONS.map((w) => {
                  const active = warranty === w
                  return (
                    <TouchableOpacity
                      key={w}
                      onPress={() => setWarranty(w)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {w}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>

              {/* Box + Charger switches */}
              <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Box Included</Text>
                <Switch value={boxAvailable} onValueChange={setBoxAvailable} trackColor={{ true: BrandColors.primary }} />
              </View>
              <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Charger & Accessories</Text>
                <Switch value={chargerAvailable} onValueChange={setChargerAvailable} trackColor={{ true: BrandColors.primary }} />
              </View>
            </SectionCard>

            {/* ═══════════════════════════════════════════════════════════════
                SECTION 3 · Price & Notes  (matches web Step3Price)
            ═══════════════════════════════════════════════════════════════ */}
            <SectionCard icon="cash-outline" title="Price & Notes" palette={palette}>
              <Text style={[styles.label, { color: palette.text }]}>Asking Price (PKR) *</Text>
              <TextInput
                value={price}
                onChangeText={setPrice}
                keyboardType="numeric"
                placeholder="e.g. 185000"
                placeholderTextColor={palette.textSecondary}
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.background,
                    borderColor: palette.border,
                    color: palette.text,
                    fontSize: 17,
                    fontWeight: '800',
                  },
                ]}
              />

              <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Price is Negotiable</Text>
                <Switch value={isNegotiable} onValueChange={setIsNegotiable} trackColor={{ true: BrandColors.primary }} />
              </View>

              <Text style={[styles.label, { color: palette.text }]}>Condition Details & Seller Notes</Text>
              <TextInput
                value={description}
                onChangeText={setDescription}
                multiline
                numberOfLines={5}
                placeholder="Mention screen condition, scratches, water pack, accessories..."
                placeholderTextColor={palette.textSecondary}
                style={[styles.textArea, { backgroundColor: palette.background, borderColor: palette.border, color: palette.text }]}
              />
            </SectionCard>

            {/* ═══════════════════════════════════════════════════════════════
                SECTION 4 · Photos  (matches web Step4Photos)
            ═══════════════════════════════════════════════════════════════ */}
            <SectionCard icon="camera-outline" title="Photos" palette={palette}>
              {/* Upload buttons */}
              <View style={styles.row}>
                <TouchableOpacity
                  onPress={pickPhotos}
                  style={[styles.uploadBtn, { borderColor: BrandColors.primary, backgroundColor: palette.background, flex: 1 }]}
                >
                  <Ionicons name="images-outline" size={22} color={BrandColors.primary} />
                  <Text style={{ color: BrandColors.primary, fontSize: 12, fontWeight: '800', marginTop: 4 }}>
                    Gallery
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={takePhoto}
                  style={[styles.uploadBtn, { borderColor: BrandColors.primary, backgroundColor: palette.background, flex: 1 }]}
                >
                  <Ionicons name="camera-outline" size={22} color={BrandColors.primary} />
                  <Text style={{ color: BrandColors.primary, fontSize: 12, fontWeight: '800', marginTop: 4 }}>
                    Camera
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={{ color: palette.textSecondary, fontSize: 11, textAlign: 'center' }}>
                {existingImages.length + newPhotoUris.length} / 6 photos (first = cover)
              </Text>

              {/* Existing images */}
              {existingImages.length > 0 && (
                <>
                  <Text style={[styles.label, { color: palette.text }]}>Current Photos</Text>
                  <View style={styles.photoGrid}>
                    {existingImages.map((img, idx) => (
                      <View key={img.path} style={styles.photoThumbWrap}>
                        <Image source={{ uri: img.url }} style={styles.photoThumb} />
                        {idx === 0 && (
                          <View style={styles.coverTag}>
                            <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '800' }}>COVER</Text>
                          </View>
                        )}
                        <TouchableOpacity onPress={() => removeExistingImage(img.path)} style={styles.removePhotoBtn}>
                          <Ionicons name="close" size={14} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              )}

              {/* New photos to upload */}
              {newPhotoUris.length > 0 && (
                <>
                  <Text style={[styles.label, { color: palette.text }]}>New Photos (will be uploaded)</Text>
                  <View style={styles.photoGrid}>
                    {newPhotoUris.map((uri, idx) => (
                      <View key={`new-${uri}-${idx}`} style={styles.photoThumbWrap}>
                        <Image source={{ uri }} style={styles.photoThumb} />
                        <View style={[styles.coverTag, { backgroundColor: '#10B981' }]}>
                          <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '800' }}>NEW</Text>
                        </View>
                        <TouchableOpacity onPress={() => removeNewPhoto(idx)} style={styles.removePhotoBtn}>
                          <Ionicons name="close" size={14} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </SectionCard>

            {/* ═══════════════════════════════════════════════════════════════
                SECTION 5 · Location  (matches web Step5Location)
            ═══════════════════════════════════════════════════════════════ */}
            <SectionCard icon="location-outline" title="Location & Contact" palette={palette}>
              {/* City selector */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[styles.label, { color: palette.text }]}>Select City *</Text>
                {cityName ? (
                  <Text style={{ fontSize: 11, fontWeight: '800', color: BrandColors.primary }}>✓ {cityName}</Text>
                ) : null}
              </View>

              {/* Popular cities */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 6, alignItems: 'center', paddingVertical: 2 }}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: palette.textSecondary }}>Popular:</Text>
                {cities.slice(0, 8).map((c) => {
                  const active = cityId === c.id
                  return (
                    <TouchableOpacity
                      key={`pop-${c.id}`}
                      onPress={() => {
                        setCityId(c.id)
                        setCityName(c.name)
                        setCitySearch('')
                        setAreaId(null)
                        setAreaName('')
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </ScrollView>

              {/* City search */}
              <View style={[styles.inputRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                <Ionicons name="search" size={16} color={palette.textSecondary} />
                <TextInput
                  value={citySearch}
                  onChangeText={setCitySearch}
                  placeholder="Type city name..."
                  placeholderTextColor={palette.textSecondary}
                  style={{ flex: 1, fontSize: 13, color: palette.text }}
                />
                {citySearch.length > 0 && (
                  <TouchableOpacity onPress={() => setCitySearch('')}>
                    <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
                  </TouchableOpacity>
                )}
              </View>

              {citySearch.trim().length > 0 && (
                <View style={styles.wrapRow}>
                  {cities
                    .filter((c) => c.name.toLowerCase().includes(citySearch.trim().toLowerCase()))
                    .slice(0, 12)
                    .map((c) => {
                      const active = cityId === c.id
                      return (
                        <TouchableOpacity
                          key={c.id}
                          onPress={() => {
                            setCityId(c.id)
                            setCityName(c.name)
                            setCitySearch('')
                            setAreaId(null)
                            setAreaName('')
                          }}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active ? BrandColors.primary : palette.background,
                              borderColor: active ? BrandColors.primary : palette.border,
                            },
                          ]}
                        >
                          <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                            {c.name}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                </View>
              )}

              {/* Area */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <Text style={[styles.label, { color: palette.text }]}>Locality / Area (Optional)</Text>
                <TouchableOpacity
                  onPress={() => setCustomAreaMode((m) => !m)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Ionicons name="add-circle-outline" size={14} color={BrandColors.primary} />
                  <Text style={{ fontSize: 11, fontWeight: '700', color: BrandColors.primary }}>
                    {customAreaMode ? 'Browse Areas' : 'Type Custom'}
                  </Text>
                </TouchableOpacity>
              </View>

              {customAreaMode ? (
                <View
                  style={{
                    padding: 12,
                    borderRadius: 14,
                    backgroundColor: 'rgba(118,87,255,0.08)',
                    borderWidth: 1,
                    borderColor: 'rgba(118,87,255,0.28)',
                    gap: 8,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: BrandColors.primary }}>
                    Enter Exact Area / Society in {cityName || 'Selected City'}
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TextInput
                      value={customAreaName}
                      onChangeText={setCustomAreaName}
                      placeholder="e.g. Gulberg 3, Sector G-14..."
                      placeholderTextColor={palette.textSecondary}
                      style={[styles.input, { flex: 1, height: 42, backgroundColor: palette.card, borderColor: palette.border, color: palette.text }]}
                    />
                    <TouchableOpacity
                      onPress={() => {
                        if (customAreaName.trim()) {
                          setAreaName(customAreaName.trim())
                          setAreaId(null)
                          setCustomAreaMode(false)
                        }
                      }}
                      style={{ paddingHorizontal: 14, height: 42, borderRadius: 12, backgroundColor: BrandColors.primary, justifyContent: 'center' }}
                    >
                      <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Apply</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <>
                  {areas.length > 0 && (
                    <>
                      <TextInput
                        value={areaSearch}
                        onChangeText={setAreaSearch}
                        placeholder={`Search area in ${cityName || 'city'}...`}
                        placeholderTextColor={palette.textSecondary}
                        style={[
                          styles.input,
                          { height: 42, backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                        ]}
                      />
                      <View style={styles.wrapRow}>
                        {areas
                          .filter((a) => a.name.toLowerCase().includes(areaSearch.trim().toLowerCase()))
                          .slice(0, 15)
                          .map((a) => {
                            const active = areaId === a.id
                            return (
                              <TouchableOpacity
                                key={a.id}
                                onPress={() => {
                                  setAreaId(a.id)
                                  setAreaName(a.name)
                                }}
                                style={[
                                  styles.chip,
                                  {
                                    backgroundColor: active ? BrandColors.primary : palette.background,
                                    borderColor: active ? BrandColors.primary : palette.border,
                                  },
                                ]}
                              >
                                <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 11, fontWeight: '700' }}>
                                  {a.name}
                                </Text>
                              </TouchableOpacity>
                            )
                          })}
                      </View>
                    </>
                  )}
                  {areaName ? (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: BrandColors.primary }}>✓ Area: {areaName}</Text>
                  ) : null}
                </>
              )}

              {/* Contact preference */}
              <Text style={[styles.label, { color: palette.text }]}>Contact Preference</Text>
              <View style={styles.row}>
                {(['both', 'whatsapp', 'phone'] as const).map((pref) => {
                  const active = contactPreference === pref
                  const labels = { both: '📞 & 💬 Both', whatsapp: '💬 WhatsApp Only', phone: '📞 Call Only' }
                  return (
                    <TouchableOpacity
                      key={pref}
                      onPress={() => setContactPreference(pref)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? BrandColors.primary : palette.background,
                          borderColor: active ? BrandColors.primary : palette.border,
                          flex: 1,
                          alignItems: 'center',
                        },
                      ]}
                    >
                      <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 10, fontWeight: '700', textAlign: 'center' }}>
                        {labels[pref]}
                      </Text>
                    </TouchableOpacity>
                  )
                })}
              </View>
            </SectionCard>

            {/* ── Save Button ─────────────────────────────────────────────── */}
            <TouchableOpacity
              disabled={saving}
              onPress={handleSave}
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>💾 Save Changes</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={() => router.back()} style={styles.cancelBtn}>
              <Text style={{ color: palette.textSecondary, fontSize: 13, fontWeight: '700' }}>Cancel</Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  )
}

// ─── SectionCard helper ───────────────────────────────────────────────────────

type Palette = { card: string; border: string; text: string; textSecondary: string; background: string }

function SectionCard({
  icon,
  title,
  palette,
  children,
}: {
  icon: string
  title: string
  palette: Palette
  children: React.ReactNode
}) {
  return (
    <View style={[sectionStyles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <View style={[sectionStyles.head, { borderBottomColor: palette.border }]}>
        <Ionicons name={icon as any} size={18} color={BrandColors.primary} />
        <Text style={[sectionStyles.headTitle, { color: palette.text }]}>{title}</Text>
      </View>
      <View style={{ gap: 12 }}>{children}</View>
    </View>
  )
}

const sectionStyles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
    marginBottom: 14,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    marginBottom: 4,
  },
  headTitle: { fontSize: 15, fontWeight: '900' },
})

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 14, paddingBottom: 40 },

  // Page hero
  pageHero: { marginBottom: 16, gap: 6 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(118,87,255,0.1)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    alignSelf: 'flex-start',
  },
  heroPillText: { fontSize: 11, fontWeight: '800', color: BrandColors.primary },
  heroTitle: { fontSize: 22, fontWeight: '900' },
  heroSub: { fontSize: 12, lineHeight: 17 },

  // Inputs
  label: { fontSize: 12, fontWeight: '800' },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 46, fontSize: 14 },
  inputRow: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minHeight: 110,
    fontSize: 14,
    textAlignVertical: 'top',
  },

  // Chips & buttons
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  row: { flexDirection: 'row', gap: 10 },
  halfBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },

  // Photos
  uploadBtn: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoThumbWrap: { width: 90, height: 90, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  photoThumb: { width: '100%', height: '100%' },
  coverTag: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Save / Cancel
  saveBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    shadowColor: BrandColors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '900' },
  cancelBtn: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
