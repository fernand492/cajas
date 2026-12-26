import { SurpriseGameData, FoodChoice, CreatedGameRecord } from '../types';
import { DEFAULT_MAP_PLACES } from './mapsParser';
import { fetchSharedGameFromFirestore, saveSharedGameToFirestore } from './cloudStore';
import { checkAdminSession } from './adminAuth';

// Convert string to URL-safe Base64
export function base64UrlEncode(str: string): string {
  try {
    return btoa(str)
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  } catch {
    return '';
  }
}

export function base64UrlDecode(str: string): string {
  try {
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    while (base64.length % 4) {
      base64 += '=';
    }
    return atob(base64);
  } catch {
    return '';
  }
}

// Legacy index decoder for backward compatibility with previously sent links.
// Note: We no longer generate ?p= index links because changes to DEFAULT_MAP_PLACES
// would corrupt previously shared games. All new games encode real data or clean server codes.

// Decode 5 restaurants in 0ms directly from preset numbers (100% offline, guaranteed)
export function decodePlacesFromP(pStr: string): SurpriseGameData | null {
  try {
    if (!pStr) return null;
    const parts = pStr.split(/[,\-_]/).map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n >= 1 && n <= DEFAULT_MAP_PLACES.length);
    if (parts.length < 2) return null;

    const options: FoodChoice[] = parts.map((placeIdx, pos) => {
      const place = DEFAULT_MAP_PLACES[placeIdx - 1];
      return {
        id: String(pos + 1),
        name: place.name,
        address: place.address,
        cuisine: place.cuisine,
        note: place.note,
        mapsUrl: place.mapsUrl,
      };
    });

    return {
      id: `box_p_${parts.join('_')}`,
      title: '¿Dónde comemos hoy?',
      creatorName: '',
      options,
      createdAt: Date.now(),
    };
  } catch {
    return null;
  }
}

// Ultra-compact pipe format: v2|gameId|title|creator|place1|place2|...
export function encodeCompactPipe(data: SurpriseGameData): string {
  try {
    const places = data.options.map(opt => {
      const n = (opt.name || '').replace(/[|~]/g, ' ').trim();
      const c = (opt.cuisine || '').replace(/[|~]/g, ' ').trim();
      const no = (opt.note || '').replace(/[|~]/g, ' ').trim();
      const ad = (opt.address || '').replace(/[|~]/g, ' ').trim();
      // Keep URL short: only store custom specific URLs (goo.gl or place), otherwise generate dynamically on demand
      let mu = '';
      if (opt.mapsUrl && (opt.mapsUrl.includes('goo.gl') || opt.mapsUrl.includes('place/'))) {
        mu = opt.mapsUrl.replace(/[|~]/g, ' ').trim();
      }
      return `${n}~${c}~${no}~${ad}~${mu}`;
    }).join('|');

    const cleanTitle = (data.title || '').replace(/[|~]/g, ' ').trim();
    const cleanCreator = (data.creatorName || '').replace(/[|~]/g, ' ').trim();
    const fullString = `v2|${data.id || ''}|${cleanTitle}|${cleanCreator}|${places}`;
    
    return base64UrlEncode(encodeURIComponent(fullString));
  } catch (err) {
    console.error('Error compact encoding', err);
    return '';
  }
}

export function decodeCompactPipe(token: string): SurpriseGameData | null {
  try {
    if (!token) return null;
    const decodedStr = decodeURIComponent(base64UrlDecode(token));
    const parts = decodedStr.split('|');

    // New v2 format
    if (parts[0] === 'v2' && parts.length >= 5) {
      const gameId = parts[1];
      const title = parts[2] || '¿Dónde comemos hoy?';
      const creatorName = parts[3] || '';
      const rawPlaces = parts.slice(4);

      const options: FoodChoice[] = rawPlaces.map((p, idx) => {
        const [n, cu, no, ad, mu] = p.split('~');
        const placeName = n || `Opción ${idx + 1}`;
        const placeAddress = ad || undefined;
        // If mapsUrl was omitted for brevity, generate dynamically
        const mapsUrl = mu || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          placeAddress ? `${placeName}, ${placeAddress}` : placeName
        )}`;

        return {
          id: String(idx + 1),
          name: placeName,
          cuisine: cu || undefined,
          note: no || undefined,
          address: placeAddress,
          mapsUrl,
        };
      });

      return {
        id: gameId || `box_${token.substring(0, 8)}`,
        title,
        creatorName,
        options,
        createdAt: Date.now(),
      };
    }

    // Legacy format fallback: place0|place1|place2|place3|title|creator|gameId
    if (parts.length >= 4) {
      const rawPlaces = parts.slice(0, 4);
      const title = parts[4] || '¿Dónde comemos hoy?';
      const creatorName = parts[5] || '';
      const gameId = parts[6] || `box_${token.substring(0, 8)}`;

      const options: FoodChoice[] = rawPlaces.map((p, idx) => {
        const [n, cu, no, ad] = p.split('~');
        const placeName = n || `Opción ${idx + 1}`;
        const placeAddress = ad || undefined;
        return {
          id: String(idx + 1),
          name: placeName,
          cuisine: cu || undefined,
          note: no || undefined,
          address: placeAddress,
          mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            placeAddress ? `${placeName}, ${placeAddress}` : placeName
          )}`,
        };
      });

      return {
        id: gameId,
        title,
        creatorName,
        options,
        createdAt: Date.now(),
      };
    }
  } catch (err) {
    console.error('Error compact decoding', err);
  }
  return null;
}

