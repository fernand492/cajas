import React, { useState, useEffect, useRef } from 'react';
import { SavedMapPlace, FoodChoice } from '../types';
import { 
  getSavedMapPlaces, 
  saveAllMapPlaces, 
  parseRawGoogleMapsText, 
  pickRandomFivePlaces,
  CADIZ_MAP_PLACES,
  isGoogleMapsListLink
} from '../utils/mapsParser';
import {
  fetchAdminPlacesFromFirestore,
  createPlaceInFirestore,
  deletePlaceInFirestore,
  bulkAddPlacesInFirestore,
} from '../utils/cloudStore';
import { 
  MapPin, 
  Sparkles, 
  Plus, 
  Trash2, 
  Check, 
  Shuffle, 
  X, 
  FileText, 
  HelpCircle, 
  CheckCircle2, 
  Upload,
  Download,
  Search,
  Layers,
  AlertCircle
} from 'lucide-react';

interface GoogleMapsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyPlaces: (places: FoodChoice[]) => void;
}

export const GoogleMapsManagerModal: React.FC<GoogleMapsManagerModalProps> = ({
  isOpen,
  onClose,
  onApplyPlaces,
}) => {
  const [places, setPlaces] = useState<SavedMapPlace[]>([]);
  const [activeTab, setActiveTab] = useState<'list' | 'import' | 'help'>('list');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Quick Add place fields
  const [newName, setNewName] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newCuisine, setNewCuisine] = useState('');
  const [newNote, setNewNote] = useState('');

  // Paste / Import text area
  const [rawPastedText, setRawPastedText] = useState('');
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loaded = getSavedMapPlaces();
    setPlaces(loaded);
    if (loaded.length >= 5 && selectedIds.length === 0) {
      setSelectedIds(loaded.slice(0, 5).map(p => p.id));
    } else if (loaded.length > 0 && selectedIds.length === 0) {
      setSelectedIds(loaded.slice(0, Math.min(5, loaded.length)).map(p => p.id));
    }

    fetchAdminPlacesFromFirestore()
      .then(cloud => {
        if (!active || cloud.length === 0) return;
        setPlaces(cloud);
        if (selectedIds.length === 0) {
          setSelectedIds(cloud.slice(0, Math.min(5, cloud.length)).map(p => p.id));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleToggleSelect = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(item => item !== id));
    } else {
      if (selectedIds.length < 5) {
        setSelectedIds([...selectedIds, id]);
      } else {
        // Shift oldest
        setSelectedIds([...selectedIds.slice(1), id]);
      }
    }
  };

  const handleApplySelected = () => {
    if (selectedIds.length === 0) return;
    const chosenPlaces = selectedIds.map(id => places.find(p => p.id === id)).filter(Boolean) as SavedMapPlace[];
    if (chosenPlaces.length > 0) {
      const formatted: FoodChoice[] = chosenPlaces.map((p, idx) => ({
        id: String(idx + 1),
        name: p.name,
        address: p.address,
        cuisine: p.cuisine,
        note: p.note,
        mapsUrl: p.mapsUrl,
      }));
      onApplyPlaces(formatted);
      onClose();
    }
  };

  const handleRandomPick = () => {
    if (places.length < 2) return;
    const result = pickRandomFivePlaces(places);
    if (result) {
      onApplyPlaces(result);
      onClose();
    }
  };

  const handleAddSinglePlace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    try {
      const created = await createPlaceInFirestore({
        name: newName.trim(),
        address: newAddress.trim() || undefined,
        cuisine: newCuisine.trim() || undefined,
        note: newNote.trim() || undefined,
      });
      const updated = [created, ...places];
      setPlaces(updated);
      saveAllMapPlaces(updated);
      setNewName('');
      setNewAddress('');
      setNewCuisine('');
      setNewNote('');
    } catch (err) {
      console.error('Error adding place in GoogleMapsManagerModal:', err);
    }
  };

  const handleDeletePlace = async (id: string) => {
    const updated = places.filter(p => p.id !== id);
    setPlaces(updated);
    saveAllMapPlaces(updated);
    setSelectedIds(selectedIds.filter(item => item !== id));
    try {
      await deletePlaceInFirestore(id);
    } catch (err) {
      console.error('Error deleting place from Firestore:', err);
    }
  };

  const handleImportText = async () => {
    if (!rawPastedText.trim()) return;

    const parsed = parseRawGoogleMapsText(rawPastedText);
    if (parsed.length === 0) {
      setImportNotice('No se detectaron nombres de sitios válidos en el texto.');
      return;
    }

    try {
      await bulkAddPlacesInFirestore(parsed);
      const refreshed = await fetchAdminPlacesFromFirestore();
      setPlaces(refreshed);
    } catch {
      const newPlaces: SavedMapPlace[] = parsed.map((p, idx) => ({
        id: `import_${Date.now()}_${idx}`,
        name: p.name,
        address: p.address,
        cuisine: p.cuisine,
        note: p.note,
        mapsUrl: p.mapsUrl,
        addedAt: Date.now(),
      }));
      const combined = [...newPlaces, ...places];
      setPlaces(combined);
      saveAllMapPlaces(combined);
    }

    setRawPastedText('');
    setImportNotice(`¡Se han añadido ${parsed.length} sitios a tu lista en la nube!`);
    setTimeout(() => {
      setImportNotice(null);
      setActiveTab('list');
    }, 1200);
  };

  const handleLoadCadizFavorites = async () => {
    try {
      await bulkAddPlacesInFirestore(CADIZ_MAP_PLACES);
      const refreshed = await fetchAdminPlacesFromFirestore();
      setPlaces(refreshed);
      const matchingIds = refreshed
        .filter(p => CADIZ_MAP_PLACES.some(c => c.name.toLowerCase() === p.name.toLowerCase()))
        .map(p => p.id);
      if (matchingIds.length > 0) setSelectedIds(matchingIds);
    } catch {
      const existingIds = new Set(places.map(p => p.id));
      const toAdd = CADIZ_MAP_PLACES.filter(p => !existingIds.has(p.id));
      const combined = [...toAdd, ...places];
      setPlaces(combined);
      saveAllMapPlaces(combined);
      setSelectedIds(CADIZ_MAP_PLACES.map(p => p.id));
    }
    setRawPastedText('');
    setImportNotice('¡Cargados con éxito los 5 sitios de Cádiz en tu lista!');
    setTimeout(() => {
      setImportNotice(null);
      setActiveTab('list');
    }, 1000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setRawPastedText(content);
        const parsed = parseRawGoogleMapsText(content);
        if (parsed.length > 0) {
          setImportNotice(`Detectados ${parsed.length} sitios del archivo "${file.name}". Pulsa en importar.`);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportCsv = () => {
    const headers = 'Title,Address,Cuisine,Note,URL\n';
    const rows = places.map(p => 
      `"${p.name.replace(/"/g, '""')}","${(p.address || '').replace(/"/g, '""')}","${(p.cuisine || '').replace(/"/g, '""')}","${(p.note || '').replace(/"/g, '""')}","${p.mapsUrl || ''}"`
    ).join('\n');
    const blob = new Blob([headers + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `mis-sitios-google-maps-${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredPlaces = places.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return p.name.toLowerCase().includes(q) || 
      (p.address && p.address.toLowerCase().includes(q)) ||
      (p.cuisine && p.cuisine.toLowerCase().includes(q)) || 
      (p.note && p.note.toLowerCase().includes(q));
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in">
      <div className="relative w-full max-w-2xl bg-slate-900 border-2 border-emerald-500/40 rounded-3xl p-5 sm:p-7 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/60 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-3 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-emerald-400 to-teal-500 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/30 shrink-0 font-bold">
            <MapPin className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl sm:text-2xl font-black text-white">
              Mis Sitios Guardados de Google Maps
            </h3>
            <p className="text-xs sm:text-sm text-slate-300">
              Guarda tus restaurantes favoritos de Google Maps y sortea 5 al azar para tus cajas sorpresa.
            </p>
          </div>
        </div>

        {/* Tabs Bar */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-800 mb-4 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'list'
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Mi Lista ({places.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'import'
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Pegar / Importar</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('help')}
            className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              activeTab === 'help'
                ? 'bg-gradient-to-r from-emerald-400 to-teal-400 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-900'
            }`}
          >
            <HelpCircle className="w-4 h-4" />
            <span>¿Cómo copiar de Maps?</span>
          </button>
        </div>

        {/* TAB 1: LIST VIEW */}
        {activeTab === 'list' && (
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {/* Action Bar for picking places */}
            <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
              <div className="text-xs text-slate-300 flex items-center gap-2">
                <span className="font-bold text-emerald-400">
                  {selectedIds.length} de 5 seleccionados
                </span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-400">Total guardados: {places.length}</span>
              </div>

              <div className="flex items-center gap-2">
                {/* 1-Click Random Draw of 5 places */}
                <button
                  type="button"
                  onClick={handleRandomPick}
                  disabled={places.length < 2}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 disabled:opacity-40 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer"
                  title="Elige 5 al azar de toda tu lista para las cajas sorpresa"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Sortear 5 al azar</span>
                </button>

                {/* Apply selected manually */}
                <button
                  type="button"
                  onClick={handleApplySelected}
                  disabled={selectedIds.length === 0}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Cargar {selectedIds.length} elegidos</span>
                </button>
              </div>
            </div>

            {/* Search and Export Bar */}
            <div className="flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-300 focus-within:border-emerald-400">
                <Search className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar restaurante o dirección..."
                  className="w-full bg-transparent text-white placeholder:text-slate-600 focus:outline-none"
                />
                {searchQuery && (
                  <button onClick={() => setSearchQuery('')} className="text-slate-500 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {places.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
                  title="Exportar copia de seguridad en CSV"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Exportar CSV</span>
                </button>
              )}
            </div>

            {/* Places List Items */}
            <div className="space-y-2">
              {filteredPlaces.length === 0 ? (
                <div className="p-8 text-center bg-slate-950/50 rounded-2xl border border-slate-800">
                  <p className="text-slate-400 text-xs">
                    {searchQuery ? 'No hay sitios que coincidan con la búsqueda.' : 'No tienes sitios guardados todavía.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('import')}
                    className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold hover:bg-emerald-500/30 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Pegar sitios o lista de Maps</span>
                  </button>
                </div>
              ) : (
                filteredPlaces.map((place) => {
                  const isSelected = selectedIds.includes(place.id);
                  return (
                    <div
                      key={place.id}
                      onClick={() => handleToggleSelect(place.id)}
                      className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-emerald-500/15 border-emerald-400/50 shadow-md'
                          : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Checkbox circle */}
                        <div
                          className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-colors shrink-0 ${
                            isSelected
                              ? 'bg-emerald-400 border-emerald-400 text-slate-950'
                              : 'border-slate-700 bg-slate-900'
                          }`}
                        >
                          {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-bold text-white truncate">{place.name}</h4>
                            {place.cuisine && (
                              <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-500/20">
                                {place.cuisine}
                              </span>
                            )}
                          </div>
                          {place.address && (
                            <p className="text-xs text-emerald-300/80 truncate mt-0.5 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-rose-400 shrink-0" />
                              <span>{place.address}</span>
                            </p>
                          )}
                          {place.note && (
                            <p className="text-xs text-slate-400 truncate mt-0.5 italic">"{place.note}"</p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {place.mapsUrl && (
                          <a
                            href={place.mapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition-colors"
                            title="Ver en Google Maps"
                          >
                            <MapPin className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeletePlace(place.id)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Eliminar de la lista"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 2: PASTE & IMPORT */}
        {activeTab === 'import' && (
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {/* Batch Paste Textarea */}
            <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-white uppercase tracking-wider">
                  Pegar lista o enlaces de Google Maps en bloque
                </label>
                <span className="text-[10px] text-slate-400">1 por línea, CSV o enlaces</span>
              </div>
              <p className="text-xs text-slate-400 mb-2.5">
                Pega el texto de tu lista de Google Maps, nombres con dirección, enlaces o Google Takeout:
              </p>

              {/* Detection banner for Google Maps list links (e.g. maps.app.goo.gl or Cadiz list) */}
              {isGoogleMapsListLink(rawPastedText) && (
                <div className="mb-3 p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/10 border-2 border-amber-400/50 text-amber-200 text-xs shadow-lg space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold text-white text-xs sm:text-sm">
                        Detectado enlace de lista de Google Maps {rawPastedText.toLowerCase().includes('cadiz') ? '(«Cádiz · fernando»)' : ''}
                      </p>
                      <p className="text-slate-300 mt-1 text-[11px] leading-relaxed">
                        Por motivos de privacidad de Google, los enlaces compartidos de listas de Maps (<code className="text-amber-300 font-mono">maps.app.goo.gl</code>) son enlaces privados que no envían los nombres de los restaurantes a páginas web externas sin iniciar sesión en Google.
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-amber-500/20 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-300 font-medium">
                      ¿Son sitios de Cádiz? Carga 5 restaurantes emblemáticos gaditanos con 1 clic:
                    </span>
                    <button
                      type="button"
                      onClick={handleLoadCadizFavorites}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5 fill-current" />
                      <span>Cargar 5 sitios de Cádiz</span>
                    </button>
                  </div>
                </div>
              )}

              <textarea
                value={rawPastedText}
                onChange={(e) => setRawPastedText(e.target.value)}
                placeholder={`Pega aquí cualquier formato, por ejemplo:
1. Pizzería Da Mario, Calle Mayor 14 - Italiana (Horno de leña)
2. Asador Don Fernando, Gran Vía 32 - Carnes
3. Tokyo Sushi Bar, Paseo de la Habana 5
4. https://www.google.com/maps/place/La+Tagliatella/...
5. Taberna El Rinconcito, Plaza Mayor 8`}
                rows={5}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white font-mono placeholder:text-slate-600 focus:outline-none focus:border-emerald-400 resize-none mb-2.5"
              />

              {importNotice && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{importNotice}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleImportText}
                  disabled={!rawPastedText.trim()}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-40 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Importar Sitios a mi Lista</span>
                </button>

                {/* Upload File button */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  accept=".csv,.txt,.json,.geojson"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-colors cursor-pointer shrink-0"
                  title="Subir archivo CSV de Google Takeout o TXT"
                >
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span>Subir Archivo (.csv / .json)</span>
                </button>
              </div>
            </div>

            {/* Quick Add Form with Address */}
            <form onSubmit={handleAddSinglePlace} className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800">
              <label className="block text-xs font-bold text-emerald-400 uppercase tracking-wider mb-2">
                O añade un restaurante individual con su dirección
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre del restaurante *"
                  className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="📍 Dirección (ej: Calle Mayor 14)"
                  className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                <input
                  type="text"
                  value={newCuisine}
                  onChange={(e) => setNewCuisine(e.target.value)}
                  placeholder="Tipo cocina (ej: Italiana)"
                  className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
                <input
                  type="text"
                  value={newNote}
                  onChange={(e) => setNewNote(e.target.value)}
                  placeholder="Nota (ej: Especialidad horno de leña)"
                  className="bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>
              <button
                type="submit"
                disabled={!newName.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-40 text-emerald-300 font-bold text-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir a mi lista</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: HELP GUIDE */}
        {activeTab === 'help' && (
          <div className="flex-1 overflow-y-auto space-y-3.5 pr-1 text-slate-300 text-xs sm:text-sm">
            <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
              <h4 className="font-bold text-emerald-300 text-sm mb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-400" />
                Cómo extraer tu lista de sitios guardados en Google Maps:
              </h4>

              <ol className="space-y-3 list-decimal list-inside pl-1 text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Opción A - Compartir lista desde la App de Google Maps (Móvil)</strong>:
                  <p className="pl-4 mt-1 text-slate-400 text-xs">
                    Abre Google Maps en el móvil → toca en <strong>«Guardados»</strong> (icono de marcador) → abre tu lista (ej: <em>Favoritos</em> o <em>Restaurantes</em>) → toca en <strong>«Compartir»</strong> (o tres puntos ⋮) → copia el enlace o comparte a WhatsApp/Notas → Pega el texto o enlace en la pestaña <strong>«Pegar / Importar»</strong>.
                  </p>
                </li>
                <li>
                  <strong className="text-white">Opción B - Copiar y pegar nombres o enlaces sueltos</strong>:
                  <p className="pl-4 mt-1 text-slate-400 text-xs">
                    Puedes copiar los nombres de los sitios directamente o compartir los enlaces de Google Maps. Nuestro lector inteligente detecta automáticamente los nombres, direcciones, tipo de cocina y notas.
                  </p>
                </li>
                <li>
                  <strong className="text-white">Opción C - Google Takeout (Exportación completa de Google)</strong>:
                  <p className="pl-4 mt-1 text-slate-400 text-xs">
                    Entra en <code>takeout.google.com</code>, selecciona únicamente <em>«Maps (Mis lugares guardados)»</em> y descarga tu archivo <code>.csv</code> o <code>.json</code>. ¡Puedes subirlo directamente con el botón <strong>«Subir Archivo»</strong>!
                  </p>
                </li>
              </ol>
            </div>

            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-xs flex items-center gap-2.5">
              <Sparkles className="w-5 h-5 text-emerald-400 shrink-0" />
              <span>
                <strong>¡Super cómodo!</strong> Tu lista queda guardada en tu navegador con sus direcciones. Cada vez que vayas a comer con amigos, pulsas <strong>«Sortear 5 al azar»</strong> y las 5 cajas sorpresa se rellenan solas con sitios de tu Google Maps.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
