import { SavedMapPlace, FoodChoice } from '../types';
import { getAdminAuthHeaders } from './adminAuth';

export const STORAGE_KEY = 'surprise_box_saved_places_v2';

export const DEFAULT_MAP_PLACES: SavedMapPlace[] = [
  {
    id: 'rest_1',
    name: 'Restaurante Refugio Pepe Valero',
    address: 'Chiclana de la Frontera',
    cuisine: 'Cocina Tradicional & Carnes',
    note: 'Chiclana de la Frontera',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+Refugio+Pepe+Valero+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 240000,
  },
  {
    id: 'rest_2',
    name: 'Restaurante La tapería de Ari',
    address: 'Chiclana de la Frontera',
    cuisine: 'Tapas & Raciones',
    note: 'Chiclana de la Frontera',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+La+taperia+de+Ari+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 230000,
  },
  {
    id: 'rest_3',
    name: 'Le Club La Barrosa',
    address: 'Chiclana de la Frontera',
    cuisine: 'Restaurante & Terraza Lounge',
    note: 'Playa de La Barrosa, Chiclana',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Le+Club+La+Barrosa+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 220000,
  },
  {
    id: 'rest_4',
    name: 'Restaurante La Sartén',
    address: 'Chiclana de la Frontera',
    cuisine: 'Cocina Casera & Guisos',
    note: 'Chiclana de la Frontera',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+La+Sarten+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 210000,
  },
  {
    id: 'rest_5',
    name: 'Restaurante Pizzería Eufratelli',
    address: 'Chiclana de la Frontera',
    cuisine: 'Pizzería & Cocina Italiana',
    note: 'Pizzas y pastas artesanas',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+Pizzeria+Eufratelli+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 200000,
  },
  {
    id: 'rest_6',
    name: 'Taberna pizzería La Cobijá',
    address: 'Vejer de la Frontera',
    cuisine: 'Pizzería & Taberna con Encanto',
    note: 'Pizzas y tapeo en Vejer',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Taberna+pizzeria+La+Cobija+Vejer+de+la+Frontera',
    addedAt: Date.now() - 190000,
  },
  {
    id: 'rest_7',
    name: 'HomeB La Barrosa',
    address: 'Chiclana de la Frontera',
    cuisine: 'Hamburguesas Gourmet',
    note: 'Burgers y entrantes La Barrosa',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=HomeB+La+Barrosa+Chiclana+de+la+Frontera',
    addedAt: Date.now() - 180000,
  },
  {
    id: 'rest_8',
    name: 'Mamalupe',
    address: 'Cádiz',
    cuisine: 'Mexicano & Cocktails',
    note: 'Tacos y comida mexicana en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Mamalupe+Cadiz',
    addedAt: Date.now() - 170000,
  },
  {
    id: 'rest_9',
    name: 'Restaurante Boreal',
    address: 'Cádiz',
    cuisine: 'Cocina de Mercado & Vanguardia',
    note: 'Platos de temporada en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+Boreal+Cadiz',
    addedAt: Date.now() - 160000,
  },
  {
    id: 'rest_10',
    name: 'Aires de Mar',
    address: 'Cádiz',
    cuisine: 'Pescados, Arroces & Mariscos',
    note: 'Sabor marinero gaditano',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Aires+de+Mar+Cadiz',
    addedAt: Date.now() - 150000,
  },
  {
    id: 'rest_11',
    name: 'Flanagan',
    address: 'Cádiz / San Fernando',
    cuisine: 'Cervecería & Raciones',
    note: 'Cádiz / San Fernando',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Flanagan+Cadiz+San+Fernando',
    addedAt: Date.now() - 140000,
  },
  {
    id: 'rest_12',
    name: 'Pizzería La Roma Centro',
    address: 'Cádiz',
    cuisine: 'Pizzería Italiana',
    note: 'En pleno centro histórico de Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Pizzeria+La+Roma+Centro+Cadiz',
    addedAt: Date.now() - 130000,
  },
  {
    id: 'rest_13',
    name: 'Bodega Los Maeras',
    address: 'San Fernando',
    cuisine: 'Bodega & Sin Gluten',
    note: 'Especialidades Sin Gluten',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bodega+Los+Maeras+San+Fernando',
    addedAt: Date.now() - 120000,
  },
  {
    id: 'rest_14',
    name: 'Restaurante Bespoke',
    address: 'El Puerto de Santa María',
    cuisine: 'Cocina de Autor & Creativa',
    note: 'El Puerto de Santa María',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+Bespoke+El+Puerto+de+Santa+Maria',
    addedAt: Date.now() - 110000,
  },
  {
    id: 'rest_15',
    name: 'Restaurante Santa Catrina Cádiz',
    address: 'Cádiz',
    cuisine: 'Cocina Mexicana',
    note: 'Tacos, quesadillas y margaritas',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+Santa+Catrina+Cadiz',
    addedAt: Date.now() - 100000,
  },
  {
    id: 'rest_16',
    name: 'Más que la Cresta',
    address: 'Cádiz',
    cuisine: 'Street Food & Pollo Asado',
    note: 'Platos informales y raciones',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Mas+que+la+Cresta+Cadiz',
    addedAt: Date.now() - 90000,
  },
  {
    id: 'rest_17',
    name: 'Bar LA ESQUINITA DE BEATO',
    address: 'Cádiz',
    cuisine: 'Tapas Tradicionales Gaditanas',
    note: 'Tapeo auténtico en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bar+LA+ESQUINITA+DE+BEATO+Cadiz',
    addedAt: Date.now() - 80000,
  },
  {
    id: 'rest_18',
    name: 'La Evolución Comida Casera y Sin Gluten Cádiz',
    address: 'Cádiz',
    cuisine: 'Casera & 100% Sin Gluten',
    note: 'Apto para celíacos en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=La+Evolucion+Comida+Casera+y+Sin+Gluten+Cadiz',
    addedAt: Date.now() - 70000,
  },
  {
    id: 'rest_19',
    name: 'Bar Nono',
    address: 'Cádiz',
    cuisine: 'Bar de Tapas & Desayunos',
    note: 'Tapas clásicas de Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bar+Nono+Cadiz',
    addedAt: Date.now() - 60000,
  },
  {
    id: 'rest_20',
    name: 'Bar Tapería El Rincón de Meraki',
    address: 'Cádiz',
    cuisine: 'Tapería & Cocina con Mimo',
    note: 'Tapas cuidadas en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Bar+Taperia+El+Rincon+de+Meraki+Cadiz',
    addedAt: Date.now() - 50000,
  },
  {
    id: 'rest_21',
    name: 'Restaurante PORTOFINO',
    address: 'Cádiz',
    cuisine: 'Pizzería & Restaurante Italiano',
    note: 'Pastas frescas y pizzas en Cádiz',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+PORTOFINO+Cadiz',
    addedAt: Date.now() - 40000,
  },
  {
    id: 'rest_22',
    name: 'Restaurante CasaTino & Sinónimo',
    address: 'Cádiz',
    cuisine: 'Cocina Gaditana & Vinos',
    note: 'Pescados frescos y carnes',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Restaurante+CasaTino+Sinonimo+Cadiz',
    addedAt: Date.now() - 30000,
  },
  {
    id: 'rest_23',
    name: 'Ultramarinos El Calvo',
    address: 'Cádiz',
    cuisine: 'Taberna & Chacinas',
    note: 'Embutidos selectos, quesos y tapas',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Ultramarinos+El+Calvo+Cadiz',
    addedAt: Date.now() - 20000,
  },
  {
    id: 'rest_24',
    name: 'Amura',
    address: 'Puerto Real',
    cuisine: 'Restaurante Marinero & Arroces',
    note: 'Puerto Real',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Amura+Puerto+Real',
    addedAt: Date.now() - 10000,
  },
];

