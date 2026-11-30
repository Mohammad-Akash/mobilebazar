import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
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

interface DirectoryItem {
  id: string
  name: string
  slug: string
}

export default function LocationsAndBrandsScreen() {
  const router = useRouter()
  const colorScheme = useColorScheme()
  const palette = colorScheme === 'dark' ? Colors.dark : Colors.light

  const [cities, setCities] = useState<DirectoryItem[]>([])
  const [brands, setBrands] = useState<DirectoryItem[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadDirectory() {
      try {
        const [{ data: cityRows }, { data: brandRows }] = await Promise.all([
          supabase.from('cities').select('id, name, slug').eq('is_active', true).order('name'),
          supabase.from('brands').select('id, name, slug').order('name'),
        ])
        if (cityRows) setCities(cityRows as DirectoryItem[])
        if (brandRows) setBrands(brandRows as DirectoryItem[])
      } finally {
        setLoading(false)
      }
    }
    loadDirectory()
  }, [])

  const q = query.trim().toLowerCase()
  const filteredCities = useMemo(
    () => (q ? cities.filter((c) => c.name.toLowerCase().includes(q)) : cities),
    [cities, q]
  )
  const filteredBrands = useMemo(
    () => (q ? brands.filter((b) => b.name.toLowerCase().includes(q)) : brands),
    [brands, q]
  )

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: palette.background }]}>
      <MobileHeader />

      <View style={[styles.headerBlock, { borderBottomColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Cities &amp; Brands Directory</Text>
        <Text style={[styles.sub, { color: palette.textSecondary }]}>
          Browse verified smartphones by manufacturer or city across Pakistan.
        </Text>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          <Ionicons name="search" size={16} color={palette.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Filter cities or brands..."
            placeholderTextColor={palette.textSecondary}
            style={[styles.searchInput, { color: palette.text }]}
          />
          {query.length > 0 ? (
            <TouchableOpacity onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={16} color={palette.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={BrandColors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Smartphone Brands ({filteredBrands.length})
          </Text>
          <View style={styles.wrapRow}>
            {filteredBrands.map((b) => (
              <TouchableOpacity
                key={b.id}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/explore', params: { brand: b.slug } })
                }
                style={[
                  styles.chip,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Ionicons name="phone-portrait-outline" size={13} color={BrandColors.primary} />
                <Text style={[styles.chipText, { color: palette.text }]}>{b.name}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { color: palette.text, marginTop: 10 }]}>
            Cities in Pakistan ({filteredCities.length})
          </Text>
          <View style={styles.wrapRow}>
            {filteredCities.map((c) => (
              <TouchableOpacity
                key={c.id}
                onPress={() =>
                  router.push({ pathname: '/(tabs)/explore', params: { city: c.slug } })
                }
                style={[
                  styles.chip,
                  { backgroundColor: palette.card, borderColor: palette.border },
                ]}
              >
                <Ionicons name="location-outline" size={13} color={BrandColors.primary} />
                <Text style={[styles.chipText, { color: palette.text }]}>{c.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerBlock: { padding: 14, borderBottomWidth: 1, gap: 8 },
  title: { fontSize: 21, fontWeight: '900', letterSpacing: -0.4 },
  sub: { fontSize: 12 },
  searchBox: {
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  searchInput: { flex: 1, fontSize: 13 },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '900' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '700' },
})
