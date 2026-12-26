import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  deleteField,
  Unsubscribe,
} from 'firebase/firestore';
import { RestaurantReview, IndividualRating } from '../types';
import {
  db,
  OperationType,
  handleFirestoreError,
  logFirestoreError,
  sanitizeFirestoreId,
} from '../firebase';
import { getAdminCredentials } from './adminAuth';

function requireReviewAdminPinHash(): string {
  const creds = getAdminCredentials();
  if (!creds) {
    throw new Error('Se requiere sesión de administrador para modificar o borrar valoraciones.');
  }
  return creds.pinHash;
}

const REVIEWS_STORAGE_KEY = 'surprise_boxes_reviews_v1';
const GUEST_RATED_KEY = 'surprise_boxes_guest_rated_v1';

export interface GuestSubmittedEntry {
  ratingId?: string;
  authorName: string;
  score: number;
  note?: string;
  savedAt: number;
}

interface RawReviewDoc {
  id: string;
  placeId: string;
  placeName: string;
  score: number;
  note: string;
  visitedAt: number;
  author: string;
  ratingCount: number;
}

// Local reactive cache
let inMemoryReviews: Record<string, RestaurantReview> = {};
const rawReviewsById = new Map<string, RawReviewDoc>();
const ratingsByReviewId = new Map<string, IndividualRating[]>();
const ratingUnsubsByReviewId = new Map<string, Unsubscribe>();

let syncedFromServer = false;
let reviewsListenerStarted = false;
let inFlightSyncPromise: Promise<Record<string, RestaurantReview>> | null = null;

type ReviewListener = (reviews: Record<string, RestaurantReview>) => void;
const listeners: Set<ReviewListener> = new Set();

export function subscribeToReviews(callback: ReviewListener): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function notifyListeners() {
  listeners.forEach(cb => {
    try {
      cb({ ...inMemoryReviews });
    } catch (e) {
      console.error('Error in review listener', e);
    }
  });
}

