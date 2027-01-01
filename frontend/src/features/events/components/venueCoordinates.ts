export interface VenueCoordinates {
  latitude: number
  longitude: number
}

export function getVenueDirectionsUrl(
  coordinates: VenueCoordinates,
) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${coordinates.latitude},${coordinates.longitude}`)}`
}

export function parseVenueCoordinates(
  latitude: string | null,
  longitude: string | null,
): VenueCoordinates | null {
  if (
    latitude === null ||
    longitude === null ||
    latitude.trim() === '' ||
    longitude.trim() === ''
  ) {
    return null
  }

  const parsedLatitude = Number(latitude)
  const parsedLongitude = Number(longitude)

  if (
    !Number.isFinite(parsedLatitude) ||
    !Number.isFinite(parsedLongitude) ||
    parsedLatitude < -90 ||
    parsedLatitude > 90 ||
    parsedLongitude < -180 ||
    parsedLongitude > 180
  ) {
    return null
  }

  return {
    latitude: parsedLatitude,
    longitude: parsedLongitude,
  }
}

export function toVenueCoordinateFields(
  coordinates: VenueCoordinates | null,
): { venue_latitude: number | null; venue_longitude: number | null } {
  if (
    !coordinates ||
    !Number.isFinite(coordinates.latitude) ||
    !Number.isFinite(coordinates.longitude) ||
    coordinates.latitude < -90 ||
    coordinates.latitude > 90 ||
    coordinates.longitude < -180 ||
    coordinates.longitude > 180
  ) {
    return {
      venue_latitude: null,
      venue_longitude: null,
    }
  }

  return {
    venue_latitude: coordinates.latitude,
    venue_longitude: coordinates.longitude,
  }
}
