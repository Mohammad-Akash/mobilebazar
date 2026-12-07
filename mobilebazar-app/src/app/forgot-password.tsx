import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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

export default function ForgotPasswordScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [step, setStep] = useState<'request' | 'otp' | 'new_password'>('request')
  const [email, setEmail] = useState('')
  const [otp, setOtp] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [infoMsg, setInfoMsg] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const checks = useMemo(
    () => ({
      length: password.length >= 8,
      upper: /[A-Z]/.test(password),
      lower: /[a-z]/.test(password),
      number: /[0-9]/.test(password),
      symbol: /[^A-Za-z0-9]/.test(password),
    }),
    [password]
  )
  const score = Object.values(checks).filter(Boolean).length

  const handleSendOtp = async () => {
    setErrorMsg(null)
    setInfoMsg(null)
    const clean = email.trim()
    if (!clean || !clean.includes('@')) {
      setErrorMsg('Please enter your registered Gmail address.')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(clean)
      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes('rate limit')
            ? 'Email rate limit reached. Please wait a few minutes.'
            : error.message
        )
        return
      }
      setStep('otp')
      setCooldown(60)
    } finally {
      setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (cooldown > 0) return
    setErrorMsg(null)
    setInfoMsg(null)
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim())
      if (error) {
        setErrorMsg(error.message)
      } else {
        setInfoMsg(`New 6-digit OTP code sent to ${email.trim()}`)
        setCooldown(60)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtpOnly = async () => {
    setErrorMsg(null)
    if (otp.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code.')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: otp.trim(),
        type: 'recovery',
      })
      if (error) {
        setErrorMsg('Invalid or expired 6-digit OTP code. Please check Gmail or click Resend.')
        return
      }
      setStep('new_password')
    } finally {
      setLoading(false)
    }
  }

  const handleUpdatePassword = async () => {
    setErrorMsg(null)
    if (score < 5) {
      setErrorMsg('Please meet all 5 strong password requirements.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setErrorMsg(error.message)
        return
      }
      Alert.alert('Password Updated', 'Your password has been updated successfully.', [
        { text: 'Sign In', onPress: () => router.replace('/auth') },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            {step === 'request' ? (
              <>
                <View style={styles.iconBadge}>
                  <Ionicons name="key-outline" size={24} color={BrandColors.primary} />
                </View>
                <Text style={[styles.title, { color: palette.text }]}>Forgot Password?</Text>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Enter your registered Gmail address to receive a password reset email or 6-digit OTP code.
                </Text>

                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="you@gmail.com"
                  placeholderTextColor={palette.textSecondary}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />

                <TouchableOpacity disabled={loading} onPress={handleSendOtp} style={styles.btn}>
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.btnText}>Send Reset Email</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : null}

            {step === 'otp' ? (
              <>
                <View style={styles.iconBadge}>
                  <Ionicons name="shield-checkmark-outline" size={26} color={BrandColors.primary} />
                </View>
                <Text style={[styles.title, { color: palette.text }]}>Check Your Email</Text>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Enter the 6-digit OTP code sent to{' '}
                  <Text style={{ fontWeight: '800', color: palette.text }}>{email.trim()}</Text>
                  . If Gmail shows a reset link instead of a code, click the link on the web or enable {'{{ .Token }}'} in Supabase email templates.
                </Text>

                {infoMsg ? (
                  <View style={styles.successBox}>
                    <Text style={styles.successText}>{infoMsg}</Text>
                  </View>
                ) : null}

                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                <TextInput
                  value={otp}
                  onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="numeric"
                  maxLength={6}
                  placeholder="6-Digit OTP"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.otpInput,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />

                <TouchableOpacity
                  disabled={loading || otp.length !== 6}
                  onPress={handleVerifyOtpOnly}
                  style={[styles.btn, (loading || otp.length !== 6) && { opacity: 0.5 }]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.btnText}>Verify OTP Code</Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={cooldown > 0 || loading}
                  onPress={handleResendOtp}
                  style={[
                    styles.outlineBtn,
                    { backgroundColor: palette.background, borderColor: palette.border },
                    cooldown > 0 && { opacity: 0.6 },
                  ]}
                >
                  <Text style={[styles.outlineBtnText, { color: palette.text }]}>
                    {cooldown > 0 ? `Resend Code (${cooldown}s)` : 'Resend OTP Code'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => setStep('request')} style={{ alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, fontWeight: '700', color: BrandColors.primary }}>
                    Change Email
                  </Text>
                </TouchableOpacity>
              </>
            ) : null}

            {step === 'new_password' ? (
              <>
                <View style={styles.iconBadge}>
                  <Ionicons name="lock-closed-outline" size={24} color={BrandColors.primary} />
                </View>
                <Text style={[styles.title, { color: palette.text }]}>Set New Password</Text>
                <Text style={[styles.sub, { color: palette.textSecondary }]}>
                  Choose a strong password to protect your MobileBazar account.
                </Text>

                {errorMsg ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{errorMsg}</Text>
                  </View>
                ) : null}

                <View
                  style={[
                    styles.input,
                    styles.inputRow,
                    { backgroundColor: palette.background, borderColor: palette.border },
                  ]}
                >
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="New strong password"
                    placeholderTextColor={palette.textSecondary}
                    style={{ flex: 1, fontSize: 14, color: palette.text }}
                  />
                  <TouchableOpacity onPress={() => setShowPassword((p) => !p)}>
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={18}
                      color={palette.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                <TextInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!showPassword}
                  placeholder="Confirm new password"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />

                <TouchableOpacity
                  disabled={loading}
                  onPress={handleUpdatePassword}
                  style={styles.btn}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.btnText}>Update Password</Text>
                  )}
                </TouchableOpacity>
              </>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 16 },
  card: { borderRadius: 24, borderWidth: 1, padding: 22, gap: 14 },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  sub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 48, fontSize: 14 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  otpInput: {
    borderWidth: 2,
    borderRadius: 16,
    height: 54,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 8,
  },
  errorBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.35)',
  },
  errorText: { color: '#EF4444', fontSize: 12, fontWeight: '700' },
  successBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(21,155,114,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(21,155,114,0.35)',
  },
  successText: { color: BrandColors.success, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  btn: {
    backgroundColor: BrandColors.primary,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  outlineBtn: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700' },
})