export const CADIZ_MAP_PLACES: SavedMapPlace[] = DEFAULT_MAP_PLACES;

export function isGoogleMapsListLink(text: string): boolean {
  return /maps\.app\.goo\.gl\/|placelists\/list\/|userlists\/list\//i.test(text);
}

export function getSavedMapPlaces(): SavedMapPlace[] {
  try {
    const data = localStorage.getItem(STORAGE_KEY);
    if (data) {
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.error('Error reading saved map places', err);
  }
  // Initialize with the 24 restaurants in localStorage!
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_MAP_PLACES));
  } catch {
    // ignore
  }
  return DEFAULT_MAP_PLACES;
}

export function saveAllMapPlaces(places: SavedMapPlace[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(places));
  } catch (err) {
    console.error('Error saving map places', err);
  }
}

export function addNewRestaurant(item: { name: string; address?: string; cuisine?: string; note?: string }): SavedMapPlace {
  const current = getSavedMapPlaces();
  const addressQuery = item.address ? `${item.name}, ${item.address}` : item.name;
  const newPlace: SavedMapPlace = {
    id: `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    name: item.name.trim(),
    address: item.address?.trim() || undefined,
    cuisine: item.cuisine?.trim() || undefined,
    note: item.note?.trim() || undefined,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`,
    addedAt: Date.now(),
  };
  const updated = [newPlace, ...current];
  saveAllMapPlaces(updated);

  // Sync to server in background
  if (typeof fetch !== 'undefined') {
    fetch('/api/places', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
      body: JSON.stringify(newPlace),
    }).catch(err => console.warn('Sync place to server warning:', err));
  }

  return newPlace;
}

