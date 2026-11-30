export interface ActiveAd {
  id: string
  title: string
  price: number
  brand_name: string | null
  brand_slug: string | null
  model_name: string | null
  city_name: string | null
  city_slug: string | null
  storage_gb: number | null
  ram_gb: number | null
  battery_health: number | null
  pta_status: string | null
  condition: string | null
  is_featured: boolean | null
  is_negotiable: boolean | null
  cover_image_path: string | null
  published_at: string | null
}
