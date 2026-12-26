import React, { useState, useEffect, useMemo } from 'react';
import { FoodChoice, RestaurantReview, IndividualRating, SavedMapPlace } from '../types';
import {
  saveRestaurantReview,
  submitGuestRating,
  deleteRestaurantReview,
  deleteIndividualRating,
  getReviewForPlace,
  getAuthoritativeReview,
  getGuestSubmittedRating,
  getCachedReviews,
  getReviewCount,
  syncReviewsFromServer,
  subscribeToReviews,
  GuestSubmittedEntry,
} from '../utils/reviewsService';
import { DEFAULT_MAP_PLACES } from '../utils/mapsParser';
import { fireCelebration } from '../utils/confetti';
import {
  X,
  Star,
  Calendar,
  MessageSquare,
  Trash2,
  Check,
  MapPin,
  Utensils,
  Users,
  User,
  Plus,
  Lock,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Search,
  Sparkles,
  Loader2,
  RotateCcw,
} from 'lucide-react';

interface RateVisitModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  restaurant: FoodChoice | null;
  openedPlaces?: FoodChoice[];
  adminPlaces?: SavedMapPlace[];
  onReviewSaved?: (review: RestaurantReview) => void;
  onReviewDeleted?: (placeId: string, placeName?: string) => void;
}

interface RaterItem {
  id: string;
  name: string;
  score: number;
  dish?: string;
  note?: string;
  ratedAt?: number;
}