export function deleteRestaurant(id: string): SavedMapPlace[] {
  const current = getSavedMapPlaces();
  const filtered = current.filter(p => p.id !== id);
  saveAllMapPlaces(filtered);

  // Sync delete to server
  if (typeof fetch !== 'undefined') {
    fetch(`/api/places/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: getAdminAuthHeaders(),
    }).catch(err => console.warn('Delete place on server warning:', err));
  }

  return filtered;
}

export function updateRestaurant(
  id: string, 
  data: { name: string; address?: string; cuisine?: string; note?: string }
): SavedMapPlace[] {
  const current = getSavedMapPlaces();
  const addressQuery = data.address ? `${data.name}, ${data.address}` : data.name;
  const targetPlace = current.find(p => p.id === id);
  const updated = current.map(p => {
    if (p.id === id) {
      return {
        ...p,
        name: data.name.trim(),
        address: data.address?.trim() || undefined,
        cuisine: data.cuisine?.trim() || undefined,
        note: data.note?.trim() || undefined,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressQuery)}`,
      };
    }
    return p;
  });
  saveAllMapPlaces(updated);

  // Sync update to server
  if (typeof fetch !== 'undefined') {
    fetch(`/api/places/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAdminAuthHeaders() },
      body: JSON.stringify({
        id,
        originalName: targetPlace?.name,
        name: data.name.trim(),
        address: data.address?.trim() || undefined,
        cuisine: data.cuisine?.trim() || undefined,
        note: data.note?.trim() || undefined,
      }),
    }).catch(err => console.warn('Update place on server warning:', err));
  }

  return updated;
}

export function resetToDefaultRestaurants(): SavedMapPlace[] {
  saveAllMapPlaces(DEFAULT_MAP_PLACES);
  return DEFAULT_MAP_PLACES;
}

/**
 * Intelligent parser to extract place name, address, cuisine, note from:
 * - Google Takeout CSV (Title, Note, URL, Comment, Address)
 * - Google Takeout GeoJSON
 * - Google Maps Place URLs
 * - Raw plain text lines with addresses and notes
 */
export function parseRawGoogleMapsText(rawText: string): Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> {
  if (!rawText || !rawText.trim()) return [];

  const trimmed = rawText.trim();

  // 1. Try GeoJSON or JSON export format (Google Takeout Saved Places)
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const jsonObj = JSON.parse(trimmed);
      const parsedFromJson = parseJsonPlaces(jsonObj);
      if (parsedFromJson.length > 0) return parsedFromJson;
    } catch {
      // not valid JSON, continue with text/csv parsing
    }
  }

  // 2. Try CSV parsing if contains commas/tabs and recognizable headers
  if (trimmed.includes(',') || trimmed.includes('\t') || trimmed.includes(';')) {
    const csvParsed = parseCsvPlaces(trimmed);
    if (csvParsed.length > 0) return csvParsed;
  }

  // 3. Line by line text / URL parsing
  const lines = trimmed
    .split(/[\r\n]+/)
    .map(line => line.trim())
    .filter(line => line.length > 0);

  const parsedPlaces: Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> = [];

  for (const line of lines) {
    // Ignore generic instructions and Google Maps status/rating lines
    if (/^(lista compartida|he compartido|sitios guardados|saved places|lugares guardados)/i.test(line)) {
      continue;
    }
    // Filter out Google Maps meta lines: "4,6 (1.200) · Restaurante", "Cerrado ⋅ Abre a las...", "€€ · Bar"
    if (/^\d+([.,]\d+)?\s*(\([0-9.,kK\s]+\)|★|estrellas|reseñas)/i.test(line)) {
      continue;
    }
    if (/^(cerrado|abierto|abre a las|cierra a las|entrega a domicilio|para llevar|consumo en el lugar)/i.test(line)) {
      continue;
    }
    if (/^[€$£]+\s*(·|-|•)/i.test(line)) {
      continue;
    }

    // Check if line contains a Google Maps URL
    if (line.includes('maps.google.') || line.includes('google.com/maps') || line.includes('maps.app.goo.gl')) {
      const placeFromUrl = extractPlaceFromGoogleMapsUrl(line);
      if (placeFromUrl) {
        parsedPlaces.push(placeFromUrl);
        continue;
      }
    }

    // Parse as text line: clean numbers, bullets, notes
    let cleanLine = line
      .replace(/^[\d+.)\-*•·\s]+/, '') // strip leading numbers/bullets
      .trim();

    if (!cleanLine) continue;

    // Check for note in parenthesis "(Terraza)", "(Muy rico)"
    let note: string | undefined = undefined;
    const parenMatch = cleanLine.match(/\(([^)]+)\)/);
    if (parenMatch) {
      note = parenMatch[1].trim();
      cleanLine = cleanLine.replace(/\([^)]+\)/, '').trim();
    }

    // Check for address after comma or " - " (e.g. "Pizzeria Da Mario, Calle Mayor 12 - Italiana")
    let address: string | undefined = undefined;
    let cuisine: string | undefined = undefined;

    // Check for street prefixes in the line
    const addressRegex = /(?:,\s*|\s*-\s*)(C\/|Calle|Avda|Avenida|Plaza|Pza|Paseo|Carrer|Rua|Camino|Ronda|Ctra|Carretera)\s+[^-,()]+/i;
    const addressMatch = cleanLine.match(addressRegex);
    if (addressMatch) {
      address = addressMatch[0].replace(/^[\s,-]+/, '').trim();
      cleanLine = cleanLine.replace(addressMatch[0], '').trim();
    }

    // Check for cuisine or separator after '-' or '·' or ':'
    if (cleanLine.includes(' - ')) {
      const [namePart, ...rest] = cleanLine.split(' - ');
      cleanLine = namePart.trim();
      cuisine = rest.join(' - ').trim();
    } else if (cleanLine.includes(' · ')) {
      const [namePart, ...rest] = cleanLine.split(' · ');
      cleanLine = namePart.trim();
      cuisine = rest.join(' · ').trim();
    } else if (cleanLine.includes(':')) {
      const [namePart, ...rest] = cleanLine.split(':');
      cleanLine = namePart.trim();
      cuisine = rest.join(':').trim();
    }

    // If cleanLine still has a comma and part 2 has street or city indications (e.g. "Casa Manteca, Cádiz" or "El Faro, Calle San Félix 15")
    if (!address && cleanLine.includes(',')) {
      const parts = cleanLine.split(',');
      const candidateName = parts[0].trim();
      const candidateAddr = parts.slice(1).join(',').trim();
      if (candidateAddr.length > 2 && (/\d/.test(candidateAddr) || /(calle|c\/|avda|avenida|plaza|pza|paseo|cádiz|cadiz|barrio|puerto)/i.test(candidateAddr))) {
        cleanLine = candidateName;
        address = candidateAddr;
      }
    }

    // If line is purely an address and the previous place has no address, attach it!
    const isPureAddressLine = /^(c\/|calle|avda|avenida|plaza|pza|paseo|carrer|rua|camino|ronda|ctra|carretera)\s+/i.test(cleanLine) ||
      (/^[a-z0-9\s,.-]+(cádiz|cadiz)$/i.test(cleanLine) && /\d/.test(cleanLine));
    if (isPureAddressLine && parsedPlaces.length > 0 && !parsedPlaces[parsedPlaces.length - 1].address) {
      parsedPlaces[parsedPlaces.length - 1].address = cleanLine;
      const prevName = parsedPlaces[parsedPlaces.length - 1].name;
      parsedPlaces[parsedPlaces.length - 1].mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${prevName}, ${cleanLine}`)}`;
      continue;
    }

    if (cleanLine.length > 0) {
      const mapsQuery = address ? `${cleanLine}, ${address}` : cleanLine;
      parsedPlaces.push({
        name: cleanLine,
        address: address || undefined,
        cuisine: cuisine || undefined,
        note: note || undefined,
        mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
      });
    }
  }

  return parsedPlaces;
}

export function parseQuickPastedListToOptions(rawText: string): FoodChoice[] {
  const parsed = parseRawGoogleMapsText(rawText);
  if (parsed.length === 0) return [];

  return parsed.map((item, idx) => ({
    id: String(idx + 1),
    name: item.name,
    address: item.address,
    cuisine: item.cuisine,
    note: item.note,
    mapsUrl: item.mapsUrl,
  }));
}

function parseJsonPlaces(obj: any): Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> {
  const results: Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> = [];

  // GeoJSON FeatureCollection
  if (obj && Array.isArray(obj.features)) {
    for (const f of obj.features) {
      const props = f.properties || {};
      const title = props.Title || props.name || props.title;
      const addr = props.Address || props.address || props.Location?.Address || undefined;
      if (title) {
        const query = addr ? `${title}, ${addr}` : title;
        results.push({
          name: title,
          address: addr,
          note: props.Comment || props.Note || undefined,
          cuisine: props.cuisine || undefined,
          mapsUrl: props.URL || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        });
      }
    }
  } else if (Array.isArray(obj)) {
    for (const item of obj) {
      const name = item.name || item.Title || item.title;
      const addr = item.address || item.Address || item.direccion || undefined;
      if (name) {
        const query = addr ? `${name}, ${addr}` : name;
        results.push({
          name: String(name),
          address: addr,
          cuisine: item.cuisine || undefined,
          note: item.note || item.Comment || undefined,
          mapsUrl: item.mapsUrl || item.URL || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
        });
      }
    }
  }

  return results;
}

function parseCsvPlaces(csvText: string): Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> {
  const lines = csvText.split(/[\r\n]+/).filter(l => l.trim().length > 0);
  if (lines.length < 2) return [];

  // Check delimiter (comma, semicolon, tab)
  const header = lines[0];
  const delim = header.includes(';') ? ';' : header.includes('\t') ? '\t' : ',';
  const headers = header.split(delim).map(h => h.trim().replace(/^["']|["']$/g, '').toLowerCase());

  const titleIdx = headers.findIndex(h => h.includes('title') || h.includes('nombre') || h.includes('name') || h.includes('lugar'));
  const urlIdx = headers.findIndex(h => h.includes('url') || h.includes('enlace') || h.includes('link'));
  const addressIdx = headers.findIndex(h => h.includes('address') || h.includes('direccion') || h.includes('ubicacion') || h.includes('calle'));
  const noteIdx = headers.findIndex(h => h.includes('note') || h.includes('comment') || h.includes('comentario'));
  const cuisineIdx = headers.findIndex(h => h.includes('cuisine') || h.includes('tipo') || h.includes('categoria'));

  if (titleIdx === -1 && urlIdx === -1) {
    return []; // Not recognized as structured CSV with places
  }

  const results: Array<Omit<SavedMapPlace, 'id' | 'addedAt'>> = [];

  for (let i = 1; i < lines.length; i++) {
    const rawCols = lines[i].split(delim).map(c => c.trim().replace(/^["']|["']$/g, ''));
    const name = titleIdx !== -1 ? rawCols[titleIdx] : '';
    const url = urlIdx !== -1 ? rawCols[urlIdx] : '';
    const address = addressIdx !== -1 ? rawCols[addressIdx] : undefined;
    const note = noteIdx !== -1 ? rawCols[noteIdx] : undefined;
    const cuisine = cuisineIdx !== -1 ? rawCols[cuisineIdx] : undefined;

    if (name || url) {
      const finalName = name || (url ? extractPlaceFromGoogleMapsUrl(url)?.name || 'Sitio' : 'Sitio');
      const mapsQuery = address ? `${finalName}, ${address}` : finalName;
      results.push({
        name: finalName,
        address: address || undefined,
        cuisine: cuisine || undefined,
        note: note || undefined,
        mapsUrl: url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapsQuery)}`,
      });
    }
  }

  return results;
}

