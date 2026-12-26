import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

const ADMIN_STORAGE_KEY = 'surprise_boxes_admin_session_v2';
const PIN_HASH_SALT = 'cajas_admin_v1:';
const VAULT_KEY_SALT = 'cajas_vault_v1:';

// SHA-256 of "cajas_admin_v1:1234"
export const DEFAULT_ADMIN_PIN_HASH =
  'a060b48ef61e5568b6459160a6beff60f8bd677a1e9bf8729a48cb1ef418b797';

export interface AdminCredentials {
  pinHash: string;
  vaultKey: string;
}

interface StoredAdminSession {
  pinHash: string;
  vaultKey: string;
  serverToken?: string | null;
  loggedInAt: number;
}

let cachedSession: StoredAdminSession | null = null;
let cachedAdminState = false;
let authReady = false;

type AdminAuthListener = (state: {
  isAdmin: boolean;
  ready: boolean;
}) => void;

const listeners = new Set<AdminAuthListener>();

// Pure-TS SHA-256 implementation (matches Web Crypto & Node crypto identically)
function sha256HexSync(input: string): string {
  const utf8 = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map(w => w.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return Array.from(new Uint8Array(buf))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall back to pure-TS SHA-256
    }
  }
  return sha256HexSync(input);
}

export async function hashAdminPin(pin: string): Promise<string> {
  return sha256Hex(`${PIN_HASH_SALT}${pin.trim()}`);
}

export async function deriveVaultKey(pin: string): Promise<string> {
  return sha256Hex(`${VAULT_KEY_SALT}${pin.trim()}`);
}