function normalizePlaceKey(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function formatFriendlyError(err: any, fallback: string): string {
  const msg = typeof err?.message === 'string' ? err.message : '';
  if (!msg) return fallback;
  if (msg.startsWith('{') && msg.includes('"operationType"')) {
    return 'No se pudo completar la operación en la nube. Verifica tu conexión o permisos de administrador.';
  }
  return msg;
}

export const RateVisitModal: React.FC<RateVisitModalProps> = ({
  isOpen,
  isAdmin = false,
  onClose,
  restaurant,
  openedPlaces = [],
  adminPlaces = [],
  onReviewSaved,
  onReviewDeleted,
}) => {
  // Picker state (when opened from main page without a pre-selected box)
  const [selectedRestaurant, setSelectedRestaurant] = useState<FoodChoice | null>(restaurant);
  const [customRestaurantName, setCustomRestaurantName] = useState<string>('');
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [searchResults, setSearchResults] = useState<FoodChoice[]>([]);
  const [isSearchingPlaces, setIsSearchingPlaces] = useState<boolean>(false);
  const [isRevisitMode, setIsRevisitMode] = useState<boolean>(false);
  const [reviewsTick, setReviewsTick] = useState<number>(0);
  // Admin edit states
  const [mode, setMode] = useState<'couple' | 'single'>('couple');
  const [raters, setRaters] = useState<RaterItem[]>([
    { id: '1', name: 'Persona 1', score: 8.5, dish: '', note: '' },
    { id: '2', name: 'Persona 2', score: 8.5, dish: '', note: '' },
  ]);
  const [overallNote, setOverallNote] = useState<string>('');
  const [visitDate, setVisitDate] = useState<string>(() => new Date().toISOString().split('T')[0]);

  // Guest one-time rating states
  const [guestName, setGuestName] = useState<string>('');
  const [guestScore, setGuestScore] = useState<number>(8.5);
  const [guestNote, setGuestNote] = useState<string>('');
  const [guestSubmitted, setGuestSubmitted] = useState<GuestSubmittedEntry | null>(null);

  // Shared async / error states
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState<boolean>(false);
  const [confirmDeleteRatingId, setConfirmDeleteRatingId] = useState<string | null>(null);
  const [deletingRatingId, setDeletingRatingId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [existingReview, setExistingReview] = useState<RestaurantReview | null>(null);

  // Sync selectedRestaurant & fetch latest server reviews whenever modal opens
  useEffect(() => {
    let active = true;
    if (isOpen) {
      setSelectedRestaurant(restaurant || null);
      setCustomRestaurantName('');
      setPickerSearch('');
      setSearchResults([]);
      setIsSearchingPlaces(false);
      setIsRevisitMode(false);
      setConfirmDeleteRatingId(null);
      setDeletingRatingId(null);
      syncReviewsFromServer()
        .then(() => {
          if (active) {
            setReviewsTick(prev => prev + 1);
          }
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [isOpen, restaurant]);

  const activeRestaurant = restaurant || selectedRestaurant;

  // Live autocomplete search against server when typing >= 2 chars in Step 1
  useEffect(() => {
    if (!isOpen || activeRestaurant) {
      return;
    }
    const q = customRestaurantName.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setIsSearchingPlaces(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingPlaces(true);

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.success && Array.isArray(data.matches)) {
            setSearchResults(data.matches);
          }
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearchingPlaces(false);
        }
      }
    }, 120);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [customRestaurantName, isOpen, activeRestaurant]);

  // Initialize and check review for activeRestaurant
  useEffect(() => {
    setIsConfirmingDelete(false);
    setConfirmDeleteRatingId(null);
    setDeletingRatingId(null);
    setSubmitError(null);
    if (activeRestaurant && isOpen) {
      const rev = getAuthoritativeReview(activeRestaurant.id, activeRestaurant.name, activeRestaurant.review);
      const storedGuest = getGuestSubmittedRating(activeRestaurant.id, activeRestaurant.name, rev || null);
      setGuestSubmitted(rev ? storedGuest : null);
      setGuestName('');
      setGuestScore(8.5);
      setGuestNote('');

      if (rev) {
        setExistingReview(rev);
        setOverallNote(rev.note || '');
        if (rev.visitedAt) {
          setVisitDate(new Date(rev.visitedAt).toISOString().split('T')[0]);
        }
        if (Array.isArray(rev.ratings) && rev.ratings.length > 0) {
          setRaters(
            rev.ratings.map((r, idx) => ({
              id: r.id || `idx_${idx}`,
              name: r.authorName || `Persona ${idx + 1}`,
              score: r.score,
              dish: r.dish || '',
              note: r.note || '',
              ratedAt: r.ratedAt,
            }))
          );
          setMode(rev.ratings.length > 1 ? 'couple' : 'single');
        } else {
          setRaters([
            { id: 'legacy_1', name: rev.author || 'Comensal', score: rev.score, dish: '', note: '', ratedAt: rev.visitedAt },
          ]);
          setMode('single');
        }
      } else {
        setExistingReview(null);
        setRaters([
          { id: '1', name: 'Persona 1', score: 8.5, dish: '', note: '' },
          { id: '2', name: 'Persona 2', score: 8.5, dish: '', note: '' },
        ]);
        setOverallNote('');
        setVisitDate(new Date().toISOString().split('T')[0]);
        setMode('couple');
      }
    }
  }, [activeRestaurant, isOpen]);

  // Subscribe to reviews in case of background/server updates
  useEffect(() => {
    return subscribeToReviews(() => {
      setReviewsTick(prev => prev + 1);
      if (activeRestaurant && isOpen) {
        const rev = getAuthoritativeReview(activeRestaurant.id, activeRestaurant.name, activeRestaurant.review);
        setExistingReview(rev || null);
        const validGuest = getGuestSubmittedRating(activeRestaurant.id, activeRestaurant.name, rev || null);
        setGuestSubmitted(rev ? validGuest : null);
      }
    });
  }, [activeRestaurant, isOpen]);

  const activeRaters = useMemo(() => {
    if (mode === 'single') {
      return [raters[0] || { id: '1', name: 'Comensal', score: 8.5, dish: '', note: '' }];
    }
    return raters;
  }, [mode, raters]);

  const averageScore = useMemo(() => {
    if (activeRaters.length === 0) return 8.5;
    const sum = activeRaters.reduce((acc, r) => acc + (Number(r.score) || 0), 0);
    return parseFloat((sum / activeRaters.length).toFixed(1));
  }, [activeRaters]);

  const lockedSavedRatings = useMemo<IndividualRating[]>(() => {
    const rev =
      existingReview ||
      (activeRestaurant
        ? getAuthoritativeReview(activeRestaurant.id, activeRestaurant.name, activeRestaurant.review)
        : undefined);
    if (!rev) return [];
    if (Array.isArray(rev.ratings) && rev.ratings.length > 0) {
      return rev.ratings;
    }
    return [
      {
        id: 'legacy_1',
        authorName: rev.author || 'Comensal',
        score: rev.score,
        note: rev.note || undefined,
      },
    ];
  }, [existingReview, activeRestaurant]);

  // Publicly reviewed places (already rated restaurants from /api/reviews - safe to show guests)
  const publicReviewedPlaces = useMemo<Array<{ choice: FoodChoice; review: RestaurantReview }>>(() => {
    const cached = getCachedReviews();
    const seen = new Set<string>();
    const result: Array<{ choice: FoodChoice; review: RestaurantReview }> = [];
    Object.values(cached).forEach(rev => {
      if (!rev || !rev.placeName) return;
      const key = normalizePlaceKey(rev.placeName) || rev.placeId;
      if (seen.has(key)) return;
      seen.add(key);
      result.push({
        choice: {
          id: rev.placeId || rev.placeName.toLowerCase().trim(),
          name: rev.placeName,
          review: rev,
        },
        review: rev,
      });
    });
    return result.sort((a, b) => (b.review.visitedAt || 0) - (a.review.visitedAt || 0));
  }, [reviewsTick, isOpen]);

  // Admin searchable list (NEVER populated when !isAdmin)
  const filteredAdminPlaces = useMemo(() => {
    if (!isAdmin || adminPlaces.length === 0) return [];
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return adminPlaces.slice(0, 12);
    return adminPlaces
      .filter(p => p.name.toLowerCase().includes(q) || (p.cuisine || '').toLowerCase().includes(q))
      .slice(0, 20);
  }, [isAdmin, adminPlaces, pickerSearch]);

  // Combined live suggestions (server matches + local opened/reviewed/admin matches) when typing >= 2 chars
  const combinedSuggestions = useMemo<FoodChoice[]>(() => {
    const q = normalizePlaceKey(customRestaurantName);
    const rawQ = customRestaurantName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
    if (rawQ.length < 2) return [];

    const seen = new Set<string>();
    const list: FoodChoice[] = [];

    const pushPlace = (place: FoodChoice) => {
      const key = normalizePlaceKey(place.name) || place.id;
      if (!key || seen.has(key)) return;
      seen.add(key);
      const rev = getAuthoritativeReview(place.id, place.name, place.review);
      list.push({ ...place, review: rev });
    };

    // 1. Server search results (ranked by similarity)
    searchResults.forEach(pushPlace);

    // 2. Local opened / reviewed / admin / base catalog places matching query immediately
    const localPool: FoodChoice[] = [
      ...openedPlaces,
      ...publicReviewedPlaces.map(p => p.choice),
      ...(isAdmin ? adminPlaces : []),
      ...DEFAULT_MAP_PLACES,
    ];

    localPool.forEach(p => {
      const normName = (p.name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      const key = normalizePlaceKey(p.name);
      if (normName.includes(rawQ) || (q.length >= 2 && key.includes(q))) {
        pushPlace(p);
      }
    });

    return list;
  }, [customRestaurantName, searchResults, openedPlaces, publicReviewedPlaces, isAdmin, adminPlaces, reviewsTick]);

  const hasExactSuggestionMatch = useMemo(() => {
    const target = normalizePlaceKey(customRestaurantName);
    if (!target) return false;
    return combinedSuggestions.some(s => normalizePlaceKey(s.name) === target);
  }, [customRestaurantName, combinedSuggestions]);

  if (!isOpen) return null;

  const currentRev = activeRestaurant
    ? existingReview || getAuthoritativeReview(activeRestaurant.id, activeRestaurant.name, activeRestaurant.review)
    : undefined;
  const hasReview = Boolean(currentRev);
  const ratingCount = currentRev ? getReviewCount(currentRev) : 0;
  const isLockedForThisGuest = Boolean(!isAdmin && currentRev && guestSubmitted && !isRevisitMode);

  const getScoreBadge = (val: number) => {
    if (val >= 9.0) return { label: '🔥 Excelente / Imprescindible', color: 'from-amber-400 to-emerald-400 text-slate-950' };
    if (val >= 8.0) return { label: '⭐ Muy Bueno', color: 'from-emerald-400 to-teal-400 text-slate-950' };
    if (val >= 7.0) return { label: '👍 Bueno', color: 'from-teal-400 to-cyan-400 text-slate-950' };
    if (val >= 5.0) return { label: '👌 Aceptable / Correcto', color: 'from-amber-400 to-yellow-500 text-slate-950' };
    return { label: '👎 Regular / No convence', color: 'from-rose-500 to-orange-500 text-white' };
  };

  const badge = getScoreBadge(isAdmin ? averageScore : guestScore);

  const handleUpdateRaterScore = (id: string, newScore: number) => {
    const clamped = Math.min(10, Math.max(1, parseFloat(newScore.toFixed(1))));
    setRaters(prev => prev.map(r => (r.id === id ? { ...r, score: clamped } : r)));
  };

  const handleUpdateRaterName = (id: string, newName: string) => {
    setRaters(prev => prev.map(r => (r.id === id ? { ...r, name: newName } : r)));
  };

  const handleUpdateRaterNote = (id: string, newNote: string) => {
    setRaters(prev => prev.map(r => (r.id === id ? { ...r, note: newNote } : r)));
  };

  const handleAddRater = () => {
    const nextIdx = raters.length + 1;
    setRaters(prev => [
      ...prev,
      { id: `r_${Date.now()}_${nextIdx}`, name: `Persona ${nextIdx}`, score: 8.5, dish: '', note: '' },
    ]);
  };

  const isRatingSavedOnServer = (raterId: string): boolean => {
    if (!currentRev) return false;
    if (Array.isArray(currentRev.ratings) && currentRev.ratings.length > 0) {
      return currentRev.ratings.some((r, idx) => (r.id || `idx_${idx}`) === raterId);
    }
    return raterId === 'legacy_1';
  };

  const handleDeleteIndividualRating = async (raterId: string) => {
    if (!isAdmin || !activeRestaurant) return;
    setConfirmDeleteRatingId(null);

    if (!isRatingSavedOnServer(raterId)) {
      if (raters.length > 1) {
        setRaters(prev => prev.filter(r => r.id !== raterId));
      }
      return;
    }

    setDeletingRatingId(raterId);
    setSubmitError(null);
    try {
      const targetId = currentRev?.placeId || existingReview?.placeId || activeRestaurant.id;
      const targetName = currentRev?.placeName || existingReview?.placeName || activeRestaurant.name;
      const result = await deleteIndividualRating(targetId, raterId, targetName);

      if (result.deletedAll || !result.review) {
        setExistingReview(null);
        setOverallNote('');
        setRaters([
          { id: '1', name: 'Persona 1', score: 8.5, dish: '', note: '' },
          { id: '2', name: 'Persona 2', score: 8.5, dish: '', note: '' },
        ]);
        setMode('couple');
        onReviewDeleted?.(targetId, targetName);
      } else {
        const updated = result.review;
        setExistingReview(updated);
        setOverallNote(updated.note || '');
        if (Array.isArray(updated.ratings) && updated.ratings.length > 0) {
          setRaters(
            updated.ratings.map((r, idx) => ({
              id: r.id || `idx_${idx}`,
              name: r.authorName || `Persona ${idx + 1}`,
              score: r.score,
              dish: r.dish || '',
              note: r.note || '',
              ratedAt: r.ratedAt,
            }))
          );
          setMode(updated.ratings.length > 1 ? 'couple' : 'single');
        }
        onReviewSaved?.(updated);
      }
    } catch (err: any) {
      setSubmitError(formatFriendlyError(err, 'Error al borrar esa valoración individual'));
    } finally {
      setDeletingRatingId(null);
    }
  };

  const handleSelectCustomRestaurant = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customRestaurantName.trim();
    if (clean.length < 2) return;
    const existingRev = getReviewForPlace(undefined, clean);
    setIsRevisitMode(Boolean(existingRev));
    setSelectedRestaurant({
      id: existingRev?.placeId || clean.toLowerCase(),
      name: existingRev?.placeName || clean,
      review: existingRev,
    });
  };

  const handleAdminSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !activeRestaurant) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const parsedDate = visitDate ? new Date(visitDate).getTime() : Date.now();
      const existingMap = new Map((currentRev?.ratings || []).map(r => [r.id || r.authorName, r]));
      const individualRatings: IndividualRating[] = activeRaters.map(r => ({
        id: r.id,
        authorName: r.name.trim() || 'Comensal',
        score: r.score,
        note: r.note?.trim() || undefined,
        dish: r.dish?.trim() || undefined,
        ratedAt: existingMap.get(r.id)?.ratedAt || Date.now(),
      }));

      const notesArray: string[] = [];
      if (overallNote.trim()) {
        notesArray.push(overallNote.trim());
      }
      individualRatings.forEach(r => {
        if (r.note && !overallNote.includes(r.note)) {
          notesArray.push(`${r.authorName}: «${r.note}»`);
        }
      });
      const finalNote =
        notesArray.join(' · ') ||
        `${individualRatings.map(r => `${r.authorName} (${r.score}⭐)`).join(' & ')}`;

      const saved = await saveRestaurantReview({
        placeId: activeRestaurant.id,
        placeName: activeRestaurant.name,
        score: averageScore,
        note: finalNote,
        visitedAt: isNaN(parsedDate) ? Date.now() : parsedDate,
        author: activeRaters.map(r => r.name.trim()).join(' y '),
        ratings: individualRatings,
      });

      fireCelebration();
      onReviewSaved?.(saved);
      onClose();
    } catch (err: any) {
      setSubmitError(formatFriendlyError(err, 'Error guardando la valoración'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGuestSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLockedForThisGuest || !activeRestaurant) return;

    const cleanName = guestName.trim();
    if (cleanName.length < 2) {
      setSubmitError('Escribe tu nombre (mínimo 2 caracteres) para guardar tu puntuación.');
      return;
    }

    const isAddingRevisit = Boolean(currentRev) || isRevisitMode;

    if (!isAddingRevisit) {
      const nameAlreadyExists = lockedSavedRatings.some(
        r => (r.authorName || '').trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (nameAlreadyExists) {
        setSubmitError(
          `Ya existe una puntuación guardada con el nombre «${cleanName}». Solo el administrador puede modificar puntuaciones.`
        );
        return;
      }
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const saved = await submitGuestRating({
        placeId: activeRestaurant.id,
        placeName: activeRestaurant.name,
        authorName: cleanName,
        score: guestScore,
        note: guestNote.trim() || undefined,
        isRevisit: isAddingRevisit,
      });

      const savedRatings = Array.isArray(saved.ratings) ? saved.ratings : [];
      const matchingRating = [...savedRatings]
        .reverse()
        .find(
          r =>
            (r.authorName || '').trim().toLowerCase() === cleanName.toLowerCase() &&
            Math.abs(Number(r.score) - guestScore) < 0.05
        );

      setExistingReview(saved);
      setIsRevisitMode(false);
      setGuestSubmitted({
        ratingId: matchingRating?.id || savedRatings[savedRatings.length - 1]?.id,
        authorName: cleanName,
        score: guestScore,
        note: guestNote.trim() || undefined,
        savedAt: Date.now(),
      });
      setGuestName('');
      setGuestNote('');
      fireCelebration();
      onReviewSaved?.(saved);
    } catch (err: any) {
      setSubmitError(formatFriendlyError(err, 'No se pudo guardar tu puntuación'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!activeRestaurant || !isAdmin) return;
    setIsDeleting(true);
    setSubmitError(null);
    try {
      const targetId = currentRev?.placeId || existingReview?.placeId || activeRestaurant.id;
      const targetName = currentRev?.placeName || existingReview?.placeName || activeRestaurant.name;
      const ok = await deleteRestaurantReview(targetId, targetName);
      if (!ok) {
        setSubmitError('No se pudo eliminar. Verifica tu sesión de administrador.');
        return;
      }
      onReviewDeleted?.(targetId, targetName);
      onClose();
    } catch {
      setSubmitError('Error eliminando la valoración');
    } finally {
      setIsDeleting(false);
      setIsConfirmingDelete(false);
    }
  };

  const quickScores = [6.0, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-xl bg-slate-900 border-2 border-amber-500/40 rounded-3xl p-5 sm:p-7 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Ambient background glow */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800 shrink-0">
          <div className="min-w-0">
            {activeRestaurant ? (
              <>
                <div className="flex items-center gap-2 flex-wrap mb-2">
                  {!restaurant && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRestaurant(null);
                        setIsRevisitMode(false);
                        setSubmitError(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Cambiar</span>
                    </button>
                  )}
                  <div
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                      isAdmin
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                        : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    }`}
                  >
                    {isAdmin ? <ShieldCheck className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                    <span>
                      {isAdmin
                        ? hasReview
                          ? `Modo Administrador · Valorado ${ratingCount} ${ratingCount === 1 ? 'vez' : 'veces'}`
                          : 'Modo Administrador · Puntuar Visita'
                        : isLockedForThisGuest
                          ? '¡Puntuación Guardada!'
                          : hasReview
                            ? `Volver a valorar · Valorado ${ratingCount} ${ratingCount === 1 ? 'vez' : 'veces'}`
                            : 'Valorar · Añade tu Puntuación'}
                    </span>
                  </div>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight truncate">
                  {activeRestaurant.name}
                </h2>
                <div className="flex items-center gap-3 text-xs text-slate-400 mt-1 flex-wrap">
                  {activeRestaurant.cuisine && (
                    <span className="flex items-center gap-1">
                      <Utensils className="w-3.5 h-3.5 text-amber-400" />
                      {activeRestaurant.cuisine}
                    </span>
                  )}
                  {activeRestaurant.address && (
                    <span className="flex items-center gap-1 text-slate-400">
                      <MapPin className="w-3.5 h-3.5 text-rose-400" />
                      {activeRestaurant.address}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border bg-amber-500/20 text-amber-300 border-amber-500/30 mb-2">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>Valorar Restaurante</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-white leading-tight">
                  ¿Qué restaurante quieres puntuar?
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Elige una caja abierta, un sitio ya visitado o escribe el nombre del restaurante.
                </p>
              </>
            )}
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ============================================================ */}
        {/* STEP 1: MAIN-PAGE RESTAURANT PICKER                          */}
        {/* ============================================================ */}
        {!activeRestaurant ? (
          <div className="overflow-y-auto pr-1 py-4 space-y-5 flex-1">
            {/* 1. Autocomplete search & select restaurant */}
            <form onSubmit={handleSelectCustomRestaurant} className="p-4 rounded-2xl bg-slate-950/85 border border-amber-500/30 space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Search className="w-3.5 h-3.5" />
                <span>Busca y selecciona el restaurante *</span>
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={customRestaurantName}
                  onChange={(e) => setCustomRestaurantName(e.target.value)}
                  placeholder='Escribe para buscar (ej: "la", "sartén", "barrosa"...)'
                  maxLength={80}
                  className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl pl-10 pr-10 py-2.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none transition-colors"
                />
                {customRestaurantName && (
                  <button
                    type="button"
                    onClick={() => setCustomRestaurantName('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                    aria-label="Limpiar búsqueda"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {customRestaurantName.trim().length < 2 ? (
                <p className="text-[11px] text-slate-400">
                  Escribe al menos 2 letras (por ejemplo <strong className="text-amber-300">«la»</strong>) para ver los restaurantes más parecidos de la lista y seleccionarlo.
                </p>
              ) : (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <span>
                      {isSearchingPlaces && combinedSuggestions.length === 0
                        ? 'Buscando restaurantes parecidos...'
                        : combinedSuggestions.length > 0
                          ? `Coincidencias en la lista (${combinedSuggestions.length})`
                          : 'Sin coincidencias exactas en la lista'}
                    </span>
                    {isSearchingPlaces && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />}
                  </div>

                  {combinedSuggestions.length > 0 && (
                    <div className="grid grid-cols-1 gap-2 max-h-60 overflow-y-auto pr-1">
                      {combinedSuggestions.map((place) => {
                        const rev = getAuthoritativeReview(place.id, place.name, place.review);
                        const count = getReviewCount(rev);
                        return (
                          <button
                            key={place.id}
                            type="button"
                            onClick={() => {
                              setIsRevisitMode(Boolean(rev));
                              setSelectedRestaurant({ ...place, review: rev });
                            }}
                            className="w-full text-left p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-amber-400/70 transition-all cursor-pointer flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-sm text-white truncate">{place.name}</div>
                              {(place.cuisine || place.address) && (
                                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                  {[place.cuisine, place.address].filter(Boolean).join(' · ')}
                                </div>
                              )}
                              {rev && (
                                <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                                  Valorado {count} {count === 1 ? 'vez' : 'veces'} · Media {rev.score.toFixed(1)} ⭐
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`px-2.5 py-1 rounded-lg font-black text-xs inline-flex items-center gap-1 ${
                                  rev
                                    ? 'bg-amber-400/20 border border-amber-400/50 text-amber-300'
                                    : 'bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950'
                                }`}
                              >
                                {rev && <RotateCcw className="w-3 h-3" />}
                                <span>{rev ? 'Volver a valorar' : 'Valorar →'}</span>
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {!hasExactSuggestionMatch && customRestaurantName.trim().length >= 2 && (
                    <button
                      type="submit"
                      className="w-full py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-dashed border-amber-400/50 text-amber-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>¿No está en la lista? Valorar «{customRestaurantName.trim()}»</span>
                    </button>
                  )}
                </div>
              )}
            </form>

            {/* 2. Opened boxes from current game (never unopened ones) */}
            {openedPlaces.length > 0 && customRestaurantName.trim().length < 2 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Cajas que ya has abierto ({openedPlaces.length})</span>
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {openedPlaces.map((place) => {
                    const rev = getAuthoritativeReview(place.id, place.name, place.review);
                    const count = getReviewCount(rev);
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setIsRevisitMode(Boolean(rev));
                          setSelectedRestaurant({ ...place, review: rev });
                        }}
                        className="w-full text-left p-3.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/35 transition-all cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-sm text-white truncate">{place.name}</div>
                          {place.cuisine && (
                            <div className="text-xs text-slate-400 truncate">{place.cuisine}</div>
                          )}
                          {rev && (
                            <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                              Valorado {count} {count === 1 ? 'vez' : 'veces'} · Media {rev.score.toFixed(1)} ⭐
                            </div>
                          )}
                        </div>
                        <span className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs shrink-0 inline-flex items-center gap-1">
                          {rev && <RotateCcw className="w-3 h-3" />}
                          <span>{rev ? 'Volver a valorar' : 'Valorar →'}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Already rated/visited restaurants (publicly visible reviews) */}
            {publicReviewedPlaces.length > 0 && customRestaurantName.trim().length < 2 && (
              <div className="space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>Restaurantes ya valorados ({publicReviewedPlaces.length})</span>
                </span>
                <div className="grid grid-cols-1 gap-2">
                  {publicReviewedPlaces.map(({ choice, review }) => {
                    const count = getReviewCount(review);
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => {
                          setIsRevisitMode(true);
                          setSelectedRestaurant(choice);
                        }}
                        className="w-full text-left p-3 rounded-2xl bg-slate-950/80 hover:bg-slate-800 border border-slate-800 hover:border-amber-400/50 transition-all cursor-pointer flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-white truncate">{choice.name}</span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 font-bold text-[10px] shrink-0">
                              Valorado {count} {count === 1 ? 'vez' : 'veces'}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 truncate mt-0.5">
                            Media {review.score.toFixed(1)} ⭐ ·{' '}
                            {Array.isArray(review.ratings) && review.ratings.length > 0
                              ? review.ratings.map(r => r.authorName).join(', ')
                              : review.author || 'Valorado'}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-xs shrink-0 inline-flex items-center gap-1">
                          <RotateCcw className="w-3 h-3" />
                          <span>Volver a valorar</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 4. Admin-only full catalog selector */}
            {isAdmin && adminPlaces.length > 0 && customRestaurantName.trim().length < 2 && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Tu lista completa (Solo Admin · {adminPlaces.length})</span>
                  </span>
                </div>
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Buscar en Mis Restaurantes..."
                    className="w-full bg-slate-950 border border-slate-800 focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                  {filteredAdminPlaces.map(place => {
                    const rev = getAuthoritativeReview(place.id, place.name, place.review);
                    const count = getReviewCount(rev);
                    return (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => {
                          setIsRevisitMode(Boolean(rev));
                          setSelectedRestaurant({ ...place, review: rev });
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl bg-slate-950/70 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer flex items-center justify-between gap-2"
                      >
                        <span className="text-xs font-bold text-slate-200 truncate">{place.name}</span>
                        <span className="text-[11px] font-bold text-amber-300 shrink-0">
                          {rev
                            ? `${rev.score.toFixed(1)} ⭐ (${count} ${count === 1 ? 'vez' : 'veces'}) · Volver a valorar`
                            : 'Puntuar →'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : isAdmin ? (
          <>
            {/* Mode Selector: Pareja / Grupo vs 1 Persona */}
            <div className="py-2.5 flex items-center justify-between gap-2 shrink-0 border-b border-slate-800/80">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode('couple');
                    if (raters.length < 2) {
                      setRaters([
                        raters[0] || { id: '1', name: 'Persona 1', score: 8.5 },
                        { id: '2', name: 'Persona 2', score: 8.5 },
                      ]);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    mode === 'couple'
                      ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>👥 Puntuar 2 Personas / Grupo</span>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    mode === 'single'
                      ? 'bg-amber-400 text-slate-950 shadow-md font-black'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>👤 1 Persona</span>
                </button>
              </div>

              <span className="text-[11px] text-amber-300/80 hidden sm:inline">
                Edición de administrador
              </span>
            </div>

            <form onSubmit={handleAdminSave} className="overflow-y-auto pr-1 py-3 space-y-4 flex-1">
              {/* Average Score Display */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-slate-950 to-emerald-500/15 border-2 border-amber-400/50 text-center shadow-lg">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    <span>
                      {mode === 'couple' ? `Nota Media Combinada (${activeRaters.length} comensales)` : 'Nota Final'}
                    </span>
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold bg-gradient-to-r ${badge.color}`}>
                    {badge.label}
                  </span>
                </div>

                <div className="flex items-center justify-center gap-2">
                  <span className="text-4xl sm:text-5xl font-black text-amber-300 tracking-tight">
                    {averageScore.toFixed(1)}
                  </span>
                  <span className="text-2xl font-bold text-slate-500">/ 10</span>
                </div>
              </div>

              {/* Editable Individual Raters Cards */}
              <div className="space-y-3">
                {activeRaters.map((rater, idx) => (
                  <div
                    key={rater.id}
                    className="p-3.5 sm:p-4 rounded-2xl bg-slate-950/80 border border-slate-700/80 space-y-3 shadow-md"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-1">
                        <span className="w-6 h-6 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs">
                          #{idx + 1}
                        </span>
                        <input
                          type="text"
                          value={rater.name}
                          onChange={(e) => handleUpdateRaterName(rater.id, e.target.value)}
                          placeholder={`Nombre persona ${idx + 1}`}
                          className="bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold text-white focus:outline-none w-36 sm:w-44"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-700">
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span className="text-base sm:text-lg font-black text-amber-300">
                            {rater.score.toFixed(1)}
                          </span>
                          <span className="text-xs text-slate-500">/ 10</span>
                        </div>

                        {rater.ratedAt && (
                          <span className="text-[10px] text-slate-500 hidden sm:inline">
                            {new Date(rater.ratedAt).toLocaleDateString()}
                          </span>
                        )}

                        {(isRatingSavedOnServer(rater.id) || (mode === 'couple' && activeRaters.length > 1)) && (
                          confirmDeleteRatingId === rater.id ? (
                            <div className="flex items-center gap-1 animate-fade-in">
                              <button
                                type="button"
                                disabled={deletingRatingId === rater.id}
                                onClick={() => handleDeleteIndividualRating(rater.id)}
                                className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-[11px] cursor-pointer shadow flex items-center gap-1"
                                title="Confirmar borrar esta valoración"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>{deletingRatingId === rater.id ? '...' : '¿Borrar?'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRatingId(null)}
                                className="p-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer border border-slate-700"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (isRatingSavedOnServer(rater.id)) {
                                  setConfirmDeleteRatingId(rater.id);
                                } else {
                                  handleDeleteIndividualRating(rater.id);
                                }
                              }}
                              className="p-1.5 text-rose-400/80 hover:text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 rounded-lg transition-colors cursor-pointer"
                              title={isRatingSavedOnServer(rater.id) ? 'Borrar esta valoración guardada' : 'Quitar esta fila'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <input
                        type="range"
                        min="1.0"
                        max="10.0"
                        step="0.1"
                        value={rater.score}
                        onChange={(e) => handleUpdateRaterScore(rater.id, parseFloat(e.target.value))}
                        className="w-full accent-amber-400 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                      />
                      <div className="flex justify-between text-[10px] text-slate-500 font-bold mt-0.5">
                        <span>1.0</span>
                        <span>5.0</span>
                        <span>7.5</span>
                        <span>10.0</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 flex-wrap">
                      <span className="text-[10px] text-slate-400 mr-1">Rápido:</span>
                      {quickScores.map((s) => (
                        <button
                          type="button"
                          key={s}
                          onClick={() => handleUpdateRaterScore(rater.id, s)}
                          className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all cursor-pointer ${
                            Math.abs(rater.score - s) < 0.05
                              ? 'bg-amber-400 text-slate-950 font-black scale-105'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                          }`}
                        >
                          {s.toFixed(1)}
                        </button>
                      ))}
                    </div>

                    <div>
                      <input
                        type="text"
                        value={rater.note || ''}
                        onChange={(e) => handleUpdateRaterNote(rater.id, e.target.value)}
                        placeholder={`¿Qué le pareció a ${rater.name}? (Plato favorito, trato, postre...)`}
                        maxLength={140}
                        className="w-full bg-slate-900/90 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                ))}

                {mode === 'couple' && (
                  <button
                    type="button"
                    onClick={handleAddRater}
                    className="w-full py-2.5 rounded-xl border border-dashed border-slate-700 hover:border-amber-400 text-slate-300 hover:text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Añadir otra persona / comensal</span>
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                  <span>Comentario conjunto o recomendación general</span>
                </label>
                <textarea
                  value={overallNote}
                  onChange={(e) => setOverallNote(e.target.value)}
                  placeholder="Ej: Imprescindible reservar. Pedir los tacos al pastor y la tarta de queso."
                  rows={2}
                  maxLength={240}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Fecha de la visita</span>
                </label>
                <input
                  type="date"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-400 transition-colors"
                />
              </div>

              {submitError && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center gap-2.5">
                {hasReview &&
                  (isConfirmingDelete ? (
                    <div className="flex items-center gap-1.5 shrink-0 animate-fade-in">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={handleDelete}
                        className="px-3.5 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs transition-transform active:scale-95 cursor-pointer shadow-lg flex items-center gap-1.5"
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{isDeleting ? 'Quitando...' : '¿Confirmar Quitar?'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsConfirmingDelete(false)}
                        className="p-3 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs cursor-pointer border border-slate-700"
                        title="Cancelar"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsConfirmingDelete(true)}
                      className="px-3.5 py-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Quitar Visita</span>
                    </button>
                  ))}

                <button
                  type="submit"
                  disabled={isSubmitting || isDeleting}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-950/40 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>{isSubmitting ? 'Guardando...' : hasReview ? 'Guardar Cambios' : '¡Guardar Valoración!'}</span>
                </button>
              </div>
            </form>
          </>
        ) : (
          /* ============================================================ */
          /* GUEST IMMUTABLE RATING VIEW                                  */
          /* ============================================================ */
          <div className="overflow-y-auto pr-1 py-3 space-y-4 flex-1">
            {/* Existing Saved Ratings, Count Badge, Average Score & Admin Written Notes */}
            {currentRev && (lockedSavedRatings.length > 0 || Boolean(currentRev.note)) && (
              <div className="p-4 rounded-2xl bg-slate-950/90 border border-amber-500/35 space-y-3 shadow-lg">
                {/* Average score & rating count highlight */}
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="px-3 py-1 rounded-xl bg-amber-400 text-slate-950 font-black text-sm flex items-center gap-1 shadow">
                      <Star className="w-4 h-4 fill-slate-950 text-slate-950" />
                      <span>Nota Media: {currentRev.score.toFixed(1)} / 10</span>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                      Valorado {ratingCount} {ratingCount === 1 ? 'vez' : 'veces'}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                    <Lock className="w-3 h-3 text-amber-400" />
                    <span>Solo editable por administrador</span>
                  </span>
                </div>

                {/* Written opinion / recommendation (admin or combined notes) */}
                {currentRev.note && currentRev.note.trim().length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 space-y-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Comentario guardado / Recomendación</span>
                    </span>
                    <p className="text-xs sm:text-sm text-amber-100 italic leading-relaxed">
                      «{currentRev.note}»
                    </p>
                  </div>
                )}

                {/* Individual ratings breakdown */}
                {lockedSavedRatings.length > 0 && (
                  <div className="space-y-2">
                    {lockedSavedRatings.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="flex items-center justify-between gap-2 bg-slate-900/90 px-3 py-2 rounded-xl border border-slate-800"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-bold text-white truncate">
                              {item.authorName}
                            </span>
                            {item.ratedAt && (
                              <span className="text-[10px] text-slate-500">
                                · {new Date(item.ratedAt).toLocaleDateString()}
                              </span>
                            )}
                            <Lock className="w-3 h-3 text-slate-500 shrink-0" />
                          </div>
                          {item.note && (
                            <p className="text-xs text-slate-300 italic mt-0.5 break-words">
                              «{item.note}»
                            </p>
                          )}
                        </div>
                        <span className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/30 text-amber-300 font-black text-xs shrink-0">
                          {Number(item.score).toFixed(1)} ⭐
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Either Locked Confirmation (Already Rated by This Guest) OR New / Revisit Guest Form */}
            {isLockedForThisGuest && guestSubmitted ? (
              <div className="p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white">
                    Tu puntuación como «{guestSubmitted.authorName}» ya está guardada
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-300 font-bold mt-1">
                    Nota registrada: {guestSubmitted.score.toFixed(1)} / 10 ⭐
                    {currentRev && (
                      <span className="text-amber-300">
                        {' '}· Valorado {ratingCount} {ratingCount === 1 ? 'vez' : 'veces'}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-slate-400 mt-2 max-w-sm mx-auto leading-relaxed">
                    La valoración anterior queda fija. Si has vuelto a este sitio, puedes añadir una nueva valoración sin modificar las anteriores.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRevisitMode(true);
                      setGuestName(guestSubmitted.authorName || '');
                      setGuestScore(8.5);
                      setGuestNote('');
                      setSubmitError(null);
                    }}
                    className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-black text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer inline-flex items-center justify-center gap-1.5 shadow-md"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Volver a valorar este sitio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsRevisitMode(true);
                      setGuestSubmitted(null);
                      setGuestName('');
                      setGuestScore(8.5);
                      setGuestNote('');
                      setSubmitError(null);
                    }}
                    className="py-3 px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 border border-amber-400/30 font-bold text-xs sm:text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Otro nombre</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs sm:text-sm transition-colors cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleGuestSave} className="space-y-4">
                {currentRev && (
                  <div className="p-3 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 text-xs text-amber-200 font-bold">
                      <RotateCcw className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>
                        Volver a valorar · Será la valoración #{ratingCount + 1} (las anteriores se mantienen guardadas)
                      </span>
                    </div>
                  </div>
                )}

                {/* Score Display */}
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-slate-950 to-emerald-500/15 border-2 border-amber-400/50 text-center shadow-lg">
                  <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                      <span>{currentRev ? 'Nueva Puntuación' : 'Tu Puntuación'}</span>
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold bg-gradient-to-r ${badge.color}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-center gap-2">
                    <span className="text-4xl sm:text-5xl font-black text-amber-300 tracking-tight">
                      {guestScore.toFixed(1)}
                    </span>
                    <span className="text-2xl font-bold text-slate-500">/ 10</span>
                  </div>
                </div>

                {/* Guest Name (Required) */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tu Nombre *</span>
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Escribe tu nombre (ej. Carlos, Laura...)"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-slate-500 focus:outline-none transition-colors"
                  />
                </div>

                {/* Score Slider & Quick Buttons */}
                <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3">
                  <input
                    type="range"
                    min="1.0"
                    max="10.0"
                    step="0.1"
                    value={guestScore}
                    onChange={(e) => setGuestScore(parseFloat(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 font-bold">
                    <span>1.0</span>
                    <span>5.0</span>
                    <span>7.5</span>
                    <span>10.0</span>
                  </div>

                  <div className="flex items-center gap-1 flex-wrap pt-1">
                    <span className="text-[10px] text-slate-400 mr-1">Rápido:</span>
                    {quickScores.map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => setGuestScore(s)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all cursor-pointer ${
                          Math.abs(guestScore - s) < 0.05
                            ? 'bg-amber-400 text-slate-950 font-black scale-105'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                        }`}
                      >
                        {s.toFixed(1)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Note */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tu opinión o plato favorito (opcional)</span>
                  </label>
                  <input
                    type="text"
                    value={guestNote}
                    onChange={(e) => setGuestNote(e.target.value)}
                    placeholder="Ej: ¡Brutales las croquetas y el ambiente!"
                    maxLength={140}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none transition-colors"
                  />
                </div>

                {/* Immutability Notice */}
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200/90 flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Al guardar, tu nombre y puntuación quedarán fijos y no podrás modificarlos. Solo el administrador puede editar puntuaciones.
                  </span>
                </div>

                {submitError && (
                  <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-medium flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting || guestName.trim().length < 2}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-950/40 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>
                    {isSubmitting
                      ? 'Guardando...'
                      : currentRev
                        ? 'Guardar nueva valoración'
                        : 'Guardar mi Puntuación'}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

