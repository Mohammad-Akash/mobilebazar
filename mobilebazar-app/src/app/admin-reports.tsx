import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'
import { formatRelativeTime } from '@/lib/format'
import { supabase } from '@/lib/supabase'

interface ReportRow {
  id: string
  ad_id: string
  reason: string
  details: string | null
  created_at: string | null
}

export default function AdminReportsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [reports, setReports] = useState<ReportRow[]>([])
  const [loading, setLoading] = useState(true)

  const loadReports = useCallback(async () => {
    try {
      const { data } = await supabase
        .from('reports')
        .select('id, ad_id, reason, details, created_at')
        .order('created_at', { ascending: false })
        .limit(40)
      setReports((data as ReportRow[]) || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadReports()
  }, [loadReports])

  const dismissReport = async (reportId: string) => {
    await supabase.from('reports').delete().eq('id', reportId)
    setReports((prev) => prev.filter((r) => r.id !== reportId))
    Alert.alert('Dismissed', 'Report removed.')
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: palette.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}
      >
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={[styles.backText, { color: palette.text }]}>← Back</Text>
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: palette.text }]}>Reports Queue</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={reports}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={[styles.emptyCard, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>No Pending Reports</Text>
            </View>
          }
          renderItem={({ item }) => (
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={styles.reason}>{item.reason}</Text>
              {item.details ? (
                <Text style={[styles.details, { color: palette.textSecondary }]}>{item.details}</Text>
              ) : null}
              <Text style={[styles.time, { color: palette.textSecondary }]}>
                {formatRelativeTime(item.created_at)}
              </Text>
              <View style={styles.actions}>
                <TouchableOpacity
                  onPress={() => router.push({ pathname: '/ad/[id]', params: { id: item.ad_id } })}
                  style={[styles.btn, { borderColor: palette.border }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Inspect Ad</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => dismissReport(item.id)}
                  style={[styles.btn, { borderColor: BrandColors.success }]}
                >
                  <Text style={{ color: BrandColors.success, fontSize: 12, fontWeight: '700' }}>Dismiss</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    height: 52,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backText: { fontSize: 14, fontWeight: '700' },
  headerTitle: { fontSize: 16, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: 14, gap: 10 },
  emptyCard: { borderRadius: 18, borderWidth: 1, padding: 24, alignItems: 'center' },
  emptyTitle: { fontSize: 15, fontWeight: '800' },
  card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  reason: { color: '#E45858', fontSize: 14, fontWeight: '800' },
  details: { fontSize: 12 },
  time: { fontSize: 10 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  btn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
})