function loadStoredSession(): StoredAdminSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.pinHash === 'string' &&
      parsed.pinHash.length === 64 &&
      typeof parsed.vaultKey === 'string' &&
      parsed.vaultKey.length === 64
    ) {
      return parsed as StoredAdminSession;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveStoredSession(session: StoredAdminSession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!session) {
      localStorage.removeItem(ADMIN_STORAGE_KEY);
    } else {
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function notifyAuthListeners() {
  const payload = {
    isAdmin: cachedAdminState,
    ready: authReady,
  };
  listeners.forEach(cb => {
    try {
      cb(payload);
    } catch (err) {
      console.error('Error in admin auth listener', err);
    }
  });
}

async function verifyPinHashWithFirestore(pinHash: string): Promise<boolean> {
  try {
    await setDoc(doc(db, 'admin_actions', 'pin_verify_check'), {
      pinHash,
      createdAt: serverTimestamp(),
    });
    return true;
  } catch (err: any) {
    const code = String(err?.code || '');
    const msg = String(err?.message || '').toLowerCase();
    if (code === 'permission-denied' || msg.includes('permission') || msg.includes('insufficient')) {
      return false;
    }
    // Network/offline transient issue: fallback to stored state only if caller handles it
    throw err;
  }
}

async function initAdminAuthState() {
  if (typeof window === 'undefined') {
    authReady = true;
    return;
  }

  const stored = loadStoredSession();
  if (stored) {
    cachedSession = stored;
    try {
      const stillValid = await verifyPinHashWithFirestore(stored.pinHash);
      if (stillValid) {
        cachedAdminState = true;
      } else {
        cachedSession = null;
        cachedAdminState = false;
        saveStoredSession(null);
      }
    } catch {
      // Offline / network transient fallback: keep cached session active
      cachedAdminState = true;
    }
  } else {
    cachedSession = null;
    cachedAdminState = false;
  }

  authReady = true;
  notifyAuthListeners();
}

if (typeof window !== 'undefined') {
  initAdminAuthState();
}

export function subscribeToAdminAuth(callback: AdminAuthListener): () => void {
  listeners.add(callback);
  if (authReady) {
    callback({
      isAdmin: cachedAdminState,
      ready: authReady,
    });
  }
  return () => {
    listeners.delete(callback);
  };
}

export function getAdminCredentials(): AdminCredentials | null {
  if (!cachedAdminState || !cachedSession) return null;
  return {
    pinHash: cachedSession.pinHash,
    vaultKey: cachedSession.vaultKey,
  };
}

export function getStoredAdminToken(): string | null {
  return cachedSession?.serverToken || null;
}

export function getAdminAuthHeaders(): Record<string, string> {
  const token = getStoredAdminToken();
  if (!token) return {};
  return { Authorization: `Bearer ${token}` };
}

export async function getFreshAdminAuthHeaders(): Promise<Record<string, string>> {
  return getAdminAuthHeaders();
}

export function getAdminExportZipUrl(): string {
  const token = getStoredAdminToken();
  if (!token) return '/api/export-zip';
  return `/api/export-zip?token=${encodeURIComponent(token)}`;
}

export async function downloadAllAsZip(): Promise<{
  success: boolean;
  includedBackup: boolean;
  error?: string;
}> {
  const creds = getAdminCredentials();
  const token = getStoredAdminToken();
  if (!creds && !token) {
    return {
      success: false,
      includedBackup: false,
      error: 'Inicia sesión como administrador para descargar el archivo .zip.',
    };
  }

  // Collect live Firestore data backup (best-effort so code export always succeeds)
  let backupData: Record<string, unknown> | null = null;
  let includedBackup = false;
  try {
    const [{ fetchAdminPlacesFromFirestore, fetchSharedGameFromFirestore, DEFAULT_SHARED_GAME_CODE }, { syncReviewsFromServer }] =
      await Promise.all([
        import('./cloudStore'),
        import('./reviewsService'),
      ]);

    const [places, reviewsMap, sharedGame] = await Promise.all([
      creds ? fetchAdminPlacesFromFirestore().catch(() => []) : Promise.resolve([]),
      syncReviewsFromServer().catch(() => ({})),
      fetchSharedGameFromFirestore(DEFAULT_SHARED_GAME_CODE).catch(() => null),
    ]);

    const seenReviewIds = new Set<string>();
    const uniqueReviews: unknown[] = [];
    Object.values(reviewsMap || {}).forEach((rev: any) => {
      if (rev && rev.id && !seenReviewIds.has(rev.id)) {
        seenReviewIds.add(rev.id);
        uniqueReviews.push(rev);
      }
    });

    backupData = {
      exportedAt: new Date().toISOString(),
      placesCount: places.length,
      reviewsCount: uniqueReviews.length,
      places,
      reviews: uniqueReviews,
      sharedGame,
    };
    includedBackup = true;
  } catch {
    backupData = null;
    includedBackup = false;
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (creds?.pinHash) {
    headers['X-Admin-Pin-Hash'] = creds.pinHash;
  }

  try {
    const res = await fetch('/api/export-zip', {
      method: 'POST',
      headers,
      body: JSON.stringify(backupData ? { backupData } : {}),
    });

    if (!res.ok) {
      let errMsg = 'No se pudo generar el archivo .zip.';
      try {
        const json = await res.json();
        if (json?.error) errMsg = json.error;
      } catch {
        // ignore JSON parse errors
      }
      return { success: false, includedBackup: false, error: errMsg };
    }

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('zip') && !contentType.includes('octet-stream')) {
      return {
        success: false,
        includedBackup: false,
        error: 'El servidor no devolvió un archivo .zip válido.',
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return {
        success: false,
        includedBackup: false,
        error: 'El archivo .zip generado está vacío.',
      };
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cajas-sorpresa-gastro.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);

    return { success: true, includedBackup };
  } catch {
    return {
      success: false,
      includedBackup: false,
      error: 'Error de red al descargar el archivo .zip.',
    };
  }
}

export async function checkAdminSession(): Promise<boolean> {
  if (cachedAdminState && cachedSession) return true;
  const stored = loadStoredSession();
  if (!stored) return false;
  try {
    const ok = await verifyPinHashWithFirestore(stored.pinHash);
    if (ok) {
      cachedSession = stored;
      cachedAdminState = true;
      return true;
    }
    cachedSession = null;
    cachedAdminState = false;
    saveStoredSession(null);
    return false;
  } catch {
    cachedSession = stored;
    cachedAdminState = true;
    return true;
  }
}

export async function loginAdmin(pin: string): Promise<{
  success: boolean;
  error?: string;
}> {
  const cleanPin = (pin || '').trim();
  if (!cleanPin) {
    return { success: false, error: 'Introduce la contraseña de administrador' };
  }

  const [pinHash, vaultKey] = await Promise.all([
    hashAdminPin(cleanPin),
    deriveVaultKey(cleanPin),
  ]);

  let firestoreOk = false;
  try {
    firestoreOk = await verifyPinHashWithFirestore(pinHash);
  } catch {
    // Firestore unreachable; verify against backend server as fallback
    try {
      const fallbackRes = await fetch('/api/admin/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: cleanPin }),
      });
      if (fallbackRes.ok) {
        const json = await fallbackRes.json();
        if (json?.success) {
          const session: StoredAdminSession = {
            pinHash,
            vaultKey,
            serverToken: json.token || null,
            loggedInAt: Date.now(),
          };
          cachedSession = session;
          cachedAdminState = true;
          authReady = true;
          saveStoredSession(session);
          notifyAuthListeners();
          return { success: true };
        }
      }
    } catch {
      // ignore
    }
    return {
      success: false,
      error: 'Error de conexión al verificar la contraseña. Inténtalo de nuevo.',
    };
  }

  if (!firestoreOk) {
    return { success: false, error: 'Contraseña o PIN incorrecto' };
  }

  // Also obtain backend token for ZIP export (best-effort)
  let serverToken: string | null = null;
  try {
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: cleanPin }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json?.success && json.token) {
        serverToken = json.token;
      }
    }
  } catch {
    // non-blocking for Firestore admin mode
  }

  const session: StoredAdminSession = {
    pinHash,
    vaultKey,
    serverToken,
    loggedInAt: Date.now(),
  };
  cachedSession = session;
  cachedAdminState = true;
  authReady = true;
  saveStoredSession(session);
  notifyAuthListeners();
  return { success: true };
}