// Standard JSON decoding fallback
export function decodeGameData(rawString: string): SurpriseGameData | null {
  try {
    if (!rawString) return null;
    let clean = rawString.trim();
    if (clean.startsWith('preset:')) {
      return decodePlacesFromP(clean.replace('preset:', ''));
    }

    if (clean.startsWith('?') || clean.startsWith('#')) {
      clean = clean.slice(1);
    }

    if (clean.includes('p=')) {
      const pVal = clean.split('p=')[1].split('&')[0].split('#')[0];
      const pDecoded = decodePlacesFromP(pVal);
      if (pDecoded) return pDecoded;
    } else if (clean.includes('d=')) {
      clean = clean.split('d=')[1].split('&')[0].split('#')[0];
    } else if (clean.includes('box=')) {
      clean = clean.split('box=')[1].split('&')[0].split('#')[0];
    } else if (clean.includes('game=')) {
      clean = clean.split('game=')[1].split('&')[0].split('#')[0];
    }

    // Try compact pipe first
    const compactAttempt = decodeCompactPipe(clean);
    if (compactAttempt) return compactAttempt;

    // Try standard JSON
    let jsonStr = '';
    try {
      jsonStr = decodeURIComponent(base64UrlDecode(clean));
    } catch {
      jsonStr = decodeURIComponent(atob(clean));
    }

    const parsed = JSON.parse(jsonStr);

    if (parsed.i && Array.isArray(parsed.o) && parsed.o.length >= 2) {
      const options: FoodChoice[] = parsed.o.map((item: any, idx: number) => {
        const placeName = item.n || `Opción ${idx + 1}`;
        const placeAddress = item.ad;
        return {
          id: String(idx + 1),
          name: placeName,
          cuisine: item.cu,
          note: item.no,
          address: placeAddress,
          mapsUrl: item.mu || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            placeAddress ? `${placeName}, ${placeAddress}` : placeName
          )}`,
        };
      });

      return {
        id: parsed.i,
        title: parsed.t || '¿Dónde comemos hoy?',
        creatorName: parsed.c || '',
        options,
        createdAt: parsed.d || Date.now(),
      };
    }

    if (parsed.options && Array.isArray(parsed.options) && parsed.options.length >= 2) {
      return parsed as SurpriseGameData;
    }

    return null;
  } catch (err) {
    return null;
  }
}

// Determine origin for sharing - ensures links open without Google Cloud login
export function getRecommendedShareOrigin(): { publicOrigin: string; devOrigin: string; isDevDomain: boolean } {
  if (typeof window === 'undefined') {
    return { publicOrigin: '', devOrigin: '', isDevDomain: false };
  }

  const currentOrigin = window.location.origin;
  const isDev = currentOrigin.includes('ais-dev-');
  // AI Studio public shared URLs use ais-pre- which do NOT require Google Developer login
  const publicOrigin = isDev ? currentOrigin.replace('ais-dev-', 'ais-pre-') : currentOrigin;

  return {
    publicOrigin,
    devOrigin: currentOrigin,
    isDevDomain: isDev,
  };
}

// Generate self-contained, 100% resilient shareable URL with both query & hash
export function generateSelfContainedShareUrl(data: SurpriseGameData, usePublicDomain = true): string {
  const token = encodeCompactPipe(data);
  const { publicOrigin, devOrigin } = getRecommendedShareOrigin();
  const origin = usePublicDomain ? publicOrigin : devOrigin;
  return `${origin}/?d=${token}#d=${token}`;
}

// Create a short shareable game via backend API with clean short link and instant payload backup
export async function createShortGame(
  data: SurpriseGameData, 
  usePublicDomain = true,
  customSlug?: string
): Promise<{ 
  code: string; 
  shareUrl: string; 
  shortDirectUrl: string; 
  friendlyUrl: string; 
  tinyUrl?: string | null;
  fallbackUrl: string;
}> {
  const token = encodeCompactPipe(data);
  const { publicOrigin, devOrigin } = getRecommendedShareOrigin();
  const origin = usePublicDomain ? publicOrigin : devOrigin;

  let code = data.id?.replace(/^box_|^game_/, '') || '';

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch('/api/games', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: data.title,
        creatorName: data.creatorName,
        options: data.options,
        customSlug: customSlug && customSlug.trim() ? customSlug.trim() : undefined,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const json = await res.json();
      if (json.success && json.code) {
        code = json.code;
      }
    }
  } catch {
    // API call failed or timed out
  }

  // Persist in Cloud Firestore when admin is signed in so codes resolve across ais-dev/ais-pre and all networks
  try {
    if (await checkAdminSession()) {
      const safeCode = code || `g_${Date.now().toString(36)}`;
      code = safeCode;
      await saveSharedGameToFirestore(safeCode, { ...data, id: data.id || `box_${safeCode}` });
    }
  } catch (e) {
    console.warn('Could not save short game to Firestore', e);
  }

  // Resilient URLs:
  // 1. cleanCodeUrl: short and clear /?c=CODE
  // 2. selfContainedUrl: carries &d= token so TinyURL or offline recipients have 100% data fidelity
  const cleanCodeUrl = `${origin}/?c=${code}`;
  const selfContainedUrl = `${origin}/?c=${code}&d=${token}`;
  const friendlyUrl = customSlug && customSlug.trim() ? `${origin}/${customSlug.trim()}` : cleanCodeUrl;

  // Try TinyURL on the self-contained URL (so shortened link always works even across container resets)
  let tinyUrl: string | null = null;
  try {
    tinyUrl = await createTinyUrl(selfContainedUrl);
  } catch {
    // ignore
  }

  const shareUrl = tinyUrl || cleanCodeUrl;

  return { 
    code, 
    shareUrl, 
    shortDirectUrl: cleanCodeUrl,
    friendlyUrl, 
    tinyUrl, 
    fallbackUrl: selfContainedUrl 
  };
}

// Generate an ultra-mini link via TinyURL (with fast 1.5s timeout)
export async function createTinyUrl(longUrl: string): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 1500);
    const res = await fetch('/api/tinyurl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: longUrl }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);
    if (res.ok) {
      const json = await res.json();
      if (json.success && json.shortUrl) {
        return json.shortUrl;
      }
    }
  } catch {
    // non-blocking
  }
  return null;
}

