import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'

export default function AdminOverviewScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [loading, setLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [stats, setStats] = useState({ totalAds: 0, activeAds: 0, reports: 0, users: 0 })

  const loadAdmin = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      if (!userData.user) {
        setIsAdmin(false)
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle()

      if (profile?.role !== 'admin') {
        setIsAdmin(false)
        return
      }

      setIsAdmin(true)
      const [
        { count: totalAds },
        { count: activeAds },
        { count: repCount },
        { count: usrCount },
      ] = await Promise.all([
        supabase.from('ads').select('id', { count: 'exact', head: true }),
        supabase.from('ads').select('id', { count: 'exact', head: true }).eq('status', 'active'),
        supabase.from('reports').select('id', { count: 'exact', head: true }),
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
      ])

      setStats({
        totalAds: totalAds || 0,
        activeAds: activeAds || 0,
        reports: repCount || 0,
        users: usrCount || 0,
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAdmin()
  }, [loadAdmin])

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
        <Text style={[styles.headerTitle, { color: palette.text }]}>Admin Console</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : !isAdmin ? (
        <View style={styles.center}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <Text style={[styles.title, { color: palette.text }]}>Admin Access Required</Text>
            <Text style={[styles.sub, { color: palette.textSecondary }]}>
              Only MobileBazar administrators can access moderation tools.
            </Text>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.statsGrid}>
            <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>TOTAL ADS</Text>
              <Text style={[styles.statVal, { color: BrandColors.primaryLight }]}>{stats.totalAds}</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>ACTIVE ADS</Text>
              <Text style={[styles.statVal, { color: BrandColors.success }]}>{stats.activeAds}</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>REPORTS</Text>
              <Text style={[styles.statVal, { color: '#E45858' }]}>{stats.reports}</Text>
            </View>
            <View style={[styles.statBox, { backgroundColor: palette.card, borderColor: palette.border }]}>
              <Text style={[styles.statLabel, { color: palette.textSecondary }]}>USERS</Text>
              <Text style={[styles.statVal, { color: palette.text }]}>{stats.users}</Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/admin-ads')}
            style={[styles.navCard, { backgroundColor: palette.card, borderColor: palette.border }]}
          >
            <Text style={[styles.navTitle, { color: palette.text }]}>Moderate Ads →</Text>
            <Text style={[styles.navSub, { color: palette.textSecondary }]}>
              Feature, pause, or delete smartphone listings
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/admin-reports')}
            style={[styles.navCard, { backgroundColor: palette.card, borderColor: palette.border }]}
          >
            <Text style={[styles.navTitle, { color: palette.text }]}>Review Reports →</Text>
            <Text style={[styles.navSub, { color: palette.textSecondary }]}>
              Inspect flagged ads and take moderation action
            </Text>
          </TouchableOpacity>
        </ScrollView>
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
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 20, borderWidth: 1, padding: 22, alignItems: 'center', gap: 8 },
  title: { fontSize: 17, fontWeight: '900' },
  sub: { fontSize: 12, textAlign: 'center' },
  content: { padding: 14, gap: 12 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statBox: { width: '48.5%', borderRadius: 16, borderWidth: 1, padding: 14, gap: 4 },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  statVal: { fontSize: 22, fontWeight: '900' },
  navCard: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 4 },
  navTitle: { fontSize: 15, fontWeight: '800' },
  navSub: { fontSize: 12 },
})
