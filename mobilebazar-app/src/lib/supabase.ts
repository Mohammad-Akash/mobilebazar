import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'
import { Platform } from 'react-native'

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://zzcxgqtbmrdbaouegphx.supabase.co'
const supabaseAnonKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_oDwgBpnDeX5v8Kya2aFZHA_fwpRCdmz'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
})

export function getAdImageUrl(path: string | null | undefined): string {
  if (!path) {
    return `${supabaseUrl}/storage/v1/object/public/ad-images/placeholder.png`
  }
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path
  }
  return `${supabaseUrl}/storage/v1/object/public/ad-images/${path}`
}
