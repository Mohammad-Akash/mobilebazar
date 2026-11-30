import { useEffect, useState } from 'react'
import {
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandColors, Colors } from '@/constants/theme'
import { supabase } from '@/lib/supabase'
import { saveThemePreference } from '@/lib/theme-preference'

interface DrawerItem {
  label: string
  icon: keyof typeof Ionicons.glyphMap
  route: string
  badge?: string
}

const MENU_ITEMS: DrawerItem[] = [
  { label: 'Home', icon: 'home-outline', route: '/(tabs)/index' },
  { label: 'Browse Catalog', icon: 'compass-outline', route: '/(tabs)/explore' },
  { label: 'Flagship Tier (150K+)', icon: 'sparkles-outline', route: '/(tabs)/explore?min_price=150000' },
  { label: 'PTA Certified', icon: 'shield-checkmark-outline', route: '/(tabs)/explore?pta=pta_approved' },
  { label: 'Saved Units', icon: 'heart-outline', route: '/favorites' },
  { label: 'Post Smartphone Ad', icon: 'add-circle-outline', route: '/post-ad' },
  { label: 'Chats & Offers', icon: 'chatbubbles-outline', route: '/(tabs)/inbox' },
  { label: 'My Dashboard', icon: 'grid-outline', route: '/dashboard' },
  { label: 'Account & Settings', icon: 'settings-outline', route: '/settings' },
]

