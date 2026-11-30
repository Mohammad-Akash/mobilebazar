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
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Ionicons } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import { useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatPtaBadge, formatStorage } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface OptionRow {
  id: string
  name: string
  slug?: string
}

const STEPS = [
  { title: 'Brand & Model', icon: 'phone-portrait-outline' },
  { title: 'Specifications', icon: 'hardware-chip-outline' },
  { title: 'Price & Notes', icon: 'cash-outline' },
  { title: 'Photos', icon: 'camera-outline' },
  { title: 'Location', icon: 'location-outline' },
  { title: 'Review & Publish', icon: 'checkmark-circle-outline' },
] as const

const PTA_OPTIONS = [
  { id: 'pta_approved', label: 'PTA Approved' },
  { id: 'cpid_approved', label: 'CPID Approved' },
  { id: 'non_pta_sim_working', label: 'Non-PTA (SIM)' },
  { id: 'non_pta', label: 'Non-PTA' },
  { id: 'jv_locked', label: 'JV Locked' },
]

const STORAGE_OPTIONS = [64, 128, 256, 512, 1024]
const RAM_OPTIONS = [4, 6, 8, 12, 16]
const WARRANTY_OPTIONS = ['None', 'Checking Warranty', '3 Months', '6 Months', 'Official 1 Year']

const DRAFT_KEY = 'mb_mobile_ad_draft'