// Fetch game data by short code or custom slug, with localStorage fallback & 3s timeout
export async function fetchGameByCode(code: string): Promise<SurpriseGameData | null> {
  const cleanCode = code.trim().toLowerCase();

  // 1. Try Cloud Firestore first (works across all networks, devices, and ais-dev/ais-pre)
  try {
    const cloudGame = await fetchSharedGameFromFirestore(cleanCode);
    if (cloudGame && cloudGame.options && cloudGame.options.length >= 2) {
      return cloudGame;
    }
  } catch {
    // fallback to local/server
  }

  // 2. Try local creator history (0ms, 100% offline & instant)
  try {
    const history = getCreatedGamesHistory();
    const match = history.find(h => 
      h.id.toLowerCase() === cleanCode || 
      h.id.toLowerCase() === `box_${cleanCode}` ||
      (h.shareUrl && (h.shareUrl.includes(`c=${cleanCode}`) || h.shareUrl.includes(`/${cleanCode}`)))
    );
    if (match) {
      const decoded = decodeGameData(match.shareUrl);
      if (decoded && decoded.options && decoded.options.length >= 2) return decoded;
    }
  } catch {
    // continue
  }

  // 2. Fetch from backend API with 3s timeout protection (exact match)
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`/api/games/${encodeURIComponent(cleanCode)}`, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (res.ok) {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (json.success && json.game && json.game.options && json.game.options.length >= 2) {
          return json.game as SurpriseGameData;
        }
      }
    }
  } catch (e) {
    console.warn('Failed to fetch game by code from API', e);
  }

  // If code was not found in storage, return null (never invent fake random games)
  return null;
}

