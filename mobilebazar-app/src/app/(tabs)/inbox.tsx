import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useFocusEffect, useRouter } from 'expo-router'
import { MobileHeader } from '@/components/MobileHeader'
import { BottomTabInset, BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatRelativeTime } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'

interface ConversationRow {
  id: string
  ad_id: string
  ad_title: string
  ad_price: number
  ad_status: string
  ad_cover: string | null
  other_user_name: string
  unread_count: number
  is_buyer: boolean
  last_message_preview: string
  last_message_at: string | null
}

export default function InboxScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [userId, setUserId] = useState<string | null>(null)
  const [conversations, setConversations] = useState<ConversationRow[]>([])
  const [tab, setTab] = useState<'all' | 'buying' | 'selling'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const loadInbox = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser()
      const uid = userData.user?.id || null
      setUserId(uid)
      if (!uid) {
        setConversations([])
        return
      }

      const { data, error } = await supabase.rpc('list_conversations', { p_limit: 50 })

      if (!error && Array.isArray(data)) {
        const mapped: ConversationRow[] = data.map((row: Record<string, unknown>) => ({
          id: String(row.conversation_id),
          ad_id: String(row.ad_id),
          ad_title: (row.ad_title as string) || 'Smartphone Listing',
          ad_price: Number(row.ad_price || 0),
          ad_status: String(row.ad_status || 'active'),
          ad_cover: (row.ad_cover_image as string) || null,
          other_user_name: (row.other_user_name as string) || 'MobileBazar User',
          unread_count: Number(row.unread_count || 0),
          is_buyer: Boolean(row.is_buyer),
          last_message_preview: (row.last_message_preview as string) || 'Tap to open chat',
          last_message_at: (row.last_message_at as string) || null,
        }))
        setConversations(mapped)
      }
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      loadInbox()
    }, [loadInbox])
  )

  useEffect(() => {
    if (!userId) return
    const channel = supabase
      .channel('mobile_inbox_realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'conversations' },
        () => loadInbox()
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, loadInbox])

  const filtered = useMemo(() => {
    return conversations.filter((c) => {
      if (tab === 'buying' && !c.is_buyer) return false
      if (tab === 'selling' && c.is_buyer) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        return (
          c.ad_title.toLowerCase().includes(q) ||
          c.other_user_name.toLowerCase().includes(q) ||
          c.last_message_preview.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [conversations, tab, searchQuery])

  const totalUnread = useMemo(
    () => conversations.reduce((acc, c) => acc + (c.unread_count || 0), 0),
    [conversations]
  )

  if (loading) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
        <MobileHeader />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      </SafeAreaView>
    )
  }

  if (!userId) {
    return (
      <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
        <MobileHeader />
        <View style={styles.guestWrap}>
          <View
            style={[
              styles.guestCard,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Ionicons name="chatbubbles-outline" size={38} color={BrandColors.primary} />
            <Text style={[styles.guestTitle, { color: palette.text }]}>
              Direct Buyer &amp; Seller Chat
            </Text>
            <Text style={[styles.guestSub, { color: palette.textSecondary }]}>
              Sign in to message smartphone sellers, send offers, and share photos safely.
            </Text>
            <TouchableOpacity onPress={() => router.push('/auth')} style={styles.signInBtn}>
              <Text style={styles.signInText}>Sign In to View Inbox</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      {/* Header matching InboxClient.tsx */}
      <View style={[styles.headerBlock, { borderBottomColor: palette.border }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.headerTitle, { color: palette.text }]}>Messages Inbox</Text>
          {totalUnread > 0 ? (
            <View style={styles.unreadPill}>
              <Text style={styles.unreadPillText}>{totalUnread} new</Text>
            </View>
          ) : null}
        </View>
        <Text style={[styles.headerSub, { color: palette.textSecondary }]}>
          Direct chat threads with verified buyers and sellers on MobileBazar.
        </Text>

        {/* Search Bar */}
        <View
          style={[
            styles.searchWrap,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search" size={15} color={palette.textSecondary} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search messages or models..."
            placeholderTextColor={palette.textSecondary}
            style={[styles.searchInput, { color: palette.text }]}
          />
          {searchQuery.length > 0 ? (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={15} color={palette.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>

        {/* Tabs */}
        <View style={styles.tabsRow}>
          {(
            [
              { id: 'all', label: `All Threads (${conversations.length})` },
              { id: 'buying', label: `Buying (${conversations.filter((c) => c.is_buyer).length})` },
              {
                id: 'selling',
                label: `Selling (${conversations.filter((c) => !c.is_buyer).length})`,
              },
            ] as const
          ).map((t) => {
            const active = tab === t.id
            return (
              <TouchableOpacity
                key={t.id}
                onPress={() => setTab(t.id)}
                style={[
                  styles.tabBtn,
                  {
                    backgroundColor: active
                      ? colorScheme === 'dark'
                        ? '#F7F6F2'
                        : '#17152B'
                      : palette.card,
                    borderColor: active ? 'transparent' : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '800',
                    color: active
                      ? colorScheme === 'dark'
                        ? '#17152B'
                        : '#FFFFFF'
                      : palette.textSecondary,
                  }}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 14, gap: 10, paddingBottom: BottomTabInset + 24 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              loadInbox()
            }}
            tintColor={BrandColors.primary}
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
            style={[
              styles.rowCard,
              {
                backgroundColor: palette.card,
                borderColor: item.unread_count > 0 ? BrandColors.primary : palette.border,
              },
            ]}
          >
            <Image source={{ uri: getAdImageUrl(item.ad_cover) }} style={styles.thumb} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={styles.rowTop}>
                <Text numberOfLines={1} style={[styles.otherName, { color: palette.text }]}>
                  {item.other_user_name}
                </Text>
                <Text style={[styles.timeText, { color: palette.textSecondary }]}>
                  {item.last_message_at ? formatRelativeTime(item.last_message_at) : ''}
                </Text>
              </View>
              <Text numberOfLines={1} style={[styles.adTitle, { color: BrandColors.primary }]}>
                {item.ad_title} · {formatPrice(item.ad_price)}
              </Text>
              <View style={styles.previewRow}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.preview,
                    {
                      color: item.unread_count > 0 ? palette.text : palette.textSecondary,
                      fontWeight: item.unread_count > 0 ? '700' : '500',
                    },
                  ]}
                >
                  {item.last_message_preview}
                </Text>
                {item.unread_count > 0 ? (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>{item.unread_count}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Ionicons name="chatbubble-outline" size={38} color={palette.textSecondary} />
            <Text style={[styles.emptyTitle, { color: palette.text }]}>No conversations yet</Text>
            <Text style={[styles.emptySub, { color: palette.textSecondary }]}>
              Tap &ldquo;Chat with Seller&rdquo; on any smartphone ad to start negotiating.
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guestWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  guestCard: { borderRadius: 24, borderWidth: 1, padding: 24, alignItems: 'center', gap: 12 },
  guestTitle: { fontSize: 19, fontWeight: '900', textAlign: 'center' },
  guestSub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  signInBtn: {
    marginTop: 6,
    width: '100%',
    height: 46,
    borderRadius: 14,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  headerBlock: { padding: 14, borderBottomWidth: 1, gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { fontSize: 22, fontWeight: '900', letterSpacing: -0.5 },
  unreadPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: BrandColors.primary,
  },
  unreadPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  headerSub: { fontSize: 12 },
  searchWrap: {
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13 },
  tabsRow: { flexDirection: 'row', gap: 8 },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowCard: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#211E38' },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  otherName: { fontSize: 14, fontWeight: '800', flex: 1 },
  timeText: { fontSize: 10, fontWeight: '600' },
  adTitle: { fontSize: 12, fontWeight: '700' },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  preview: { fontSize: 12, flex: 1 },
  unreadBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  emptyBox: { padding: 48, alignItems: 'center', gap: 8 },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptySub: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
})