export default function PostAdWizardScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [step, setStep] = useState(0)
  const [returnToReview, setReturnToReview] = useState(false)
  const [brands, setBrands] = useState<OptionRow[]>([])
  const [models, setModels] = useState<OptionRow[]>([])
  const [cities, setCities] = useState<OptionRow[]>([])
  const [areas, setAreas] = useState<OptionRow[]>([])
  const [loadingMeta, setLoadingMeta] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [hasDraft, setHasDraft] = useState(false)
  const [showDraftBanner, setShowDraftBanner] = useState(false)
  const [draftToast, setDraftToast] = useState<string | null>(null)

  // Step 1: Brand & Model
  const [brandId, setBrandId] = useState('')
  const [brandName, setBrandName] = useState('')
  const [modelId, setModelId] = useState<string | null>(null)
  const [modelName, setModelName] = useState('')
  const [modelSearch, setModelSearch] = useState('')
  const [title, setTitle] = useState('')

  // Step 2: Specifications
  const [condition, setCondition] = useState<'used' | 'new'>('used')
  const [ptaStatus, setPtaStatus] = useState('pta_approved')
  const [storageGb, setStorageGb] = useState(128)
  const [ramGb, setRamGb] = useState(8)
  const [color, setColor] = useState('')
  const [batteryHealth, setBatteryHealth] = useState('')
  const [warranty, setWarranty] = useState('None')
  const [boxAvailable, setBoxAvailable] = useState(true)
  const [chargerAvailable, setChargerAvailable] = useState(true)

  // Step 3: Price & Notes
  const [price, setPrice] = useState('')
  const [isNegotiable, setIsNegotiable] = useState(true)
  const [description, setDescription] = useState('')

  // Step 4: Photos
  const [photoUris, setPhotoUris] = useState<string[]>([])

  // Step 5: Location & Preference
  const [cityId, setCityId] = useState('')
  const [cityName, setCityName] = useState('')
  const [citySearch, setCitySearch] = useState('')
  const [areaId, setAreaId] = useState<string | null>(null)
  const [areaName, setAreaName] = useState('')
  const [areaSearch, setAreaSearch] = useState('')
  const [customAreaMode, setCustomAreaMode] = useState(false)
  const [customAreaName, setCustomAreaName] = useState('')
  const [contactPreference, setContactPreference] = useState<'both' | 'whatsapp' | 'phone'>('both')

  // Load Reference Data & Check Draft
  useEffect(() => {
    async function loadMeta() {
      try {
        const [{ data: bData }, { data: cData }, rawDraft] = await Promise.all([
          supabase.from('brands').select('id, name, slug').order('name').limit(30),
          supabase.from('cities').select('id, name, slug').eq('is_active', true).order('name').limit(30),
          AsyncStorage.getItem(DRAFT_KEY),
        ])
        if (bData && bData.length > 0) {
          setBrands(bData as OptionRow[])
          setBrandId(bData[0].id)
          setBrandName(bData[0].name)
        }
        if (cData && cData.length > 0) {
          setCities(cData as OptionRow[])
          setCityId(cData[0].id)
          setCityName(cData[0].name)
        }
        if (rawDraft) {
          try {
            const parsed = JSON.parse(rawDraft)
            if (parsed.brandId || parsed.modelName || parsed.price) {
              setHasDraft(true)
              setShowDraftBanner(true)
            }
          } catch {}
        }
      } finally {
        setLoadingMeta(false)
      }
    }
    loadMeta()
  }, [])

  // Auto-load Models when brand changes
  useEffect(() => {
    if (!brandId) return
    supabase
      .from('models')
      .select('id, name')
      .eq('brand_id', brandId)
      .order('name')
      .limit(60)
      .then(({ data }) => {
        setModels((data as OptionRow[]) || [])
      })
  }, [brandId])

  // Auto-load Areas when city changes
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
        setAreaId(null)
      })
  }, [cityId])

  const saveDraft = useCallback(async () => {
    try {
      const draftObj = {
        step,
        brandId,
        brandName,
        modelId,
        modelName,
        title,
        condition,
        ptaStatus,
        storageGb,
        ramGb,
        color,
        batteryHealth,
        warranty,
        boxAvailable,
        chargerAvailable,
        price,
        isNegotiable,
        description,
        photoUris,
        cityId,
        cityName,
        areaId,
        contactPreference,
        savedAt: Date.now(),
      }
      await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draftObj))
      setHasDraft(true)
      setDraftToast('Draft saved!')
      setTimeout(() => setDraftToast(null), 2500)
    } catch {}
  }, [
    step,
    brandId,
    brandName,
    modelId,
    modelName,
    title,
    condition,
    ptaStatus,
    storageGb,
    ramGb,
    color,
    batteryHealth,
    warranty,
    boxAvailable,
    chargerAvailable,
    price,
    isNegotiable,
    description,
    photoUris,
    cityId,
    cityName,
    areaId,
    contactPreference,
  ])

  const restoreDraft = async () => {
    try {
      const raw = await AsyncStorage.getItem(DRAFT_KEY)
      if (!raw) return
      const d = JSON.parse(raw)
      if (d.step !== undefined) setStep(d.step)
      if (d.brandId) setBrandId(d.brandId)
      if (d.brandName) setBrandName(d.brandName)
      if (d.modelId !== undefined) setModelId(d.modelId)
      if (d.modelName) setModelName(d.modelName)
      if (d.title) setTitle(d.title)
      if (d.condition) setCondition(d.condition)
      if (d.ptaStatus) setPtaStatus(d.ptaStatus)
      if (d.storageGb) setStorageGb(d.storageGb)
      if (d.ramGb) setRamGb(d.ramGb)
      if (d.color) setColor(d.color)
      if (d.batteryHealth) setBatteryHealth(d.batteryHealth)
      if (d.warranty) setWarranty(d.warranty)
      if (d.boxAvailable !== undefined) setBoxAvailable(d.boxAvailable)
      if (d.chargerAvailable !== undefined) setChargerAvailable(d.chargerAvailable)
      if (d.price) setPrice(d.price)
      if (d.isNegotiable !== undefined) setIsNegotiable(d.isNegotiable)
      if (d.description) setDescription(d.description)
      if (d.photoUris) setPhotoUris(d.photoUris)
      if (d.cityId) setCityId(d.cityId)
      if (d.cityName) setCityName(d.cityName)
      if (d.areaId !== undefined) setAreaId(d.areaId)
      if (d.contactPreference) setContactPreference(d.contactPreference)
      setShowDraftBanner(false)
      setDraftToast('Draft restored!')
      setTimeout(() => setDraftToast(null), 2500)
    } catch {}
  }

  const discardDraft = async () => {
    Alert.alert('Delete Draft?', 'This will clear your saved progress.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await AsyncStorage.removeItem(DRAFT_KEY)
          setHasDraft(false)
          setShowDraftBanner(false)
        },
      },
    ])
  }

  const pickPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow photo library access to upload phone photos.')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, 6 - photoUris.length),
      quality: 0.75,
    })
    if (!result.canceled && result.assets.length > 0) {
      const picked = result.assets.map((a) => a.uri)
      setPhotoUris((prev) => [...prev, ...picked].slice(0, 6))
    }
  }

  const removePhoto = (index: number) => {
    setPhotoUris((prev) => prev.filter((_, i) => i !== index))
  }

  const validateCurrentStep = () => {
    if (step === 0 && !title.trim() && !modelName.trim()) {
      Alert.alert('Required', 'Please select or enter a model name.')
      return false
    }
    if (step === 0 && !title.trim() && modelName.trim()) {
      setTitle(`${brandName} ${modelName.trim()}`.trim())
    }
    if (step === 2) {
      const num = Number(price.replace(/[^0-9]/g, ''))
      if (!num || num < 1000) {
        Alert.alert('Invalid Price', 'Please enter a valid price (min Rs 1,000).')
        return false
      }
    }
    return true
  }

  const handleNext = () => {
    if (!validateCurrentStep()) return
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
    saveDraft()
  }

  const handleSaveAndReturnToReview = () => {
    if (!validateCurrentStep()) return
    setReturnToReview(false)
    setStep(5)
    saveDraft()
  }

  const jumpToStepFromReview = (targetStep: number) => {
    setReturnToReview(true)
    setStep(targetStep)
  }

  const handlePublish = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      Alert.alert('Sign In Required', 'Please sign in to publish your smartphone ad.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => router.push('/auth') },
      ])
      return
    }

    const { data: prof } = await supabase
      .from('profiles')
      .select('is_phone_verified')
      .eq('id', userData.user.id)
      .maybeSingle()

    if (!prof?.is_phone_verified) {
      Alert.alert(
        'Phone Verification Required',
        'Please verify your mobile number via SMS OTP before posting smartphone ads.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Verify Now', onPress: () => router.push('/verification') },
        ]
      )
      return
    }

    const numericPrice = Number(price.replace(/[^0-9]/g, ''))
    const finalTitle = title.trim() || `${brandName} ${modelName.trim()}`.trim()
    if (!finalTitle || !numericPrice || numericPrice < 1000) {
      Alert.alert('Missing Info', 'Please verify title and price.')
      return
    }

    setSubmitting(true)
    try {
      let coverPath: string | null = null
      const uploadedPaths: string[] = []

      for (let i = 0; i < photoUris.length; i++) {
        try {
          const uri = photoUris[i]
          const response = await fetch(uri)
          const blob = await response.blob()
          const ext = uri.split('.').pop()?.toLowerCase() || 'jpg'
          const filePath = `${userData.user.id}/${Date.now()}_${i}.${ext}`
          const { error: upErr } = await supabase.storage
            .from('ad-images')
            .upload(filePath, blob, { contentType: `image/${ext === 'png' ? 'png' : 'jpeg'}` })
          if (!upErr) {
            uploadedPaths.push(filePath)
            if (i === 0) coverPath = filePath
          }
        } catch {}
      }

      const { data: inserted, error } = await supabase
        .from('ads')
        .insert({
          seller_id: userData.user.id,
          brand_id: brandId,
          model_id: modelId,
          city_id: cityId,
          area_id: areaId,
          custom_model_name: modelName.trim() || finalTitle,
          title: finalTitle,
          condition,
          pta_status: ptaStatus,
          storage_gb: storageGb,
          ram_gb: ramGb,
          color: color.trim() || null,
          battery_health: batteryHealth ? Number(batteryHealth) : null,
          warranty_type: warranty !== 'None' ? warranty : null,
          has_box: boxAvailable,
          has_accessories: chargerAvailable,
          price: numericPrice,
          is_negotiable: isNegotiable,
          description: description.trim() || null,
          cover_image_path: coverPath,
          contact_preference: contactPreference,
          status: 'active',
          published_at: new Date().toISOString(),
        })
        .select('id')
        .single()

      if (error || !inserted) {
        Alert.alert('Failed to Post Ad', error?.message || 'Could not create listing.')
        return
      }

      if (uploadedPaths.length > 0) {
        await supabase.from('ad_images').insert(
          uploadedPaths.map((p, idx) => ({
            ad_id: inserted.id,
            storage_path: p,
            position: idx,
          }))
        )
      }

      await AsyncStorage.removeItem(DRAFT_KEY)

      router.replace({
        pathname: '/post-ad-success',
        params: { id: inserted.id, title: finalTitle },
      })
    } finally {
      setSubmitting(false)
    }
  }

  const progressPct = Math.round(((step + 1) / STEPS.length) * 100)
  const filteredModels = models.filter((m) =>
    m.name.toLowerCase().includes(modelSearch.trim().toLowerCase())
  )

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.container, { backgroundColor: palette.background }]}>
      {/* Shared MobileHeader matching website */}
      <MobileHeader />

      {/* Toast Notification */}
      {draftToast ? (
        <View style={styles.toastWrap}>
          <Ionicons name="checkmark-circle" size={15} color="#FFFFFF" />
          <Text style={styles.toastText}>{draftToast}</Text>
        </View>
      ) : null}

      {loadingMeta ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView contentContainerStyle={styles.pageScroll}>
            {/* Page Hero Header matching app/post-ad/page.tsx */}
            <View style={styles.pageHero}>
              <View style={styles.heroPill}>
                <Ionicons name="sparkles" size={12} color={BrandColors.primary} />
                <Text style={styles.heroPillText}>Free Smartphone Publishing</Text>
              </View>
              <Text style={[styles.heroTitle, { color: palette.text }]}>
                Sell Your Smartphone in Minutes
              </Text>
              <Text style={[styles.heroSub, { color: palette.textSecondary }]}>
                Zero unrelated categories. Dedicated specs ensure serious local buyers.
              </Text>
            </View>

            {/* Draft Resume Banner */}
            {showDraftBanner ? (
              <View
                style={[
                  styles.draftBanner,
                  { backgroundColor: palette.card, borderColor: 'rgba(118,87,255,0.4)' },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.draftBannerTitle, { color: palette.text }]}>
                    Unfinished Draft Found
                  </Text>
                  <Text style={{ fontSize: 11, color: palette.textSecondary, marginTop: 2 }}>
                    Resume where you left off or start fresh.
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <TouchableOpacity onPress={restoreDraft} style={styles.draftResumeBtn}>
                    <Text style={styles.draftResumeText}>Resume</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setShowDraftBanner(false)}>
                    <Ionicons name="close" size={18} color={palette.textSecondary} />
                  </TouchableOpacity>
                </View>
              </View>
            ) : null}

            {/* Progress Card matching PostAdWizard.tsx */}
            <View
              style={[
                styles.progressCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.progressTopRow}>
                <View style={styles.stepLabelRow}>
                  <View style={styles.stepNumBadge}>
                    <Text style={styles.stepNumText}>{step + 1}</Text>
                  </View>
                  <Text style={[styles.stepNameText, { color: palette.text }]}>
                    {STEPS[step].title}
                  </Text>
                </View>

                <View style={styles.draftControls}>
                  <TouchableOpacity onPress={saveDraft} style={styles.draftLinkBtn}>
                    <Ionicons name="save-outline" size={14} color={BrandColors.primary} />
                    <Text style={styles.draftLinkText}>Save Draft</Text>
                  </TouchableOpacity>
                  {hasDraft ? (
                    <TouchableOpacity onPress={discardDraft} style={styles.draftLinkBtn}>
                      <Ionicons name="trash-outline" size={14} color="#EF4444" />
                      <Text style={[styles.draftLinkText, { color: '#EF4444' }]}>Delete</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: palette.background }]}>
                <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
              </View>
            </View>

            {/* Main Step Form Card (rounded-3xl) */}
            <View
              style={[
                styles.formCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              {/* Return to Review Banner */}
              {returnToReview && step < 5 ? (
                <View style={styles.returnBanner}>
                  <Text style={[styles.returnBannerText, { color: palette.text }]}>
                    Editing Step {step + 1}: {STEPS[step].title}
                  </Text>
                  <TouchableOpacity
                    onPress={handleSaveAndReturnToReview}
                    style={styles.returnBannerBtn}
                  >
                    <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
                    <Text style={styles.returnBannerBtnText}>Save &amp; Back to Review</Text>
                  </TouchableOpacity>
                </View>
              ) : null}

              {/* STEP 1: Brand & Model */}
              {step === 0 && (
                <View style={styles.stepBody}>
                  <Text style={[styles.label, { color: palette.text }]}>1. Select Brand *</Text>
                  <View style={styles.wrapRow}>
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
                          }}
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
                              color: active ? '#FFF' : palette.text,
                              fontSize: 12,
                              fontWeight: '700',
                            }}
                          >
                            {b.name}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

                  <Text style={[styles.label, { color: palette.text }]}>2. Select or Type Model *</Text>
                  {models.length > 0 ? (
                    <>
                      <TextInput
                        value={modelSearch}
                        onChangeText={setModelSearch}
                        placeholder={`Filter ${brandName} models...`}
                        placeholderTextColor={palette.textSecondary}
                        style={[
                          styles.input,
                          { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                        ]}
                      />
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8, paddingVertical: 4 }}
                      >
                        {filteredModels.slice(0, 20).map((m) => {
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
                              <Text
                                style={{
                                  color: active ? '#FFF' : palette.text,
                                  fontSize: 12,
                                  fontWeight: '700',
                                }}
                              >
                                {m.name}
                              </Text>
                            </TouchableOpacity>
                          )
                        })}
                      </ScrollView>
                    </>
                  ) : null}

                  <TextInput
                    value={modelName}
                    onChangeText={(val) => {
                      setModelId(null)
                      setModelName(val)
                      setTitle(`${brandName} ${val}`.trim())
                    }}
                    placeholder="Or type custom model (e.g. iPhone 16 Pro Max)"
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                    ]}
                  />

                  <Text style={[styles.label, { color: palette.text }]}>3. Ad Listing Title *</Text>
                  <TextInput
                    value={title}
                    onChangeText={setTitle}
                    placeholder="e.g. iPhone 15 Pro Max 256GB PTA Approved"
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                    ]}
                  />
                </View>
              )}

              {/* STEP 2: Specifications */}
              {step === 1 && (
                <View style={styles.stepBody}>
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

                  <Text style={[styles.label, { color: palette.text }]}>PTA Compliance Status *</Text>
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
                          <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                            {p.label}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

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
                          <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                            {formatStorage(gb)}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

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
                          <Text style={{ color: active ? '#FFF' : palette.text, fontSize: 12, fontWeight: '700' }}>
                            {ram}GB
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>

                  <View style={styles.row}>
                    <View style={{ flex: 1, gap: 6 }}>
                      <Text style={[styles.label, { color: palette.text }]}>Color</Text>
                      <TextInput
                        value={color}
                        onChangeText={setColor}
                        placeholder="e.g. Titanium Black"
                        placeholderTextColor={palette.textSecondary}
                        style={[
                          styles.input,
                          { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                        ]}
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
                        style={[
                          styles.input,
                          { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                        ]}
                      />
                    </View>
                  </View>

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

                  <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Box Included</Text>
                    <Switch value={boxAvailable} onValueChange={setBoxAvailable} trackColor={{ true: BrandColors.primary }} />
                  </View>
                  <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Charger &amp; Accessories</Text>
                    <Switch value={chargerAvailable} onValueChange={setChargerAvailable} trackColor={{ true: BrandColors.primary }} />
                  </View>
                </View>
              )}

              {/* STEP 3: Price & Notes */}
              {step === 2 && (
                <View style={styles.stepBody}>
                  <Text style={[styles.label, { color: palette.text }]}>Asking Price (PKR) *</Text>
                  <TextInput
                    value={price}
                    onChangeText={setPrice}
                    keyboardType="numeric"
                    placeholder="e.g. 185000"
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: palette.background, borderColor: palette.border, color: palette.text, fontSize: 17, fontWeight: '800' },
                    ]}
                  />

                  <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
                    <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Price is Negotiable</Text>
                    <Switch value={isNegotiable} onValueChange={setIsNegotiable} trackColor={{ true: BrandColors.primary }} />
                  </View>

                  <Text style={[styles.label, { color: palette.text }]}>Condition Details &amp; Seller Notes</Text>
                  <TextInput
                    value={description}
                    onChangeText={setDescription}
                    multiline
                    numberOfLines={5}
                    placeholder="Mention screen condition, water pack seal, scratches, or accessories..."
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.textArea,
                      { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                    ]}
                  />
                </View>
              )}

              {/* STEP 4: Photos */}
              {step === 3 && (
                <View style={styles.stepBody}>
                  <TouchableOpacity
                    onPress={pickPhotos}
                    style={[styles.uploadBox, { borderColor: BrandColors.primary, backgroundColor: palette.background }]}
                  >
                    <Ionicons name="cloud-upload-outline" size={32} color={BrandColors.primary} />
                    <Text style={{ color: BrandColors.primary, fontSize: 14, fontWeight: '800' }}>
                      + Choose Photos from Gallery
                    </Text>
                    <Text style={{ color: palette.textSecondary, fontSize: 11 }}>
                      {photoUris.length} / 6 photos selected (First is Cover)
                    </Text>
                  </TouchableOpacity>

                  <View style={styles.photoGrid}>
                    {photoUris.map((uri, idx) => (
                      <View key={`${uri}-${idx}`} style={styles.photoThumbWrap}>
                        <Image source={{ uri }} style={styles.photoThumb} />
                        {idx === 0 ? (
                          <View style={styles.coverTag}>
                            <Text style={{ color: '#FFF', fontSize: 9, fontWeight: '800' }}>COVER</Text>
                          </View>
                        ) : null}
                        <TouchableOpacity onPress={() => removePhoto(idx)} style={styles.removePhotoBtn}>
                          <Ionicons name="close" size={14} color="#FFFFFF" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* STEP 5: Location & Contact Method (100% matching Step5Location.tsx) */}
              {step === 4 && (
                <View style={styles.stepBody}>
                  <View style={{ gap: 4 }}>
                    <Text style={{ color: palette.text, fontSize: 18, fontWeight: '900' }}>
                      Location &amp; Contact Method
                    </Text>
                    <Text style={{ fontSize: 12, color: palette.textSecondary, lineHeight: 17 }}>
                      Select or type your city and neighborhood in Pakistan, and choose how buyers can reach you.
                    </Text>
                  </View>

                  {/* Section 1: Select or Type City */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.label, { color: palette.text }]}>Select or Type City *</Text>
                    {cityName ? (
                      <Text style={{ fontSize: 11, fontWeight: '800', color: BrandColors.primary }}>
                        ✓ {cityName}
                      </Text>
                    ) : null}
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 6, alignItems: 'center', paddingVertical: 2 }}
                  >
                    <Text style={{ fontSize: 11, fontWeight: '700', color: palette.textSecondary }}>
                      Popular:
                    </Text>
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

                  <View
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.background,
                        borderColor: palette.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      },
                    ]}
                  >
                    <Ionicons name="search" size={16} color={palette.textSecondary} />
                    <TextInput
                      value={citySearch}
                      onChangeText={setCitySearch}
                      placeholder="Type city name (e.g. Karachi, Lahore, Islamabad)..."
                      placeholderTextColor={palette.textSecondary}
                      style={{ flex: 1, fontSize: 13, color: palette.text }}
                    />
                    {citySearch.length > 0 ? (
                      <TouchableOpacity onPress={() => setCitySearch('')}>
                        <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {citySearch.trim().length > 0 ? (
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
                  ) : null}

                  {/* Section 2: Locality / Area */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                    <Text style={[styles.label, { color: palette.text }]}>Locality / Area (Optional)</Text>
                    <TouchableOpacity
                      onPress={() => setCustomAreaMode((m) => !m)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                    >
                      <Ionicons name="add-circle-outline" size={14} color={BrandColors.primary} />
                      <Text style={{ fontSize: 11, fontWeight: '700', color: BrandColors.primary }}>
                        {customAreaMode ? 'Browse Areas List' : 'Type Custom Neighborhood'}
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
                          placeholder="e.g. Gulberg 3, Sector G-14, Phase 8..."
                          placeholderTextColor={palette.textSecondary}
                          style={[
                            styles.input,
                            {
                              flex: 1,
                              height: 42,
                              backgroundColor: palette.card,
                              borderColor: palette.border,
                              color: palette.text,
                            },
                          ]}
                        />
                        <TouchableOpacity
                          onPress={() => {
                            if (customAreaName.trim()) {
                              setAreaName(customAreaName.trim())
                              setAreaId(null)
                              setCustomAreaMode(false)
                            }
                          }}
                          style={{
                            paddingHorizontal: 14,
                            height: 42,
                            borderRadius: 12,
                            backgroundColor: BrandColors.primary,
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Apply</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <>
                      {areas.length > 0 ? (
                        <>
                          <TextInput
                            value={areaSearch}
                            onChangeText={setAreaSearch}
                            placeholder={`Search area in ${cityName || 'city'}...`}
                            placeholderTextColor={palette.textSecondary}
                            style={[
                              styles.input,
                              {
                                height: 42,
                                backgroundColor: palette.background,
                                borderColor: palette.border,
                                color: palette.text,
                              },
                            ]}
                          />
                          <View style={styles.wrapRow}>
                            {areas
                              .filter((a) =>
                                a.name.toLowerCase().includes(areaSearch.trim().toLowerCase())
                              )
                              .slice(0, 14)
                              .map((a) => {
                                const active = areaId === a.id
                                return (
                                  <TouchableOpacity
                                    key={a.id}
                                    onPress={() => {
                                      setAreaId(active ? null : a.id)
                                      setAreaName(active ? '' : a.name)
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
                      ) : areaName ? (
                        <Text style={{ fontSize: 12, fontWeight: '700', color: BrandColors.primary }}>
                          Selected Area: {areaName}
                        </Text>
                      ) : null}
                    </>
                  )}

                  <Text style={[styles.label, { color: palette.text }]}>Buyer Contact Preference</Text>
                  <View style={{ gap: 8 }}>
                    {[
                      { id: 'both', label: 'Call & WhatsApp', icon: 'chatbubbles-outline' },
                      { id: 'whatsapp', label: 'WhatsApp Only', icon: 'logo-whatsapp' },
                      { id: 'phone', label: 'Phone Call Only', icon: 'call-outline' },
                    ].map((pref) => {
                      const active = contactPreference === pref.id
                      return (
                        <TouchableOpacity
                          key={pref.id}
                          onPress={() => setContactPreference(pref.id as 'both' | 'whatsapp' | 'phone')}
                          style={[
                            styles.prefCard,
                            {
                              backgroundColor: active ? 'rgba(118,87,255,0.1)' : palette.background,
                              borderColor: active ? BrandColors.primary : palette.border,
                            },
                          ]}
                        >
                          <Ionicons
                            name={pref.icon as keyof typeof Ionicons.glyphMap}
                            size={17}
                            color={active ? BrandColors.primary : palette.textSecondary}
                          />
                          <Text
                            style={{
                              fontSize: 12,
                              fontWeight: '700',
                              color: active ? BrandColors.primary : palette.text,
                            }}
                          >
                            {pref.label}
                          </Text>
                        </TouchableOpacity>
                      )
                    })}
                  </View>
                </View>
              )}

              {/* STEP 6: Review & Publish with Edit Jump Buttons */}
              {step === 5 && (
                <View style={styles.stepBody}>
                  {[
                    {
                      stepIdx: 0,
                      heading: 'Brand & Model',
                      detail: `${title.trim() || `${brandName} ${modelName}`.trim()} (${brandName})`,
                    },
                    {
                      stepIdx: 1,
                      heading: 'Specifications',
                      detail: `${condition === 'new' ? 'Brand New' : 'Used'} · ${formatPtaBadge(ptaStatus).label} · ${formatStorage(storageGb)} · ${ramGb}GB RAM${batteryHealth ? ` · ${batteryHealth}% Batt` : ''}`,
                    },
                    {
                      stepIdx: 2,
                      heading: 'Asking Price',
                      detail: `${formatPrice(Number(price.replace(/[^0-9]/g, '')) || 0)} (${isNegotiable ? 'Negotiable' : 'Fixed'})`,
                    },
                    {
                      stepIdx: 3,
                      heading: 'Photos',
                      detail: `${photoUris.length} photo${photoUris.length === 1 ? '' : 's'} attached`,
                    },
                    {
                      stepIdx: 4,
                      heading: 'Location & Contact',
                      detail: `${cityName} · ${contactPreference === 'both' ? 'Call & WhatsApp' : contactPreference}`,
                    },
                  ].map((sec) => (
                    <View
                      key={sec.heading}
                      style={[
                        styles.reviewRowCard,
                        { backgroundColor: palette.background, borderColor: palette.border },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.reviewSecLabel, { color: palette.textSecondary }]}>
                          {sec.heading}
                        </Text>
                        <Text style={[styles.reviewSecVal, { color: palette.text }]}>
                          {sec.detail}
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => jumpToStepFromReview(sec.stepIdx)}
                        style={styles.reviewEditBtn}
                      >
                        <Text style={styles.reviewEditText}>Edit</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              {/* Card Footer Navigation matching PostAdWizard.tsx */}
              <View style={[styles.cardFooter, { borderTopColor: palette.border }]}>
                {step > 0 ? (
                  <TouchableOpacity
                    onPress={() => {
                      if (returnToReview) {
                        setReturnToReview(false)
                        setStep(5)
                      } else {
                        setStep((s) => s - 1)
                      }
                    }}
                    style={[
                      styles.backBtn,
                      { backgroundColor: palette.background, borderColor: palette.border },
                    ]}
                  >
                    <Ionicons
                      name={returnToReview ? 'refresh-outline' : 'arrow-back'}
                      size={16}
                      color={palette.text}
                    />
                    <Text style={[styles.backBtnText, { color: palette.text }]}>
                      {returnToReview ? 'Review' : 'Back'}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View />
                )}

                {step < 5 ? (
                  <TouchableOpacity onPress={handleNext} style={[styles.nextBtn, { flex: 1 }]}>
                    <Text style={styles.nextBtnText}>Save &amp; Continue</Text>
                    <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    disabled={submitting}
                    onPress={handlePublish}
                    style={[styles.nextBtn, { flex: 1 }]}
                  >
                    {submitting ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle-outline" size={17} color="#FFFFFF" />
                        <Text style={styles.nextBtnText}>Publish Smartphone Ad</Text>
                      </>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pageScroll: { padding: 14, gap: 14, paddingBottom: 40 },
  pageHero: { alignItems: 'center', gap: 6, paddingTop: 4 },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(118,87,255,0.12)',
  },
  heroPillText: { fontSize: 11, fontWeight: '800', color: BrandColors.primary },
  heroTitle: { fontSize: 22, fontWeight: '900', textAlign: 'center', letterSpacing: -0.5 },
  heroSub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  draftBanner: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  draftBannerTitle: { fontSize: 13, fontWeight: '800' },
  draftResumeBtn: {
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  draftResumeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  toastWrap: {
    position: 'absolute',
    top: 66,
    alignSelf: 'center',
    zIndex: 99,
    backgroundColor: '#17152B',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toastText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  progressCard: { borderRadius: 22, borderWidth: 1, padding: 14, gap: 10 },
  progressTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  stepLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepNumBadge: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  stepNameText: { fontSize: 14, fontWeight: '800' },
  draftControls: { flexDirection: 'row', gap: 12 },
  draftLinkBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  draftLinkText: { fontSize: 12, fontWeight: '700', color: BrandColors.primary },
  progressTrack: { height: 9, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: 9, borderRadius: 999, backgroundColor: BrandColors.primary },
  formCard: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 16 },
  returnBanner: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(118,87,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(118,87,255,0.3)',
    gap: 8,
  },
  returnBannerText: { fontSize: 12, fontWeight: '700' },
  returnBannerBtn: {
    alignSelf: 'flex-start',
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  returnBannerBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  stepBody: { gap: 12 },
  label: { fontSize: 12, fontWeight: '800', marginTop: 2 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 46, fontSize: 14 },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minHeight: 110,
    fontSize: 14,
    textAlignVertical: 'top',
  },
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
  uploadBox: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoThumbWrap: { width: '31%', aspectRatio: 1, borderRadius: 12, overflow: 'hidden', position: 'relative' },
  photoThumb: { width: '100%', height: '100%' },
  coverTag: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  reviewRowCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reviewSecLabel: { fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  reviewSecVal: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  reviewEditBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(118,87,255,0.12)',
  },
  reviewEditText: { fontSize: 11, fontWeight: '800', color: BrandColors.primary },
  cardFooter: {
    paddingTop: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backBtnText: { fontSize: 13, fontWeight: '700' },
  nextBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  nextBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
})