function extractPlaceFromGoogleMapsUrl(urlStr: string): Omit<SavedMapPlace, 'id' | 'addedAt'> | null {
  try {
    // Check /maps/place/PLACE_NAME/
    const placeRegex = /\/maps\/place\/([^/@?]+)/i;
    const match = urlStr.match(placeRegex);
    if (match && match[1]) {
      const rawName = decodeURIComponent(match[1].replace(/\+/g, ' '));
      return {
        name: rawName,
        mapsUrl: urlStr.startsWith('http') ? urlStr : `https://${urlStr}`,
      };
    }

    // Check ?q=PLACE_NAME
    const qRegex = /[?&]q=([^&]+)/i;
    const qMatch = urlStr.match(qRegex);
    if (qMatch && qMatch[1]) {
      const rawName = decodeURIComponent(qMatch[1].replace(/\+/g, ' '));
      return {
        name: rawName,
        mapsUrl: urlStr.startsWith('http') ? urlStr : `https://${urlStr}`,
      };
    }

    // Check search /search/PLACE_NAME
    const searchRegex = /\/maps\/search\/([^/@?]+)/i;
    const searchMatch = urlStr.match(searchRegex);
    if (searchMatch && searchMatch[1]) {
      const rawName = decodeURIComponent(searchMatch[1].replace(/\+/g, ' '));
      return {
        name: rawName,
        mapsUrl: urlStr.startsWith('http') ? urlStr : `https://${urlStr}`,
      };
    }

    // If it's a short URL like maps.app.goo.gl without query, keep the URL
    return {
      name: 'Sitio de Google Maps',
      mapsUrl: urlStr.startsWith('http') ? urlStr : `https://${urlStr}`,
      note: 'Enlace guardado de Google Maps',
    };
  } catch {
    return null;
  }
}