export function MobileHeader() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [fullName, setFullName] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function loadUser() {
      const { data } = await supabase.auth.getUser()
      if (!active) return
      if (data.user) {
        setUserEmail(data.user.email || null)
        const { data: prof } = await supabase
          .from('profiles')
          .select('full_name')
          .eq('id', data.user.id)
          .maybeSingle()
        if (active) {
          setFullName(prof?.full_name || data.user.email?.split('@')[0] || 'User')
        }
      } else {
        setUserEmail(null)
        setFullName(null)
      }
    }
    loadUser()

    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      loadUser()
    })
    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [])

  const navigateTo = (route: string) => {
    setDrawerOpen(false)
    router.push(route as any)
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setDrawerOpen(false)
    router.replace('/auth')
  }

  const initial = (fullName || userEmail || 'U').charAt(0).toUpperCase()

  return (
    <>
      <View
        style={[
          styles.header,
          {
            backgroundColor: palette.card,
            borderBottomColor: palette.border,
          },
        ]}
      >
        {/* Zone 1: Hamburger + Brand Logo */}
        <View style={styles.leftZone}>
          <TouchableOpacity
            onPress={() => setDrawerOpen(true)}
            activeOpacity={0.7}
            accessibilityLabel="Open navigation menu"
            style={[styles.menuBtn, { backgroundColor: palette.background }]}
          >
            <Ionicons name="menu" size={22} color={palette.text} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.navigate('/')}
            activeOpacity={0.8}
            style={styles.brandBtn}
          >
            <Image
              source={require('../../assets/images/logo.jpg')}
              style={styles.brandLogoImg}
              resizeMode="cover"
            />
            <Text style={[styles.brandText, { color: palette.text }]}>
              Mobile<Text style={{ color: BrandColors.primary }}>Bazar</Text>
            </Text>
          </TouchableOpacity>
        </View>

        {/* Zone 2: Theme Toggle + Account Pill + Sell CTA */}
        <View style={styles.rightZone}>
          <TouchableOpacity
            onPress={() => saveThemePreference(colorScheme === 'dark' ? 'light' : 'dark')}
            activeOpacity={0.75}
            accessibilityLabel="Toggle dark mode"
            style={[
              styles.authPill,
              { backgroundColor: palette.background, borderColor: palette.border },
            ]}
          >
            <Ionicons
              name={colorScheme === 'dark' ? 'sunny-outline' : 'moon-outline'}
              size={16}
              color={colorScheme === 'dark' ? '#FBBF24' : palette.text}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push(userEmail ? '/(tabs)/account' : '/auth')}
            activeOpacity={0.75}
            style={[
              styles.authPill,
              { backgroundColor: palette.background, borderColor: palette.border },
            ]}
          >
            {userEmail ? (
              <View style={styles.avatarMini}>
                <Text style={styles.avatarMiniText}>{initial}</Text>
              </View>
            ) : (
              <Ionicons name="person-outline" size={15} color={palette.text} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/post-ad')}
            activeOpacity={0.85}
            style={styles.sellBtn}
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text style={styles.sellBtnText}>Sell</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Side Drawer Modal matching MobileHeaderMenu.tsx */}
      <Modal
        visible={drawerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDrawerOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View
            style={[
              styles.drawerPanel,
              {
                backgroundColor: palette.card,
                borderRightColor: palette.border,
                paddingTop: Math.max(insets.top, 14),
                paddingBottom: Math.max(insets.bottom, 16),
              },
            ]}
          >
            {/* Drawer Header */}
            <View style={[styles.drawerHeader, { borderBottomColor: palette.border }]}>
              <View style={styles.brandBtn}>
                <View style={styles.brandIcon}>
                  <Ionicons name="phone-portrait-outline" size={16} color="#FFFFFF" />
                </View>
                <Text style={[styles.brandText, { color: palette.text }]}>
                  Mobile<Text style={{ color: BrandColors.primary }}>Bazar</Text>
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setDrawerOpen(false)}
                style={[styles.closeBtn, { backgroundColor: palette.background }]}
              >
                <Ionicons name="close" size={20} color={palette.text} />
              </TouchableOpacity>
            </View>

            {/* User Card */}
            <View
              style={[
                styles.userCard,
                { backgroundColor: palette.background, borderColor: palette.border },
              ]}
            >
              {userEmail ? (
                <TouchableOpacity
                  onPress={() => navigateTo('/(tabs)/account')}
                  style={styles.userRow}
                >
                  <View style={styles.avatarLarge}>
                    <Text style={styles.avatarLargeText}>{initial}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.userName, { color: palette.text }]}>
                      {fullName || 'User'}
                    </Text>
                    <Text numberOfLines={1} style={[styles.userEmail, { color: palette.textSecondary }]}>
                      {userEmail}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={palette.textSecondary} />
                </TouchableOpacity>
              ) : (
                <View style={styles.guestBox}>
                  <Text style={[styles.guestTitle, { color: palette.text }]}>
                    Sign in to MobileBazar
                  </Text>
                  <Text style={[styles.guestSub, { color: palette.textSecondary }]}>
                    Post ads, save phones, and chat directly with sellers.
                  </Text>
                  <TouchableOpacity
                    onPress={() => navigateTo('/auth')}
                    style={styles.signInDrawerBtn}
                  >
                    <Ionicons name="log-in-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.signInDrawerText}>Sign In / Create Account</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* Menu Items */}
            <ScrollView style={styles.drawerScroll} showsVerticalScrollIndicator={false}>
              {MENU_ITEMS.map((item) => (
                <TouchableOpacity
                  key={item.label}
                  onPress={() => navigateTo(item.route)}
                  activeOpacity={0.7}
                  style={styles.drawerItem}
                >
                  <View style={[styles.drawerIconWrap, { backgroundColor: palette.background }]}>
                    <Ionicons name={item.icon} size={18} color={BrandColors.primary} />
                  </View>
                  <Text style={[styles.drawerItemLabel, { color: palette.text }]}>
                    {item.label}
                  </Text>
                  <Ionicons name="chevron-forward" size={15} color={palette.textSecondary} />
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Footer Logout */}
            {userEmail ? (
              <TouchableOpacity
                onPress={handleLogout}
                style={[styles.logoutBtn, { borderTopColor: palette.border }]}
              >
                <Ionicons name="log-out-outline" size={18} color="#EF4444" />
                <Text style={styles.logoutText}>Sign Out</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={styles.backdrop}
            activeOpacity={1}
            onPress={() => setDrawerOpen(false)}
          />
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  header: {
    height: 60,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftZone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogoImg: {
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  brandText: {
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  rightZone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  authPill: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMini: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  sellBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: BrandColors.primary,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 12,
  },
  sellBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  modalOverlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  drawerPanel: {
    width: '82%',
    maxWidth: 320,
    height: '100%',
    borderRightWidth: 1,
  },
  backdrop: {
    flex: 1,
  },
  drawerHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userCard: {
    margin: 14,
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarLarge: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLargeText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  userName: {
    fontSize: 14,
    fontWeight: '800',
  },
  userEmail: {
    fontSize: 11,
    marginTop: 1,
  },
  guestBox: {
    gap: 6,
  },
  guestTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  guestSub: {
    fontSize: 11,
    lineHeight: 16,
  },
  signInDrawerBtn: {
    marginTop: 4,
    backgroundColor: BrandColors.primary,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  signInDrawerText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  drawerScroll: {
    flex: 1,
    paddingHorizontal: 12,
  },
  drawerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  drawerIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drawerItemLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderTopWidth: 1,
    marginHorizontal: 14,
  },
  logoutText: {
    color: '#EF4444',
    fontSize: 13,
    fontWeight: '800',
  },
})
