import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  writeBatch,
  serverTimestamp,
  deleteField,
  Unsubscribe,
} from 'firebase/firestore';
import { SavedMapPlace, SurpriseGameData, FoodChoice } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  logFirestoreError,
  sanitizeFirestoreId,
} from '../firebase';
import { DEFAULT_MAP_PLACES, getSavedMapPlaces, saveAllMapPlaces } from './mapsParser';
import { getAdminCredentials, AdminCredentials } from './adminAuth';

export const DEFAULT_SHARED_GAME_CODE = 'default_shared';
const BATCH_CHUNK_SIZE = 5;

function requireAdminCreds(): AdminCredentials {
  const creds = getAdminCredentials();
  if (!creds) {
    throw new Error('Se requiere sesión de administrador para acceder a la nube.');
  }
  return creds;
}

function buildMapsUrl(name: string, address?: string): string {
  const queryText = address ? `${name}, ${address}` : name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryText)}`.slice(0, 500);
}

function parsePlaceDoc(docId: string, data: Record<string, any>): SavedMapPlace {
  return {
    id: String(data.id || docId),
    name: String(data.name || 'Restaurante'),
    ...(data.address ? { address: String(data.address) } : {}),
    ...(data.cuisine ? { cuisine: String(data.cuisine) } : {}),
    ...(data.note ? { note: String(data.note) } : {}),
    ...(data.mapsUrl ? { mapsUrl: String(data.mapsUrl) } : {}),
    ...(typeof data.lat === 'number' ? { lat: data.lat } : {}),
    ...(typeof data.lng === 'number' ? { lng: data.lng } : {}),
    addedAt: Number(data.addedAt) || Date.now(),
  };
}

function buildPlacePayload(place: SavedMapPlace, vaultKey: string): Record<string, unknown> {
  const cleanName = place.name.trim().slice(0, 120);
  const cleanAddress = place.address?.trim().slice(0, 240);
  const cleanCuisine = place.cuisine?.trim().slice(0, 120);
  const cleanNote = place.note?.trim().slice(0, 300);
  const cleanMapsUrl = (place.mapsUrl || buildMapsUrl(cleanName, cleanAddress)).trim().slice(0, 500);

  const payload: Record<string, unknown> = {
    id: sanitizeFirestoreId(place.id, `rest_${Date.now()}`),
    vaultKey,
    name: cleanName,
    addedAt: Number(place.addedAt) || Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (cleanAddress) payload.address = cleanAddress;
  if (cleanCuisine) payload.cuisine = cleanCuisine;
  if (cleanNote) payload.note = cleanNote;
  if (cleanMapsUrl) payload.mapsUrl = cleanMapsUrl;
  if (typeof place.lat === 'number' && !isNaN(place.lat)) payload.lat = place.lat;
  if (typeof place.lng === 'number' && !isNaN(place.lng)) payload.lng = place.lng;

  return payload;
}

function startVaultBatch(creds: AdminCredentials) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `vault_${creds.vaultKey}`), {
    pinHash: creds.pinHash,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'places_vault', creds.vaultKey), {
    vaultKey: creds.vaultKey,
    pinHash: creds.pinHash,
    updatedAt: serverTimestamp(),
  });
  return batch;
}

async function writePlacesInChunks(places: SavedMapPlace[], creds: AdminCredentials): Promise<void> {
  for (let i = 0; i < places.length; i += BATCH_CHUNK_SIZE) {
    const chunk = places.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = startVaultBatch(creds);
    chunk.forEach(p => {
      batch.set(
        doc(db, 'places_vault', creds.vaultKey, 'places', p.id),
        buildPlacePayload(p, creds.vaultKey)
      );
    });
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `places_vault/${creds.vaultKey}/places`);
    }
  }
}

export async function fetchAdminPlacesFromFirestore(): Promise<SavedMapPlace[]> {
  const creds = requireAdminCreds();
  const vaultPlacesQuery = query(
    collection(db, 'places_vault', creds.vaultKey, 'places'),
    where('vaultKey', '==', creds.vaultKey)
  );

  let snap;
  try {
    snap = await getDocs(vaultPlacesQuery);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `places_vault/${creds.vaultKey}/places`);
  }

  if (snap.empty) {
    // Preserve local custom places if available, otherwise seed the 24 defaults
    const localExisting = getSavedMapPlaces();
    const baseSource = localExisting.length > 0 ? localExisting : DEFAULT_MAP_PLACES;
    const seeded: SavedMapPlace[] = baseSource.map((p, idx) => ({
      ...p,
      id: sanitizeFirestoreId(p.id, `rest_${idx + 1}`),
      addedAt: p.addedAt || Date.now() - (baseSource.length - idx) * 10000,
    }));

    await writePlacesInChunks(seeded, creds);
    saveAllMapPlaces(seeded);
    return seeded;
  }

  const list = snap.docs
    .map(d => parsePlaceDoc(d.id, d.data()))
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));

  saveAllMapPlaces(list);
  return list;
}

export function subscribeToAdminPlaces(
  callback: (places: SavedMapPlace[]) => void
): Unsubscribe {
  const creds = getAdminCredentials();
  if (!creds) {
    return () => {};
  }

  const vaultPlacesQuery = query(
    collection(db, 'places_vault', creds.vaultKey, 'places'),
    where('vaultKey', '==', creds.vaultKey)
  );

  return onSnapshot(
    vaultPlacesQuery,
    snap => {
      const list = snap.docs
        .map(d => parsePlaceDoc(d.id, d.data()))
        .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
      if (list.length > 0) {
        saveAllMapPlaces(list);
      }
      callback(list);
    },
    err => {
      logFirestoreError(err, OperationType.LIST, `places_vault/${creds.vaultKey}/places`);
    }
  );
}

export async function createPlaceInFirestore(item: {
  name: string;
  address?: string;
  cuisine?: string;
  note?: string;
}): Promise<SavedMapPlace> {
  const creds = requireAdminCreds();
  const cleanName = item.name.trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('El nombre del restaurante es obligatorio');
  }
  const cleanAddress = item.address?.trim().slice(0, 240) || undefined;
  const cleanCuisine = item.cuisine?.trim().slice(0, 120) || undefined;
  const cleanNote = item.note?.trim().slice(0, 300) || undefined;

  const placeId = `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const newPlace: SavedMapPlace = {
    id: placeId,
    name: cleanName,
    address: cleanAddress,
    cuisine: cleanCuisine,
    note: cleanNote,
    mapsUrl: buildMapsUrl(cleanName, cleanAddress),
    addedAt: Date.now(),
  };

  const batch = startVaultBatch(creds);
  batch.set(
    doc(db, 'places_vault', creds.vaultKey, 'places', placeId),
    buildPlacePayload(newPlace, creds.vaultKey)
  );

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `places_vault/${creds.vaultKey}/places/${placeId}`);
  }

  return newPlace;
}

