import React, { useState, useEffect, useMemo } from 'react';
import { SavedMapPlace, RestaurantReview } from '../types';
import {
  getCachedReviews,
  deleteRestaurantReview,
  deleteIndividualRating,
  subscribeToReviews,
  getReviewForPlace,
  syncReviewsFromServer,
} from '../utils/reviewsService';
import { updateRestaurant } from '../utils/mapsParser';
import {
  createPlaceInFirestore,
  updatePlaceInFirestore,
  deletePlaceInFirestore,
} from '../utils/cloudStore';
import {
  downloadAllAsZip,
  loginAdmin,
  changeAdminPin,
} from '../utils/adminAuth';
import { getRecommendedShareOrigin } from '../utils/shareUrl';
import { 
  X, 
  Lock, 
  Share2, 
  Check, 
  MessageCircle, 
  Plus, 
  Trash2, 
  Pencil, 
  Search, 
  Star, 
  MapPin, 
  Utensils, 
  ExternalLink,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  Copy,
  Github,
  Download,
  LogOut
} from 'lucide-react';

interface AdminPanelModalProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  isAdmin: boolean;
  shareUrl?: string;
  initialTab?: 'share' | 'places' | 'reviews' | 'settings';
  onClose: () => void;
  onLoginSuccess?: () => void;
  onLogout: () => void;
  places: SavedMapPlace[];
  onPlacesUpdated: () => void;
  onReviewDeleted?: (placeId: string, placeName?: string) => void;
  onReviewSaved?: (review: RestaurantReview) => void;
  onOpenRateModal?: (place: SavedMapPlace) => void;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen = true,
  isEmbedded = false,
  isAdmin,
  shareUrl,
  initialTab = 'share',
  onClose,
  onLoginSuccess,
  onLogout,
  places,
  onPlacesUpdated,
  onReviewDeleted,
  onReviewSaved,
  onOpenRateModal,
}) => {
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);

  // Change PIN form
  const [currentPinInput, setCurrentPinInput] = useState<string>('');
  const [newPinInput, setNewPinInput] = useState<string>('');
  const [isChangingPin, setIsChangingPin] = useState<boolean>(false);
  const [pinChangeMsg, setPinChangeMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<'share' | 'places' | 'reviews' | 'settings'>(initialTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // Share link state
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Places management
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newAddress, setNewAddress] = useState<string>('');
  const [newCuisine, setNewCuisine] = useState<string>('');
  const [newNote, setNewNote] = useState<string>('');
  const [isSavingPlace, setIsSavingPlace] = useState<boolean>(false);

  // Editing place
  const [editingPlaceId, setEditingPlaceId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [editAddress, setEditAddress] = useState<string>('');
  const [editCuisine, setEditCuisine] = useState<string>('');
  const [editNote, setEditNote] = useState<string>('');

  // Visited places search & filter
  const [visitedSearchQuery, setVisitedSearchQuery] = useState<string>('');
  const [visitedScoreFilter, setVisitedScoreFilter] = useState<'all' | '9' | '8' | '7'>('all');
  const [confirmDeleteVisitPlaceId, setConfirmDeleteVisitPlaceId] = useState<string | null>(null);
  const [confirmDeleteSingleRatingKey, setConfirmDeleteSingleRatingKey] = useState<string | null>(null);
  const [deletingSingleRatingKey, setDeletingSingleRatingKey] = useState<string | null>(null);

  // Toast & confirm delete place states (declared with all other hooks at the top)
  const [confirmDeletePlaceId, setConfirmDeletePlaceId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Reviews cache
  const [reviews, setReviews] = useState<Record<string, RestaurantReview>>({});

  useEffect(() => {
    if (isOpen) {
      setReviews(getCachedReviews());
      syncReviewsFromServer().catch(() => {});
      setPinInput('');
      setPinError(null);
      setPinChangeMsg(null);
      setConfirmDeleteSingleRatingKey(null);
      setDeletingSingleRatingKey(null);
    }
  }, [isOpen]);

  useEffect(() => {
    return subscribeToReviews((latest) => {
      setReviews(latest);
    });
  }, []);

  // Clean public 5-boxes shareable URL (never includes #admin or admin state)
  const { publicOrigin } = getRecommendedShareOrigin();
  const shareableUrl = shareUrl || (publicOrigin ? `${publicOrigin}/` : (typeof window !== 'undefined' ? `${window.location.origin}/` : ''));

  const handleVerifyPinAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifying) return;
    if (!pinInput.trim()) {
      setPinError('Introduce la contraseña de administrador');
      return;
    }
    setIsVerifying(true);
    setPinError(null);

    const result = await loginAdmin(pinInput);
    setIsVerifying(false);

    if (result.success) {
      setPinInput('');
      setPinError(null);
      onLoginSuccess?.();
    } else {
      setPinError(result.error || 'Contraseña incorrecta');
    }
  };

  const handleChangePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isChangingPin) return;
    setIsChangingPin(true);
    setPinChangeMsg(null);

    const res = await changeAdminPin(currentPinInput, newPinInput);
    setIsChangingPin(false);

    if (res.success) {
      setCurrentPinInput('');
      setNewPinInput('');
      setPinChangeMsg({
        type: 'success',
        text: res.message || 'Contraseña actualizada correctamente en la nube',
      });
      onPlacesUpdated();
    } else {
      setPinChangeMsg({
        type: 'error',
        text: res.error || 'No se pudo cambiar la contraseña',
      });
    }
  };

  const handleLogout = () => {
    setPinInput('');
    setPinError(null);
    onLogout();
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareableUrl);
      }
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      // ignore
    }
  };

  const handleWhatsAppShare = () => {
    const text = `🎁 ¡Hola! Aquí tienes nuestro juego de las 5 Cajas Sorpresa para elegir dónde comemos:\n👉 ${shareableUrl}\n\n✨ Abre una sola caja y descubrimos el sitio secreto. ¡Si ya fuimos, podemos puntuarlo y dejar notas!`;
    const waUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ type, text });
    setTimeout(() => setToastMsg(null), 3500);
  };

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    setIsSavingPlace(true);
    try {
      await createPlaceInFirestore({
        name: newName.trim(),
        address: newAddress.trim() || undefined,
        cuisine: newCuisine.trim() || undefined,
        note: newNote.trim() || undefined,
      });
      showToast(`«${newName.trim()}» añadido a la nube`);
      setNewName('');
      setNewAddress('');
      setNewCuisine('');
      setNewNote('');
      setShowAddForm(false);
      onPlacesUpdated();
    } catch (err) {
      console.error('Error adding place', err);
      showToast('Error al añadir restaurante', 'error');
    } finally {
      setIsSavingPlace(false);
    }
  };

  const handleExecuteDelete = async (id: string, name: string) => {
    setConfirmDeletePlaceId(null);
    try {
      await deletePlaceInFirestore(id);
      showToast(`«${name}» eliminado de la lista`);
      onPlacesUpdated();
    } catch (err) {
      console.error('Error deleting place', err);
      showToast('Error al eliminar restaurante', 'error');
    }
  };

  const handleStartEdit = (place: SavedMapPlace) => {
    setEditingPlaceId(place.id);
    setEditName(place.name);
    setEditAddress(place.address || '');
    setEditCuisine(place.cuisine || '');
    setEditNote(place.note || '');
  };

  const handleSaveEdit = async (place: SavedMapPlace) => {
    if (!editName.trim()) return;
    const trimmedName = editName.trim();
    const trimmedAddress = editAddress.trim() || undefined;
    const trimmedCuisine = editCuisine.trim() || undefined;
    const trimmedNote = editNote.trim() || undefined;

    updateRestaurant(place.id, {
      name: trimmedName,
      address: trimmedAddress,
      cuisine: trimmedCuisine,
      note: trimmedNote,
    });

    setEditingPlaceId(null);

    try {
      await updatePlaceInFirestore(place.id, {
        name: trimmedName,
        address: trimmedAddress,
        cuisine: trimmedCuisine,
        note: trimmedNote,
      });
      showToast(`«${trimmedName}» guardado en la nube`);
    } catch (err) {
      console.error('Error updating place in Firestore', err);
      showToast('Error guardando cambios en la nube', 'error');
    } finally {
      onPlacesUpdated();
    }
  };

  // Filtered places
  const filteredPlaces = places.filter(p => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.cuisine && p.cuisine.toLowerCase().includes(q)) ||
      (p.address && p.address.toLowerCase().includes(q))
    );
  });

  // Rated / visited places calculation (guaranteed to include all rated places)
  const allVisitedPlaces = useMemo(() => {
    const list: SavedMapPlace[] = [];
    const matchedKeys = new Set<string>();

    for (const p of places) {
      const rev = p.review || reviews[p.id] || reviews[p.name.toLowerCase().trim()] || getReviewForPlace(p.id, p.name);
      if (rev) {
        list.push({ ...p, review: rev });
        matchedKeys.add(p.id);
        matchedKeys.add(p.name.toLowerCase().trim());
        if (rev.id) matchedKeys.add(rev.id);
        if (rev.placeId) matchedKeys.add(rev.placeId);
      }
    }

    // Include any reviews whose place might not be in the current places array
    Object.values(reviews).forEach(rev => {
      if (
        !matchedKeys.has(rev.placeId) &&
        !matchedKeys.has(rev.placeName.toLowerCase().trim()) &&
        !matchedKeys.has(rev.id)
      ) {
        matchedKeys.add(rev.id);
        list.push({
          id: rev.placeId || `rev_${rev.id}`,
          name: rev.placeName,
          address: 'Ubicación guardada',
          cuisine: 'Restaurante visitado',
          addedAt: rev.visitedAt || Date.now(),
          review: rev,
        });
      }
    });

    return list;
  }, [places, reviews]);

  // Filtered visited places according to search query and score filter
  const visitedPlaces = useMemo(() => {
    return allVisitedPlaces.filter(p => {
      const rev = p.review || reviews[p.id] || reviews[p.name.toLowerCase().trim()] || getReviewForPlace(p.id, p.name);
      if (!rev) return false;

      // Score filter
      if (visitedScoreFilter === '9' && rev.score < 9.0) return false;
      if (visitedScoreFilter === '8' && rev.score < 8.0) return false;
      if (visitedScoreFilter === '7' && rev.score < 7.0) return false;

      // Search filter
      const q = visitedSearchQuery.toLowerCase().trim();
      if (!q) return true;

      const matchName = p.name.toLowerCase().includes(q);
      const matchNote = rev.note ? rev.note.toLowerCase().includes(q) : false;
      const matchAddress = p.address ? p.address.toLowerCase().includes(q) : false;
      const matchCuisine = p.cuisine ? p.cuisine.toLowerCase().includes(q) : false;
      return matchName || matchNote || matchAddress || matchCuisine;
    });
  }, [allVisitedPlaces, reviews, visitedScoreFilter, visitedSearchQuery]);

  const panelInner = (
    <div className={`relative w-full ${isEmbedded ? 'max-w-4xl mx-auto' : 'max-w-3xl'} bg-slate-900 border-2 border-amber-500/50 rounded-3xl p-5 sm:p-7 shadow-2xl flex flex-col ${isEmbedded ? 'min-h-[75vh]' : 'max-h-[92vh] overflow-hidden'}`}>
        {/* Glow */}
        <div className="absolute top-0 right-0 w-60 h-60 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-slate-950 font-black shadow-lg">
              <ShieldCheck className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                <span>Panel de Administrador</span>
                {isAdmin && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono">
                    Desbloqueado
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-400">
                Gestiona el enlace compartido, añade o quita restaurantes y revisa las notas de visitas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer whitespace-nowrap"
                title="Cerrar sesión de administrador"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* IF NOT AUTHENTICATED: PIN Admin Login */}
        {!isAdmin ? (
          <div className="py-12 flex flex-col items-center justify-center text-center max-w-sm mx-auto flex-1">
            <div className="w-16 h-16 rounded-3xl bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center mb-4 shadow-xl shadow-amber-500/10">
              <Lock className="w-8 h-8" />
            </div>

            <h3 className="text-2xl font-black text-white mb-1.5">Acceso Administrador</h3>
            <p className="text-xs sm:text-sm text-slate-400 mb-6">
              Introduce la contraseña de administrador para gestionar restaurantes, borrar valoraciones y sincronizar en la nube.
            </p>

            <form onSubmit={handleVerifyPinAdmin} className="w-full space-y-4">
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  inputMode="numeric"
                  autoFocus
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value);
                    if (pinError) setPinError(null);
                  }}
                  placeholder="Contraseña (ej: 1234)"
                  className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-2xl pl-10 pr-4 py-3 text-center text-base font-bold tracking-widest text-white placeholder:text-slate-500 placeholder:font-normal placeholder:tracking-normal focus:outline-none"
                />
              </div>

              {pinError && (
                <div className="p-2.5 rounded-xl bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold flex items-center justify-center gap-1.5">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pinError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isVerifying || !pinInput.trim()}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
              >
                {isVerifying ? 'Verificando...' : 'Entrar como Administrador'}
              </button>
            </form>
          </div>
        ) : (
          /* AUTHENTICATED ADMIN PANEL */
          <div className="flex flex-col flex-1 overflow-hidden pt-3">
            {/* Feedback Toast */}
            {toastMsg && (
              <div className={`mb-3 p-2.5 rounded-xl text-xs font-bold text-center flex items-center justify-center gap-2 animate-fade-in ${
                toastMsg.type === 'error' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
              }`}>
                {toastMsg.type === 'error' ? <AlertCircle className="w-4 h-4 text-rose-400" /> : <Check className="w-4 h-4 text-emerald-400" />}
                <span>{toastMsg.text}</span>
              </div>
            )}

            {/* Nav Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2 mb-4 overflow-x-auto shrink-0">
              <button
                onClick={() => setActiveTab('share')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'share'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>🔗 Enlace Compartido</span>
              </button>

              <button
                onClick={() => setActiveTab('places')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'places'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Utensils className="w-3.5 h-3.5" />
                <span>🏪 Lugares ({places.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('reviews')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'reviews'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                <span>⭐ Ya Fuimos ({visitedPlaces.length})</span>
              </button>

              <button
                onClick={() => setActiveTab('settings')}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeTab === 'settings'
                    ? 'bg-amber-400 text-slate-950 shadow-md'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>☁️ Sesión / Ajustes</span>
              </button>
            </div>

            {/* TAB 1: ENLACE COMPARTIDO */}
            {activeTab === 'share' && (
              <div className="overflow-y-auto pr-1 space-y-5 flex-1">
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-slate-950 to-slate-900 border border-slate-800 shadow-xl">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-slate-950 font-bold shadow-md">
                      <Share2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base sm:text-lg font-black text-white">
                        Enlace de las 5 Cajas Sorpresa
                      </h3>
                      <p className="text-xs text-slate-400">
                        Quien abra este enlace verá solo las 5 cajas sorpresa para jugar, sin acceso a tu lista ni al panel admin
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 p-3 bg-slate-950 rounded-xl border border-slate-700/80 my-4">
                    <span className="font-mono text-xs sm:text-sm text-amber-300 truncate flex-1 select-all">
                      {shareableUrl}
                    </span>
                    <button
                      onClick={handleCopyLink}
                      className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shrink-0 flex items-center gap-1.5 transition-transform active:scale-95 cursor-pointer"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedLink ? '¡Copiado!' : 'Copiar'}</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                    <button
                      onClick={handleWhatsAppShare}
                      className="w-full sm:w-auto flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md transition-all cursor-pointer"
                    >
                      <MessageCircle className="w-4 h-4 fill-current" />
                      <span>Enviar 5 Cajas por WhatsApp</span>
                    </button>

                    <button
                      onClick={handleCopyLink}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs sm:text-sm border border-slate-700 transition-colors cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                      <span>Copiar al portapapeles</span>
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-slate-300 text-xs space-y-2">
                  <h4 className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span>¿Cómo funciona el enlace compartido?</span>
                  </h4>
                  <p>
                    1. <strong>Solo las 5 cajas:</strong> Los invitados únicamente ven las 5 cajas sorpresa del sorteo y nunca la base de datos completa ni el panel de administrador.
                  </p>
                  <p>
                    2. <strong>Marcar "Ya Fuimos":</strong> Al descubrir un restaurante, se puede pulsar <em>«¡Ya Fuimos!»</em> para guardar puntuaciones y opiniones.
                  </p>
                  <p>
                    3. <strong>Memoria compartida:</strong> Si en el futuro ese restaurante vuelve a salir en un sorteo, mostrará las notas guardadas.
                  </p>
                </div>
              </div>
            )}

            {/* TAB 2: GESTIONAR LUGARES (Añadir y Quitar) */}
            {activeTab === 'places' && (
              <div className="overflow-y-auto pr-1 space-y-4 flex-1">
                {/* Search & Add bar */}
                <div className="flex items-center justify-between gap-2.5 flex-wrap">
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por nombre, cocina o ciudad..."
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  <button
                    onClick={() => setShowAddForm(!showAddForm)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-bold text-xs sm:text-sm shadow cursor-pointer transition-transform active:scale-95"
                  >
                    <Plus className="w-4 h-4 stroke-[3]" />
                    <span>Añadir Lugar</span>
                  </button>
                </div>

                {/* Inline Add Place Form */}
                {showAddForm && (
                  <form onSubmit={handleAddPlace} className="p-4 sm:p-5 rounded-2xl bg-slate-950 border-2 border-emerald-500/40 space-y-3 animate-fade-in shadow-xl">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-black text-emerald-300 flex items-center gap-1.5">
                        <Plus className="w-4 h-4" />
                        <span>Añadir Nuevo Restaurante a la Lista</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="text-slate-500 hover:text-white"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">Nombre *</label>
                        <input
                          type="text"
                          required
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          placeholder="Ej: Restaurante El Faro"
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">Tipo de Cocina</label>
                        <input
                          type="text"
                          value={newCuisine}
                          onChange={(e) => setNewCuisine(e.target.value)}
                          placeholder="Ej: Marisquería & Pescados"
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">Dirección o Ciudad</label>
                        <input
                          type="text"
                          value={newAddress}
                          onChange={(e) => setNewAddress(e.target.value)}
                          placeholder="Ej: Cádiz centro, Chiclana..."
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">Breve Nota</label>
                        <input
                          type="text"
                          value={newNote}
                          onChange={(e) => setNewNote(e.target.value)}
                          placeholder="Ej: Especialidad en tortillitas de camarones"
                          className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-semibold hover:text-white"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingPlace || !newName.trim()}
                        className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow cursor-pointer disabled:opacity-50"
                      >
                        {isSavingPlace ? 'Guardando...' : 'Guardar Restaurante'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Places List */}
                <div className="space-y-2.5">
                  {filteredPlaces.length === 0 ? (
                    <div className="p-8 text-center bg-slate-950/40 rounded-2xl text-slate-400 text-sm">
                      No se encontraron lugares que coincidan con la búsqueda.
                    </div>
                  ) : (
                    filteredPlaces.map((place) => {
                      const isEditing = editingPlaceId === place.id;
                      const rev = place.review || reviews[place.id] || reviews[place.name.toLowerCase().trim()];

                      if (isEditing) {
                        return (
                          <div key={place.id} className="p-4 rounded-2xl bg-slate-950 border border-amber-500/50 space-y-2.5 animate-fade-in">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                                placeholder="Nombre"
                              />
                              <input
                                type="text"
                                value={editCuisine}
                                onChange={(e) => setEditCuisine(e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                                placeholder="Cocina"
                              />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <input
                                type="text"
                                value={editAddress}
                                onChange={(e) => setEditAddress(e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                                placeholder="Dirección / Ciudad"
                              />
                              <input
                                type="text"
                                value={editNote}
                                onChange={(e) => setEditNote(e.target.value)}
                                className="bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                                placeholder="Nota"
                              />
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                onClick={() => setEditingPlaceId(null)}
                                className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-400 text-xs"
                              >
                                Cancelar
                              </button>
                              <button
                                onClick={() => handleSaveEdit(place)}
                                className="px-4 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs"
                              >
                                Guardar
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={place.id}
                          className="p-3 sm:p-4 rounded-2xl bg-slate-950/70 border border-slate-800/80 hover:border-slate-700 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <h4 className="font-bold text-white text-sm sm:text-base truncate">
                                {place.name}
                              </h4>
                              {rev && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 shadow-sm">
                                  <Star className="w-3 h-3 fill-current" />
                                  <span>{rev.score.toFixed(1)}/10</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3 text-xs text-slate-400 flex-wrap">
                              {place.cuisine && (
                                <span className="text-amber-300/80">🍽️ {place.cuisine}</span>
                              )}
                              {place.address && (
                                <span className="text-slate-400 flex items-center gap-1">
                                  <MapPin className="w-3 h-3 text-rose-400" />
                                  {place.address}
                                </span>
                              )}
                            </div>

                            {rev?.note && (
                              <p className="text-xs text-emerald-300 italic mt-1 bg-emerald-950/30 px-2 py-0.5 rounded border border-emerald-500/20 inline-block">
                                "{rev.note}"
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                            {onOpenRateModal && (
                              <button
                                onClick={() => onOpenRateModal(place)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-amber-500/20 transition-colors cursor-pointer flex items-center gap-1"
                                title="Puntuar o ver reseña"
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span>{rev ? 'Puntuado' : 'Puntuar'}</span>
                              </button>
                            )}

                            {rev && (
                              confirmDeleteVisitPlaceId === place.id ? (
                                <div className="flex items-center gap-1 animate-fade-in">
                                  <button
                                    onClick={async () => {
                                      setConfirmDeleteVisitPlaceId(null);
                                      setReviews(prev => {
                                        const copy = { ...prev };
                                        delete copy[place.id];
                                        delete copy[place.name.toLowerCase().trim()];
                                        return copy;
                                      });
                                      delete place.review;
                                      onReviewDeleted?.(place.id, place.name);
                                      await deleteRestaurantReview(place.id, place.name);
                                      onPlacesUpdated();
                                      showToast(`Visita de «${place.name}» eliminada`);
                                    }}
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-md"
                                    title="Confirmar eliminación de visita"
                                  >
                                    ¿Confirmar?
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteVisitPlaceId(null)}
                                    className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs cursor-pointer"
                                    title="Cancelar"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteVisitPlaceId(place.id)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold border border-rose-500/30 transition-colors cursor-pointer flex items-center gap-1"
                                  title="Quitar valoración y marca de visitado"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Quitar visita</span>
                                </button>
                              )
                            )}

                            <button
                              onClick={() => handleStartEdit(place)}
                              className="p-2 text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
                              title="Editar lugar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>

                            {confirmDeletePlaceId === place.id ? (
                              <div className="flex items-center gap-1 animate-fade-in">
                                <button
                                  onClick={() => handleExecuteDelete(place.id, place.name)}
                                  className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-md"
                                  title="Confirmar eliminación permanente"
                                >
                                  ¿Quitar?
                                </button>
                                <button
                                  onClick={() => setConfirmDeletePlaceId(null)}
                                  className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs cursor-pointer"
                                  title="Cancelar"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setConfirmDeletePlaceId(place.id)}
                                className="p-2 text-rose-400 hover:text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 rounded-xl transition-colors cursor-pointer"
                                title="Quitar lugar de la lista"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: RESTAURANTES VISITADOS ("YA FUIMOS") */}
            {activeTab === 'reviews' && (
              <div className="overflow-y-auto pr-1 space-y-4 flex-1">
                <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                    <span>Historial de Restaurantes que ya habéis visitado</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Aquí se guardan las notas (1 a 10 con decimales) y los comentarios que ambos ponéis al pulsar "Ya Fuimos".
                  </p>
                </div>

                {allVisitedPlaces.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={visitedSearchQuery}
                        onChange={(e) => setVisitedSearchQuery(e.target.value)}
                        placeholder="Buscar por nombre, plato o nota..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-8 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 transition-colors"
                      />
                      {visitedSearchQuery && (
                        <button
                          onClick={() => setVisitedSearchQuery('')}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl shrink-0 overflow-x-auto">
                      <button
                        onClick={() => setVisitedScoreFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          visitedScoreFilter === 'all'
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Todas ({allVisitedPlaces.length})
                      </button>
                      <button
                        onClick={() => setVisitedScoreFilter('9')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          visitedScoreFilter === '9'
                            ? 'bg-emerald-500 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Nota 9 o superior"
                      >
                        🔥 9+
                      </button>
                      <button
                        onClick={() => setVisitedScoreFilter('8')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          visitedScoreFilter === '8'
                            ? 'bg-teal-500 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Nota 8 o superior"
                      >
                        ⭐ 8+
                      </button>
                      <button
                        onClick={() => setVisitedScoreFilter('7')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          visitedScoreFilter === '7'
                            ? 'bg-cyan-600 text-white shadow-sm'
                            : 'text-slate-400 hover:text-white'
                        }`}
                        title="Nota 7 o superior"
                      >
                        👍 7+
                      </button>
                    </div>
                  </div>
                )}

                {allVisitedPlaces.length === 0 ? (
                  <div className="p-12 text-center bg-slate-950/40 rounded-3xl border border-slate-800">
                    <Utensils className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                    <h4 className="text-base font-bold text-white mb-1">Aún no habéis marcado ningún restaurante</h4>
                    <p className="text-xs text-slate-400 max-w-sm mx-auto">
                      Cuando salga una caja y vayáis a comer, pulsad en <strong>«¡Ya Fuimos!»</strong> para puntuarlo de 1 a 10 y dejar vuestras recomendaciones.
                    </p>
                  </div>
                ) : visitedPlaces.length === 0 ? (
                  <div className="p-8 text-center bg-slate-950/40 rounded-3xl border border-slate-800">
                    <Search className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-white mb-1">Sin resultados con este filtro</h4>
                    <p className="text-xs text-slate-400 mb-3">No hay restaurantes que coincidan con la búsqueda o nota seleccionada.</p>
                    <button
                      onClick={() => {
                        setVisitedSearchQuery('');
                        setVisitedScoreFilter('all');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-bold cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visitedPlaces.map((place) => {
                      const rev = place.review || reviews[place.id] || reviews[place.name.toLowerCase().trim()] || getReviewForPlace(place.id, place.name);
                      if (!rev) return null;

                      return (
                        <div
                          key={place.id}
                          className="p-4 rounded-2xl bg-slate-950 border-2 border-emerald-500/30 hover:border-emerald-500/50 transition-all shadow-lg"
                        >
                          <div className="flex items-start justify-between gap-3 mb-2">
                            <div>
                              <h4 className="text-base font-black text-white">{place.name}</h4>
                              <span className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3 h-3 text-rose-400" />
                                {place.address || 'Ubicación guardada'}
                              </span>
                            </div>

                            <div className="px-3 py-1 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 text-slate-950 font-black text-sm flex items-center gap-1.5 shadow">
                              <Star className="w-4 h-4 fill-slate-950" />
                              <span>{rev.score.toFixed(1)} / 10</span>
                            </div>
                          </div>

                          {rev.note && (
                            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs sm:text-sm text-slate-200 italic my-2">
                              "{rev.note}"
                            </div>
                          )}

                          {Array.isArray(rev.ratings) && rev.ratings.length > 0 && (
                            <div className="my-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-amber-500/20 space-y-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block">
                                Puntuaciones individuales ({rev.ratings.length} {rev.ratings.length === 1 ? 'valoración' : 'valoraciones'}):
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {rev.ratings.map((r, i) => {
                                  const ratingId = r.id || `idx_${i}`;
                                  const rowKey = `${place.id}__${ratingId}`;
                                  const isConfirmingRow = confirmDeleteSingleRatingKey === rowKey;
                                  const isDeletingRow = deletingSingleRatingKey === rowKey;
                                  return (
                                    <div key={ratingId} className="flex items-center justify-between gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 text-xs">
                                      <div className="min-w-0 truncate">
                                        <span className="font-bold text-white">{r.authorName}: </span>
                                        {r.note && <span className="text-slate-400 italic text-[11px]">«{r.note}»</span>}
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-black text-xs">
                                          {Number(r.score).toFixed(1)} ⭐
                                        </span>
                                        {isConfirmingRow ? (
                                          <div className="flex items-center gap-1">
                                            <button
                                              type="button"
                                              disabled={isDeletingRow}
                                              onClick={async () => {
                                                setDeletingSingleRatingKey(rowKey);
                                                try {
                                                  const res = await deleteIndividualRating(
                                                    rev.placeId || place.id,
                                                    ratingId,
                                                    rev.placeName || place.name
                                                  );
                                                  setConfirmDeleteSingleRatingKey(null);
                                                  if (res.deletedAll || !res.review) {
                                                    delete place.review;
                                                    onReviewDeleted?.(rev.placeId || place.id, rev.placeName || place.name);
                                                  } else {
                                                    place.review = res.review;
                                                    onReviewSaved?.(res.review);
                                                  }
                                                  onPlacesUpdated();
                                                  showToast(`Valoración de «${r.authorName}» eliminada`);
                                                } catch {
                                                  showToast('No se pudo eliminar esa valoración', 'error');
                                                } finally {
                                                  setDeletingSingleRatingKey(null);
                                                }
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white font-black text-[10px] cursor-pointer"
                                              title="Confirmar eliminación"
                                            >
                                              {isDeletingRow ? '...' : 'Borrar'}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteSingleRatingKey(null)}
                                              className="p-0.5 rounded bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                                              title="Cancelar"
                                            >
                                              <X className="w-3 h-3" />
                                            </button>
                                          </div>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteSingleRatingKey(rowKey)}
                                            className="p-1 text-rose-400/70 hover:text-rose-300 hover:bg-rose-500/15 rounded transition-colors cursor-pointer"
                                            title={`Borrar valoración de ${r.authorName}`}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                            <span>
                              Visitado el {new Date(rev.visitedAt).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}
                            </span>

                            <div className="flex items-center gap-2 flex-wrap">
                              {onOpenRateModal && (
                                <button
                                  onClick={() => onOpenRateModal({ ...place, review: rev })}
                                  className="text-amber-400 hover:text-amber-300 font-bold underline cursor-pointer text-xs"
                                >
                                  Editar nota
                                </button>
                              )}

                              {confirmDeleteVisitPlaceId === place.id ? (
                                <div className="flex items-center gap-1.5 animate-fade-in">
                                  <button
                                    onClick={async () => {
                                      setConfirmDeleteVisitPlaceId(null);
                                      setReviews(prev => {
                                        const copy = { ...prev };
                                        delete copy[place.id];
                                        delete copy[place.name.toLowerCase().trim()];
                                        return copy;
                                      });
                                      delete place.review;
                                      onReviewDeleted?.(place.id, place.name);
                                      await deleteRestaurantReview(place.id, place.name);
                                      onPlacesUpdated();
                                      showToast(`Visita de «${place.name}» eliminada`);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs cursor-pointer shadow-md flex items-center gap-1 transition-transform active:scale-95"
                                    title="Confirmar eliminación de visita"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>¿Confirmar Quitar?</span>
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteVisitPlaceId(null)}
                                    className="p-1.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white text-xs cursor-pointer border border-slate-700"
                                    title="Cancelar"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteVisitPlaceId(place.id)}
                                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all active:scale-95 shadow-sm"
                                  title="Eliminar valoración y quitar marca de visitado"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Quitar Visita</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: AJUSTES & SESIÓN EN LA NUBE */}
            {activeTab === 'settings' && (
              <div className="overflow-y-auto pr-1 space-y-5 flex-1">
                {/* Sesión & Sincronización Cloud */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Sesión y Base de Datos en la Nube</span>
                  </h3>
                  <p className="text-xs text-slate-300">
                    Todas las valoraciones, puntuaciones y tu lista de restaurantes están sincronizadas en tiempo real entre cualquier móvil, red o navegador.
                  </p>
                  <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="text-xs">
                      <span className="text-slate-400 block">Estado de sesión:</span>
                      <span className="font-bold text-emerald-300">Administrador desbloqueado con contraseña</span>
                    </div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 font-bold text-xs cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Cerrar sesión</span>
                    </button>
                  </div>
                </div>

                {/* Cambiar Contraseña / PIN */}
                <form onSubmit={handleChangePinSubmit} className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    <h3 className="text-sm font-bold text-white">Cambiar Contraseña / PIN de Administrador</h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    La contraseña por defecto es <code className="text-amber-300 font-mono">1234</code>. Si la cambias aquí, se sincronizará en la nube para todos tus dispositivos.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                        Contraseña Actual *
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPinInput}
                        onChange={(e) => setCurrentPinInput(e.target.value)}
                        placeholder="Ej: 1234"
                        className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-400 uppercase block mb-1">
                        Nueva Contraseña *
                      </label>
                      <input
                        type="password"
                        required
                        value={newPinInput}
                        onChange={(e) => setNewPinInput(e.target.value)}
                        placeholder="Mínimo 3 caracteres"
                        className="w-full bg-slate-900 border border-slate-700 focus:border-amber-400 rounded-xl p-2.5 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  {pinChangeMsg && (
                    <div
                      className={`p-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
                        pinChangeMsg.type === 'error'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      }`}
                    >
                      {pinChangeMsg.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                      ) : (
                        <Check className="w-4 h-4 shrink-0" />
                      )}
                      <span>{pinChangeMsg.text}</span>
                    </div>
                  )}

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isChangingPin || !currentPinInput.trim() || newPinInput.trim().length < 3}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow cursor-pointer disabled:opacity-50 transition-transform active:scale-95"
                    >
                      {isChangingPin ? 'Guardando...' : 'Actualizar Contraseña'}
                    </button>
                  </div>
                </form>

                {/* Exportar a GitHub */}
                <div className="p-5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center gap-2">
                    <Github className="w-4 h-4 text-white" />
                    <h3 className="text-sm font-bold text-white">Código Fuente & GitHub</h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    Descarga un archivo .zip con todo el código del proyecto y la copia de seguridad de tus datos (<code className="text-amber-300 font-mono">backup-datos.json</code>).
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isExportingZip}
                      onClick={async () => {
                        setIsExportingZip(true);
                        const result = await downloadAllAsZip();
                        setIsExportingZip(false);
                        if (result.success) {
                          showToast(
                            result.includedBackup
                              ? 'ZIP descargado (código + backup-datos.json)'
                              : 'ZIP descargado con el código del proyecto'
                          );
                        } else {
                          showToast(result.error || 'No se pudo descargar el ZIP', 'error');
                        }
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-bold text-xs cursor-pointer shadow transition-transform active:scale-95 disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isExportingZip ? 'Preparando ZIP...' : 'Descargar Todo (.zip)'}</span>
                    </button>
                    <a
                      href="https://github.com/new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-colors"
                    >
                      <Github className="w-3.5 h-3.5" />
                      <span>Abrir GitHub (Crear Repo)</span>
                      <ExternalLink className="w-3 h-3 text-slate-400" />
                    </a>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
  );

  if (!isOpen) return null;

  if (isEmbedded) {
    return <div className="w-full py-4 px-2 sm:px-4 animate-fade-in">{panelInner}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      {panelInner}
    </div>
  );
};
