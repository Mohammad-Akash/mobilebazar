import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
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
import { useLocalSearchParams, useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { formatStorage } from '@/lib/format'
import { supabase } from '@/lib/supabase'

const PTA_OPTIONS = [
  { id: 'pta_approved', label: 'PTA Approved' },
  { id: 'cpid_approved', label: 'CPID Approved' },
  { id: 'non_pta_sim_working', label: 'Non-PTA (SIM)' },
  { id: 'non_pta', label: 'Non-PTA' },
  { id: 'jv_locked', label: 'JV Locked' },
]

const STATUS_OPTIONS = [
  { id: 'active', label: 'Active' },
  { id: 'sold', label: 'Sold' },
  { id: 'paused', label: 'Paused' },
]

const STORAGE_OPTIONS = [64, 128, 256, 512, 1024]
const RAM_OPTIONS = [4, 6, 8, 12, 16]

export default function EditAdScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [title, setTitle] = useState('')
  const [price, setPrice] = useState('')
  const [status, setStatus] = useState('active')
  const [condition, setCondition] = useState<'used' | 'new'>('used')
  const [ptaStatus, setPtaStatus] = useState('pta_approved')
  const [storageGb, setStorageGb] = useState(128)
  const [ramGb, setRamGb] = useState(8)
  const [color, setColor] = useState('')
  const [batteryHealth, setBatteryHealth] = useState('')
  const [boxAvailable, setBoxAvailable] = useState(true)
  const [chargerAvailable, setChargerAvailable] = useState(true)
  const [isNegotiable, setIsNegotiable] = useState(true)
  const [description, setDescription] = useState('')

  useEffect(() => {
    async function loadAd() {
      if (!id) return
      try {
        const { data } = await supabase
          .from('ads')
          .select(
            'title, price, status, condition, pta_status, storage_gb, ram_gb, color, battery_health, has_box, has_accessories, is_negotiable, description'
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
        }
      } finally {
        setLoading(false)
      }
    }
    loadAd()
  }, [id])

  const handleSave = async () => {
    const numericPrice = Number(price.replace(/[^0-9]/g, ''))
    if (!title.trim() || !numericPrice || numericPrice < 1000) {
      Alert.alert('Invalid Input', 'Please enter a valid title and price (min Rs 1,000).')
      return
    }
    setSaving(true)
    try {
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
        })
        .eq('id', id)

      if (error) {
        Alert.alert('Error', error.message)
        return
      }
      Alert.alert('Updated', 'Your smartphone listing has been updated.', [
        { text: 'OK', onPress: () => router.back() },
      ])
    } finally {
      setSaving(false)
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <View style={[styles.cardHead, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>Edit Smartphone Ad</Text>
                <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                  Update pricing, condition, status, or hardware specifications.
                </Text>
              </View>
              <TouchableOpacity onPress={() => router.back()}>
                <Ionicons name="close" size={22} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>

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

            <Text style={[styles.label, { color: palette.text }]}>Ad Title *</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              style={[
                styles.input,
                { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
              ]}
            />

            <Text style={[styles.label, { color: palette.text }]}>Price (PKR) *</Text>
            <TextInput
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              style={[
                styles.input,
                { backgroundColor: palette.background, borderColor: palette.border, color: palette.text, fontWeight: '800' },
              ]}
            />

            <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Price is Negotiable</Text>
              <Switch value={isNegotiable} onValueChange={setIsNegotiable} trackColor={{ true: BrandColors.primary }} />
            </View>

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
                      {c === 'new' ? 'Brand New' : 'Used'}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            <Text style={[styles.label, { color: palette.text }]}>PTA Status</Text>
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

            <Text style={[styles.label, { color: palette.text }]}>Storage</Text>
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

            <View style={styles.row}>
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[styles.label, { color: palette.text }]}>Color</Text>
                <TextInput
                  value={color}
                  onChangeText={setColor}
                  placeholder="Color"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />
              </View>
              <View style={{ width: 110, gap: 6 }}>
                <Text style={[styles.label, { color: palette.text }]}>Battery %</Text>
                <TextInput
                  value={batteryHealth}
                  onChangeText={setBatteryHealth}
                  keyboardType="numeric"
                  placeholder="92"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />
              </View>
            </View>

            <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Box Included</Text>
              <Switch value={boxAvailable} onValueChange={setBoxAvailable} trackColor={{ true: BrandColors.primary }} />
            </View>
            <View style={[styles.switchRow, { backgroundColor: palette.background, borderColor: palette.border }]}>
              <Text style={{ color: palette.text, fontWeight: '700', fontSize: 13 }}>Original Charger Included</Text>
              <Switch value={chargerAvailable} onValueChange={setChargerAvailable} trackColor={{ true: BrandColors.primary }} />
            </View>

            <Text style={[styles.label, { color: palette.text }]}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              style={[
                styles.textArea,
                { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
              ]}
            />

            <TouchableOpacity disabled={saving} onPress={handleSave} style={styles.saveBtn}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 14, paddingBottom: 32 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  cardTitle: { fontSize: 19, fontWeight: '900' },
  cardSub: { fontSize: 12, marginTop: 3 },
  label: { fontSize: 12, fontWeight: '800', marginTop: 2 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 46, fontSize: 14 },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minHeight: 100,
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
  saveBtn: {
    marginTop: 6,
    height: 48,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
})
