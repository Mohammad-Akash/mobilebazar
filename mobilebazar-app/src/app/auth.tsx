import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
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
import * as Linking from 'expo-linking'
import * as WebBrowser from 'expo-web-browser'
import { useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'

WebBrowser.maybeCompleteAuthSession()

function getPasswordChecks(pwd: string) {
  return {
    length: pwd.length >= 8,
    upper: /[A-Z]/.test(pwd),
    lower: /[a-z]/.test(pwd),
    number: /[0-9]/.test(pwd),
    symbol: /[^A-Za-z0-9]/.test(pwd),
  }
}

export default function AuthScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [fullName, setFullName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Signup OTP verification state
  const [verifyEmail, setVerifyEmail] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [verifyingOtp, setVerifyingOtp] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [resendInfo, setResendInfo] = useState<string | null>(null)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  const checks = useMemo(() => getPasswordChecks(password), [password])
  const score = Object.values(checks).filter(Boolean).length
  const strengthLabel =
    score <= 2 ? 'Weak' : score === 3 ? 'Fair' : score === 4 ? 'Good' : 'Strong'
  const strengthColor =
    score <= 2 ? '#EF4444' : score === 3 ? '#F59E0B' : score === 4 ? '#3B82F6' : BrandColors.success

  const handleGoogleAuth = async () => {
    setErrorMsg(null)
    setGoogleLoading(true)
    try {
      const redirectUrl = Linking.createURL('/auth')
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      })
      if (error || !data?.url) {
        setErrorMsg(error?.message || 'Could not start Google sign in.')
        return
      }
      const res = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl)
      if (res.type === 'success' && res.url) {
        const parsed = Linking.parse(res.url)
        const accessToken = parsed.queryParams?.access_token as string | undefined
        const refreshToken = parsed.queryParams?.refresh_token as string | undefined
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          })
          router.back()
        }
      }
    } catch {
      setErrorMsg('Google sign-in was cancelled or failed.')
    } finally {
      setGoogleLoading(false)
    }
  }

  const handleSubmit = async () => {
    setErrorMsg(null)
    const cleanEmail = email.trim()
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMsg('Please enter a valid email address.')
      return
    }

    if (mode === 'login') {
      if (password.length < 8) {
        setErrorMsg('Password must be at least 8 characters.')
        return
      }
      setLoading(true)
      try {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })
        if (error) {
          setErrorMsg(
            error.message.includes('Email not confirmed')
              ? 'Please verify your email first.'
              : error.message.includes('Invalid login credentials')
                ? 'Invalid email or password.'
                : error.message
          )
          return
        }
        router.back()
      } finally {
        setLoading(false)
      }
      return
    }

    // Signup validation
    if (fullName.trim().length < 2) {
      setErrorMsg('Full name is required (min 2 characters).')
      return
    }
    const cleanUser = username.trim().toLowerCase()
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setErrorMsg('Username must be 3–24 characters (letters, numbers, underscores only).')
      return
    }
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
      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { full_name: fullName.trim(), username: cleanUser },
        },
      })
      if (error) {
        setErrorMsg(
          error.message.toLowerCase().includes('rate limit')
            ? 'Email rate limit exceeded. Please wait a few minutes.'
            : error.message
        )
        return
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setErrorMsg('This email is already registered. Please sign in instead.')
        return
      }
      if (!data.session) {
        setVerifyEmail(cleanEmail)
        setCooldown(60)
        return
      }
      router.back()
    } finally {
      setLoading(false)
    }
  }

  const handleVerifySignupOtp = async () => {
    if (!verifyEmail || otpCode.trim().length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code from your Gmail.')
      return
    }
    setErrorMsg(null)
    setVerifyingOtp(true)
    try {
      let { error } = await supabase.auth.verifyOtp({
        email: verifyEmail,
        token: otpCode.trim(),
        type: 'signup',
      })
      if (error) {
        const res = await supabase.auth.verifyOtp({
          email: verifyEmail,
          token: otpCode.trim(),
          type: 'email',
        })
        error = res.error
      }
      if (error) {
        setErrorMsg('Invalid or expired 6-digit OTP code. Please check Gmail or click Resend.')
        return
      }
      router.replace('/')
    } finally {
      setVerifyingOtp(false)
    }
  }

  const handleResendSignupOtp = async () => {
    if (!verifyEmail || cooldown > 0) return
    setResendInfo(null)
    setErrorMsg(null)
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: verifyEmail,
    })
    if (error) {
      setErrorMsg(error.message)
    } else {
      setResendInfo(`New 6-digit OTP code sent to ${verifyEmail}`)
      setCooldown(60)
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
          {verifyEmail ? (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.iconBadge}>
                <Ionicons name="mail-open-outline" size={28} color={BrandColors.primary} />
              </View>
              <Text style={[styles.cardTitle, { color: palette.text }]}>Verify Your Email</Text>
              <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                Enter the 6-digit OTP code sent to{' '}
                <Text style={{ fontWeight: '800', color: palette.text }}>{verifyEmail}</Text>
              </Text>

              {resendInfo ? (
                <View style={styles.successBox}>
                  <Text style={styles.successText}>{resendInfo}</Text>
                </View>
              ) : null}

              {errorMsg ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              <TextInput
                value={otpCode}
                onChangeText={(t) => setOtpCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="numeric"
                maxLength={6}
                placeholder="6-Digit OTP Code"
                placeholderTextColor={palette.textSecondary}
                style={[
                  styles.otpInput,
                  { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                ]}
              />

              <TouchableOpacity
                disabled={verifyingOtp || otpCode.length !== 6}
                onPress={handleVerifySignupOtp}
                style={[styles.primaryBtn, (verifyingOtp || otpCode.length !== 6) && { opacity: 0.5 }]}
              >
                {verifyingOtp ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Verify &amp; Sign In</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                disabled={cooldown > 0}
                onPress={handleResendSignupOtp}
                style={[
                  styles.outlineBtn,
                  { backgroundColor: palette.background, borderColor: palette.border },
                  cooldown > 0 && { opacity: 0.6 },
                ]}
              >
                <Text style={[styles.outlineBtnText, { color: palette.text }]}>
                  {cooldown > 0 ? `Resend Code (${cooldown}s)` : 'Resend Code'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              {/* Header */}
              <View style={{ alignItems: 'center', gap: 6 }}>
                <View style={styles.iconBadge}>
                  <Ionicons name="phone-portrait-outline" size={24} color={BrandColors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: palette.text }]}>
                  {mode === 'login' ? 'Welcome Back' : 'Join MobileBazar'}
                </Text>
                <Text style={[styles.cardSub, { color: palette.textSecondary }]}>
                  {mode === 'login'
                    ? 'Sign in to manage your phone ads & direct chats'
                    : 'Create your verified account to buy & sell smartphones'}
                </Text>
              </View>

              {/* Mode Tabs */}
              <View style={[styles.tabRow, { backgroundColor: palette.background }]}>
                <TouchableOpacity
                  onPress={() => {
                    setMode('login')
                    setErrorMsg(null)
                  }}
                  style={[styles.tabBtn, mode === 'login' && { backgroundColor: BrandColors.primary }]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: mode === 'login' ? '#FFFFFF' : palette.textSecondary,
                    }}
                  >
                    Sign In
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setMode('signup')
                    setErrorMsg(null)
                  }}
                  style={[styles.tabBtn, mode === 'signup' && { backgroundColor: BrandColors.primary }]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '800',
                      color: mode === 'signup' ? '#FFFFFF' : palette.textSecondary,
                    }}
                  >
                    Create Account
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Google OAuth Button */}
              <TouchableOpacity
                disabled={googleLoading}
                onPress={handleGoogleAuth}
                style={[
                  styles.googleBtn,
                  { backgroundColor: palette.background, borderColor: palette.border },
                ]}
              >
                {googleLoading ? (
                  <ActivityIndicator size="small" color={BrandColors.primary} />
                ) : (
                  <>
                    <Ionicons name="logo-google" size={17} color="#EA4335" />
                    <Text style={[styles.googleBtnText, { color: palette.text }]}>
                      Continue with Google
                    </Text>
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: palette.border }]} />
                <Text style={[styles.dividerText, { color: palette.textSecondary }]}>
                  OR {mode === 'login' ? 'SIGN IN' : 'REGISTER'} WITH EMAIL
                </Text>
                <View style={[styles.dividerLine, { backgroundColor: palette.border }]} />
              </View>

              {errorMsg ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{errorMsg}</Text>
                </View>
              ) : null}

              {mode === 'signup' ? (
                <>
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.text }]}>Full Name</Text>
                    <TextInput
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder="e.g. Muhammad Ali"
                      placeholderTextColor={palette.textSecondary}
                      style={[
                        styles.input,
                        { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                      ]}
                    />
                  </View>

                  <View style={styles.field}>
                    <Text style={[styles.label, { color: palette.text }]}>Username</Text>
                    <View
                      style={[
                        styles.input,
                        styles.inputRow,
                        { backgroundColor: palette.background, borderColor: palette.border },
                      ]}
                    >
                      <Text style={{ color: palette.textSecondary, fontWeight: '800' }}>@</Text>
                      <TextInput
                        value={username}
                        onChangeText={(t) => setUsername(t.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        autoCapitalize="none"
                        placeholder="ali_khan99"
                        placeholderTextColor={palette.textSecondary}
                        style={{ flex: 1, fontSize: 14, color: palette.text }}
                      />
                    </View>
                  </View>
                </>
              ) : null}

              <View style={styles.field}>
                <Text style={[styles.label, { color: palette.text }]}>Email Address</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="you@gmail.com"
                  placeholderTextColor={palette.textSecondary}
                  style={[
                    styles.input,
                    { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                  ]}
                />
              </View>

              <View style={styles.field}>
                <View style={styles.labelBetween}>
                  <Text style={[styles.label, { color: palette.text }]}>Password</Text>
                  {mode === 'login' ? (
                    <TouchableOpacity onPress={() => router.push('/forgot-password')}>
                      <Text style={styles.forgotLink}>Forgot Password?</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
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
                    placeholder="••••••••"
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

                {/* Password Strength Meter matching PasswordStrengthMeter.tsx */}
                {mode === 'signup' && password.length > 0 ? (
                  <View style={styles.meterBox}>
                    <View style={styles.meterBars}>
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <View
                          key={lvl}
                          style={[
                            styles.meterBar,
                            { backgroundColor: score >= lvl ? strengthColor : palette.border },
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: strengthColor }}>
                      Strength: {strengthLabel}
                    </Text>
                    <View style={styles.checksGrid}>
                      {[
                        { ok: checks.length, label: '8+ chars' },
                        { ok: checks.upper, label: 'Uppercase (A-Z)' },
                        { ok: checks.lower, label: 'Lowercase (a-z)' },
                        { ok: checks.number, label: 'Number (0-9)' },
                        { ok: checks.symbol, label: 'Symbol (!@#$)' },
                      ].map((c) => (
                        <Text
                          key={c.label}
                          style={{
                            fontSize: 10,
                            fontWeight: '700',
                            color: c.ok ? BrandColors.success : palette.textSecondary,
                          }}
                        >
                          {c.ok ? '✓' : '○'} {c.label}
                        </Text>
                      ))}
                    </View>
                  </View>
                ) : null}
              </View>

              {mode === 'signup' ? (
                <View style={styles.field}>
                  <Text style={[styles.label, { color: palette.text }]}>Confirm Password</Text>
                  <TextInput
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    secureTextEntry={!showPassword}
                    placeholder="••••••••"
                    placeholderTextColor={palette.textSecondary}
                    style={[
                      styles.input,
                      { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                    ]}
                  />
                  {confirmPassword.length > 0 ? (
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: password === confirmPassword ? BrandColors.success : '#EF4444',
                      }}
                    >
                      {password === confirmPassword ? '✓ Passwords match' : '✕ Passwords do not match'}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <TouchableOpacity
                disabled={loading}
                onPress={handleSubmit}
                style={styles.primaryBtn}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {mode === 'login' ? 'Sign In' : 'Create Verified Account'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 16 },
  card: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 14 },
  iconBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: 'rgba(118,87,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  cardTitle: { fontSize: 22, fontWeight: '900', textAlign: 'center' },
  cardSub: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  tabRow: { flexDirection: 'row', borderRadius: 14, padding: 4 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  googleBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  googleBtnText: { fontSize: 13, fontWeight: '800' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 10, fontWeight: '800' },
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
  field: { gap: 6 },
  labelBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, fontWeight: '800' },
  forgotLink: { fontSize: 11, fontWeight: '800', color: BrandColors.primary },
  input: { borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, height: 46, fontSize: 14 },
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
  meterBox: { gap: 6, paddingTop: 4 },
  meterBars: { flexDirection: 'row', gap: 4 },
  meterBar: { flex: 1, height: 4, borderRadius: 2 },
  checksGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  primaryBtn: {
    height: 48,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  outlineBtn: {
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { fontSize: 13, fontWeight: '700' },
})
