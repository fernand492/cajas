import React, { useState, useEffect } from 'react';
import { SurpriseGameData, FoodChoice, CreatedGameRecord } from '../types';
import { 
  createShortGame, 
  saveCreatedGameToHistory, 
  getCreatedGamesHistory,
  deleteCreatedGameFromHistory,
  getRecommendedShareOrigin,
  generateSelfContainedShareUrl,
  createTinyUrl
} from '../utils/shareUrl';
import QRCode from 'qrcode';
import { 
  Sparkles, 
  Send, 
  Copy, 
  Check, 
  MessageCircle, 
  Eye, 
  Wand2, 
  Utensils, 
  QrCode as QrIcon,
  X,
  AlertCircle,
  History,
  Trash2,
  ExternalLink,
  Link as LinkIcon,
  UserCheck,
  Zap,
  Share2,
  MapPin,
  Shuffle,
  ClipboardList,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { GoogleMapsManagerModal } from './GoogleMapsManagerModal';
import { 
  getSavedMapPlaces, 
  pickRandomFivePlaces,
  getCadizFivePlaces,
  addPlacesToSavedList,
  parseRawGoogleMapsText,
  isGoogleMapsListLink
} from '../utils/mapsParser';
import { bulkAddPlacesInFirestore } from '../utils/cloudStore';

interface CreatorFormProps {
  onGameCreated: (data: SurpriseGameData, shareUrl: string) => void;
  onPreview: (data: SurpriseGameData) => void;
  initialData?: SurpriseGameData | null;
}

const PRESET_COLLECTIONS = [
  {
    name: '🍔 Comida Informal',
    options: [
      { name: 'Hamburguesería La Parrilla', address: 'Gran Vía, 32', cuisine: 'Hamburguesas', note: 'Carne a la brasa con patatas y queso' },
      { name: 'Pizzería Napolitana', address: 'Calle Mayor, 14', cuisine: 'Comida Italiana', note: 'Horno de leña y tiramisú casero' },
      { name: 'Taquería Mexicana', address: 'Calle Fuencarral, 45', cuisine: 'Comida Mexicana', note: 'Nachos con guacamole y tacos al pastor' },
      { name: 'Restaurante Japonés', address: 'Paseo de la Castellana, 88', cuisine: 'Comida Japonesa', note: 'Sushi variado, ramen y gyozas' },
      { name: 'Bao & Street Food Asia', address: 'Calle San Bernardo, 19', cuisine: 'Asian Street Food', note: 'Baos al vapor y noodles salteados' },
    ],
  },
  {
    name: '🍷 Plan Especial',
    options: [
      { name: 'Restaurante Italiano con Encanto', address: 'Calle Claudio Coello, 24', cuisine: 'Pasta fresca y arroces', note: 'Ambiente acogedor y buen vino' },
      { name: 'Asador Tradicional de Brasa', address: 'Calle de Alcalá, 110', cuisine: 'Carnes a la brasa', note: 'Chuletón y pimientos de padrón' },
      { name: 'Restaurante de Cocina Creativa', address: 'Calle Velázquez, 52', cuisine: 'Cocina mediterránea', note: 'Platos selectos para compartir' },
      { name: 'Arrocería y Marisquería', address: 'Paseo Marítimo, 12', cuisine: 'Arroces y marisco', note: 'Arroz caldoso o paella de marisco' },
      { name: 'Bistró Gourmet de Autor', address: 'Calle Jorge Juan, 8', cuisine: 'Fusión contemporánea', note: 'Menú degustación y terraza climatizada' },
    ],
  },
  {
    name: '🍻 Tapeo y Cañas',
    options: [
      { name: 'Taberna El Tapeo Clásico', address: 'Plaza del Sol, 5', cuisine: 'Tapas españolas', note: 'Tortilla jugosa de patatas y croquetas' },
      { name: 'Cervecería de Barrio y Raciones', address: 'Calle Ponzano, 33', cuisine: 'Raciones variadas', note: 'Tablas de queso, jamón y embutidos' },
      { name: 'Marisquería y Freiduría', address: 'Calle Atocha, 60', cuisine: 'Pescadito frito', note: 'Calamares, gambas y chocos' },
      { name: 'Mesón Castellano', address: 'Calle Cuchilleros, 17', cuisine: 'Cocina casera', note: 'Pinchos variados y terraza' },
      { name: 'Bodega de Vinos y Montaditos', address: 'Calle Argumosa, 22', cuisine: 'Montaditos y vermú', note: 'Vermú de grifo y tostas calientes' },
    ],
  },
  {
    name: '🐟 Tapeo en Cádiz',
    options: [
      { name: 'Taberna Casa Manteca', address: 'Calle Corralón de los Carros, 66', cuisine: 'Tapas Gaditanas & Embutidos', note: 'Chicharrones y papelones de queso' },
      { name: 'El Faro de Cádiz', address: 'Calle San Félix, 15', cuisine: 'Pescados y Mariscos', note: 'Tortillitas de camarones crujientes' },
      { name: 'Freiduría Las Flores', address: 'Plaza Topete, 4', cuisine: 'Freiduría Gaditana', note: 'Pescadito frito y cazón en adobo' },
      { name: 'Taberna La Sorpresa', address: 'Calle Arbolí, 4', cuisine: 'Atún Rojo & Vinos', note: 'Mojama y tostas de atún de almadraba' },
      { name: 'Bar El Tío de la Tiza', address: 'Plaza del Tío de la Tiza, 12', cuisine: 'Terraza Gaditana', note: 'Caballas con piriñaca en La Viña' },
    ],
  },
];

const THEME_ACCENTS = [
  { border: 'border-rose-500/40 focus-within:border-rose-400', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/30', num: '1', color: 'text-rose-400' },
  { border: 'border-emerald-500/40 focus-within:border-emerald-400', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30', num: '2', color: 'text-emerald-400' },
  { border: 'border-purple-500/40 focus-within:border-purple-400', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30', num: '3', color: 'text-purple-400' },
  { border: 'border-amber-500/40 focus-within:border-amber-400', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30', num: '4', color: 'text-amber-400' },
  { border: 'border-blue-500/40 focus-within:border-blue-400', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/30', num: '5', color: 'text-blue-400' },
];

export const CreatorForm: React.FC<CreatorFormProps> = ({
  onGameCreated,
  onPreview,
  initialData,
}) => {
  const [title, setTitle] = useState(initialData?.title || '¿Dónde comemos hoy?');
  const [creatorName, setCreatorName] = useState(initialData?.creatorName || '');
  const [options, setOptions] = useState<FoodChoice[]>(
    initialData?.options || [
      { id: '1', name: '', address: '', cuisine: '', note: '' },
      { id: '2', name: '', address: '', cuisine: '', note: '' },
      { id: '3', name: '', address: '', cuisine: '', note: '' },
      { id: '4', name: '', address: '', cuisine: '', note: '' },
      { id: '5', name: '', address: '', cuisine: '', note: '' },
    ]
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Generated Link state
  const [generatedUrl, setGeneratedUrl] = useState<string | null>(null);
  const [shortCode, setShortCode] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [createdGame, setCreatedGame] = useState<SurpriseGameData | null>(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedHistoryId, setCopiedHistoryId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [history, setHistory] = useState<CreatedGameRecord[]>([]);
  const [customSlug, setCustomSlug] = useState('');
  const [tinyUrl, setTinyUrl] = useState<string | null>(null);
  const [isGeneratingTinyUrl, setIsGeneratingTinyUrl] = useState(false);
  const [copiedTinyUrl, setCopiedTinyUrl] = useState(false);
  const domainInfo = getRecommendedShareOrigin();
  const [usePublicDomain, setUsePublicDomain] = useState(domainInfo.isDevDomain);

  const handleGenerateTinyUrl = async () => {
    if (!generatedUrl) return;
    setIsGeneratingTinyUrl(true);
    try {
      const mini = await createTinyUrl(generatedUrl);
      if (mini) {
        setTinyUrl(mini);
      }
    } catch {
      // ignore
    } finally {
      setIsGeneratingTinyUrl(false);
    }
  };

  const switchDomain = async (isPublic: boolean) => {
    setUsePublicDomain(isPublic);
    if (!createdGame) return;
    const newUrl = generateSelfContainedShareUrl(createdGame, isPublic);
    setGeneratedUrl(newUrl);
    try {
      const qr = await QRCode.toDataURL(newUrl, { width: 280, margin: 2, color: { dark: '#090a15', light: '#ffffff' } });
      setQrDataUrl(qr);
    } catch {
      // ignore
    }
  };

  const [showMapsModal, setShowMapsModal] = useState(false);
  const [mapsSuccessToast, setMapsSuccessToast] = useState<string | null>(null);

  const handleApplyFromMaps = (chosenPlaces: FoodChoice[]) => {
    setOptions(chosenPlaces);
    setErrorMsg(null);
    setMapsSuccessToast(`¡${chosenPlaces.length} sitios de Google Maps cargados con éxito en las cajas!`);
    setTimeout(() => setMapsSuccessToast(null), 3500);
  };

  const handleDirectRandomPickFromMaps = () => {
    const saved = getSavedMapPlaces();
    if (saved.length < 2) {
      setShowMapsModal(true);
      return;
    }
    const picked = pickRandomFivePlaces(saved);
    if (picked) {
      handleApplyFromMaps(picked);
    }
  };

  const [showQuickPaste, setShowQuickPaste] = useState(true);
  const [pastedText, setPastedText] = useState('');
  const [pasteNotice, setPasteNotice] = useState<{ type: 'info' | 'success' | 'warn'; message: string } | null>(null);

  const handleLoadCadizPlaces = () => {
    const cadizChoices = getCadizFivePlaces();
    setOptions(cadizChoices);
    setErrorMsg(null);
    setMapsSuccessToast('¡Cargados los 5 mejores sitios de Cádiz con sus direcciones!');
    setTimeout(() => setMapsSuccessToast(null), 3500);
  };

  const handleApplyPastedList = () => {
    if (!pastedText.trim()) {
      setPasteNotice({ type: 'warn', message: 'Escribe o pega primero la lista de restaurantes en el recuadro.' });
      return;
    }

    const parsed = parseRawGoogleMapsText(pastedText);
    if (parsed.length === 0) {
      setPasteNotice({ 
        type: 'warn', 
        message: 'No pudimos reconocer nombres de sitios. Escribe al menos el nombre de cada sitio (uno por línea o separados por coma).' 
      });
      return;
    }

    const addedCount = addPlacesToSavedList(parsed);
    bulkAddPlacesInFirestore(parsed).catch(() => {});
    const count = Math.min(5, parsed.length);
    const chosen = parsed.slice(0, count);

    const newOptions: FoodChoice[] = [];
    for (let i = 0; i < 5; i++) {
      if (i < chosen.length) {
        newOptions.push({
          id: String(i + 1),
          name: chosen[i].name,
          address: chosen[i].address,
          cuisine: chosen[i].cuisine,
          note: chosen[i].note,
          mapsUrl: chosen[i].mapsUrl,
        });
      } else {
        newOptions.push(options[i] || { id: String(i + 1), name: '', address: '', cuisine: '', note: '' });
      }
    }

    setOptions(newOptions);
    setErrorMsg(null);
    setPasteNotice({ 
      type: 'success', 
      message: `¡${chosen.length} sitios colocados en las cajas!${addedCount > 0 ? ` Además se guardaron ${addedCount} en tu lista de Maps.` : ''}` 
    });
    setMapsSuccessToast(`¡${chosen.length} sitios de tu lista colocados en las cajas con sus direcciones!`);
    setTimeout(() => setMapsSuccessToast(null), 3500);
  };

  const handleRandomPickFromPasted = () => {
    if (!pastedText.trim()) return;
    const parsed = parseRawGoogleMapsText(pastedText);
    if (parsed.length < 2) {
      setPasteNotice({ type: 'warn', message: 'Pega al menos 2 restaurantes para poder sortear.' });
      return;
    }

    addPlacesToSavedList(parsed);
    bulkAddPlacesInFirestore(parsed).catch(() => {});
    const shuffled = [...parsed].sort(() => 0.5 - Math.random());
    const count = Math.min(5, shuffled.length);
    const chosen = shuffled.slice(0, count);

    const newOptions: FoodChoice[] = [];
    for (let i = 0; i < 5; i++) {
      if (i < chosen.length) {
        newOptions.push({
          id: String(i + 1),
          name: chosen[i].name,
          address: chosen[i].address,
          cuisine: chosen[i].cuisine,
          note: chosen[i].note,
          mapsUrl: chosen[i].mapsUrl,
        });
      } else {
        newOptions.push(options[i] || { id: String(i + 1), name: '', address: '', cuisine: '', note: '' });
      }
    }

    setOptions(newOptions);
    setErrorMsg(null);
    setPasteNotice({ 
      type: 'success', 
      message: `¡5 sitios sorteados al azar de entre los ${parsed.length} de tu texto!` 
    });
    setMapsSuccessToast('¡5 sitios sorteados al azar y asignados a las cajas!');
    setTimeout(() => setMapsSuccessToast(null), 3500);
  };

  useEffect(() => {
    setHistory(getCreatedGamesHistory());
  }, []);

  const handleOptionChange = (index: number, field: keyof FoodChoice, value: string) => {
    setOptions(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
    setErrorMsg(null);
  };

  const applyPreset = (presetIndex: number) => {
    const preset = PRESET_COLLECTIONS[presetIndex];
    if (!preset) return;
    setOptions(
      preset.options.map((opt, i) => ({
        id: String(i + 1),
        name: opt.name,
        address: opt.address,
        cuisine: opt.cuisine,
        note: opt.note,
      }))
    );
    setErrorMsg(null);
  };

  const handleGenerateLink = async (e: React.FormEvent) => {
    e.preventDefault();

    // Validate that all options have names
    const emptySlot = options.findIndex(opt => !opt.name.trim());
    if (emptySlot !== -1) {
      setErrorMsg(`Por favor escribe el nombre del sitio para la Caja #${emptySlot + 1}`);
      return;
    }

    setIsGenerating(true);
    setErrorMsg(null);

    try {
      const gameId = `box_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const finalData: SurpriseGameData = {
        id: gameId,
        title: title.trim() || '¿Dónde comemos hoy?',
        creatorName: creatorName.trim(),
        options: options.map(o => ({
          ...o,
          name: o.name.trim(),
          address: o.address?.trim() || undefined,
          cuisine: o.cuisine?.trim() || undefined,
          note: o.note?.trim() || undefined,
        })),
        createdAt: Date.now(),
      };

      // Call API to create short link with public domain and custom slug
      const { code, shareUrl, tinyUrl: generatedTiny } = await createShortGame(finalData, usePublicDomain, customSlug.trim() || undefined);

      setShortCode(code);
      setCreatedGame(finalData);
      setGeneratedUrl(shareUrl);
      setTinyUrl(generatedTiny || null);
      setShowShareModal(true);

      // Save to creator's local history
      const record: CreatedGameRecord = {
        id: finalData.id,
        title: finalData.title,
        creatorName: finalData.creatorName,
        places: finalData.options.map(o => o.name),
        createdAt: finalData.createdAt,
        shareUrl: shareUrl,
      };
      saveCreatedGameToHistory(record);
      setHistory(getCreatedGamesHistory());

      // Generate QR Code
      try {
        const qr = await QRCode.toDataURL(shareUrl, { width: 280, margin: 2, color: { dark: '#090a15', light: '#ffffff' } });
        setQrDataUrl(qr);
      } catch (err) {
        console.error('Error generating QR', err);
      }

      onGameCreated(finalData, shareUrl);
    } catch (err) {
      setErrorMsg('No se pudo generar el enlace. Por favor inténtalo de nuevo.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleCopyLink = async (urlToCopy?: string) => {
    const target = urlToCopy || generatedUrl;
    if (!target) return;
    try {
      await navigator.clipboard.writeText(target);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  const handleCopyHistory = async (record: CreatedGameRecord) => {
    try {
      await navigator.clipboard.writeText(record.shareUrl);
      setCopiedHistoryId(record.id);
      setTimeout(() => setCopiedHistoryId(null), 2500);
    } catch {
      // fallback
    }
  };

  const handleDeleteHistory = (id: string) => {
    deleteCreatedGameFromHistory(id);
    setHistory(getCreatedGamesHistory());
  };

  const handleWhatsAppSend = (customUrl?: string, customAuthor?: string) => {
    const url = customUrl || generatedUrl;
    if (!url) return;
    const author = customAuthor || (creatorName ? `Hola, ${creatorName} te ha dejado` : '¡Hola! Te he dejado');
    const text = encodeURIComponent(
      `🎁 ${author} 5 cajas sorpresa para elegir dónde comemos.\n\n👉 Pulsa en este enlace (sin registrarte ni nada):\n${url}\n\n⚠️ ¡Ojo! Solo puedes abrir UNA sola caja y no se puede cambiar.`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  // Native Web Share API integration
  const handleWebShare = async (customUrl?: string, customTitle?: string, customAuthor?: string) => {
    const url = customUrl || generatedUrl;
    if (!url) return;

    const author = customAuthor || (creatorName ? `${creatorName} te invita` : 'Te han invitado');
    const titleText = customTitle || createdGame?.title || '¿Dónde comemos hoy?';
    const messageText = `🎁 ${author} a elegir dónde comer entre 5 cajas sorpresa. ¡Entra y abre una (sin registro)!`;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: titleText,
          text: messageText,
          url: url,
        });
        return;
      } catch (err: unknown) {
        if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
          // User dismissed the native share sheet
          return;
        }
        console.warn('Web Share API error, using WhatsApp fallback', err);
      }
    }

    // Fallback directly to WhatsApp if Web Share API is unsupported or errors
    handleWhatsAppSend(url, author);
  };

  const handleDirectPreview = () => {
    const emptySlot = options.findIndex(opt => !opt.name.trim());
    if (emptySlot !== -1) {
      setErrorMsg(`Por favor escribe el nombre para la Caja #${emptySlot + 1}`);
      return;
    }

    const previewData: SurpriseGameData = {
      id: `preview_${Date.now()}`,
      title: title.trim() || '¿Dónde comemos hoy?',
      creatorName: creatorName.trim(),
      options: options.map(o => ({
        ...o,
        name: o.name.trim(),
        address: o.address?.trim() || undefined,
        cuisine: o.cuisine?.trim() || undefined,
        note: o.note?.trim() || undefined,
      })),
      createdAt: Date.now(),
    };
    onPreview(previewData);
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 py-8">
      {/* Hero title */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs sm:text-sm font-bold tracking-wide uppercase mb-3 shadow-md">
          <Sparkles className="w-4 h-4 text-amber-400" />
          Enlace Corto y Sin Registro
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-white tracking-tight drop-shadow-md">
          Elige 5 sitios para comer y genera tu enlace corto
        </h1>
        <p className="text-slate-300 text-sm sm:text-base mt-2.5 max-w-xl mx-auto">
          Escribe tus 5 restaurantes con su dirección. La persona que lo reciba <strong className="text-emerald-400 font-bold">no tiene que registrarse</strong>, verá las 5 cajas <span className="text-amber-300 font-semibold">desordenadas al azar</span> y solo podrá pulsar una <span className="text-rose-300 font-semibold">sin opción a volver a elegir</span>.
        </p>

        {/* Feature badges */}
        <div className="flex flex-wrap items-center justify-center gap-3 mt-4 text-xs font-semibold text-slate-300">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700">
            <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
            100% Sin registro
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700">
            <Zap className="w-3.5 h-3.5 text-amber-400" />
            Enlace ultra corto
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 border border-slate-700">
            <Sparkles className="w-3.5 h-3.5 text-rose-400" />
            5 Cajas al azar
          </span>
        </div>
      </div>

      {/* Google Maps list integration banner */}
      <div className="mb-6 p-4 rounded-3xl bg-gradient-to-r from-emerald-950/60 via-slate-900/90 to-amber-950/60 border-2 border-emerald-500/40 backdrop-blur-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center font-bold shadow-md shadow-emerald-950/50 shrink-0">
            <MapPin className="w-6 h-6 text-slate-950" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-black text-white">
                ¿Tienes sitios guardados en Google Maps?
              </h3>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                Maps
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Importa tu lista de restaurantes guardados, pega enlaces o nombres y sortea 5 al azar con 1 clic.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowMapsModal(true)}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black text-xs sm:text-sm shadow-md transition-all transform hover:-translate-y-0.5 active:translate-y-0 cursor-pointer shrink-0"
        >
          <MapPin className="w-4 h-4 fill-current" />
          <span>Abrir mi lista de Google Maps</span>
        </button>
      </div>

      {/* Success Notification if places applied */}
      {mapsSuccessToast && (
        <div className="mb-6 p-3.5 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs sm:text-sm flex items-center gap-2.5 shadow-lg animate-fade-in">
          <Check className="w-5 h-5 text-emerald-400 shrink-0 stroke-[3]" />
          <span><strong>¡Listo!</strong> {mapsSuccessToast}</span>
        </div>
      )}

      {/* Quick preset buttons */}
      <div className="mb-6 p-4 rounded-2xl bg-slate-900/60 border border-slate-800 backdrop-blur-md">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-2.5">
          <Wand2 className="w-3.5 h-3.5 text-amber-400" />
          <span>Inspiración rápida con un clic:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PRESET_COLLECTIONS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => applyPreset(idx)}
              className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 border border-slate-700/60 transition-colors cursor-pointer"
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Main Configuration Form */}
      <form onSubmit={handleGenerateLink} className="space-y-6">
        {/* Event Title & Creator Name */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-4">
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Pregunta o Título del Plan
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="¿Dónde comemos hoy?"
              className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-amber-400 transition-colors"
              maxLength={60}
            />
          </div>

          <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-4">
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Tu Nombre (Opcional)
            </label>
            <input
              type="text"
              value={creatorName}
              onChange={(e) => setCreatorName(e.target.value)}
              placeholder="Ej: Fernando"
              className="w-full bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-amber-400 transition-colors"
              maxLength={30}
            />
          </div>
        </div>

        {/* Custom Slug input (e.g. donde-comemos) */}
        <div className="bg-slate-900/80 border border-slate-800/80 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider">
              Enlace Corto Personalizado (Opcional)
            </label>
            <span className="text-[11px] text-amber-400 font-semibold">
              Opcional
            </span>
          </div>
          <div className="flex items-center gap-2 bg-slate-950/70 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-slate-300 focus-within:border-amber-400">
            <span className="text-slate-500 font-mono text-xs select-none">.../</span>
            <input
              type="text"
              value={customSlug}
              onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
              placeholder="ej: cena-viernes, cumple-marta (opcional)"
              className="w-full bg-transparent text-white font-mono text-xs sm:text-sm focus:outline-none placeholder:text-slate-600"
              maxLength={25}
            />
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            Si lo dejas vacío, se creará un código corto único (ej. <span className="text-amber-300 font-mono">/c=k7m2x9</span>) sin choques ni duplicados.
          </p>
        </div>

        {/* Quick Paste & Cádiz Direct Import Section */}
        <div className="bg-slate-900/90 border-2 border-emerald-500/50 rounded-2xl p-4 sm:p-5 shadow-xl backdrop-blur-md">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-bold shrink-0">
                <ClipboardList className="w-5 h-5 text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                  <span>Pegar lista de sitios de Cádiz / Google Maps</span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 px-2 py-0.5 rounded-full font-mono uppercase">
                    1 Clic
                  </span>
                </h3>
                <p className="text-xs text-slate-300">
                  Escribe o pega tus restaurantes con su calle para rellenar las 5 cajas de golpe.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleLoadCadizPlaces}
                className="text-xs font-bold px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 text-amber-300 border border-amber-500/40 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Cargar automáticamente 5 sitios famosos de Cádiz con sus direcciones"
              >
                <span>🐟 Cargar 5 sitios de Cádiz</span>
              </button>
              <button
                type="button"
                onClick={() => setShowQuickPaste(prev => !prev)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Alternar panel"
              >
                {showQuickPaste ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4 text-emerald-400" />}
              </button>
            </div>
          </div>

          {showQuickPaste && (
            <div className="space-y-3 pt-1 border-t border-slate-800/80">
              <textarea
                value={pastedText}
                onChange={(e) => {
                  setPastedText(e.target.value);
                  setPasteNotice(null);
                }}
                rows={4}
                placeholder={`Escribe o pega aquí tus sitios, por ejemplo:\nTaberna Casa Manteca, Calle Corralón de los Carros 66\nEl Faro de Cádiz, Calle San Félix 15\nFreiduría Las Flores, Plaza Topete 4\nTaberna La Sorpresa, Calle Arbolí 4\nBar El Tío de la Tiza, Plaza del Tío de la Tiza 12`}
                className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl p-3 text-white text-xs sm:text-sm font-mono placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 transition-colors"
              />

              {/* Informative alert if the user pastes the shared list link */}
              {pastedText && (isGoogleMapsListLink(pastedText) || /cadiz\s*·\s*fernando/i.test(pastedText)) && (
                <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-amber-300">
                      Has pegado un enlace de lista de Google Maps ({pastedText.includes('fernando') ? 'Cadiz · fernando peralta' : 'Lista compartida'}):
                    </p>
                    <p className="text-slate-300">
                      Google Maps protege las listas privadas de usuario con contraseña y no permite su descarga directa a aplicaciones externas. Para usarlas, copia y pega los nombres de tus restaurantes (uno por línea o con su calle) en el recuadro, o pulsa <strong className="text-amber-300 cursor-pointer underline" onClick={handleLoadCadizPlaces}>«Cargar 5 sitios de Cádiz»</strong> para autocompletar Casa Manteca, El Faro, Las Flores, La Sorpresa y El Tío de la Tiza.
                    </p>
                  </div>
                </div>
              )}

              {pasteNotice && (
                <div className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                  pasteNotice.type === 'success' ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40' :
                  pasteNotice.type === 'warn' ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' :
                  'bg-slate-800 text-slate-300'
                }`}>
                  <span>{pasteNotice.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleApplyPastedList}
                    className="text-xs font-bold px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Rellenar las 5 Cajas con esta lista</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleRandomPickFromPasted}
                    disabled={!pastedText.trim()}
                    className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-300 hover:text-white border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5 text-amber-400" />
                    <span>Sortear 5 al azar</span>
                  </button>
                </div>

                {pastedText && (
                  <button
                    type="button"
                    onClick={() => {
                      setPastedText('');
                      setPasteNotice(null);
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 px-2.5 py-1.5 cursor-pointer"
                  >
                    Limpiar texto
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* The 5 Surprise Options */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <Utensils className="w-4 h-4 text-amber-400" />
              <span>Los 5 Sitios para Comer</span>
              <span className="text-[11px] text-amber-400 font-normal lowercase tracking-normal hidden md:inline">
                (se mezclarán al azar)
              </span>
            </h2>

            {/* Google Maps Quick Actions */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleDirectRandomPickFromMaps}
                className="text-xs font-bold px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                title="Rellena las 5 cajas con 5 sitios al azar de tu lista de Google Maps"
              >
                <Shuffle className="w-3.5 h-3.5 text-emerald-400" />
                <span>Sortear 5 de mi Maps</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMapsModal(true)}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                title="Ver, editar o importar lista de sitios de Google Maps"
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                <span>Mi Lista Maps</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {options.map((opt, index) => {
              const theme = THEME_ACCENTS[index % THEME_ACCENTS.length];
              return (
                <div
                  key={index}
                  className={`bg-slate-900/90 border ${theme.border} rounded-2xl p-4 shadow-lg backdrop-blur-md transition-all duration-200`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${theme.badge}`}>
                      Opción #{theme.num}
                    </span>
                    <span className="text-xs text-slate-400 font-medium">
                      Caja Secreta
                    </span>
                  </div>

                  {/* Place Name (required) */}
                  <div className="mb-2">
                    <input
                      type="text"
                      value={opt.name}
                      onChange={(e) => handleOptionChange(index, 'name', e.target.value)}
                      placeholder={`Ej: ${
                        index === 0
                          ? 'Taberna Casa Manteca'
                          : index === 1
                          ? 'El Faro de Cádiz'
                          : index === 2
                          ? 'Freiduría Las Flores'
                          : index === 3
                          ? 'Taberna La Sorpresa'
                          : 'Bar El Tío de la Tiza'
                      }`}
                      className="w-full bg-slate-950/80 border border-slate-700/80 rounded-xl px-3.5 py-2 text-white font-medium text-sm placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-amber-400 transition-all"
                      maxLength={50}
                    />
                  </div>

                  {/* Address input */}
                  <div className="mb-2">
                    <input
                      type="text"
                      value={opt.address || ''}
                      onChange={(e) => handleOptionChange(index, 'address', e.target.value)}
                      placeholder="📍 Dirección (ej: Calle Mayor, 14)"
                      className="w-full bg-slate-950/70 border border-slate-800 rounded-xl px-3 py-1.5 text-slate-200 text-xs placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                      maxLength={70}
                    />
                  </div>

                  {/* Cuisine / Details (optional) */}
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={opt.cuisine || ''}
                      onChange={(e) => handleOptionChange(index, 'cuisine', e.target.value)}
                      placeholder="Tipo (ej: Tapas)"
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-300 text-xs placeholder:text-slate-600 focus:outline-none focus:border-slate-600"
                      maxLength={30}
                    />
                    <input
                      type="text"
                      value={opt.note || ''}
                      onChange={(e) => handleOptionChange(index, 'note', e.target.value)}
                      placeholder="Nota (ej: Terraza)"
                      className="w-full bg-slate-950/60 border border-slate-800 rounded-lg px-2.5 py-1.5 text-slate-300 text-xs placeholder:text-slate-600 focus:outline-none focus:border-slate-600"
                      maxLength={40}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Error message */}
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-300 text-sm flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={isGenerating}
            className="w-full sm:flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-rose-500 to-orange-500 hover:from-amber-400 hover:via-rose-400 hover:to-orange-400 disabled:opacity-50 text-slate-950 font-black text-base shadow-xl shadow-rose-950/50 transform hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
          >
            {isGenerating ? (
              <>
                <div className="w-5 h-5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                <span>Generando Enlace Corto...</span>
              </>
            ) : (
              <>
                <LinkIcon className="w-5 h-5" />
                <span>Generar Enlace Corto (Sin Registro)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDirectPreview}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-4 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm border border-slate-700 transition-colors cursor-pointer"
          >
            <Eye className="w-4 h-4 text-amber-400" />
            <span>Vista Previa</span>
          </button>
        </div>
      </form>

      {/* Creator History of Generated Links */}
      {history.length > 0 && (
        <div className="mt-12 pt-8 border-t border-slate-800/80">
          <div className="flex items-center gap-2 mb-4 text-slate-300 font-bold text-sm">
            <History className="w-4 h-4 text-amber-400" />
            <span>Tus Enlaces Generados Anteriormente</span>
          </div>

          <div className="space-y-3">
            {history.map((record) => (
              <div
                key={record.id}
                className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-slate-700 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-sm truncate">{record.title}</span>
                    {record.creatorName && (
                      <span className="text-xs text-slate-400">({record.creatorName})</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate mt-0.5">
                    {record.places.join(' · ')}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {new Date(record.createdAt).toLocaleDateString()} a las {new Date(record.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button
                    type="button"
                    onClick={() => handleWebShare(record.shareUrl, record.title, record.creatorName)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-xs font-semibold transition-colors cursor-pointer"
                    title="Compartir en WhatsApp o redes"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Compartir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyHistory(record)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/10 hover:bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {copiedHistoryId === record.id ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedHistoryId === record.id ? '¡Copiado!' : 'Copiar'}</span>
                  </button>

                  <a
                    href={record.shareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
                    title="Abrir enlace"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>

                  <button
                    type="button"
                    onClick={() => handleDeleteHistory(record.id)}
                    className="p-1.5 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                    title="Eliminar de la lista"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Share Modal Dialog */}
      {showShareModal && generatedUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="relative w-full max-w-lg bg-slate-900 border-2 border-amber-500/40 rounded-3xl p-6 sm:p-7 shadow-2xl overflow-hidden">
            {/* Close button */}
            <button
              onClick={() => setShowShareModal(false)}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/60 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="text-center mb-5">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-amber-400 to-rose-500 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/30 mb-3">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="text-2xl font-black text-white">
                ¡Enlace Corto Listo!
              </h3>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold mt-1">
                <UserCheck className="w-3.5 h-3.5" />
                <span>Tu amigo entra directo · Sin registrarse</span>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 mt-2 max-w-sm mx-auto">
                Al abrirlo, verá las 5 cajas desordenadas al azar y solo podrá elegir una (o pedir una segunda oportunidad).
              </p>
            </div>

            {/* Copyable Link Box */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Enlace Corto
                </label>
                {shortCode && (
                  <span className="text-[11px] font-mono font-bold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded">
                    Código: {shortCode}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 p-1.5 bg-slate-950 rounded-2xl border border-slate-800">
                <input
                  type="text"
                  readOnly
                  value={generatedUrl}
                  className="bg-transparent text-xs sm:text-sm text-slate-200 font-mono px-3 w-full focus:outline-none select-all truncate"
                />
                <button
                  type="button"
                  onClick={() => handleCopyLink()}
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer shrink-0 ${
                    copied
                      ? 'bg-emerald-500 text-white'
                      : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  }`}
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? '¡Copiado!' : 'Copiar'}</span>
                </button>
              </div>
            </div>

            {/* TinyURL Generator Option */}
            <div className="mb-4 p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-left">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Enlace Mini Ultra Corto (tinyurl.com)
                </span>
                {!tinyUrl && (
                  <button
                    type="button"
                    onClick={handleGenerateTinyUrl}
                    disabled={isGeneratingTinyUrl}
                    className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isGeneratingTinyUrl ? 'Acortando...' : '🪄 Crear enlace mini'}
                  </button>
                )}
              </div>
              {tinyUrl ? (
                <div className="flex items-center gap-2 mt-2 p-1.5 bg-slate-900 rounded-xl border border-amber-400/30">
                  <span className="text-emerald-400 text-xs font-mono font-bold px-2 truncate flex-1">
                    {tinyUrl}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(tinyUrl);
                      setCopiedTinyUrl(true);
                      setTimeout(() => setCopiedTinyUrl(false), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs cursor-pointer shrink-0"
                  >
                    {copiedTinyUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTinyUrl ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWhatsAppSend(tinyUrl)}
                    className="p-1.5 rounded-lg bg-[#25D366] hover:bg-[#20ba5a] text-white cursor-pointer"
                    title="Enviar este enlace por WhatsApp"
                  >
                    <MessageCircle className="w-4 h-4 fill-current" />
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Si quieres una dirección aún más corta para WhatsApp (tipo <code className="text-amber-300 font-mono">tinyurl.com/...</code>), pulsa en <strong>Crear enlace mini</strong>.
                </p>
              )}
            </div>

            {/* Troubleshooting & Domain Selector for WhatsApp */}
            <div className="mb-4 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-left">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  ¿Por qué no se abría en WhatsApp?
                </span>
                <span className="text-[10px] bg-amber-400/20 text-amber-300 px-2 py-0.5 rounded font-bold shrink-0">
                  Importante
                </span>
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed mb-2.5">
                En AI Studio, el enlace <strong>ais-dev</strong> es tu entorno privado de desarrollo y requiere tu cuenta de Google. Para que un amigo pueda abrirlo en su móvil sin registrarse, debe abrir la <strong>URL Pública (ais-pre)</strong>.
              </p>

              <div className="flex items-center gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => switchDomain(true)}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    usePublicDomain
                      ? 'bg-emerald-500 text-white shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  ✓ URL Pública (ais-pre)
                </button>
                <button
                  type="button"
                  onClick={() => switchDomain(false)}
                  className={`flex-1 py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    !usePublicDomain
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  URL Dev actual
                </button>
              </div>

              <div className="text-[10.5px] text-amber-200/90 bg-amber-950/40 p-2 rounded-xl border border-amber-500/20">
                👉 <strong>Paso clave en AI Studio:</strong> Pulsa el botón <strong>«Share» (Compartir)</strong> arriba a la derecha en la barra de AI Studio para activar la URL pública para tus amigos.
              </div>
            </div>

            {/* Quick Share Buttons */}
            <div className="space-y-2.5 mb-5">
              {/* Primary 1-Click Share Button using Web Share API */}
              <button
                type="button"
                onClick={() => handleWebShare()}
                className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-green-600 hover:from-emerald-400 hover:via-teal-400 hover:to-green-500 text-white font-extrabold text-sm sm:text-base shadow-lg shadow-emerald-950/40 transform hover:-translate-y-0.5 active:translate-y-0 transition-all cursor-pointer"
              >
                <Share2 className="w-5 h-5 shrink-0" />
                <span>Compartir en WhatsApp o Redes Sociales</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleWhatsAppSend()}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 text-[#25D366] border border-[#25D366]/40 font-bold text-xs transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-current shrink-0" />
                  <span>Solo WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowShareModal(false);
                    if (createdGame) onPreview(createdGame);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-colors cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Vista Previa</span>
                </button>
              </div>
            </div>

            {/* QR Code */}
            {qrDataUrl && (
              <div className="pt-3 border-t border-slate-800/80 flex flex-col items-center">
                <div className="flex items-center gap-1.5 text-xs text-slate-400 mb-2 font-medium">
                  <QrIcon className="w-3.5 h-3.5 text-amber-400" />
                  <span>O escanéalo con el móvil:</span>
                </div>
                <div className="p-2.5 bg-white rounded-2xl shadow-md">
                  <img src={qrDataUrl} alt="QR Code" className="w-28 h-28 block" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Google Maps Saved Places Manager Modal */}
      <GoogleMapsManagerModal
        isOpen={showMapsModal}
        onClose={() => setShowMapsModal(false)}
        onApplyPlaces={handleApplyFromMaps}
      />
    </div>
  );
};