export async function updatePlaceInFirestore(
  id: string,
  data: { name: string; address?: string; cuisine?: string; note?: string }
): Promise<SavedMapPlace> {
  const creds = requireAdminCreds();
  const safeId = sanitizeFirestoreId(id, `place_${Date.now()}`);
  const placeRef = doc(db, 'places_vault', creds.vaultKey, 'places', safeId);
  const cleanName = data.name.trim().slice(0, 120);
  const cleanAddress = data.address?.trim().slice(0, 240) || undefined;
  const cleanCuisine = data.cuisine?.trim().slice(0, 120) || undefined;
  const cleanNote = data.note?.trim().slice(0, 300) || undefined;
  const mapsUrl = buildMapsUrl(cleanName, cleanAddress);

  let snap;
  try {
    snap = await getDoc(placeRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `places_vault/${creds.vaultKey}/places/${safeId}`);
  }

  if (!snap.exists()) {
    const created: SavedMapPlace = {
      id: safeId,
      name: cleanName,
      address: cleanAddress,
      cuisine: cleanCuisine,
      note: cleanNote,
      mapsUrl,
      addedAt: Date.now(),
    };
    const batch = startVaultBatch(creds);
    batch.set(placeRef, buildPlacePayload(created, creds.vaultKey));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `places_vault/${creds.vaultKey}/places/${safeId}`);
    }
    return created;
  }

  const prevData = snap.data();
  const updatePayload: Record<string, unknown> = {
    name: cleanName,
    mapsUrl,
    updatedAt: serverTimestamp(),
  };

  if (cleanAddress) updatePayload.address = cleanAddress;
  else if ('address' in prevData) updatePayload.address = deleteField();

  if (cleanCuisine) updatePayload.cuisine = cleanCuisine;
  else if ('cuisine' in prevData) updatePayload.cuisine = deleteField();

  if (cleanNote) updatePayload.note = cleanNote;
  else if ('note' in prevData) updatePayload.note = deleteField();

  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `vault_${creds.vaultKey}`), {
    pinHash: creds.pinHash,
    createdAt: serverTimestamp(),
  });
  batch.update(placeRef, updatePayload);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `places_vault/${creds.vaultKey}/places/${safeId}`);
  }

  return {
    id: safeId,
    name: cleanName,
    address: cleanAddress,
    cuisine: cleanCuisine,
    note: cleanNote,
    mapsUrl,
    addedAt: Number(prevData.addedAt) || Date.now(),
  };
}

