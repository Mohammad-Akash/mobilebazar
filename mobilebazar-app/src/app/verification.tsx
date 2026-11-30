import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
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

const CHECKLIST_ITEMS = [
  {
    id: 'imei',
    title: '1. Verify PTA & IMEI (*#06#)',
    desc: 'Dial *#06# on the phone and send the 15-digit IMEI to 8484 before paying.',
  },
  {
    id: 'display',
    title: '2. Inspect Display & True Tone',
    desc: 'Check for dead pixels, screen burn-in, Face ID / Fingerprint sensor, and panel color.',
  },
  {
    id: 'battery',
    title: '3. Check Battery Health & Charging',
    desc: 'Verify battery health percentage in Settings and test charging port & speakers.',
  },
  {
    id: 'meetup',
    title: '4. Meet in a Public Place',
    desc: 'Always inspect hardware in person and pay only after full satisfaction.',
  },
]

function normalizePakistaniPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '')
  if (digits.startsWith('03') && digits.length === 11) return `+92${digits.slice(1)}`
  if (digits.startsWith('923') && digits.length === 12) return `+${digits}`
  return null
}

export default function VerificationAndSafetyScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [step, setStep] = useState<'phone' | 'otp'>('phone')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [cooldown, setCooldown] = useState(0)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [isVerified, setIsVerified] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({})

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  useEffect(() => {
    async function load() {
      try {
        const { data: userData } = await supabase.auth.getUser()
        if (userData.user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('is_phone_verified')
            .eq('id', userData.user.id)
            .maybeSingle()
          if (profile) setIsVerified(Boolean(profile.is_phone_verified))
        }
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  const handleSendOtp = async () => {
    setErrorMsg(null)
    const normalized = normalizePakistaniPhone(phone)
    if (!normalized) {
      setErrorMsg('Please enter a valid Pakistani number (e.g. 03001234567).')
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.updateUser({ phone: normalized })
      if (error) {
        setErrorMsg(error.message)
        return
      }
      setStep('otp')
      setCooldown(60)
    } finally {
      setSubmitting(false)
    }
  }

  const handleVerifyOtp = async () => {
    setErrorMsg(null)
    const normalized = normalizePakistaniPhone(phone)
    if (!normalized || otp.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit SMS OTP code.')
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        phone: normalized,
        token: otp.trim(),
        type: 'phone_change',
      })
      if (error) {
        setErrorMsg(error.message)
        return
      }
      setIsVerified(true)
      Alert.alert('Verified!', 'Your mobile number is now verified.', [
        { text: 'OK', onPress: () => router.back() },
      ])
    } finally {
      setSubmitting(false)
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
        <ScrollView contentContainerStyle={styles.content}>
          {/* 2-Step Phone Verification Card matching VerifyForm.tsx */}
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {isVerified ? (
              <View style={{ alignItems: 'center', gap: 10, paddingVertical: 10 }}>
                <View style={styles.verifiedCircle}>
                  <Ionicons name="checkmark-circle" size={38} color={BrandColors.success} />
                </View>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  Mobile Number Verified!
                </Text>
                <Text style={[styles.cardSub, { color: palette.textSecondary, textAlign: 'center' }]}>
                  Your account has a Verified Seller badge. Buyers can trust your listings.
                </Text>
              </View>
            ) : (
              <>
                {/* Step Progress Indicator */}
                <View style={styles.stepRow}>
                  <View
                    style={[
                      styles.stepDot,
                      { backgroundColor: step === 'phone' ? BrandColors.primary : BrandColors.success },
                    ]}
                  >
                    <Text style={styles.stepDotText}>{step === 'otp' ? '✓' : '1'}</Text>
                  </View>
                  <View style={[styles.stepLine, { backgroundColor: palette.border }]}>
                    <View
                      style={[
                        styles.stepLineFill,
                        { width: step === 'otp' ? '100%' : '50%' },
                      ]}
                    />
                  </View>
                  <View
                    style={[
                      styles.stepDot,
                      {
                        backgroundColor:
                          step === 'otp' ? BrandColors.primary : palette.background,
                        borderWidth: 1,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '800',
                        color: step === 'otp' ? '#FFFFFF' : palette.textSecondary,
                      }}
                    >
                      2
                    </Text>
                  </View>
                </View>

                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  {step === 'phone' ? 'Verify Mobile Number' : 'Enter 6-Digit SMS OTP'}
                </Text>
                <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                  {step === 'phone'
                    ? 'Enter your Pakistani mobile number to receive a 6-digit SMS OTP code.'
                    : `Enter the 6-digit code sent to ${phone}`}
                </Text>

                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                {step === 'phone' ? (
                  <>
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                      placeholder="03001234567"
                      placeholderTextColor={palette.textSecondary}
                      style={[
                        styles.input,
                        { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                    <TouchableOpacity
                      disabled={submitting}
                      onPress={handleSendOtp}
                      style={styles.primaryBtn}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Send Verification Code</Text>
                      )}
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <TextInput
                      value={otp}
                      onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                      keyboardType="numeric"
                      maxLength={6}
                      placeholder="6-Digit Code"
                      placeholderTextColor={palette.textSecondary}
                      style={[
                        styles.otpInput,
                        { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                    <TouchableOpacity
                      disabled={submitting || otp.length !== 6}
                      onPress={handleVerifyOtp}
                      style={[styles.primaryBtn, (submitting || otp.length !== 6) && { opacity: 0.5 }]}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryBtnText}>Verify OTP Code</Text>
                      )}
                    </TouchableOpacity>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <TouchableOpacity onPress={() => setStep('phone')}>
                        <Text style={{ fontSize: 12, fontWeight: '700', color: BrandColors.primary }}>
                          Change Number
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity disabled={cooldown > 0} onPress={handleSendOtp}>
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '700',
                            color: cooldown > 0 ? palette.textSecondary : BrandColors.primary,
                          }}
                        >
                          {cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend Code'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </>
            )}
          </View>

          {/* Buyer Inspection Checklist */}
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Buyer Inspection Checklist
          </Text>
          {CHECKLIST_ITEMS.map((item) => {
            const checked = Boolean(checkedIds[item.id])
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => setCheckedIds((p) => ({ ...p, [item.id]: !p[item.id] }))}
                style={[
                  styles.checkCard,
                  {
                    backgroundColor: palette.card,
                    borderColor: checked ? BrandColors.success : palette.border,
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Ionicons
                    name={checked ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={checked ? BrandColors.success : palette.textSecondary}
                  />
                  <Text style={[styles.checkTitle, { color: palette.text }]}>{item.title}</Text>
                </View>
                <Text style={[styles.checkDesc, { color: palette.textSecondary }]}>{item.desc}</Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 14, gap: 14, paddingBottom: 32 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  verifiedCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(21,155,114,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepDot: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  stepLine: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  stepLineFill: { height: 4, backgroundColor: BrandColors.primary },
  cardTitle: { fontSize: 19, fontWeight: '900' },
  cardSub: { fontSize: 12, lineHeight: 17 },
  errorBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
  },
  errorText: { color: '#EF4444', fontSize: 12, fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 48, fontSize: 14 },
  otpInput: {
    borderWidth: 2,
    borderRadius: 16,
    height: 52,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 6,
  },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  sectionTitle: { fontSize: 16, fontWeight: '900', marginTop: 4 },
  checkCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  checkTitle: { fontSize: 13, fontWeight: '800', flex: 1 },
  checkDesc: { fontSize: 12, lineHeight: 17, paddingLeft: 30 },
})