/**
 * Pick 5 unique random places from the list
 */
export function pickRandomFivePlaces(places: SavedMapPlace[]): FoodChoice[] | null {
  if (places.length < 2) return null;
  const count = Math.min(5, places.length);

  const shuffled = [...places].sort(() => 0.5 - Math.random());
  const selected = shuffled.slice(0, count);

  return selected.map((item, idx) => ({
    id: item.id || String(idx + 1),
    name: item.name,
    address: item.address,
    cuisine: item.cuisine,
    note: item.note,
    mapsUrl: item.mapsUrl,
  }));
}

/**
 * Backwards compatibility helper for 4 places
 */
export function pickRandomFourPlaces(places: SavedMapPlace[]): FoodChoice[] | null {
  return pickRandomFivePlaces(places);
}

export function getCadizFivePlaces(): FoodChoice[] {
  return CADIZ_MAP_PLACES.map((item, idx) => ({
    id: String(idx + 1),
    name: item.name,
    address: item.address,
    cuisine: item.cuisine,
    note: item.note,
    mapsUrl: item.mapsUrl,
  }));
}

export function addPlacesToSavedList(newPlaces: Array<Omit<SavedMapPlace, 'id' | 'addedAt'>>): number {
  if (newPlaces.length === 0) return 0;
  const current = getSavedMapPlaces();
  const currentNames = new Set(current.map(p => p.name.toLowerCase().trim()));

  const toAdd: SavedMapPlace[] = [];
  let count = 0;
  for (const p of newPlaces) {
    if (!p.name || !p.name.trim()) continue;
    const lower = p.name.toLowerCase().trim();
    if (!currentNames.has(lower)) {
      currentNames.add(lower);
      toAdd.push({
        id: `map_custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: p.name.trim(),
        address: p.address?.trim() || undefined,
        cuisine: p.cuisine?.trim() || undefined,
        note: p.note?.trim() || undefined,
        mapsUrl: p.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.address ? `${p.name}, ${p.address}` : p.name)}`,
        addedAt: Date.now(),
      });
      count++;
    }
  }

  if (toAdd.length > 0) {
    saveAllMapPlaces([...toAdd, ...current]);
  }
  return count;
}