export async function deletePlaceInFirestore(id: string): Promise<void> {
  const creds = requireAdminCreds();
  const safeId = sanitizeFirestoreId(id, id);
  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `vault_${creds.vaultKey}`), {
    pinHash: creds.pinHash,
    createdAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'places_vault', creds.vaultKey, 'places', safeId));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `places_vault/${creds.vaultKey}/places/${safeId}`);
  }
}

export async function resetPlacesInFirestore(): Promise<SavedMapPlace[]> {
  const creds = requireAdminCreds();
  const vaultPlacesQuery = query(
    collection(db, 'places_vault', creds.vaultKey, 'places'),
    where('vaultKey', '==', creds.vaultKey)
  );

  let existingSnap;
  try {
    existingSnap = await getDocs(vaultPlacesQuery);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `places_vault/${creds.vaultKey}/places`);
  }

  const seeded: SavedMapPlace[] = DEFAULT_MAP_PLACES.map((p, idx) => ({
    ...p,
    id: sanitizeFirestoreId(p.id, `rest_${idx + 1}`),
    addedAt: p.addedAt || Date.now() - (DEFAULT_MAP_PLACES.length - idx) * 10000,
  }));
  const seededIds = new Set(seeded.map(p => p.id));

  const toDelete = existingSnap.docs.filter(d => !seededIds.has(d.id));
  for (let i = 0; i < toDelete.length; i += BATCH_CHUNK_SIZE) {
    const chunk = toDelete.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_actions', `vault_${creds.vaultKey}`), {
      pinHash: creds.pinHash,
      createdAt: serverTimestamp(),
    });
    chunk.forEach(d => batch.delete(d.ref));
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `places_vault/${creds.vaultKey}/places`);
    }
  }

  await writePlacesInChunks(seeded, creds);
  saveAllMapPlaces(seeded);
  return seeded;
}

export async function bulkAddPlacesInFirestore(
  items: Array<Omit<SavedMapPlace, 'id' | 'addedAt'>>
): Promise<number> {
  if (!items.length) return 0;
  const creds = requireAdminCreds();
  const vaultPlacesQuery = query(
    collection(db, 'places_vault', creds.vaultKey, 'places'),
    where('vaultKey', '==', creds.vaultKey)
  );

  let existingSnap;
  try {
    existingSnap = await getDocs(vaultPlacesQuery);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `places_vault/${creds.vaultKey}/places`);
  }

  const existingNames = new Set(
    existingSnap.docs.map(d => String(d.data().name || '').toLowerCase().trim())
  );

  const toCreate: SavedMapPlace[] = [];
  items.forEach((p, idx) => {
    const cleanName = (p.name || '').trim().slice(0, 120);
    if (!cleanName) return;
    const norm = cleanName.toLowerCase();
    if (existingNames.has(norm)) return;
    existingNames.add(norm);

    const placeId = `imp_${Date.now()}_${idx}_${Math.random().toString(36).substring(2, 5)}`;
    toCreate.push({
      id: placeId,
      name: cleanName,
      address: p.address?.trim().slice(0, 240) || undefined,
      cuisine: p.cuisine?.trim().slice(0, 120) || undefined,
      note: p.note?.trim().slice(0, 300) || undefined,
      mapsUrl: p.mapsUrl?.slice(0, 500) || buildMapsUrl(cleanName, p.address),
      addedAt: Date.now(),
    });
  });

  if (toCreate.length > 0) {
    await writePlacesInChunks(toCreate, creds);
  }

  return toCreate.length;
}

export async function migrateVaultOnPinChange(
  oldVaultKey: string,
  newVaultKey: string,
  newPinHash: string
): Promise<void> {
  if (oldVaultKey === newVaultKey) return;

  const oldQuery = query(
    collection(db, 'places_vault', oldVaultKey, 'places'),
    where('vaultKey', '==', oldVaultKey)
  );

  const snap = await getDocs(oldQuery);
  if (snap.empty) return;

  const places = snap.docs.map(d => parsePlaceDoc(d.id, d.data()));
  const newCreds: AdminCredentials = { pinHash: newPinHash, vaultKey: newVaultKey };

  // Copy all places into the new PIN vault
  await writePlacesInChunks(places, newCreds);

  // Remove places from the previous PIN vault
  for (let i = 0; i < snap.docs.length; i += BATCH_CHUNK_SIZE) {
    const chunk = snap.docs.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_actions', `vault_${oldVaultKey}`), {
      pinHash: newPinHash,
      createdAt: serverTimestamp(),
    });
    chunk.forEach(d => batch.delete(d.ref));
    await batch.commit();
  }
}

