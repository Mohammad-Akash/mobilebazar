import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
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
import * as ImagePicker from 'expo-image-picker'
import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { ZoomableImageModal } from '@/components/ZoomableImageModal'
import { BrandColors, Colors } from '@/constants/theme'
import { formatPrice, formatPtaBadge, formatRelativeTime } from '@/lib/format'
import { getAdImageUrl, supabase } from '@/lib/supabase'

interface MessageRow {
  id: number | string
  sender_id: string
  kind?: 'text' | 'offer' | 'system'
  body: string
  offer_amount?: number | null
  created_at: string
}

const QUICK_REPLIES = [
  'Is this still available?',
  'What is your final price?',
  'PTA status & battery health?',
  'Where can we meet?',
]

export default function ChatDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light
  const listRef = useRef<any>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [otherName, setOtherName] = useState('Chat')
  const [otherVerified, setOtherVerified] = useState(false)
  const [isOtherOnline, setIsOtherOnline] = useState(false)
  const [safetyDismissed, setSafetyDismissed] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const [adInfo, setAdInfo] = useState<{
    id: string
    title: string
    price: number
    status: string
    pta_status: string | null
    cover: string | null
  } | null>(null)
  const [messages, setMessages] = useState<MessageRow[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  // Offer modal
  const [offerModalOpen, setOfferModalOpen] = useState(false)
  const [offerInput, setOfferInput] = useState('')

  // Zoomable lightbox for chat images
  const [lightboxImages, setLightboxImages] = useState<string[]>([])
  const [lightboxIndex, setLightboxIndex] = useState(0)
  const [lightboxOpen, setLightboxOpen] = useState(false)

  const loadMessages = useCallback(async () => {
    if (!id) return
    try {
      const { data: userData } = await supabase.auth.getUser()
      const uid = userData.user?.id || null
      setUserId(uid)

      const { data: conv } = await supabase
        .from('conversations')
        .select('ad_id, buyer_id, seller_id')
        .eq('id', id)
        .maybeSingle()

      if (conv && uid) {
        const otherId = conv.buyer_id === uid ? conv.seller_id : conv.buyer_id
        const [{ data: adRow }, { data: adImgRows }, { data: otherProf }] = await Promise.all([
          supabase
            .from('ads')
            .select('id, title, price, status, pta_status, cover_image_path')
            .eq('id', conv.ad_id)
            .maybeSingle(),
          supabase
            .from('ad_images')
            .select('storage_path, position')
            .eq('ad_id', conv.ad_id)
            .order('position', { ascending: true })
            .limit(1),
          supabase
            .from('profiles')
            .select('full_name, is_phone_verified')
            .eq('id', otherId)
            .maybeSingle(),
        ])

        if (otherProf) {
          setOtherName(otherProf.full_name || 'MobileBazar User')
          setOtherVerified(Boolean(otherProf.is_phone_verified))
        }
        if (adRow) {
          const coverPath =
            adImgRows && adImgRows.length > 0
              ? adImgRows[0].storage_path
              : adRow.cover_image_path
          setAdInfo({
            id: adRow.id,
            title: adRow.title || 'Smartphone',
            price: Number(adRow.price || 0),
            status: adRow.status || 'active',
            pta_status: adRow.pta_status || null,
            cover: coverPath || null,
          })
        }
      }

      const { data: msgRows } = await supabase.rpc('get_messages', {
        p_conversation_id: id,
        p_cursor_created_at: null,
        p_cursor_id: null,
        p_limit: 60,
      })

      if (Array.isArray(msgRows)) {
        const sorted = [...(msgRows as MessageRow[])].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
        setMessages(sorted)
      }

      await supabase.rpc('mark_conversation_read', { p_conversation_id: id })
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadMessages()
  }, [loadMessages])

  // Realtime messages + presence
  useEffect(() => {
    if (!id || !userId) return

    const msgChannel = supabase
      .channel(`mobile_chat_${id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${id}`,
        },
        (payload) => {
          const newMsg = payload.new as MessageRow
          setMessages((prev) =>
            prev.some((m) => String(m.id) === String(newMsg.id)) ? prev : [...prev, newMsg]
          )
        }
      )
      .subscribe()

    const presenceChannel = supabase.channel(`presence_${id}`, {
      config: { presence: { key: userId } },
    })
    presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const state = presenceChannel.presenceState()
        const othersOnline = Object.keys(state).some((k) => k !== userId)
        setIsOtherOnline(othersOnline)
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceChannel.track({ online_at: new Date().toISOString() })
        }
      })

    return () => {
      supabase.removeChannel(msgChannel)
      supabase.removeChannel(presenceChannel)
    }
  }, [id, userId])

  const sendMessage = async (
    bodyText: string,
    kind: 'text' | 'offer' = 'text',
    offerAmount?: number
  ) => {
    const text = bodyText.trim()
    if (!text || !id || !userId) return
    setSending(true)
    if (kind === 'text' && !text.startsWith('[IMAGE]:')) setDraft('')

    try {
      const { data: rpcRes, error } = await supabase.rpc('send_message', {
        p_conversation_id: id,
        p_body: text,
        p_kind: kind,
        p_offer_amount: offerAmount ?? null,
      })

      if (error) {
        Alert.alert('Message Error', error.message)
        return
      }

      const res = rpcRes as { success?: boolean; message_id?: number; created_at?: string } | null
      if (res?.success) {
        const optimistic: MessageRow = {
          id: res.message_id || Date.now(),
          sender_id: userId,
          kind,
          body: text,
          offer_amount: offerAmount || null,
          created_at: res.created_at || new Date().toISOString(),
        }
        setMessages((prev) =>
          prev.some((m) => String(m.id) === String(optimistic.id))
            ? prev
            : [...prev, optimistic]
        )
      }
    } finally {
      setSending(false)
    }
  }

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100)
    })
    return () => sub.remove()
  }, [])

  const uploadAndSendChatImage = async (uri: string) => {
    if (!userId || !id) return
    setSending(true)
    try {
      const resp = await fetch(uri)
      const blob = await resp.blob()
      const ext = uri.split('.').pop()?.toLowerCase() || 'jpg'
      const filePath = `${userId}/chat/${id}/${Date.now()}.${ext}`
      const { error: upErr } = await supabase.storage
        .from('ad-images')
        .upload(filePath, blob, { contentType: `image/${ext === 'png' ? 'png' : 'jpeg'}` })

      if (upErr) {
        Alert.alert('Upload Failed', upErr.message)
        return
      }
      await sendMessage(`[IMAGE]:${filePath}`, 'text')
    } finally {
      setSending(false)
    }
  }

  const handleTakeChatPhoto = async () => {
    if (!userId || !id) return
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Camera Permission Required', 'Please allow camera access to click a photo.')
      return
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    })
    if (result.canceled || !result.assets[0]) return
    await uploadAndSendChatImage(result.assets[0].uri)
  }

  const handlePickChatImage = async () => {
    if (!userId || !id) return
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Please allow photo library access.')
      return
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.75,
    })
    if (result.canceled || !result.assets[0]) return
    await uploadAndSendChatImage(result.assets[0].uri)
  }

  const handleSendOffer = () => {
    const amt = Number(offerInput.replace(/[^0-9]/g, ''))
    if (!amt || amt < 1000) {
      Alert.alert('Invalid Offer', 'Please enter an offer amount (min Rs 1,000).')
      return
    }
    setOfferModalOpen(false)
    setOfferInput('')
    sendMessage(`Offered ${formatPrice(amt)}`, 'offer', amt)
  }

  const openChatLightbox = (urls: string[], index: number) => {
    setLightboxImages(urls)
    setLightboxIndex(index)
    setLightboxOpen(true)
  }

  const renderMessageItem = ({ item }: { item: MessageRow }) => {
    const isMe = item.sender_id === userId

    if (item.kind === 'system') {
      return (
        <View style={styles.systemWrap}>
          <View style={[styles.systemPill, { backgroundColor: palette.border }]}>
            <Text style={[styles.systemText, { color: palette.textSecondary }]}>{item.body}</Text>
          </View>
        </View>
      )
    }

    if (item.kind === 'offer' && item.offer_amount) {
      return (
        <View
          style={[
            styles.offerCard,
            isMe
              ? styles.offerMe
              : { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Text
            style={[
              styles.offerKicker,
              { color: isMe ? BrandColors.featured : BrandColors.primaryLight },
            ]}
          >
            PRICE OFFER
          </Text>
          <Text style={[styles.offerAmount, { color: isMe ? '#FFFFFF' : palette.text }]}>
            {formatPrice(item.offer_amount)}
          </Text>
          {!isMe ? (
            <View style={styles.offerActions}>
              <TouchableOpacity
                onPress={() =>
                  sendMessage(`Accepted your offer of ${formatPrice(item.offer_amount || 0)}!`)
                }
                style={[styles.offerBtn, { backgroundColor: BrandColors.success }]}
              >
                <Text style={styles.offerBtnText}>Accept</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  sendMessage(`Sorry, cannot accept ${formatPrice(item.offer_amount || 0)}.`)
                }
                style={[styles.offerBtn, { backgroundColor: '#EF4444' }]}
              >
                <Text style={styles.offerBtnText}>Decline</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <Text
            style={[
              styles.msgTime,
              { color: isMe ? 'rgba(255,255,255,0.75)' : palette.textSecondary },
            ]}
          >
            {formatRelativeTime(item.created_at)}
          </Text>
        </View>
      )
    }

    if (item.body.startsWith('[IMAGE]:') || item.body.startsWith('[IMAGES]:')) {
      const lines = item.body.split('\n')
      const isMulti = item.body.startsWith('[IMAGES]:')
      const rawPaths = lines[0].replace(isMulti ? '[IMAGES]:' : '[IMAGE]:', '').trim()
      const urls = rawPaths
        .split(',')
        .map((p) => p.trim())
        .filter(Boolean)
        .map((p) => getAdImageUrl(p))
      const caption = lines.slice(1).join('\n').trim()

      return (
        <View
          style={[
            styles.imgBubble,
            {
              alignSelf: isMe ? 'flex-end' : 'flex-start',
              backgroundColor: palette.card,
              borderColor: isMe ? BrandColors.primary : palette.border,
            },
          ]}
        >
          <View style={styles.imgGrid}>
            {urls.map((u, idx) => (
              <TouchableOpacity key={`${u}-${idx}`} onPress={() => openChatLightbox(urls, idx)}>
                <Image source={{ uri: u }} style={styles.chatPhoto} resizeMode="cover" />
              </TouchableOpacity>
            ))}
          </View>
          {caption ? (
            <Text style={[styles.msgText, { color: palette.text, paddingHorizontal: 8 }]}>
              {caption}
            </Text>
          ) : null}
          <Text
            style={[
              styles.msgTime,
              { color: palette.textSecondary, paddingHorizontal: 8, paddingBottom: 4 },
            ]}
          >
            {formatRelativeTime(item.created_at)}
          </Text>
        </View>
      )
    }

    return (
      <View
        style={[
          styles.bubble,
          isMe
            ? styles.bubbleMe
            : [styles.bubbleOther, { backgroundColor: palette.card, borderColor: palette.border }],
        ]}
      >
        <Text style={[styles.msgText, { color: isMe ? '#FFFFFF' : palette.text }]}>{item.body}</Text>
        <Text
          style={[
            styles.msgTime,
            { color: isMe ? 'rgba(255,255,255,0.75)' : palette.textSecondary },
          ]}
        >
          {formatRelativeTime(item.created_at)}
        </Text>
      </View>
    )
  }

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={[styles.container, { backgroundColor: palette.background }]}
    >
      {/* ThreadHeader matching web ThreadHeader.tsx */}
      <View
        style={[
          styles.header,
          { backgroundColor: palette.card, borderBottomColor: palette.border },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={20} color={palette.text} />
          </TouchableOpacity>

          <View style={{ position: 'relative' }}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{otherName.charAt(0).toUpperCase()}</Text>
            </View>
            {isOtherOnline ? <View style={styles.onlineDot} /> : null}
          </View>

          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text numberOfLines={1} style={[styles.otherName, { color: palette.text }]}>
                {otherName}
              </Text>
              {otherVerified ? (
                <Ionicons name="checkmark-circle" size={14} color={BrandColors.success} />
              ) : null}
            </View>
            <Text
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: isOtherOnline ? BrandColors.success : palette.textSecondary,
              }}
            >
              {isOtherOnline ? '● Active Now' : '● Offline'}
            </Text>
          </View>
        </View>

        <TouchableOpacity onPress={() => setMenuOpen(true)} style={styles.iconBtn}>
          <Ionicons name="ellipsis-vertical" size={18} color={palette.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* PinnedAdCard matching web PinnedAdCard.tsx */}
      {adInfo ? (
        <View style={{ paddingHorizontal: 10, paddingTop: 8, gap: 6 }}>
          <View
            style={[
              styles.pinnedAd,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <Image source={{ uri: getAdImageUrl(adInfo.cover) }} style={styles.pinnedThumb} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[styles.pinnedTitle, { color: palette.text }]}>
                {adInfo.title}
              </Text>
              <Text style={styles.pinnedMeta}>
                {formatPrice(adInfo.price)} · {formatPtaBadge(adInfo.pta_status).label}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setOfferModalOpen(true)}
              style={styles.pinnedOfferBtn}
            >
              <Ionicons name="pricetag-outline" size={13} color="#FFFFFF" />
              <Text style={styles.pinnedOfferText}>Offer</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push({ pathname: '/ad/[id]', params: { id: adInfo.id } })}
              style={[styles.pinnedViewBtn, { borderColor: palette.border }]}
            >
              <Ionicons name="open-outline" size={14} color={palette.text} />
            </TouchableOpacity>
          </View>

          {/* SafetyBanner matching web SafetyBanner.tsx */}
          {!safetyDismissed ? (
            <View
              style={[
                styles.safetyBanner,
                { backgroundColor: palette.card, borderColor: palette.border },
              ]}
            >
              <Ionicons name="shield-outline" size={14} color={BrandColors.primary} />
              <Text numberOfLines={1} style={[styles.safetyText, { color: palette.textSecondary }]}>
                <Text style={{ fontWeight: '800', color: palette.text }}>Safety: </Text>
                Never send advance money. Inspect device in person.
              </Text>
              <TouchableOpacity onPress={() => setSafetyDismissed(true)}>
                <Ionicons name="close" size={14} color={palette.textSecondary} />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>
      ) : null}

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 28}
        style={{ flex: 1 }}
      >
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={BrandColors.primary} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item, index) => `${item.id}-${index}`}
            renderItem={renderMessageItem}
            contentContainerStyle={{ padding: 14, gap: 10 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          />
        )}

        {/* Quick Replies */}
        <View style={styles.quickWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, paddingHorizontal: 12 }}
          >
            {QUICK_REPLIES.map((qr) => (
              <TouchableOpacity
                key={qr}
                onPress={() => sendMessage(qr)}
                style={[
                  styles.quickChip,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '600', color: palette.text }}>{qr}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* ThreadInput matching web */}
        <View
          style={[
            styles.inputBar,
            { backgroundColor: palette.card, borderTopColor: palette.border },
          ]}
        >
          <TouchableOpacity onPress={handleTakeChatPhoto} style={styles.toolBtn}>
            <Ionicons name="camera-outline" size={20} color={BrandColors.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handlePickChatImage} style={styles.toolBtn}>
            <Ionicons name="image-outline" size={20} color={BrandColors.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setOfferModalOpen(true)} style={styles.toolBtn}>
            <Ionicons name="pricetag-outline" size={19} color={BrandColors.primary} />
          </TouchableOpacity>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Write a message..."
            placeholderTextColor={palette.textSecondary}
            style={[
              styles.textInput,
              { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
            ]}
          />
          <TouchableOpacity
            disabled={sending || !draft.trim()}
            onPress={() => sendMessage(draft)}
            style={[styles.sendBtn, (!draft.trim() || sending) && { opacity: 0.45 }]}
          >
            <Ionicons name="send" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Offer Modal */}
      <Modal
        visible={offerModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setOfferModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.offerModalCard, { backgroundColor: palette.card }]}>
            <Text style={[styles.offerModalTitle, { color: palette.text }]}>
              Make a Price Offer
            </Text>
            <Text style={{ fontSize: 12, color: palette.textSecondary }}>
              Asking Price: {adInfo ? formatPrice(adInfo.price) : ''}
            </Text>
            <TextInput
              value={offerInput}
              onChangeText={setOfferInput}
              keyboardType="numeric"
              placeholder="Enter amount (PKR)"
              placeholderTextColor={palette.textSecondary}
              style={[
                styles.offerField,
                { backgroundColor: palette.background, borderColor: palette.border, color: palette.text },
              ]}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setOfferModalOpen(false)}
                style={[styles.modalBtn, { borderColor: palette.border, borderWidth: 1 }]}
              >
                <Text style={{ fontWeight: '700', color: palette.text }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSendOffer}
                style={[styles.modalBtn, { backgroundColor: BrandColors.primary }]}
              >
                <Text style={{ fontWeight: '800', color: '#FFFFFF' }}>Send Offer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Options Menu Modal */}
      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <TouchableOpacity
          style={styles.menuBackdrop}
          activeOpacity={1}
          onPress={() => setMenuOpen(false)}
        >
          <View
            style={[
              styles.menuSheet,
              { backgroundColor: palette.card, borderColor: palette.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => {
                setMenuOpen(false)
                if (adInfo) {
                  router.push({
                    pathname: '/report-ad',
                    params: { adId: adInfo.id, title: adInfo.title },
                  })
                }
              }}
              style={styles.menuRow}
            >
              <Ionicons name="flag-outline" size={16} color="#EF4444" />
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#EF4444' }}>
                Report Conversation
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <ZoomableImageModal
        visible={lightboxOpen}
        images={lightboxImages}
        initialIndex={lightboxIndex}
        onClose={() => setLightboxOpen(false)}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    height: 58,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(118,87,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '900', color: BrandColors.primary },
  onlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  otherName: { fontSize: 14, fontWeight: '800' },
  pinnedAd: {
    padding: 8,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinnedThumb: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#211E38' },
  pinnedTitle: { fontSize: 12, fontWeight: '800' },
  pinnedMeta: { fontSize: 11, fontWeight: '700', color: BrandColors.primary, marginTop: 1 },
  pinnedOfferBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  pinnedOfferText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  pinnedViewBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safetyBanner: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  safetyText: { flex: 1, fontSize: 11 },
  systemWrap: { alignItems: 'center', marginVertical: 4 },
  systemPill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  systemText: { fontSize: 11, fontWeight: '600' },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 9, borderRadius: 16, gap: 4 },
  bubbleMe: { alignSelf: 'flex-end', backgroundColor: BrandColors.primary, borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', borderWidth: 1, borderBottomLeftRadius: 4 },
  msgText: { fontSize: 13, lineHeight: 18 },
  msgTime: { fontSize: 9, alignSelf: 'flex-end' },
  imgBubble: { maxWidth: '80%', borderRadius: 16, borderWidth: 1, overflow: 'hidden', gap: 4 },
  imgGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3, padding: 3 },
  chatPhoto: { width: 170, height: 170, borderRadius: 12 },
  offerCard: { maxWidth: '78%', alignSelf: 'flex-start', borderRadius: 16, borderWidth: 1, padding: 12, gap: 6 },
  offerMe: { alignSelf: 'flex-end', backgroundColor: '#17152B', borderColor: BrandColors.primary },
  offerKicker: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  offerAmount: { fontSize: 18, fontWeight: '900' },
  offerActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  offerBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  offerBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  quickWrap: { paddingVertical: 6 },
  quickChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  toolBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  textInput: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 13,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  offerModalCard: { borderRadius: 22, padding: 20, gap: 12 },
  offerModalTitle: { fontSize: 17, fontWeight: '900' },
  offerField: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, height: 46, fontSize: 15 },
  modalBtn: { flex: 1, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'flex-end', paddingTop: 64, paddingRight: 14 },
  menuSheet: { width: 200, borderRadius: 16, borderWidth: 1, padding: 6 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
})
