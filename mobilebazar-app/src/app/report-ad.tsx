import { useState } from 'react'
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
import { useLocalSearchParams, useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'

const REPORT_REASONS = [
  { value: 'fake_ad', label: 'Fake ad or misleading photos' },
  { value: 'fraud_scam', label: 'Fraud or scam (Asking for advance payment)' },
  { value: 'already_sold', label: 'Device already sold' },
  { value: 'wrong_info', label: 'Incorrect price or specifications' },
  { value: 'prohibited_item', label: 'Prohibited, stolen, or illegal item' },
  { value: 'other', label: 'Other reason' },
] as const

export default function ReportAdScreen() {
  const { adId, title } = useLocalSearchParams<{ adId?: string; title?: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [reason, setReason] = useState<string>(REPORT_REASONS[0].value)
  const [details, setDetails] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const handleSubmit = async () => {
    const { data: userData } = await supabase.auth.getUser()
    if (!userData.user) {
      Alert.alert('Sign In Required', 'Please sign in to submit a report.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign In', onPress: () => router.push('/auth') },
      ])
      return
    }
    if (!adId) return

    setSubmitting(true)
    try {
      const { error } = await supabase.from('reports').insert({
        ad_id: adId,
        reporter_id: userData.user.id,
        reason,
        details: details.trim() || null,
      })

      if (error) {
        Alert.alert('Could Not Submit', error.message)
        return
      }
      setSubmitted(true)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      <ScrollView contentContainerStyle={styles.content}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <View style={[styles.cardHead, { borderBottomColor: palette.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="flag" size={18} color="#EF4444" />
              <Text style={[styles.cardTitle, { color: palette.text }]}>Report Ad</Text>
            </View>
            <TouchableOpacity onPress={() => router.back()}>
              <Ionicons name="close" size={22} color={palette.textSecondary} />
            </TouchableOpacity>
          </View>

          {submitted ? (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle" size={44} color={BrandColors.success} />
              <Text style={[styles.successTitle, { color: palette.text }]}>
                Thank you, your report has been submitted.
              </Text>
              <Text style={[styles.successSub, { color: palette.textSecondary }]}>
                Our moderation team will review this listing shortly.
              </Text>
              <TouchableOpacity onPress={() => router.back()} style={styles.submitBtn}>
                <Text style={styles.submitText}>Go Back</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {title ? (
                <Text style={[styles.targetTitle, { color: palette.textSecondary }]}>
                  Ad: <Text style={{ fontWeight: '700', color: palette.text }}>{title}</Text>
                </Text>
              ) : null}

              <Text style={[styles.label, { color: palette.text }]}>Select a Reason</Text>
              {REPORT_REASONS.map((r) => {
                const active = reason === r.value
                return (
                  <TouchableOpacity
                    key={r.value}
                    onPress={() => setReason(r.value)}
                    style={[
                      styles.reasonRow,
                      {
                        backgroundColor: active ? 'rgba(118,87,255,0.08)' : palette.background,
                        borderColor: active ? BrandColors.primary : palette.border,
                      },
                    ]}
                  >
                    <Ionicons
                      name={active ? 'radio-button-on' : 'radio-button-off'}
                      size={17}
                      color={active ? BrandColors.primary : palette.textSecondary}
                    />
                    <Text
                      style={{
                        color: active ? BrandColors.primary : palette.text,
                        fontWeight: '700',
                        fontSize: 13,
                        flex: 1,
                      }}
                    >
                      {r.label}
                    </Text>
                  </TouchableOpacity>
                )
              })}

              <Text style={[styles.label, { color: palette.text }]}>
                Additional Details (Optional)
              </Text>
              <TextInput
                value={details}
                onChangeText={setDetails}
                multiline
                numberOfLines={4}
                placeholder="Explain what is wrong with this ad..."
                placeholderTextColor={palette.textSecondary}
                style={[
                  styles.textArea,
                  { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
                ]}
              />

              <TouchableOpacity disabled={submitting} onPress={handleSubmit} style={styles.submitBtn}>
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Submit Report</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 14, paddingBottom: 32 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  cardTitle: { fontSize: 18, fontWeight: '900' },
  targetTitle: { fontSize: 12 },
  label: { fontSize: 12, fontWeight: '800', marginTop: 4 },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    minHeight: 100,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  submitBtn: {
    marginTop: 6,
    height: 48,
    width: '100%',
    borderRadius: 14,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  successBox: { paddingVertical: 20, alignItems: 'center', gap: 10 },
  successTitle: { fontSize: 16, fontWeight: '800', textAlign: 'center' },
  successSub: { fontSize: 12, textAlign: 'center' },
})