// Detect code or encoded data from URL (search params, hash fragment, and pathname)
export function getCodeOrPayloadFromUrl(): { 
  type: 'payload' | 'code'; 
  payloadValue?: string; 
  codeValue?: string;
} | null {
  if (typeof window === 'undefined') return null;

  // 1. Check URL Search Params
  const params = new URLSearchParams(window.location.search);
  const dParam = params.get('d');
  const codeParam = params.get('c') || params.get('code') || params.get('slug');

  // If payload is directly available in URL params, prioritize it (instant, 0ms, 100% offline)
  if (dParam) {
    return { type: 'payload', payloadValue: dParam, codeValue: codeParam || undefined };
  }

  // 2. Check Hash Fragment (e.g. #d=...)
  if (window.location.hash) {
    const rawHash = window.location.hash.slice(1).trim();
    if (rawHash) {
      if (rawHash.startsWith('d=')) {
        const val = rawHash.replace('d=', '').split('&')[0];
        return { type: 'payload', payloadValue: val, codeValue: codeParam || undefined };
      }
      if (rawHash.startsWith('c=') || rawHash.startsWith('slug=')) {
        const val = rawHash.split('=')[1]?.split('&')[0];
        return { type: 'code', codeValue: val };
      }
      const testDecoded = decodeCompactPipe(rawHash);
      if (testDecoded) {
        return { type: 'payload', payloadValue: rawHash, codeValue: codeParam || undefined };
      }
    }
  }

  // 3. Legacy preset numbers (?p=7,14,8)
  const pParam = params.get('p');
  if (pParam) {
    const decodedP = decodePlacesFromP(pParam);
    if (decodedP) {
      return { type: 'payload', payloadValue: `preset:${pParam}`, codeValue: codeParam || undefined };
    }
  }

  // 4. Legacy alias (?box= or ?game=)
  const boxParam = params.get('box') || params.get('game') || params.get('data');
  if (boxParam) {
    return { type: 'payload', payloadValue: boxParam, codeValue: codeParam || undefined };
  }

  // 5. Short code in search
  if (codeParam) {
    return { type: 'code', codeValue: codeParam };
  }

  // 6. Custom slug in pathname (e.g. /cena-amigos)
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const reservedPaths = ['admin', 'panel-admin', 'restaurantes', 'mis-restaurantes', 'github', 'lugares', 'places'];
  if (rawPath && !rawPath.includes('/') && !rawPath.includes('.') && rawPath !== 'index.html') {
    if (reservedPaths.includes(rawPath)) {
      return null;
    }
    return { type: 'code', codeValue: rawPath };
  }

  return null;
}

const STORAGE_LOCK_PREFIX = 'surprise_box_locked_';
const CREATOR_HISTORY_KEY = 'surprise_boxes_creator_history_v1';

export interface LockedSelection {
  gameId: string;
  chosenBoxIndex: number;
  chosenOptionId: string;
  chosenOptionName: string;
  address?: string;
  cuisine?: string;
  note?: string;
  mapsUrl?: string;
  timestamp: number;
}

export function getSavedSelection(gameId: string): LockedSelection | null {
  try {
    const item = localStorage.getItem(`${STORAGE_LOCK_PREFIX}${gameId}`) || sessionStorage.getItem(`${STORAGE_LOCK_PREFIX}${gameId}`);
    if (item) {
      return JSON.parse(item);
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveSelection(selection: LockedSelection): void {
  try {
    const serialized = JSON.stringify(selection);
    localStorage.setItem(`${STORAGE_LOCK_PREFIX}${selection.gameId}`, serialized);
    sessionStorage.setItem(`${STORAGE_LOCK_PREFIX}${selection.gameId}`, serialized);
  } catch {
    // ignore
  }
}

// Persistent randomized shuffle per game
export function getOrSetShuffledOrder(gameId: string, count: number = 5): number[] {
  const key = `surprise_box_shuffle_${gameId}_${count}`;
  try {
    const cached = sessionStorage.getItem(key);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length === count) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }

  const indices = Array.from({ length: count }, (_, i) => i);
  let shuffled = shuffleArray(indices);
  let attempts = 0;
  while (shuffled.every((v, i) => v === i) && attempts < 10) {
    shuffled = shuffleArray(indices);
    attempts++;
  }

  try {
    sessionStorage.setItem(key, JSON.stringify(shuffled));
  } catch {
    // ignore
  }
  return shuffled;
}

export function shuffleArray<T>(array: T[]): T[] {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function saveCreatedGameToHistory(record: CreatedGameRecord): void {
  try {
    const existing = getCreatedGamesHistory();
    const filtered = existing.filter(item => item.id !== record.id);
    const updated = [record, ...filtered].slice(0, 10);
    localStorage.setItem(CREATOR_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function getCreatedGamesHistory(): CreatedGameRecord[] {
  try {
    const item = localStorage.getItem(CREATOR_HISTORY_KEY);
    if (item) {
      return JSON.parse(item);
    }
  } catch {
    // ignore
  }
  return [];
}

export function deleteCreatedGameFromHistory(id: string): void {
  try {
    const existing = getCreatedGamesHistory();
    const updated = existing.filter(item => item.id !== id);
    localStorage.setItem(CREATOR_HISTORY_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}