export async function changeAdminPin(
  currentPin: string,
  newPin: string
): Promise<{
  success: boolean;
  message?: string;
  error?: string;
}> {
  const cleanCurrent = (currentPin || '').trim();
  const cleanNew = (newPin || '').trim();

  if (!cleanCurrent) {
    return { success: false, error: 'Introduce tu contraseña o PIN actual' };
  }
  if (cleanNew.length < 3) {
    return {
      success: false,
      error: 'La nueva contraseña debe tener al menos 3 caracteres',
    };
  }
  if (cleanNew.length > 64) {
    return {
      success: false,
      error: 'La nueva contraseña es demasiado larga (máximo 64 caracteres)',
    };
  }

  const [prevPinHash, oldVaultKey, newPinHash, newVaultKey] = await Promise.all([
    hashAdminPin(cleanCurrent),
    deriveVaultKey(cleanCurrent),
    hashAdminPin(cleanNew),
    deriveVaultKey(cleanNew),
  ]);

  let validCurrent = false;
  try {
    validCurrent = await verifyPinHashWithFirestore(prevPinHash);
  } catch {
    return {
      success: false,
      error: 'No se pudo conectar con la nube para validar el PIN actual.',
    };
  }

  if (!validCurrent) {
    return { success: false, error: 'La contraseña o PIN actual es incorrecta' };
  }

  if (prevPinHash === newPinHash) {
    return { success: true, message: 'La contraseña actual ya coincide con la indicada' };
  }

  // Update /app_config/admin in Firestore
  try {
    await setDoc(doc(db, 'app_config', 'admin'), {
      pinHash: newPinHash,
      prevPinHash,
      updatedAt: serverTimestamp(),
    });
  } catch (err: any) {
    console.error('Error updating /app_config/admin:', err);
    return {
      success: false,
      error: 'No se pudo guardar la nueva contraseña en la nube.',
    };
  }

  // Update session immediately so subsequent vault migration writes use the new PIN hash
  const updatedSession: StoredAdminSession = {
    pinHash: newPinHash,
    vaultKey: newVaultKey,
    serverToken: cachedSession?.serverToken || null,
    loggedInAt: Date.now(),
  };
  cachedSession = updatedSession;
  cachedAdminState = true;
  saveStoredSession(updatedSession);

  // Migrate private vault places to the new PIN-keyed vault path
  try {
    const { migrateVaultOnPinChange } = await import('./cloudStore');
    await migrateVaultOnPinChange(oldVaultKey, newVaultKey, newPinHash);
  } catch (err) {
    console.warn('Error migrating places vault during PIN change:', err);
  }

  // Keep backend admin.json in sync for ZIP download (best-effort)
  try {
    await fetch('/api/admin/change-pin', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...getAdminAuthHeaders(),
      },
      body: JSON.stringify({ currentPin: cleanCurrent, newPin: cleanNew }),
    });
    const verifyRes = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin: cleanNew }),
    });
    if (verifyRes.ok) {
      const json = await verifyRes.json();
      if (json?.token && cachedSession) {
        cachedSession = { ...cachedSession, serverToken: json.token };
        saveStoredSession(cachedSession);
      }
    }
  } catch {
    // non-blocking
  }

  notifyAuthListeners();
  return {
    success: true,
    message: 'Contraseña actualizada correctamente en la nube',
  };
}

export async function logoutAdmin(): Promise<void> {
  const token = getStoredAdminToken();
  cachedSession = null;
  cachedAdminState = false;
  saveStoredSession(null);

  if (token) {
    fetch('/api/admin/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  notifyAuthListeners();
}
