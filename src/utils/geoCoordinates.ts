// Geographic coordinate helpers for Cadiz restaurants and locations
export interface Coordinates {
  lat: number;
  lng: number;
}

export const CADIZ_DEFAULT_CENTER: Coordinates = {
  lat: 36.5271,
  lng: -6.2886,
};

// Known coordinates for common municipalities in Cádiz province
export const LOCALITY_COORDINATES: Record<string, Coordinates> = {
  'cádiz': { lat: 36.5295, lng: -6.2925 },
  'cadiz': { lat: 36.5295, lng: -6.2925 },
  'chiclana': { lat: 36.4190, lng: -6.1460 },
  'chiclana de la frontera': { lat: 36.4190, lng: -6.1460 },
  'la barrosa': { lat: 36.3550, lng: -6.1620 },
  'san fernando': { lat: 36.4635, lng: -6.1985 },
  'puerto real': { lat: 36.5298, lng: -6.1908 },
  'el puerto': { lat: 36.5997, lng: -6.2307 },
  'el puerto de santa maría': { lat: 36.5997, lng: -6.2307 },
  'el puerto de santa maria': { lat: 36.5997, lng: -6.2307 },
  'vejer': { lat: 36.2550, lng: -5.9639 },
  'vejer de la frontera': { lat: 36.2550, lng: -5.9639 },
  'conil': { lat: 36.2764, lng: -6.0886 },
  'conil de la frontera': { lat: 36.2764, lng: -6.0886 },
  'jerez': { lat: 36.6850, lng: -6.1360 },
  'jerez de la frontera': { lat: 36.6850, lng: -6.1360 },
  'rota': { lat: 36.6261, lng: -6.3598 },
  'sanlúcar': { lat: 36.7780, lng: -6.3530 },
  'sanlucar de barrameda': { lat: 36.7780, lng: -6.3530 },
  'medina sidonia': { lat: 36.4578, lng: -5.9268 },
};

// Deterministic jitter to prevent exact overlapping pins in the same municipality
function pseudoRandomOffset(seed: string): { latOffset: number; lngOffset: number } {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const factor1 = ((Math.abs(hash) % 1000) / 1000 - 0.5) * 0.015;
  const factor2 = ((Math.abs(hash * 31) % 1000) / 1000 - 0.5) * 0.015;
  return { latOffset: factor1, lngOffset: factor2 };
}

export function getRestaurantCoordinates(item: {
  lat?: number;
  lng?: number;
  name: string;
  address?: string;
  note?: string;
}): Coordinates {
  if (typeof item.lat === 'number' && typeof item.lng === 'number' && !isNaN(item.lat) && !isNaN(item.lng)) {
    return { lat: item.lat, lng: item.lng };
  }

  const textToSearch = `${item.address || ''} ${item.note || ''} ${item.name}`.toLowerCase();

  for (const [key, coords] of Object.entries(LOCALITY_COORDINATES)) {
    if (textToSearch.includes(key)) {
      const { latOffset, lngOffset } = pseudoRandomOffset(item.name);
      return {
        lat: coords.lat + latOffset,
        lng: coords.lng + lngOffset,
      };
    }
  }

  // Fallback with offset around Cádiz Bay
  const { latOffset, lngOffset } = pseudoRandomOffset(item.name);
  return {
    lat: CADIZ_DEFAULT_CENTER.lat + latOffset,
    lng: CADIZ_DEFAULT_CENTER.lng + lngOffset,
  };
}
