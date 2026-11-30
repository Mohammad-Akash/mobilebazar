import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import { useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'

interface CityOption {
  id: string
  name: string
}

export default function EditProfileScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)
  const [fullName, setFullName] = useState('')
  const [cityId, setCityId] = useState<string | null>(null)
  const [cityName, setCityName] = useState('Select City')
  const [cities, setCities] = useState<CityOption[]>([])
  const [cityModalOpen, setCityModalOpen] = useState(false)
  const [phone, setPhone] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [isPhoneVerified, setIsPhoneVerified] = useState(false)
  const [adsCount, setAdsCount] = useState(0)

  const loadProfile = useCallback(async () => {
    try {
      const [{ data: userData }, { data: cityRows }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('cities').select('id, name').eq('is_active', true).order('name').limit(30),
      ])

      const cityList = (cityRows as CityOption[]) || []
      setCities(cityList)

      if (!userData.user) {
        router.replace('/auth')
        return
      }
      setUserId(userData.user.id)

      const [{ data: pub }, { data: priv }] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, city_id, is_phone_verified, ads_count')
          .eq('id', userData.user.id)
          .maybeSingle(),
        supabase
          .from('profile_private')
          .select('phone, whatsapp_number')
          .eq('id', userData.user.id)
          .maybeSingle(),
      ])

      if (pub) {
        setFullName(pub.full_name || '')
        setCityId(pub.city_id || null)
        setIsPhoneVerified(Boolean(pub.is_phone_verified))
        setAdsCount(pub.ads_count || 0)
        if (pub.city_id) {
          const found = cityList.find((c) => c.id === pub.city_id)
          if (found) setCityName(found.name)
        }
      }
      if (priv) {
        setPhone(priv.phone || '')
        setWhatsapp(priv.whatsapp_number || '')
      }
    } finally {
      setLoading(false)
    }
  }, [router])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  const handleSave = async () => {
    if (!userId) return
    if (fullName.trim().length < 2) {
      Alert.alert('Invalid Name', 'Please enter at least 2 characters for your full name.')
      return
    }
    setSaving(true)
    setSavedMsg(false)
    try {
      const [{ error: pubErr }, { error: privErr }] = await Promise.all([
        supabase
          .from('profiles')
          .update({
            full_name: fullName.trim(),
            city_id: cityId,
          })
          .eq('id', userId),
        supabase
          .from('profile_private')
          .update({
            whatsapp_number: whatsapp.trim() || null,
          })
          .eq('id', userId),
      ])

      if (pubErr || privErr) {
        Alert.alert('Save Failed', pubErr?.message || privErr?.message || 'Could not update profile.')
        return
      }
      setSavedMsg(true)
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
            {/* Header matching ProfileForm.tsx */}
            <View style={[styles.cardHead, { borderBottomColor: palette.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Seller Profile &amp; Settings
                </Text>
                <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                  Update your public seller name, city, and verified contact number.
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.totalLabel, { color: palette.textSecondary }]}>TOTAL ADS</Text>
                <Text style={styles.totalCount}>{adsCount}</Text>
              </View>
            </View>

            {/* Phone Verification Banner */}
            {!isPhoneVerified ? (
              <TouchableOpacity
                onPress={() => router.push('/verification')}
                style={styles.warnBox}
              >
                <Ionicons name="warning-outline" size={18} color="#D97706" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.warnTitle}>Phone Verification Required</Text>
                  <Text style={styles.warnSub}>
                    Tap here to verify your phone number via SMS OTP so genuine buyers can reach you.
                  </Text>
                </View>
              </TouchableOpacity>
            ) : null}

            {savedMsg ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={16} color={BrandColors.success} />
                <Text style={styles.successText}>Profile changes saved successfully!</Text>
              </View>
            ) : null}

            {/* Full Name */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Ionicons name="person-outline" size={14} color={BrandColors.primary} />
                <Text style={[styles.label, { color: palette.text }]}>Full Name</Text>
              </View>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor={palette.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                ]}
              />
            </View>

            {/* Home City */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Ionicons name="location-outline" size={14} color={BrandColors.primary} />
                <Text style={[styles.label, { color: palette.text }]}>Home City</Text>
              </View>
              <TouchableOpacity
                onPress={() => setCityModalOpen(true)}
                style={[
                  styles.input,
                  styles.selectBtn,
                  { backgroundColor: palette.background, borderColor: palette.border },
                ]}
              >
                <Text style={{ fontSize: 14, color: cityId ? palette.text : palette.textSecondary }}>
                  {cityName}
                </Text>
                <Ionicons name="chevron-down" size={16} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Phone Number */}
            <View style={styles.field}>
              <View style={styles.labelBetween}>
                <View style={styles.labelRow}>
                  <Ionicons name="call-outline" size={14} color={BrandColors.primary} />
                  <Text style={[styles.label, { color: palette.text }]}>Phone Number</Text>
                </View>
                {isPhoneVerified ? (
                  <Text style={styles.verifiedTag}>✓ Verified</Text>
                ) : (
                  <TouchableOpacity onPress={() => router.push('/verification')}>
                    <Text style={styles.verifyNowLink}>Verify via OTP →</Text>
                  </TouchableOpacity>
                )}
              </View>
              <TextInput
                value={phone || 'Not verified yet'}
                editable={false}
                style={[
                  styles.input,
                  { backgroundColor: palette.background, borderColor: palette.border, color: palette.textSecondary },
                ]}
              />
            </View>

            {/* WhatsApp Number */}
            <View style={styles.field}>
              <View style={styles.labelRow}>
                <Ionicons name="logo-whatsapp" size={14} color={BrandColors.success} />
                <Text style={[styles.label, { color: palette.text }]}>WhatsApp Number (Optional)</Text>
              </View>
              <TextInput
                value={whatsapp}
                onChangeText={setWhatsapp}
                keyboardType="phone-pad"
                placeholder="e.g. 03001234567"
                placeholderTextColor={palette.textSecondary}
                style={[
                  styles.input,
                  { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                ]}
              />
            </View>

            <TouchableOpacity
              disabled={saving}
              onPress={handleSave}
              style={styles.saveBtn}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save Profile Changes</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}

      {/* City Modal */}
      <Modal
        visible={cityModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setCityModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalSheet, { backgroundColor: palette.card }]}>
            <View style={[styles.modalHead, { borderBottomColor: palette.border }]}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>Select Home City</Text>
              <TouchableOpacity onPress={() => setCityModalOpen(false)}>
                <Ionicons name="close" size={22} color={palette.text} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {cities.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => {
                    setCityId(c.id)
                    setCityName(c.name)
                    setCityModalOpen(false)
                  }}
                  style={[styles.cityOpt, { borderBottomColor: palette.border }]}
                >
                  <Text
                    style={{
                      fontSize: 14,
                      fontWeight: cityId === c.id ? '800' : '600',
                      color: cityId === c.id ? BrandColors.primary : palette.text,
                    }}
                  >
                    {c.name}
                  </Text>
                  {cityId === c.id ? (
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
  scroll: { padding: 14, paddingBottom: 32 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 16 },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  cardTitle: { fontSize: 20, fontWeight: '900' },
  cardSub: { fontSize: 12, marginTop: 4, lineHeight: 17 },
  totalLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  totalCount: { fontSize: 20, fontWeight: '900', color: BrandColors.primary },
  warnBox: {
    padding: 12,
    borderRadius: 16,
    backgroundColor: 'rgba(245,158,11,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.3)',
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  warnTitle: { fontSize: 13, fontWeight: '800', color: '#D97706' },
  warnSub: { fontSize: 11, color: '#B45309', marginTop: 2, lineHeight: 16 },
  successBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(21,155,114,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(21,155,114,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  successText: { fontSize: 12, fontWeight: '700', color: BrandColors.success },
  field: { gap: 6 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  labelBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontSize: 12, fontWeight: '800' },
  verifiedTag: { fontSize: 11, fontWeight: '800', color: BrandColors.success },
  verifyNowLink: { fontSize: 11, fontWeight: '800', color: BrandColors.primary },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 48, fontSize: 14 },
  selectBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  saveBtn: {
    marginTop: 6,
    height: 48,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' },
  modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingBottom: 24 },
  modalHead: {
    padding: 16,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  cityOpt: {
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
})
