const DEVELOPMENT_TILE_URL =
  'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'
const DEVELOPMENT_TILE_ATTRIBUTION = '&copy; OpenStreetMap contributors'

export interface MapTileConfig {
  url: string
  attribution: string
}

export function getMapTileConfig(
  configuredUrl: string | undefined,
  configuredAttribution: string | undefined,
  isDevelopment: boolean,
): MapTileConfig | null {
  const url = configuredUrl?.trim() || ''
  const attribution = configuredAttribution?.trim() || ''

  if (url && attribution) return { url, attribution }

  if (!url && !attribution && isDevelopment) {
    return {
      url: DEVELOPMENT_TILE_URL,
      attribution: DEVELOPMENT_TILE_ATTRIBUTION,
    }
  }

  return null
}