function cleanMatchKey(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function toReviewDocId(placeName: string, fallbackPlaceId?: string): string {
  const cleanName = cleanMatchKey(placeName);
  if (cleanName) {
    return `rev_${cleanName.slice(0, 110)}`;
  }
  const safeId = sanitizeFirestoreId(fallbackPlaceId || 'place', 'place');
  return safeId.startsWith('rev_') ? safeId.slice(0, 120) : `rev_${safeId.slice(0, 110)}`;
}

// Initialize fast cache from localStorage before first Firestore snapshot arrives
try {
  if (typeof window !== 'undefined') {
    const cached = localStorage.getItem(REVIEWS_STORAGE_KEY);
    if (cached) {
      inMemoryReviews = JSON.parse(cached);
    }
  }
} catch {
  inMemoryReviews = {};
}

function rebuildReviewsIndex() {
  const nextMap: Record<string, RestaurantReview> = {};

  rawReviewsById.forEach((raw, revId) => {
    const ratingsList = ratingsByReviewId.get(revId) || [];
    const sortedRatings = [...ratingsList].sort((a, b) => (a.ratedAt || 0) - (b.ratedAt || 0));

    const reviewObj: RestaurantReview = {
      id: raw.id || revId,
      placeId: raw.placeId || revId,
      placeName: raw.placeName,
      score: Number(raw.score),
      note: raw.note || '',
      visitedAt: Number(raw.visitedAt) || Date.now(),
      author: raw.author || 'Comensal',
      ratingCount:
        sortedRatings.length > 0
          ? sortedRatings.length
          : Number(raw.ratingCount) || 1,
      ratings: sortedRatings.length > 0 ? sortedRatings : undefined,
    };

    nextMap[revId] = reviewObj;
    if (reviewObj.placeId) {
      nextMap[reviewObj.placeId] = reviewObj;
    }
    if (reviewObj.placeName) {
      nextMap[reviewObj.placeName.toLowerCase().trim()] = reviewObj;
      const clean = cleanMatchKey(reviewObj.placeName);
      if (clean) nextMap[clean] = reviewObj;
    }
  });

  inMemoryReviews = nextMap;
  try {
    localStorage.setItem(REVIEWS_STORAGE_KEY, JSON.stringify(inMemoryReviews));
  } catch {
    // ignore storage errors
  }
  notifyListeners();
}

function parseRatingDoc(docId: string, data: Record<string, any>): IndividualRating {
  return {
    id: String(data.id || docId),
    authorName: String(data.authorName || 'Comensal'),
    score: Number(data.score),
    ...(data.note ? { note: String(data.note) } : {}),
    ...(data.dish ? { dish: String(data.dish) } : {}),
    ratedAt: Number(data.ratedAt) || Date.now(),
  };
}

function attachRatingsListenerForReview(revId: string) {
  if (ratingUnsubsByReviewId.has(revId)) return;
  const ratingsCol = collection(db, 'reviews', revId, 'ratings');
  const unsub = onSnapshot(
    ratingsCol,
    snap => {
      const items: IndividualRating[] = snap.docs.map(d => parseRatingDoc(d.id, d.data()));
      ratingsByReviewId.set(revId, items);
      rebuildReviewsIndex();
    },
    err => {
      logFirestoreError(err, OperationType.LIST, `reviews/${revId}/ratings`);
    }
  );
  ratingUnsubsByReviewId.set(revId, unsub);
}

export function startRealtimeReviewsSync() {
  if (typeof window === 'undefined' || reviewsListenerStarted) return;
  reviewsListenerStarted = true;

  const reviewsCol = collection(db, 'reviews');
  onSnapshot(
    reviewsCol,
    snap => {
      const currentIds = new Set<string>();
      rawReviewsById.clear();

      snap.docs.forEach(d => {
        const data = d.data();
        const revId = d.id;
        currentIds.add(revId);
        rawReviewsById.set(revId, {
          id: String(data.id || revId),
          placeId: String(data.placeId || revId),
          placeName: String(data.placeName || 'Restaurante'),
          score: Number(data.score) || 8.0,
          note: String(data.note || ''),
          visitedAt: Number(data.visitedAt) || Date.now(),
          author: String(data.author || 'Comensal'),
          ratingCount: Number(data.ratingCount) || 1,
        });
        attachRatingsListenerForReview(revId);
      });

      // Detach listeners for reviews deleted by Admin
      Array.from(ratingUnsubsByReviewId.keys()).forEach(existingRevId => {
        if (!currentIds.has(existingRevId)) {
          const unsub = ratingUnsubsByReviewId.get(existingRevId);
          if (unsub) unsub();
          ratingUnsubsByReviewId.delete(existingRevId);
          ratingsByReviewId.delete(existingRevId);
        }
      });

      syncedFromServer = true;
      rebuildReviewsIndex();
    },
    err => {
      logFirestoreError(err, OperationType.LIST, 'reviews');
    }
  );
}

if (typeof window !== 'undefined') {
  startRealtimeReviewsSync();
}

export function hasSyncedReviews(): boolean {
  return syncedFromServer;
}

export async function syncReviewsFromServer(): Promise<Record<string, RestaurantReview>> {
  startRealtimeReviewsSync();

  if (inFlightSyncPromise) {
    return inFlightSyncPromise;
  }

  inFlightSyncPromise = (async () => {
    try {
      const reviewsSnap = await getDocs(collection(db, 'reviews'));
      const activeIds = new Set<string>();
      rawReviewsById.clear();

      await Promise.all(
        reviewsSnap.docs.map(async d => {
          const revId = d.id;
          const data = d.data();
          activeIds.add(revId);
          rawReviewsById.set(revId, {
            id: String(data.id || revId),
            placeId: String(data.placeId || revId),
            placeName: String(data.placeName || 'Restaurante'),
            score: Number(data.score) || 8.0,
            note: String(data.note || ''),
            visitedAt: Number(data.visitedAt) || Date.now(),
            author: String(data.author || 'Comensal'),
            ratingCount: Number(data.ratingCount) || 1,
          });

          try {
            const ratingsSnap = await getDocs(collection(db, 'reviews', revId, 'ratings'));
            const items = ratingsSnap.docs.map(rd => parseRatingDoc(rd.id, rd.data()));
            ratingsByReviewId.set(revId, items);
          } catch (err) {
            logFirestoreError(err, OperationType.LIST, `reviews/${revId}/ratings`);
          }
          attachRatingsListenerForReview(revId);
        })
      );

      Array.from(ratingUnsubsByReviewId.keys()).forEach(existingRevId => {
        if (!activeIds.has(existingRevId)) {
          const unsub = ratingUnsubsByReviewId.get(existingRevId);
          if (unsub) unsub();
          ratingUnsubsByReviewId.delete(existingRevId);
          ratingsByReviewId.delete(existingRevId);
        }
      });

      syncedFromServer = true;
      rebuildReviewsIndex();
      return inMemoryReviews;
    } catch (err) {
      logFirestoreError(err, OperationType.LIST, 'reviews');
      return inMemoryReviews;
    } finally {
      inFlightSyncPromise = null;
    }
  })();

  return inFlightSyncPromise;
}

export function getCachedReviews(): Record<string, RestaurantReview> {
  return inMemoryReviews;
}

export function getReviewCount(review?: RestaurantReview | null): number {
  if (!review) return 0;
  if (typeof review.ratingCount === 'number' && review.ratingCount > 0) {
    return review.ratingCount;
  }
  if (Array.isArray(review.ratings) && review.ratings.length > 0) {
    return review.ratings.length;
  }
  return 1;
}

function getGuestRatedMap(): Record<string, GuestSubmittedEntry> {
  try {
    const raw = localStorage.getItem(GUEST_RATED_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {};
}

function saveGuestRatedMap(map: Record<string, GuestSubmittedEntry>): void {
  try {
    localStorage.setItem(GUEST_RATED_KEY, JSON.stringify(map));
  } catch {}
}

function doesGuestEntryExistInReview(
  entry: GuestSubmittedEntry,
  rev?: RestaurantReview | null
): boolean {
  if (!rev) return false;
  if (Array.isArray(rev.ratings) && rev.ratings.length > 0) {
    if (entry.ratingId) {
      return rev.ratings.some(r => r.id === entry.ratingId);
    }
    const targetName = (entry.authorName || '').trim().toLowerCase();
    return rev.ratings.some(
      r =>
        (r.authorName || '').trim().toLowerCase() === targetName &&
        Math.abs(Number(r.score) - Number(entry.score)) < 0.05
    );
  }
  const targetName = (entry.authorName || '').trim().toLowerCase();
  return (
    (rev.author || '').trim().toLowerCase() === targetName &&
    Math.abs(Number(rev.score) - Number(entry.score)) < 0.05
  );
}

export function getGuestSubmittedRating(
  placeId?: string,
  placeName?: string,
  authoritativeReview?: RestaurantReview | null
): GuestSubmittedEntry | null {
  const map = getGuestRatedMap();
  let entry: GuestSubmittedEntry | null = null;
  if (placeId && map[placeId]) {
    entry = map[placeId];
  } else if (placeName) {
    const norm = placeName.toLowerCase().trim();
    if (map[norm]) entry = map[norm];
    else {
      const clean = cleanMatchKey(placeName);
      if (clean && map[clean]) entry = map[clean];
    }
  }

  if (!entry) return null;

  const shouldReconcile = authoritativeReview !== undefined || syncedFromServer;
  if (shouldReconcile) {
    const currentRev =
      authoritativeReview !== undefined
        ? authoritativeReview
        : getReviewForPlace(placeId, placeName);

    if (!doesGuestEntryExistInReview(entry, currentRev)) {
      clearGuestSubmittedRating(placeId || '', placeName);
      return null;
    }
  }

  return entry;
}

function markGuestSubmittedRating(
  placeId: string,
  placeName: string,
  entry: { ratingId?: string; authorName: string; score: number; note?: string }
): void {
  const map = getGuestRatedMap();
  const record: GuestSubmittedEntry = {
    ratingId: entry.ratingId,
    authorName: entry.authorName,
    score: entry.score,
    note: entry.note,
    savedAt: Date.now(),
  };
  if (placeId) map[placeId] = record;
  if (placeName) {
    map[placeName.toLowerCase().trim()] = record;
    const clean = cleanMatchKey(placeName);
    if (clean) map[clean] = record;
  }
  saveGuestRatedMap(map);
}

function clearGuestSubmittedRating(placeId: string, placeName?: string): void {
  const map = getGuestRatedMap();
  if (placeId) delete map[placeId];
  if (placeName) {
    delete map[placeName.toLowerCase().trim()];
    const clean = cleanMatchKey(placeName);
    if (clean) delete map[clean];
  }
  saveGuestRatedMap(map);
}

export function getReviewForPlace(placeId?: string, placeName?: string): RestaurantReview | undefined {
  if (placeName) {
    const docKey = toReviewDocId(placeName, placeId);
    if (inMemoryReviews[docKey]) return inMemoryReviews[docKey];

    const normalized = placeName.toLowerCase().trim();
    if (inMemoryReviews[normalized]) {
      return inMemoryReviews[normalized];
    }
    const cleanKey = cleanMatchKey(placeName);
    if (cleanKey && inMemoryReviews[cleanKey]) {
      return inMemoryReviews[cleanKey];
    }
  }

  if (placeId && inMemoryReviews[placeId]) {
    return inMemoryReviews[placeId];
  }

  if (placeName) {
    const normalized = placeName.toLowerCase().trim();
    const cleanKey = cleanMatchKey(placeName);
    const values = Object.values(inMemoryReviews);
    const match = values.find(r => {
      if (r.placeName.toLowerCase().trim() === normalized) return true;
      if (cleanKey && cleanMatchKey(r.placeName) === cleanKey) return true;
      return false;
    });
    if (match) return match;
  }
  return undefined;
}

export function getAuthoritativeReview(
  placeId?: string,
  placeName?: string,
  fallbackReview?: RestaurantReview
): RestaurantReview | undefined {
  const synced = getReviewForPlace(placeId, placeName);
  if (synced) return synced;
  return syncedFromServer ? undefined : fallbackReview;
}

function resolveReviewId(placeId?: string, placeName?: string): string {
  const existing = getReviewForPlace(placeId, placeName);
  if (existing?.id && /^[a-zA-Z0-9_-]+$/.test(existing.id)) {
    return existing.id;
  }
  return toReviewDocId(placeName || '', placeId);
}

function storeAuthoritativeReviewLocally(review: RestaurantReview): void {
  const revId = review.id;
  rawReviewsById.set(revId, {
    id: review.id,
    placeId: review.placeId,
    placeName: review.placeName,
    score: review.score,
    note: review.note,
    visitedAt: review.visitedAt,
    author: review.author || 'Comensal',
    ratingCount: getReviewCount(review),
  });
  if (Array.isArray(review.ratings)) {
    ratingsByReviewId.set(revId, review.ratings);
  }
  attachRatingsListenerForReview(revId);
  rebuildReviewsIndex();
}

function purgeLocalReviewKeys(reviewId: string, placeId: string, placeName?: string): void {
  rawReviewsById.delete(reviewId);
  ratingsByReviewId.delete(reviewId);
  const unsub = ratingUnsubsByReviewId.get(reviewId);
  if (unsub) {
    unsub();
    ratingUnsubsByReviewId.delete(reviewId);
  }
  clearGuestSubmittedRating(placeId, placeName);
  rebuildReviewsIndex();
}

function removeRatingFromReviewNote(
  existingNote: string | undefined,
  removed: IndividualRating,
  remainingRatings: IndividualRating[]
): string {
  const raw = (existingNote || '').trim();
  if (!raw) return '';

  const removedAuthor = (removed.authorName || '').trim();
  const removedNoteText = (removed.note || '').trim();
  const removedScoreOneDec = Number(removed.score).toFixed(1);
  const removedScoreRaw = String(removed.score);

  const exactNoteStillExists = removedNoteText
    ? remainingRatings.some(
        r =>
          (r.authorName || '').trim().toLowerCase() === removedAuthor.toLowerCase() &&
          (r.note || '').trim() === removedNoteText
      )
    : false;

  const isSegmentFromRemoved = (segment: string): boolean => {
    const s = segment.trim();
    if (!s) return true;
    if (removedNoteText && !exactNoteStillExists && s === `${removedAuthor}: «${removedNoteText}»`) {
      return true;
    }
    if (
      s === `${removedAuthor} (${removedScoreOneDec}⭐)` ||
      s === `${removedAuthor} (${removedScoreRaw}⭐)`
    ) {
      return true;
    }
    return false;
  };

  const segments = raw
    .split(/\s·\s/)
    .map(seg => seg.trim())
    .filter(seg => !isSegmentFromRemoved(seg));

  const cleaned = segments.join(' · ').trim();
  if (cleaned.includes(' & ') && cleaned.includes('⭐)')) {
    const andParts = cleaned
      .split(/\s&\s/)
      .map(seg => seg.trim())
      .filter(seg => !isSegmentFromRemoved(seg));
    return andParts.join(' & ').trim();
  }
  return cleaned;
}

// Guest one-time or repeat-visit immutable rating submission (persisted in Firestore)
export async function submitGuestRating(data: {
  placeId: string;
  placeName: string;
  authorName: string;
  score: number;
  note?: string;
  isRevisit?: boolean;
}): Promise<RestaurantReview> {
  const cleanAuthor = data.authorName.trim().slice(0, 60);
  if (cleanAuthor.length < 2) {
    throw new Error('Debes escribir tu nombre (mínimo 2 caracteres) para guardar tu puntuación');
  }

  const cleanName = data.placeName.trim().slice(0, 120);
  const cleanPlaceId = (data.placeId || cleanName.toLowerCase()).trim().slice(0, 128);
  const numScore = Math.min(10, Math.max(1, parseFloat(Number(data.score).toFixed(1))));
  if (isNaN(numScore)) {
    throw new Error('La puntuación debe estar entre 1.0 y 10.0');
  }

  const cleanGuestNote = (data.note || '').trim().slice(0, 300);
  const reviewId = resolveReviewId(cleanPlaceId, cleanName);
  const reviewRef = doc(db, 'reviews', reviewId);
  const nowTs = Date.now();
  const ratingId = `r_${nowTs}_${Math.random().toString(36).substring(2, 6)}`;
  const ratingRef = doc(db, 'reviews', reviewId, 'ratings', ratingId);

  const newRatingDoc: Record<string, unknown> = {
    id: ratingId,
    authorName: cleanAuthor,
    score: numScore,
    ratedAt: nowTs,
    createdAt: serverTimestamp(),
  };
  if (cleanGuestNote) {
    newRatingDoc.note = cleanGuestNote;
  }

  const newRatingItem: IndividualRating = {
    id: ratingId,
    authorName: cleanAuthor,
    score: numScore,
    ...(cleanGuestNote ? { note: cleanGuestNote } : {}),
    ratedAt: nowTs,
  };

  let reviewSnap;
  try {
    reviewSnap = await getDoc(reviewRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `reviews/${reviewId}`);
  }

  if (reviewSnap.exists()) {
    const existingData = reviewSnap.data();
    let existingRatings: IndividualRating[] = [];
    try {
      const ratingsSnap = await getDocs(collection(db, 'reviews', reviewId, 'ratings'));
      existingRatings = ratingsSnap.docs
        .map(d => parseRatingDoc(d.id, d.data()))
        .sort((a, b) => (a.ratedAt || 0) - (b.ratedAt || 0));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `reviews/${reviewId}/ratings`);
    }

    if (existingRatings.length === 0) {
      existingRatings = [
        {
          id: 'legacy_1',
          authorName: String(existingData.author || 'Comensal'),
          score: Number(existingData.score) || numScore,
          ...(existingData.note ? { note: String(existingData.note) } : {}),
          ratedAt: Number(existingData.visitedAt) || nowTs,
        },
      ];
    }

    const normGuestName = cleanAuthor.toLowerCase();
    const alreadyRatedWithName = existingRatings.some(
      r => (r.authorName || '').trim().toLowerCase() === normGuestName
    );
    if (alreadyRatedWithName && !data.isRevisit) {
      throw new Error(
        `Ya existe una puntuación guardada con el nombre «${cleanAuthor}». Pulsa «Volver a valorar» si quieres añadir una nueva visita sin modificar la anterior.`
      );
    }

    const mergedRatings = [...existingRatings, newRatingItem];
    const sum = mergedRatings.reduce((acc, r) => acc + Number(r.score || 0), 0);
    const avgScore = parseFloat((sum / mergedRatings.length).toFixed(1));

    const noteSegments: string[] = [];
    const prevNote = String(existingData.note || '').trim();
    if (prevNote) noteSegments.push(prevNote);
    if (cleanGuestNote) noteSegments.push(`${cleanAuthor}: «${cleanGuestNote}»`);
    const nextNote = (
      noteSegments.join(' · ') ||
      prevNote ||
      mergedRatings.map(r => `${r.authorName} (${r.score}⭐)`).join(' & ')
    ).slice(0, 1000);

    const uniqueAuthors = Array.from(new Set(mergedRatings.map(r => r.authorName)));
    const nextAuthor = (uniqueAuthors.join(' y ') || cleanAuthor).slice(0, 200);
    const prevCount = Number(existingData.ratingCount) || existingRatings.length;
    const nextCount = prevCount + 1;

    const batch = writeBatch(db);
    batch.update(reviewRef, {
      score: avgScore,
      note: nextNote,
      visitedAt: nowTs,
      author: nextAuthor,
      ratingCount: nextCount,
      updatedAt: serverTimestamp(),
    });
    batch.set(ratingRef, newRatingDoc);

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
    }

    const savedReview: RestaurantReview = {
      id: reviewId,
      placeId: String(existingData.placeId || cleanPlaceId),
      placeName: String(existingData.placeName || cleanName),
      score: avgScore,
      note: nextNote,
      visitedAt: nowTs,
      author: nextAuthor,
      ratings: mergedRatings,
      ratingCount: mergedRatings.length,
    };

    markGuestSubmittedRating(cleanPlaceId, cleanName, {
      ratingId,
      authorName: cleanAuthor,
      score: numScore,
      note: cleanGuestNote || undefined,
    });
    storeAuthoritativeReviewLocally(savedReview);
    return savedReview;
  }

  // First rating ever for this restaurant
  const firstNote = (
    cleanGuestNote ? `${cleanAuthor}: «${cleanGuestNote}»` : `${cleanAuthor} (${numScore}⭐)`
  ).slice(0, 1000);

  const batch = writeBatch(db);
  batch.set(reviewRef, {
    id: reviewId,
    placeId: cleanPlaceId,
    placeName: cleanName,
    score: numScore,
    note: firstNote,
    visitedAt: nowTs,
    author: cleanAuthor.slice(0, 200),
    ratingCount: 1,
    updatedAt: serverTimestamp(),
  });
  batch.set(ratingRef, newRatingDoc);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
  }

  const newReview: RestaurantReview = {
    id: reviewId,
    placeId: cleanPlaceId,
    placeName: cleanName,
    score: numScore,
    note: firstNote,
    visitedAt: nowTs,
    author: cleanAuthor,
    ratings: [newRatingItem],
    ratingCount: 1,
  };

  markGuestSubmittedRating(cleanPlaceId, cleanName, {
    ratingId,
    authorName: cleanAuthor,
    score: numScore,
    note: cleanGuestNote || undefined,
  });
  storeAuthoritativeReviewLocally(newReview);
  return newReview;
}

