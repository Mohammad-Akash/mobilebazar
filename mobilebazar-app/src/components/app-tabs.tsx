import { useEffect, useRef } from 'react'
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native'
import { Tabs, useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { BrandColors, Colors } from '@/constants/theme'

interface TabBarProps {
  state: {
    index: number
    routes: Array<{ key: string; name: string }>
  }
  navigateToTab?: (routeKey: string) => void
}

const TAB_ICONS: Record<string, { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap; label: string }> = {
  index: { active: 'home', inactive: 'home-outline', label: 'Home' },
  explore: { active: 'compass', inactive: 'compass-outline', label: 'Explore' },
  inbox: { active: 'chatbubbles', inactive: 'chatbubbles-outline', label: 'Chats' },
  account: { active: 'person', inactive: 'person-outline', label: 'Account' },
}

function AnimatedTabItem({
  routeName,
  isFocused,
  onPress,
  activeColor,
  inactiveColor,
}: {
  routeName: string
  isFocused: boolean
  onPress: () => void
  activeColor: string
  inactiveColor: string
}) {
  const scaleAnim = useRef(new Animated.Value(isFocused ? 1.12 : 1)).current
  const translateY = useRef(new Animated.Value(isFocused ? -2 : 0)).current

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isFocused ? 1.12 : 1,
        useNativeDriver: true,
        friction: 6,
        tension: 140,
      }),
      Animated.spring(translateY, {
        toValue: isFocused ? -2 : 0,
        useNativeDriver: true,
        friction: 6,
        tension: 140,
      }),
    ]).start()
  }, [isFocused, scaleAnim, translateY])

  const meta = TAB_ICONS[routeName] || {
    active: 'ellipse',
    inactive: 'ellipse-outline',
    label: routeName,
  }

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={styles.tabItem}
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
    >
      <Animated.View
        style={[
          styles.iconWrap,
          isFocused && styles.activeIconPill,
          { transform: [{ scale: scaleAnim }, { translateY }] },
        ]}
      >
        <Ionicons
          name={isFocused ? meta.active : meta.inactive}
          size={21}
          color={isFocused ? activeColor : inactiveColor}
        />
      </Animated.View>
      <Text
        style={[
          styles.tabLabel,
          {
            color: isFocused ? activeColor : inactiveColor,
            fontWeight: isFocused ? '800' : '600',
          },
        ]}
      >
        {meta.label}
      </Text>
    </TouchableOpacity>
  )
}

function CustomAnimatedTabBar({ state, navigateToTab }: TabBarProps) {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const scheme = useColorScheme()
  const palette = scheme === 'dark' ? Colors.dark : Colors.light

  const sellScale = useRef(new Animated.Value(1)).current

  const handleSellPress = () => {
    Animated.sequence([
      Animated.spring(sellScale, { toValue: 0.9, useNativeDriver: true, friction: 5 }),
      Animated.spring(sellScale, { toValue: 1, useNativeDriver: true, friction: 5 }),
    ]).start(() => {
      router.push('/post-ad')
    })
  }

  const visibleRoutes = state.routes.filter((r) => TAB_ICONS[r.name])
  const leftRoutes = visibleRoutes.slice(0, 2)
  const rightRoutes = visibleRoutes.slice(2, 4)

  const renderTab = (route: (typeof visibleRoutes)[number]) => {
    const routeIndex = state.routes.findIndex((r) => r.key === route.key)
    const isFocused = state.index === routeIndex

    return (
      <AnimatedTabItem
        key={route.key}
        routeName={route.name}
        isFocused={isFocused}
        activeColor={BrandColors.primary}
        inactiveColor={palette.textSecondary}
        onPress={() => {
          if (!isFocused) {
            if (navigateToTab) {
              navigateToTab(route.key)
            } else {
              const target =
                route.name === 'index' ? '/' : `/(tabs)/${route.name}`
              router.navigate(target as any)
            }
          }
        }}
      />
    )
  }

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.barOuter,
        { paddingBottom: Math.max(insets.bottom, Platform.OS === 'ios' ? 12 : 10) },
      ]}
    >
      <View
        style={[
          styles.barContainer,
          {
            backgroundColor: palette.card,
            borderColor: palette.border,
          },
        ]}
      >
        {leftRoutes.map(renderTab)}

        {/* Center Elevated Sell CTA */}
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={handleSellPress}
          style={styles.sellWrapper}
        >
          <Animated.View
            style={[
              styles.sellButton,
              {
                borderColor: palette.card,
                transform: [{ scale: sellScale }],
              },
            ]}
          >
            <Ionicons name="add" size={26} color="#FFFFFF" />
          </Animated.View>
          <Text style={[styles.sellLabel, { color: BrandColors.primaryLight }]}>Sell</Text>
        </TouchableOpacity>

        {rightRoutes.map(renderTab)}
      </View>
    </View>
  )
}

export default function AppTabs() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <CustomAnimatedTabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="inbox" />
      <Tabs.Screen name="account" />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  barOuter: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 0,
  },
  barContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 64,
    borderRadius: 22,
    borderWidth: 1,
    paddingHorizontal: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
    gap: 2,
  },
  iconWrap: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  activeIconPill: {
    backgroundColor: 'rgba(118, 87, 255, 0.14)',
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: 0.1,
  },
  sellWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    paddingHorizontal: 6,
  },
  sellButton: {
    width: 50,
    height: 50,
    borderRadius: 18,
    backgroundColor: BrandColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    shadowColor: BrandColors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  sellLabel: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
})