// ==========================================
// SHARED GAMES IN FIRESTORE (/shared_games/{code})
// ==========================================
function cleanOptionForFirestore(opt: FoodChoice, idx: number): Record<string, unknown> {
  const cleanName = (opt.name || `Opción ${idx + 1}`).trim().slice(0, 120);
  const out: Record<string, unknown> = {
    id: String(opt.id || idx + 1).slice(0, 128),
    name: cleanName,
  };
  if (opt.address?.trim()) out.address = opt.address.trim().slice(0, 240);
  if (opt.cuisine?.trim()) out.cuisine = opt.cuisine.trim().slice(0, 120);
  if (opt.note?.trim()) out.note = opt.note.trim().slice(0, 300);
  if (opt.mapsUrl?.trim()) out.mapsUrl = opt.mapsUrl.trim().slice(0, 500);
  return out;
}

function parseSharedGameDoc(docId: string, data: Record<string, any>): SurpriseGameData {
  const rawOptions = Array.isArray(data.options) ? data.options : [];
  const options: FoodChoice[] = rawOptions.map((o: any, idx: number) => ({
    id: String(o.id || idx + 1),
    name: String(o.name || `Opción ${idx + 1}`),
    ...(o.address ? { address: String(o.address) } : {}),
    ...(o.cuisine ? { cuisine: String(o.cuisine) } : {}),
    ...(o.note ? { note: String(o.note) } : {}),
    ...(o.mapsUrl ? { mapsUrl: String(o.mapsUrl) } : {}),
  }));

  return {
    id: String(data.id || `box_${docId}`),
    title: String(data.title || '¿Dónde comemos hoy?'),
    creatorName: String(data.creatorName || ''),
    options,
    createdAt: Number(data.createdAt) || Date.now(),
  };
}

export async function fetchSharedGameFromFirestore(
  gameCode: string = DEFAULT_SHARED_GAME_CODE
): Promise<SurpriseGameData | null> {
  const safeCode = sanitizeFirestoreId(gameCode, DEFAULT_SHARED_GAME_CODE).slice(0, 64);
  try {
    const snap = await getDoc(doc(db, 'shared_games', safeCode));
    if (!snap.exists()) return null;
    const game = parseSharedGameDoc(snap.id, snap.data());
    if (!game.options || game.options.length < 2) return null;
    return game;
  } catch (err) {
    logFirestoreError(err, OperationType.GET, `shared_games/${safeCode}`);
    return null;
  }
}

export function subscribeToDefaultSharedGame(
  callback: (game: SurpriseGameData | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'shared_games', DEFAULT_SHARED_GAME_CODE),
    snap => {
      if (!snap.exists()) {
        callback(null);
        return;
      }
      const game = parseSharedGameDoc(snap.id, snap.data());
      callback(game.options.length >= 2 ? game : null);
    },
    err => {
      logFirestoreError(err, OperationType.GET, `shared_games/${DEFAULT_SHARED_GAME_CODE}`);
    }
  );
}

export async function saveSharedGameToFirestore(
  gameCode: string,
  game: SurpriseGameData
): Promise<void> {
  const creds = requireAdminCreds();
  const safeCode = sanitizeFirestoreId(gameCode, DEFAULT_SHARED_GAME_CODE).slice(0, 64);
  const gameRef = doc(db, 'shared_games', safeCode);
  const cleanOptions = (game.options || [])
    .slice(0, 10)
    .map((o, idx) => cleanOptionForFirestore(o, idx));

  if (cleanOptions.length < 2) return;

  const cleanTitle = (game.title || '¿Dónde comemos hoy?').trim().slice(0, 140);
  const cleanCreator = game.creatorName?.trim().slice(0, 80);

  let existingSnap;
  try {
    existingSnap = await getDoc(gameRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `shared_games/${safeCode}`);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `game_${safeCode}`), {
    pinHash: creds.pinHash,
    createdAt: serverTimestamp(),
  });

  if (existingSnap.exists()) {
    const prev = existingSnap.data();
    const updatePayload: Record<string, unknown> = {
      title: cleanTitle,
      options: cleanOptions,
      updatedAt: serverTimestamp(),
    };
    if (cleanCreator) updatePayload.creatorName = cleanCreator;
    else if ('creatorName' in prev) updatePayload.creatorName = deleteField();

    batch.update(gameRef, updatePayload);
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `shared_games/${safeCode}`);
    }
    return;
  }

  const createPayload: Record<string, unknown> = {
    id: (game.id || `box_${safeCode}`).slice(0, 128),
    code: safeCode,
    title: cleanTitle,
    options: cleanOptions,
    createdAt: Number(game.createdAt) || Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (cleanCreator) {
    createPayload.creatorName = cleanCreator;
  }

  batch.set(gameRef, createPayload);
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `shared_games/${safeCode}`);
  }
}