// Admin full save / edit review
export async function saveRestaurantReview(data: {
  placeId: string;
  placeName: string;
  score: number;
  note: string;
  visitedAt?: number;
  author?: string;
  ratings?: IndividualRating[];
}): Promise<RestaurantReview> {
  const pinHash = requireReviewAdminPinHash();
  const cleanName = data.placeName.trim().slice(0, 120);
  const cleanPlaceId = (data.placeId || cleanName.toLowerCase()).trim().slice(0, 128);
  const reviewId = resolveReviewId(cleanPlaceId, cleanName);
  const reviewRef = doc(db, 'reviews', reviewId);
  const nowTs = Date.now();
  const visitedAt = data.visitedAt ? Number(data.visitedAt) : nowTs;

  const incomingRatings: IndividualRating[] =
    Array.isArray(data.ratings) && data.ratings.length > 0
      ? data.ratings.map((r, idx) => {
          const safeId = sanitizeFirestoreId(r.id || `r_${nowTs}_${idx}`, `r_${nowTs}_${idx}`);
          const rawAuthor = String(r.authorName || 'Comensal').trim();
          const authorName = (rawAuthor.length >= 2 ? rawAuthor : `${rawAuthor} 1`.trim()).slice(0, 60);
          const clampedScore = Math.min(10, Math.max(1, parseFloat(Number(r.score).toFixed(1)) || 8.5));
          const cleanNote = r.note ? String(r.note).trim().slice(0, 300) : undefined;
          const cleanDish = r.dish ? String(r.dish).trim().slice(0, 120) : undefined;
          return {
            id: safeId,
            authorName,
            score: clampedScore,
            ...(cleanNote ? { note: cleanNote } : {}),
            ...(cleanDish ? { dish: cleanDish } : {}),
            ratedAt: r.ratedAt ? Number(r.ratedAt) : nowTs,
          };
        })
      : [
          {
            id: `r_${nowTs}_0`,
            authorName: (data.author || 'Nosotros').trim().slice(0, 60),
            score: Math.min(10, Math.max(1, parseFloat(Number(data.score).toFixed(1)) || 8.5)),
            ratedAt: visitedAt,
          },
        ];

  const sum = incomingRatings.reduce((acc, r) => acc + r.score, 0);
  const avgScore = parseFloat((sum / incomingRatings.length).toFixed(1));
  const finalNote = (data.note || '').trim().slice(0, 1000);
  const finalAuthor = (
    data.author?.trim() ||
    incomingRatings.map(r => r.authorName).join(' y ') ||
    'Nosotros'
  ).slice(0, 200);

  let existingSnap;
  let existingRatingsMap = new Map<string, Record<string, any>>();
  try {
    existingSnap = await getDoc(reviewRef);
    const existingRatingsSnap = await getDocs(collection(db, 'reviews', reviewId, 'ratings'));
    existingRatingsSnap.docs.forEach(d => {
      existingRatingsMap.set(d.id, d.data());
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `reviews/${reviewId}`);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
    pinHash,
    createdAt: serverTimestamp(),
  });
  const incomingIds = new Set(incomingRatings.map(r => r.id!));

  // Delete ratings removed by Admin
  existingRatingsMap.forEach((_val, oldId) => {
    if (!incomingIds.has(oldId)) {
      batch.delete(doc(db, 'reviews', reviewId, 'ratings', oldId));
    }
  });

  // Create or update current ratings
  incomingRatings.forEach(r => {
    const rId = r.id!;
    const rRef = doc(db, 'reviews', reviewId, 'ratings', rId);
    const prev = existingRatingsMap.get(rId);
    if (prev) {
      const updatePayload: Record<string, unknown> = {
        authorName: r.authorName,
        score: r.score,
        ratedAt: r.ratedAt || nowTs,
      };
      if (r.note) updatePayload.note = r.note;
      else if ('note' in prev) updatePayload.note = deleteField();

      if (r.dish) updatePayload.dish = r.dish;
      else if ('dish' in prev) updatePayload.dish = deleteField();

      batch.update(rRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: rId,
        authorName: r.authorName,
        score: r.score,
        ratedAt: r.ratedAt || nowTs,
        createdAt: serverTimestamp(),
      };
      if (r.note) createPayload.note = r.note;
      if (r.dish) createPayload.dish = r.dish;
      batch.set(rRef, createPayload);
    }
  });

  const parentPayload = {
    id: reviewId,
    placeId: cleanPlaceId,
    placeName: cleanName,
    score: avgScore,
    note: finalNote,
    visitedAt,
    author: finalAuthor,
    ratingCount: incomingRatings.length,
    updatedAt: serverTimestamp(),
  };

  if (existingSnap.exists()) {
    batch.update(reviewRef, {
      placeId: parentPayload.placeId,
      placeName: parentPayload.placeName,
      score: parentPayload.score,
      note: parentPayload.note,
      visitedAt: parentPayload.visitedAt,
      author: parentPayload.author,
      ratingCount: parentPayload.ratingCount,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(reviewRef, parentPayload);
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
  }

  const savedReview: RestaurantReview = {
    id: reviewId,
    placeId: cleanPlaceId,
    placeName: cleanName,
    score: avgScore,
    note: finalNote,
    visitedAt,
    author: finalAuthor,
    ratings: incomingRatings,
    ratingCount: incomingRatings.length,
  };

  storeAuthoritativeReviewLocally(savedReview);
  return savedReview;
}

// Admin-only delete a single individual rating from a review
export async function deleteIndividualRating(
  placeId: string,
  ratingId: string,
  placeName?: string
): Promise<{ deletedAll: boolean; review: RestaurantReview | null }> {
  const pinHash = requireReviewAdminPinHash();
  const cleanId = (placeId || placeName?.toLowerCase() || '').trim();
  const reviewId = resolveReviewId(cleanId, placeName);
  const reviewRef = doc(db, 'reviews', reviewId);

  let reviewSnap;
  let ratingsSnap;
  try {
    reviewSnap = await getDoc(reviewRef);
    ratingsSnap = await getDocs(collection(db, 'reviews', reviewId, 'ratings'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `reviews/${reviewId}`);
  }

  if (!reviewSnap.exists()) {
    purgeLocalReviewKeys(reviewId, cleanId, placeName);
    return { deletedAll: true, review: null };
  }

  const existingData = reviewSnap.data();
  const currentRatings = ratingsSnap.docs
    .map(d => parseRatingDoc(d.id, d.data()))
    .sort((a, b) => (a.ratedAt || 0) - (b.ratedAt || 0));

  let targetIdx = currentRatings.findIndex(r => r.id === ratingId);
  if (targetIdx === -1 && ratingId.startsWith('idx_')) {
    const parsedIdx = Number(ratingId.slice(4));
    if (!Number.isNaN(parsedIdx) && parsedIdx >= 0 && parsedIdx < currentRatings.length) {
      targetIdx = parsedIdx;
    }
  }

  if (targetIdx === -1 && currentRatings.length <= 1) {
    // Deleting the sole/legacy rating deletes the entire review
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
      pinHash,
      createdAt: serverTimestamp(),
    });
    ratingsSnap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(reviewRef);
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
    purgeLocalReviewKeys(reviewId, cleanId, placeName || String(existingData.placeName || ''));
    return { deletedAll: true, review: null };
  }

  if (targetIdx === -1) {
    throw new Error('Puntuación individual no encontrada');
  }

  const removedItem = currentRatings[targetIdx];
  const targetDocId = removedItem.id || ratingId;
  const remainingRatings = currentRatings.filter((_, idx) => idx !== targetIdx);

  if (remainingRatings.length === 0) {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
      pinHash,
      createdAt: serverTimestamp(),
    });
    ratingsSnap.docs.forEach(d => batch.delete(d.ref));
    batch.delete(reviewRef);
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
    purgeLocalReviewKeys(reviewId, cleanId, placeName || String(existingData.placeName || ''));
    return { deletedAll: true, review: null };
  }

  const sum = remainingRatings.reduce((acc, r) => acc + Number(r.score || 0), 0);
  const avgScore = parseFloat((sum / remainingRatings.length).toFixed(1));
  const uniqueAuthors = Array.from(new Set(remainingRatings.map(r => r.authorName)));
  const nextAuthor = (uniqueAuthors.join(' y ') || 'Comensal').slice(0, 200);
  const cleanedNote = removeRatingFromReviewNote(
    String(existingData.note || ''),
    removedItem,
    remainingRatings
  ).slice(0, 1000);
  const latestRatedAt = remainingRatings.reduce(
    (maxTs, r) => Math.max(maxTs, Number(r.ratedAt) || 0),
    0
  );

  const batch = writeBatch(db);
  batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
    pinHash,
    createdAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'reviews', reviewId, 'ratings', targetDocId));
  batch.update(reviewRef, {
    score: avgScore,
    note: cleanedNote,
    visitedAt: latestRatedAt || Number(existingData.visitedAt) || Date.now(),
    author: nextAuthor,
    ratingCount: remainingRatings.length,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}/ratings/${targetDocId}`);
  }

  const updatedReview: RestaurantReview = {
    id: reviewId,
    placeId: String(existingData.placeId || cleanId),
    placeName: String(existingData.placeName || placeName || ''),
    score: avgScore,
    note: cleanedNote,
    visitedAt: latestRatedAt || Number(existingData.visitedAt) || Date.now(),
    author: nextAuthor,
    ratings: remainingRatings,
    ratingCount: remainingRatings.length,
  };

  storeAuthoritativeReviewLocally(updatedReview);
  getGuestSubmittedRating(cleanId, updatedReview.placeName, updatedReview);
  return { deletedAll: false, review: updatedReview };
}

// Admin-only delete entire review + its ratings subcollection
export async function deleteRestaurantReview(
  placeId: string,
  placeName?: string
): Promise<boolean> {
  const pinHash = requireReviewAdminPinHash();
  const cleanId = (placeId || '').trim();
  const reviewId = resolveReviewId(cleanId, placeName);
  const reviewRef = doc(db, 'reviews', reviewId);

  try {
    const ratingsSnap = await getDocs(collection(db, 'reviews', reviewId, 'ratings'));
    const ratingDocs = ratingsSnap.docs;
    const CHUNK = 5;

    if (ratingDocs.length === 0) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
        pinHash,
        createdAt: serverTimestamp(),
      });
      batch.delete(reviewRef);
      await batch.commit();
    } else {
      for (let i = 0; i < ratingDocs.length; i += CHUNK) {
        const chunk = ratingDocs.slice(i, i + CHUNK);
        const isLast = i + CHUNK >= ratingDocs.length;
        const batch = writeBatch(db);
        batch.set(doc(db, 'admin_actions', `rev_${reviewId}`), {
          pinHash,
          createdAt: serverTimestamp(),
        });
        chunk.forEach(d => batch.delete(d.ref));
        if (isLast) {
          batch.delete(reviewRef);
        }
        await batch.commit();
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
  }

  purgeLocalReviewKeys(reviewId, cleanId, placeName);
  return true;
}
