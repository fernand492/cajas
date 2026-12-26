import React, { useState, useEffect } from 'react';
import { SavedMapPlace, FoodChoice } from '../types';
import {
  getSavedMapPlaces,
  pickRandomFivePlaces,
} from '../utils/mapsParser';
import {
  fetchAdminPlacesFromFirestore,
  subscribeToAdminPlaces,
  createPlaceInFirestore,
  updatePlaceInFirestore,
  deletePlaceInFirestore,
  resetPlacesInFirestore,
} from '../utils/cloudStore';
import { 
  X, 
  Plus, 
  Pencil,
  Trash2, 
  Search, 
  MapPin, 
  ExternalLink, 
  RotateCcw, 
  Sparkles, 
  Check, 
  Utensils, 
  Database,
  Save,
  Star
} from 'lucide-react';
import { RestaurantGoogleMap } from './RestaurantGoogleMap';
import { getReviewForPlace } from '../utils/reviewsService';

interface RestaurantManagerModalProps {
  isOpen?: boolean;
  isEmbedded?: boolean;
  onClose: () => void;
  onSelectFivePlaces?: (places: FoodChoice[]) => void;
  onPlacesUpdated?: () => void;
  onOpenRateModal?: (place: SavedMapPlace) => void;
}

export const RestaurantManagerModal: React.FC<RestaurantManagerModalProps> = ({
  isOpen = true,
  isEmbedded = false,
  onClose,
  onSelectFivePlaces,
  onPlacesUpdated,
  onOpenRateModal,
}) => {
  const [places, setPlaces] = useState<SavedMapPlace[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewTab, setViewTab] = useState<'list' | 'map'>('list');
  
  // Add state
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [note, setNote] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editCuisine, setEditCuisine] = useState('');
  const [editNote, setEditNote] = useState('');

  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Delete confirm state & reset modal state (declared with all other hooks at the top)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPlaces(getSavedMapPlaces());
    setEditingId(null);

    let active = true;
    fetchAdminPlacesFromFirestore()
      .then(cloudPlaces => {
        if (active && cloudPlaces.length > 0) {
          setPlaces(cloudPlaces);
        }
      })
      .catch(err => console.warn('Could not load places from Firestore:', err));

    const unsub = subscribeToAdminPlaces(cloudPlaces => {
      if (active) {
        setPlaces(cloudPlaces);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [isOpen]);

  const showNotification = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 3000);
  };

  const handleAddRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    try {
      const created = await createPlaceInFirestore({
        name: name.trim(),
        address: address.trim() || undefined,
        cuisine: cuisine.trim() || undefined,
        note: note.trim() || undefined,
      });

      setName('');
      setAddress('');
      setCuisine('');
      setNote('');
      setShowAddForm(false);
      showNotification(`¡«${created.name}» añadido a la nube!`);
      onPlacesUpdated?.();
    } catch (err) {
      console.error('Error adding place to Firestore:', err);
      showNotification('No se pudo guardar en la nube. Verifica tu sesión de administrador.');
    }
  };

  const handleStartEdit = (place: SavedMapPlace) => {
    setEditingId(place.id);
    setEditName(place.name);
    setEditAddress(place.address || '');
    setEditCuisine(place.cuisine || '');
    setEditNote(place.note || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !editName.trim()) return;

    try {
      await updatePlaceInFirestore(editingId, {
        name: editName.trim(),
        address: editAddress.trim() || undefined,
        cuisine: editCuisine.trim() || undefined,
        note: editNote.trim() || undefined,
      });

      setEditingId(null);
      showNotification('¡Restaurante y localidad actualizados en la nube!');
      onPlacesUpdated?.();
    } catch (err) {
      console.error('Error updating place in Firestore:', err);
      showNotification('No se pudo actualizar en la nube. Verifica tu sesión.');
    }
  };

  const handleCancelEdit = () => {
    setEditingId(null);
  };

  const handleDelete = async (id: string, placeName: string) => {
    try {
      await deletePlaceInFirestore(id);
      if (editingId === id) setEditingId(null);
      setConfirmDeleteId(null);
      showNotification(`«${placeName}» eliminado de la nube.`);
      onPlacesUpdated?.();
    } catch (err) {
      console.error('Error deleting place from Firestore:', err);
      showNotification('No se pudo eliminar de la nube.');
    }
  };

  const handleResetToDefault = async () => {
    try {
      const reset = await resetPlacesInFirestore();
      setPlaces(reset);
      setEditingId(null);
      setConfirmResetOpen(false);
      showNotification('Lista restablecida en la nube a los 24 restaurantes base.');
      onPlacesUpdated?.();
    } catch (err) {
      console.error('Error resetting places in Firestore:', err);
      showNotification('No se pudo restablecer la lista.');
    }
  };

  const handlePickFiveAndPlay = () => {
    const picked = pickRandomFivePlaces(places);
    if (picked && onSelectFivePlaces) {
      onSelectFivePlaces(picked);
      onClose();
    }
  };

  const filteredPlaces = places.filter(p => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.address && p.address.toLowerCase().includes(q)) ||
      (p.cuisine && p.cuisine.toLowerCase().includes(q)) ||
      (p.note && p.note.toLowerCase().includes(q))
    );
  });

  const managerInner = (
    <div 
      className={`relative w-full ${isEmbedded ? 'max-w-4xl mx-auto' : 'max-w-3xl'} bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col ${isEmbedded ? 'min-h-[75vh]' : 'max-h-[90vh]'}`}
      onClick={(e) => e.stopPropagation()}
    >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-slate-850 to-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-400 to-rose-500 text-slate-950 flex items-center justify-center font-bold shadow-lg shadow-rose-950/30">
              <Database className="w-6 h-6 text-slate-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-white tracking-tight">
                  Mis Restaurantes Guardados
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                  {places.length} sitios
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Base de datos en la nube sincronizada en todos tus dispositivos (solo visible para administrador)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toast Notification */}
        {successToast && (
          <div className="bg-emerald-500/20 border-b border-emerald-500/40 text-emerald-200 px-5 py-2.5 text-xs sm:text-sm font-semibold flex items-center gap-2 animate-fade-in">
            <Check className="w-4 h-4 text-emerald-400 shrink-0 stroke-[3]" />
            <span>{successToast}</span>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Action Bar (Search & Add Button) */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por nombre, localidad (Chiclana, Cádiz, Vejer...)"
                className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer"
                >
                  Limpiar
                </button>
              )}
            </div>

            <button
              onClick={() => {
                setShowAddForm(prev => !prev);
                setEditingId(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition-all cursor-pointer shadow-md ${
                showAddForm
                  ? 'bg-slate-800 text-slate-300 border border-slate-700'
                  : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? 'Cerrar Formulario' : '➕ Añadir Nuevo Restaurante'}</span>
            </button>
          </div>

          {/* View Tab Switcher: Lista vs Mapa Interactivo */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
            <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setViewTab('list')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  viewTab === 'list'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                📋 Vista Lista ({filteredPlaces.length})
              </button>
              <button
                type="button"
                onClick={() => setViewTab('map')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewTab === 'map'
                    ? 'bg-amber-400 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>🗺️ Mapa Interactivo Google Maps</span>
              </button>
            </div>

            <span className="text-[11px] text-slate-400 hidden sm:inline">
              {viewTab === 'map' ? 'Haz clic en un pin para ver/editar' : 'Edita nombres y localidades'}
            </span>
          </div>

          {/* Form to Add New Restaurant */}
          {showAddForm && (
            <form 
              onSubmit={handleAddRestaurant}
              className="p-4 sm:p-5 rounded-2xl bg-slate-950/90 border-2 border-emerald-500/40 space-y-3.5 shadow-xl animate-fade-in"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-emerald-400" />
                  <span>Añadir Restaurante a la Base de Datos</span>
                </h3>
                <span className="text-[11px] text-emerald-400 font-medium">Se guardará en la nube</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Nombre del Restaurante *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej: Restaurante El Timón"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Localidad o Dirección
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Ej: Chiclana de la Frontera, Cádiz"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Tipo de Comida / Especialidad (Opcional)
                  </label>
                  <input
                    type="text"
                    value={cuisine}
                    onChange={(e) => setCuisine(e.target.value)}
                    placeholder="Ej: Pescados, Tapas, Sin Gluten"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-300 uppercase tracking-wider mb-1">
                    Nota o Detalle (Opcional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ej: Terraza genial, pedir arroz"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm shadow-md transition-transform active:scale-95 cursor-pointer"
                >
                  Guardar Restaurante
                </button>
              </div>
            </form>
          )}

          {/* Restaurant Cards List */}
          {viewTab === 'list' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-400 px-1 flex-wrap gap-2">
              <span>Mostrando {filteredPlaces.length} de {places.length} restaurantes</span>
              {confirmResetOpen ? (
                <div className="flex items-center gap-1.5 bg-amber-950/60 border border-amber-500/40 rounded-xl px-2.5 py-1 text-xs">
                  <span className="text-amber-300 text-[11px]">¿Restablecer los 24 originales?</span>
                  <button
                    type="button"
                    onClick={handleResetToDefault}
                    className="px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                  >
                    Sí, restablecer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetOpen(false)}
                    className="px-1.5 py-0.5 rounded text-slate-300 hover:text-white text-[11px] cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetOpen(true)}
                  className="inline-flex items-center gap-1 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer text-xs"
                  title="Volver a los 24 restaurantes base"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restablecer 24 iniciales</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredPlaces.map((place, idx) => {
                const isEditingThis = editingId === place.id;

                if (isEditingThis) {
                  return (
                    <form
                      key={place.id || idx}
                      onSubmit={handleSaveEdit}
                      className="col-span-1 sm:col-span-2 bg-slate-950 p-4 rounded-2xl border-2 border-amber-400 shadow-xl space-y-3 animate-fade-in"
                    >
                      <div className="flex items-center justify-between pb-1 border-b border-slate-800">
                        <span className="text-xs font-bold text-amber-300 uppercase tracking-wide flex items-center gap-1.5">
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editando Restaurante y Localidad</span>
                        </span>
                        <span className="text-[11px] text-slate-400">Guarda al terminar</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Nombre del Restaurante *
                          </label>
                          <input
                            type="text"
                            required
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-amber-300 mb-1 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-rose-400" />
                            <span>Localidad o Dirección *</span>
                          </label>
                          <input
                            type="text"
                            value={editAddress}
                            onChange={(e) => setEditAddress(e.target.value)}
                            placeholder="Ej: Chiclana de la Frontera, Cádiz, etc."
                            className="w-full bg-slate-900 border border-amber-400/60 rounded-xl px-3 py-1.5 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Tipo / Especialidad
                          </label>
                          <input
                            type="text"
                            value={editCuisine}
                            onChange={(e) => setEditCuisine(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-400"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-300 mb-1">
                            Nota
                          </label>
                          <input
                            type="text"
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs sm:text-sm focus:outline-none focus:border-amber-400"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                        <button
                          type="button"
                          onClick={handleCancelEdit}
                          className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs shadow-md transition-transform active:scale-95 cursor-pointer"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Guardar Cambios</span>
                        </button>
                      </div>
                    </form>
                  );
                }

                return (
                  <div
                    key={place.id || idx}
                    className="bg-slate-950/70 border border-slate-800 hover:border-slate-700 rounded-2xl p-3.5 flex flex-col justify-between transition-all group hover:bg-slate-950"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <h4 className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors">
                          {place.name}
                        </h4>
                        <div className="flex items-center gap-1 shrink-0">
                          {/* Edit button */}
                          <button
                            onClick={() => handleStartEdit(place)}
                            className="text-slate-400 hover:text-amber-300 p-1.5 rounded-lg hover:bg-amber-400/10 transition-colors cursor-pointer"
                            title="Editar nombre y localidad"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {/* Delete button with inline confirmation */}
                          {confirmDeleteId === place.id ? (
                            <div className="flex items-center gap-1 bg-rose-950/80 border border-rose-500/50 rounded-lg p-0.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(place.id, place.name)}
                                className="text-[10px] font-bold text-rose-200 hover:text-white px-1.5 py-0.5 rounded bg-rose-600 cursor-pointer"
                              >
                                Borrar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[10px] text-slate-400 hover:text-white px-1 cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(place.id)}
                              className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer opacity-70 group-hover:opacity-100"
                              title="Eliminar de mi lista"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {place.address && (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-400 mb-1 font-medium">
                          <MapPin className="w-3.5 h-3.5 shrink-0 text-rose-400" />
                          <span className="truncate">{place.address}</span>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {place.cuisine && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/20">
                            {place.cuisine}
                          </span>
                        )}
                        {place.note && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] text-slate-300 bg-slate-800 border border-slate-700 truncate max-w-[180px]">
                            {place.note}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Visited Review Badge if place already has rating */}
                    {(() => {
                      const rev = place.review || getReviewForPlace(place.id, place.name);
                      if (!rev) return null;
                      return (
                        <div className="mt-2.5 p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-left">
                          <div className="flex items-center justify-between text-[11px] font-bold text-amber-300">
                            <span className="flex items-center gap-1">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span>{rev.score.toFixed(1)}/10</span>
                              <span className="text-slate-400 font-normal">({rev.author || 'Visita'})</span>
                            </span>
                            <span className="text-[10px] text-slate-400 font-normal">
                              {new Date(rev.visitedAt).toLocaleDateString()}
                            </span>
                          </div>
                          {rev.note && (
                            <p className="text-[11px] text-slate-300 italic mt-0.5 truncate">
                              "{rev.note}"
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    <div className="mt-3 pt-2 border-t border-slate-900 flex items-center justify-between gap-1 flex-wrap">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleStartEdit(place)}
                          className="text-[11px] text-amber-400/90 hover:text-amber-300 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Editar</span>
                        </button>

                        {onOpenRateModal && (
                          <button
                            onClick={() => onOpenRateModal(place)}
                            className="text-[11px] px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="Puntuar la visita a este restaurante"
                          >
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            <span>
                              {(() => {
                                const rev = place.review || getReviewForPlace(place.id, place.name);
                                return rev ? 'Editar Nota' : 'Puntuar';
                              })()}
                            </span>
                          </button>
                        )}
                      </div>

                      {place.mapsUrl && (
                        <a
                          href={place.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-emerald-300 transition-colors"
                        >
                          <span>Maps</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filteredPlaces.length === 0 && (
              <div className="text-center py-10 bg-slate-950/40 rounded-2xl border border-slate-800">
                <p className="text-sm text-slate-400 mb-2">No se han encontrado restaurantes con esa búsqueda.</p>
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-xs text-amber-400 font-bold hover:underline cursor-pointer"
                >
                  Mostrar todos los restaurantes
                </button>
              </div>
            )}
            </div>
          )}

          {/* Interactive Google Map View Tab */}
          {viewTab === 'map' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-3.5 rounded-2xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-inner">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>Mostrando <strong>{filteredPlaces.length}</strong> restaurantes ubicados en el mapa de Cádiz y alrededores</span>
                </div>
                <span className="text-[11px] text-amber-400 font-semibold">Toca cualquier pin para ver o editar localidad</span>
              </div>

              {editingId && (
                <div className="p-4 rounded-2xl bg-amber-950/40 border-2 border-amber-400 text-xs space-y-2 animate-fade-in">
                  <div className="flex items-center justify-between pb-1 border-b border-amber-500/30">
                    <span className="font-bold text-amber-300 flex items-center gap-1.5">
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editando: {editName}</span>
                    </span>
                    <button
                      onClick={() => setEditingId(null)}
                      className="text-slate-400 hover:text-white cursor-pointer text-xs"
                    >
                      ✕ Cancelar edición
                    </button>
                  </div>
                  <form onSubmit={handleSaveEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Nombre</label>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-amber-300 mb-1">Localidad o Dirección *</label>
                      <input
                        type="text"
                        required
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        placeholder="Ej: Chiclana de la Frontera, Cádiz..."
                        className="w-full bg-slate-900 border border-amber-400 rounded-xl px-3 py-1.5 text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Tipo de Cocina</label>
                      <input
                        type="text"
                        value={editCuisine}
                        onChange={(e) => setEditCuisine(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Nota</label>
                      <input
                        type="text"
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-white text-xs"
                      />
                    </div>
                    <div className="col-span-1 sm:col-span-2 flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="px-3 py-1.5 rounded-xl text-xs text-slate-400 hover:text-white cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer shadow"
                      >
                        Guardar Cambios
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <RestaurantGoogleMap
                markers={filteredPlaces.map(p => ({
                  restaurant: p,
                  badgeColor: 'default',
                  badgeLabel: p.cuisine || p.address,
                }))}
                selectedId={editingId || undefined}
                height="440px"
                onSelectRestaurant={(rest) => {
                  const match = places.find(p => p.id === rest.id);
                  if (match) handleStartEdit(match);
                }}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-400 text-center sm:text-left">
            <span>☁️ Total: <strong className="text-white">{places.length} restaurantes</strong> guardados en la nube</span>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            >
              Cerrar
            </button>
            {onSelectFivePlaces && (
              <button
                onClick={handlePickFiveAndPlay}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-rose-500 to-orange-500 hover:from-amber-400 hover:via-rose-400 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm shadow-lg transition-transform active:scale-95 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Sortear 5 y Jugar</span>
              </button>
            )}
          </div>
        </div>
      </div>
  );

  if (!isOpen) return null;

  if (isEmbedded) {
    return <div className="w-full py-4 px-2 sm:px-4 animate-fade-in">{managerInner}</div>;
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto animate-fade-in">
      {managerInner}
    </div>
  );
};
