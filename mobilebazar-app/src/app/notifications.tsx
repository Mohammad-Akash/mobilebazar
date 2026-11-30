import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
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

interface NotificationItem {
  id: string
  title: string
  body: string
  time: string
  route?: string
}

export default function NotificationsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [items, setItems] = useState<NotificationItem[]>([])
  const [loading, setLoading] = useState(true)

  const loadNotifications = useCallback(async () => {
    try {
      const defaults: NotificationItem[] = [
        {
          id: 'welcome',
          title: 'Welcome to MobileBazar App',
          body: 'Buy & sell PTA-verified smartphones with 0% commission across Pakistan.',
          time: 'Just now',
          route: '/(tabs)/explore',
        },
        {
          id: 'safety',
          title: 'In-Hand Inspection Tip',
          body: 'Always dial *#06# and verify IMEI on 8484 before completing any cash deal.',
          time: 'Safety Guide',
          route: '/verification',
        },
      ]

      const { data: userData } = await supabase.auth.getUser()
      if (userData.user) {
        const { data: convs } = await supabase
          .from('conversations')
          .select('id, last_message_preview, last_message_at, ads(title)')
          .or(`buyer_id.eq.${userData.user.id},seller_id.eq.${userData.user.id}`)
          .order('last_message_at', { ascending: false })
          .limit(10)

        if (convs && convs.length > 0) {
          const chatNotes: NotificationItem[] = convs.map((c: Record<string, unknown>) => ({
            id: String(c.id),
            title: (c.ads as { title?: string } | null)?.title || 'New Chat Activity',
            body: (c.last_message_preview as string) || 'Open conversation to reply',
            time: formatRelativeTime((c.last_message_at as string) || null),
            route: `/chat/${c.id}`,
          }))
          setItems([...chatNotes, ...defaults])
          return
        }
      }

      setItems(defaults)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadNotifications()
  }, [loadNotifications])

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
        <Text style={[styles.headerTitle, { color: palette.text }]}>Alerts & Activity</Text>
        <View style={{ width: 48 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                if (item.route?.startsWith('/chat/')) {
                  const chatId = item.route.replace('/chat/', '')
                  router.push({ pathname: '/chat/[id]', params: { id: chatId } })
                } else if (item.route === '/verification') {
                  router.push('/verification')
                } else {
                  router.push('/(tabs)/explore')
                }
              }}
              style={[
                styles.noteCard,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <View style={styles.noteTop}>
                <Text style={[styles.noteTitle, { color: palette.text }]}>{item.title}</Text>
                <Text style={[styles.noteTime, { color: palette.textSecondary }]}>
                  {item.time}
                </Text>
              </View>
              <Text style={[styles.noteBody, { color: palette.textSecondary }]}>
                {item.body}
              </Text>
            </TouchableOpacity>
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
  noteCard: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  noteTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  noteTitle: { fontSize: 14, fontWeight: '800', flex: 1 },
  noteTime: { fontSize: 11 },
  noteBody: { fontSize: 12, lineHeight: 18 },
})
