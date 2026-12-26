import React, { useState, useEffect } from 'react';
import { SurpriseGameData, FoodChoice } from '../types';
import { MysteryBox } from './MysteryBox';
import { 
  getSavedSelection, 
  saveSelection, 
  getOrSetShuffledOrder,
  generateSelfContainedShareUrl,
  createShortGame,
  getRecommendedShareOrigin,
  LockedSelection 
} from '../utils/shareUrl';
import { RestaurantGoogleMap } from './RestaurantGoogleMap';
import { playShakeSuspense, playRevealFanfare, toggleMute, getMuteState } from '../utils/sound';
import { fireCelebration } from '../utils/confetti';
import { 
  Volume2, 
  VolumeX, 
  Sparkles, 
  Lock, 
  MapPin, 
  MessageCircle, 
  UtensilsCrossed, 
  Share2, 
  Check, 
  Gift,
  Shuffle,
  Database,
  ExternalLink,
  ChevronRight,
  ShieldCheck,
  Star,
  RotateCcw
} from 'lucide-react';
import { getReviewForPlace, getAuthoritativeReview, getReviewCount, subscribeToReviews } from '../utils/reviewsService';

interface GameViewProps {
  gameData: SurpriseGameData;
  isRecipientMode?: boolean;
  isAdmin?: boolean;
  onGoToCreator?: () => void;
  onNewDraw?: () => void;
  onOpenRestaurantManager?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenRateModal?: (place?: FoodChoice | null) => void;
  onOpenedPlacesChange?: (places: FoodChoice[]) => void;
  isCreatorPreview?: boolean;
}

interface BoxItem {
  id: string;
  originalIndex: number;
  themeIndex: number;
  option: FoodChoice;
}

export const GameView: React.FC<GameViewProps> = ({
  gameData,
  isRecipientMode = false,
  isAdmin = false,
  onGoToCreator,
  onNewDraw,
  onOpenRestaurantManager,
  onOpenAdminPanel,
  onOpenRateModal,
  onOpenedPlacesChange,
  isCreatorPreview = false,
}) => {
  const [boxes, setBoxes] = useState<BoxItem[]>([]);
  const [openingBoxIndex, setOpeningBoxIndex] = useState<number | null>(null);
  const [openedBoxIndices, setOpenedBoxIndices] = useState<number[]>([]);
  const [isSecondChanceMode, setIsSecondChanceMode] = useState<boolean>(false);
  const [lockedTimestamp, setLockedTimestamp] = useState<number | null>(null);
  const [isMuted, setIsMuted] = useState<boolean>(getMuteState());
  const [copiedShare, setCopiedShare] = useState(false);
  const [isPreLocked, setIsPreLocked] = useState(false);
  const [activeWinnerIndex, setActiveWinnerIndex] = useState<number | null>(null);
  const [showMapOnWinner, setShowMapOnWinner] = useState(false);
  const [showMapOnComparison, setShowMapOnComparison] = useState(false);
  const [, setReviewsRev] = useState(0);

  // Subscribe to review updates so scores & notes refresh in real-time
  useEffect(() => {
    return subscribeToReviews(() => {
      setReviewsRev(prev => prev + 1);
    });
  }, []);

  const drawSignature = `${gameData.id}::${(gameData.options || []).map(o => o.name).join('|')}`;

  // Initialize and randomize boxes (shuffled with persistent seed per gameId)
  useEffect(() => {
    const saved = getSavedSelection(gameData.id);

    const rawItems: BoxItem[] = gameData.options.map((opt, idx) => ({
      id: opt.id || `opt-${idx}`,
      originalIndex: idx,
      themeIndex: idx,
      option: opt,
    }));

    const count = gameData.options.length || 5;
    const shuffledIndices = getOrSetShuffledOrder(gameData.id, count);
    const shuffledList: BoxItem[] = shuffledIndices.map((origIdx, pos) => ({
      ...rawItems[origIdx],
      themeIndex: pos,
    }));

    setBoxes(shuffledList);

    const foundIdx = saved
      ? shuffledList.findIndex(b => b.option.name === saved.chosenOptionName)
      : -1;

    if (saved && foundIdx >= 0 && !isCreatorPreview && !isRecipientMode) {
      setOpenedBoxIndices([foundIdx]);
      setActiveWinnerIndex(foundIdx);
      setLockedTimestamp(saved.timestamp);
      setIsPreLocked(true);
      setIsSecondChanceMode(false);
    } else {
      setOpenedBoxIndices([]);
      setActiveWinnerIndex(null);
      setLockedTimestamp(null);
      setIsPreLocked(false);
      setIsSecondChanceMode(false);
    }
  }, [drawSignature, isCreatorPreview, isRecipientMode]);

  // Sync box option data when gameData.options update (e.g. edit place, remove review) without resetting opened state
  useEffect(() => {
    setBoxes(prev => {
      if (prev.length === 0) return prev;
      return prev.map(b => {
        const found = gameData.options.find(
          o => o.id === b.option.id || o.name.toLowerCase().trim() === b.option.name.toLowerCase().trim()
        );
        if (found) {
          const freshRev = getAuthoritativeReview(found.id, found.name, found.review);
          return {
            ...b,
            option: {
              ...found,
              review: freshRev,
            },
          };
        }
        return b;
      });
    });
  }, [gameData.options]);

  // Notify parent of already-opened boxes ONLY (never expose unopened secret boxes)
  useEffect(() => {
    if (!onOpenedPlacesChange) return;
    const opened = openedBoxIndices
      .map(idx => boxes[idx]?.option)
      .filter((opt): opt is FoodChoice => Boolean(opt));
    onOpenedPlacesChange(opened);
  }, [openedBoxIndices, boxes, onOpenedPlacesChange]);

  const handleBoxClick = (index: number) => {
    // If currently animating or already opened, do nothing
    if (openingBoxIndex !== null || openedBoxIndices.includes(index)) return;

    // If 1 box opened but second chance is NOT active, do nothing
    if (openedBoxIndices.length === 1 && !isSecondChanceMode) return;

    // If already 2 boxes opened, max reached
    if (openedBoxIndices.length >= 2) return;

    setOpeningBoxIndex(index);
    playShakeSuspense();

    // Snappy, ultra-fluid rattle animation (240ms)
    setTimeout(() => {
      setOpeningBoxIndex(null);
      const newOpened = [...openedBoxIndices, index];
      setOpenedBoxIndices(newOpened);
      setActiveWinnerIndex(index);
      setIsSecondChanceMode(false);
      const now = Date.now();
      setLockedTimestamp(now);

      const selected = boxes[index].option;
      if (!isCreatorPreview) {
        const lockRecord: LockedSelection = {
          gameId: gameData.id,
          chosenBoxIndex: index,
          chosenOptionId: selected.id,
          chosenOptionName: selected.name,
          address: selected.address,
          cuisine: selected.cuisine,
          note: selected.note,
          mapsUrl: selected.mapsUrl,
          timestamp: now,
        };
        saveSelection(lockRecord);
      }

      playRevealFanfare();
      fireCelebration();
    }, 240);
  };

  const handleToggleMute = () => {
    const newState = toggleMute();
    setIsMuted(newState);
  };

  const handleWhatsAppNotify = (chosen: FoodChoice) => {
    const creator = gameData.creatorName ? `${gameData.creatorName}` : 'amigo';
    const addressLine = chosen.address ? `\n📍 Ubicación: ${chosen.address}` : '';
    const text = encodeURIComponent(
      `¡Hola ${creator}! 🍽️✨ He abierto mi caja sorpresa y nos ha tocado:\n\n🎉 *${chosen.name}* 🎉${
        chosen.cuisine ? ` (${chosen.cuisine})` : ''
      }${addressLine}\n\n¡La suerte ha decidido! ¿A qué hora quedamos?`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleGoogleMaps = (chosen: FoodChoice) => {
    if (chosen.mapsUrl) {
      window.open(chosen.mapsUrl, '_blank');
      return;
    }
    const query = encodeURIComponent(
      chosen.address ? `${chosen.name}, ${chosen.address}` : chosen.name
    );
    window.open(`https://www.google.com/maps/search/?api=1&query=${query}`, '_blank');
  };

  const [showShareModal, setShowShareModal] = useState(false);
  const [copiedBoxLink, setCopiedBoxLink] = useState(false);
  const [shortShareUrl, setShortShareUrl] = useState<string>('');

  const isDefaultSharedRoot =
    gameData.id === 'box_default_shared' ||
    gameData.id === 'default_shared' ||
    gameData.id === 'shared_pareja';

  // Synchronously initialize clean short URL in 0ms without parameter bloat
  useEffect(() => {
    let isMounted = true;
    const { publicOrigin } = getRecommendedShareOrigin();
    if (isDefaultSharedRoot) {
      setShortShareUrl(`${publicOrigin}/`);
      return () => {
        isMounted = false;
      };
    }

    const rawCode = gameData.id?.replace(/^box_|^game_/, '') || '';
    if (rawCode && rawCode.length <= 12) {
      setShortShareUrl(`${publicOrigin}/?c=${rawCode}`);
    }

    createShortGame(gameData).then((res) => {
      if (isMounted && res.shareUrl) {
        setShortShareUrl(res.shareUrl);
      }
    }).catch(() => {
      // keep fallback
    });
    return () => {
      isMounted = false;
    };
  }, [gameData.id, isDefaultSharedRoot]);

  const getShareableUrl = () => {
    if (shortShareUrl) return shortShareUrl;
    const { publicOrigin } = getRecommendedShareOrigin();
    if (isDefaultSharedRoot) return `${publicOrigin}/`;
    const rawCode = gameData.id?.replace(/^box_|^game_/, '') || '';
    return `${publicOrigin}/?c=${rawCode}`;
  };

  const getShareableUrlAsync = async (): Promise<string> => {
    if (isDefaultSharedRoot) {
      const { publicOrigin } = getRecommendedShareOrigin();
      return `${publicOrigin}/`;
    }
    if (shortShareUrl && !shortShareUrl.includes('#d=')) return shortShareUrl;
    try {
      const res = await createShortGame(gameData);
      if (res.shareUrl && !res.shareUrl.includes('#d=')) {
        setShortShareUrl(res.shareUrl);
        return res.shareUrl;
      }
    } catch {
      // fallback
    }
    return getShareableUrl();
  };

  // Main native Web Share & copy handler (zero auth, 100% free)
  const handleShareLink = async () => {
    const url = await getShareableUrlAsync();
    const title = gameData.title || '¿Dónde comemos hoy? · 5 Cajas Sorpresa';
    const author = gameData.creatorName ? `${gameData.creatorName} te invita` : 'Te invito';
    const shareText = `🎁 ${author} a elegir dónde comemos.\n\nAbre una sola caja misteriosa y descubre el restaurante secreto:\n👉 ${url}\n\n✨ 100% libre, sin registros ni login. ¡Solo puedes abrir una caja!`;

    // 1. Always copy short URL to clipboard immediately for instant sharing
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        setCopiedBoxLink(true);
        setTimeout(() => setCopiedBoxLink(false), 3000);
      }
    } catch {
      // fallback
    }

    // 2. Invoke Web Share API native share if supported by device
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title,
          text: shareText,
          url,
        });
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') {
          // User dismissed native share sheet, link is already in clipboard!
          return;
        }
        console.warn('Native share dialog closed or not supported', err);
      }
    }
  };

  const handleWhatsAppShareGame = async () => {
    const url = await getShareableUrlAsync();
    const author = gameData.creatorName ? `Hola, ${gameData.creatorName} te reta` : '¡Hola! Te reto';
    const text = encodeURIComponent(
      `🎁 ${author} a elegir dónde comemos.\n\nAbre una de estas 5 cajas sorpresa (100% sin registro ni login):\n👉 ${url}\n\n⚠️ ¡Solo puedes abrir una caja!`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handleCopyGameLink = async () => {
    const url = await getShareableUrlAsync();
    try {
      await navigator.clipboard.writeText(url);
      setCopiedBoxLink(true);
      setTimeout(() => setCopiedBoxLink(false), 3000);
    } catch {
      // fallback
    }
  };

  const handleShareRevealedWinner = async (chosen: FoodChoice) => {
    const shareUrl = await getShareableUrlAsync();
    const text = `¡Destino elegido! 🍽️✨ Nos vamos a comer a: ${chosen.name}${chosen.cuisine ? ` (${chosen.cuisine})` : ''}${chosen.address ? `\n📍 ${chosen.address}` : ''}\n\nElegido con las 5 Cajas Sorpresa Gastro (sin registro):\n👉 ${shareUrl}`;
    
    // Copy to clipboard
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedShare(true);
        setTimeout(() => setCopiedShare(false), 3000);
      }
    } catch {
      // fallback
    }

    // Native share
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `¡Nos vamos a ${chosen.name}!`,
          text: text,
          url: shareUrl,
        });
        return;
      } catch (err: any) {
        if (err.name === 'AbortError') return;
      }
    }
  };

  const firstOption = openedBoxIndices.length > 0 ? boxes[openedBoxIndices[0]]?.option : null;
  const secondOption = openedBoxIndices.length > 1 ? boxes[openedBoxIndices[1]]?.option : null;

  return (
    <div className="w-full max-w-5xl mx-auto px-3 sm:px-6 py-6 sm:py-10 flex flex-col items-center">
      {/* Top Bar with actions */}
      <div className="w-full flex items-center justify-between gap-2.5 mb-6 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Sorteo nuevo */}
          {onNewDraw && (
            <button
              onClick={onNewDraw}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 transition-all cursor-pointer shadow-sm transform hover:scale-105 active:scale-95 whitespace-nowrap"
              title="Sortear 5 restaurantes nuevos al azar de tu lista"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-400" />
              <span>🎲 Sortear 5 Cajas Nuevas</span>
            </button>
          )}

          {/* Valorar button on main page (visible to everyone: guests & admins) */}
          {onOpenRateModal && (
            <button
              onClick={() => onOpenRateModal(null)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 border border-amber-300/60 transition-all cursor-pointer shadow-md shadow-amber-950/30 transform hover:scale-105 active:scale-95 whitespace-nowrap"
              title="Valorar un restaurante con tu nombre y nota"
            >
              <Star className="w-3.5 h-3.5 fill-slate-950 text-slate-950" />
              <span>Valorar</span>
            </button>
          )}

          {/* Database modal button */}
          {onOpenRestaurantManager && (
            <button
              onClick={onOpenRestaurantManager}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap"
              title="Ver o añadir restaurantes a la lista guardada en tu navegador"
            >
              <Database className="w-3.5 h-3.5 text-emerald-400" />
              <span>Mis Restaurantes</span>
            </button>
          )}

          {/* Admin Panel button */}
          {onOpenAdminPanel && (
            <button
              onClick={onOpenAdminPanel}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all cursor-pointer shadow-sm transform hover:scale-105 active:scale-95 whitespace-nowrap"
              title="Abrir Panel de Administrador"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span>Panel Admin</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Main 'Compartir Enlace' Button with native Web Share API */}
          <button
            onClick={handleShareLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white border border-rose-400/40 transition-all cursor-pointer shadow-md shadow-rose-950/40 transform hover:scale-105 active:scale-95"
            title="Compartir enlace con Web Share API (WhatsApp, etc.) y copiar"
          >
            {copiedBoxLink ? <Check className="w-4 h-4 text-emerald-200" /> : <Share2 className="w-4 h-4" />}
            <span>{copiedBoxLink ? '¡Enlace Copiado!' : 'Compartir Enlace'}</span>
          </button>

          {/* Quick WhatsApp Share Button */}
          <button
            onClick={handleWhatsAppShareGame}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/30 transition-all cursor-pointer shadow-sm"
            title="Enviar enlace directamente por WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5 text-emerald-400 fill-current" />
            <span className="hidden sm:inline">WhatsApp</span>
          </button>

          {onGoToCreator && !isRecipientMode && (
            <button
              onClick={onGoToCreator}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
            >
              <span>Personalizar</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Audio toggle */}
          <button
            onClick={handleToggleMute}
            className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 transition-colors cursor-pointer"
            title={isMuted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>
      </div>

      {/* Creator Preview Banner */}
      {isCreatorPreview && (
        <div className="w-full mb-6 p-3.5 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs sm:text-sm flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span><strong>Modo Vista Previa:</strong> Así verá tu invitado las cajas sorpresa.</span>
          </div>
          {onGoToCreator && (
            <button
              onClick={onGoToCreator}
              className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold rounded-xl text-xs shrink-0 cursor-pointer shadow"
            >
              Volver a editar
            </button>
          )}
        </div>
      )}

      {/* Header section */}
      <div className="text-center max-w-2xl mx-auto mb-6 sm:mb-8">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs sm:text-sm font-bold tracking-wide uppercase mb-3 shadow-lg">
          <UtensilsCrossed className="w-4 h-4 text-rose-400" />
          {gameData.creatorName ? `Invitación de ${gameData.creatorName}` : 'Juego de las 5 Cajas Sorpresa'}
        </div>

        <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight drop-shadow-lg leading-tight mb-3">
          {gameData.title || '¿Dónde comemos hoy?'}
        </h1>

        <p className="text-sm sm:text-base text-slate-300 font-normal max-w-lg mx-auto">
          {openedBoxIndices.length === 0 ? (
            <>
              Hemos seleccionado en secreto 5 restaurantes de tu lista. <br className="hidden sm:inline" />
              <strong className="text-amber-300 font-bold">¡Haz clic en una caja para descubrir a dónde vais a comer!</strong>
            </>
          ) : openedBoxIndices.length === 1 && !isSecondChanceMode ? (
            <span className="text-emerald-300 font-semibold flex items-center justify-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              ¡Caja abierta! Si quieres otra alternativa, puedes abrir una caja más.
            </span>
          ) : isSecondChanceMode ? (
            <span className="text-amber-300 font-bold flex items-center justify-center gap-1.5 animate-pulse">
              <Gift className="w-4 h-4 text-amber-400" />
              ¡Segunda oportunidad activa! Pulsa cualquiera de las cajas restantes.
            </span>
          ) : (
            <span className="text-amber-300 font-bold flex items-center justify-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              ¡Ya has abierto tus 2 cajas! Elige cuál de las 2 te apetece más.
            </span>
          )}
        </p>
      </div>

      {/* Quick Share Action Card with native navigator.share */}
      <div className="w-full max-w-2xl mb-7 p-3 sm:p-4 rounded-2xl bg-slate-900/80 border border-slate-700/80 shadow-lg backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center text-slate-950 font-bold shadow shrink-0">
            <Share2 className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5 justify-center sm:justify-start">
              <span>Comparte este juego con amigos</span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                100% libre sin registros
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Abre el enlace corto y juegan directo. ¡Solo podrán abrir una sola caja!
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0 justify-center">
          <button
            onClick={handleShareLink}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white border border-rose-400/40 transition-transform active:scale-95 shadow cursor-pointer"
            title="Compartir enlace corto vía navigator.share y copiar al portapapeles"
          >
            {copiedBoxLink ? <Check className="w-3.5 h-3.5 text-white" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{copiedBoxLink ? '¡Enlace Copiado!' : 'Compartir Enlace'}</span>
          </button>

          <button
            onClick={handleWhatsAppShareGame}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-transform active:scale-95 shadow cursor-pointer"
            title="Enviar directamente por WhatsApp"
          >
            <MessageCircle className="w-3.5 h-3.5 fill-current" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>

      {/* Second chance active banner */}
      {isSecondChanceMode && (
        <div className="w-full max-w-xl mb-6 p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 border-2 border-emerald-400/50 text-emerald-200 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-xl animate-pulse">
          <div className="flex items-center gap-2.5">
            <Gift className="w-5 h-5 text-emerald-300 shrink-0" />
            <span><strong>¡Segunda oportunidad activa!</strong> Toca una caja cerrada para abrir una opción más.</span>
          </div>
          <button
            onClick={() => setIsSecondChanceMode(false)}
            className="text-xs text-emerald-300/80 hover:text-white underline cursor-pointer shrink-0"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* 5 Mystery Boxes Grid */}
      <div className={`w-full grid gap-4 sm:gap-5 mb-8 ${
        boxes.length === 5 
          ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5' 
          : 'grid-cols-1 sm:grid-cols-2'
      }`}>
        {boxes.map((box, index) => {
          const isThisOpened = openedBoxIndices.includes(index);
          const isThisOpening = openingBoxIndex === index;
          
          // Locked out if:
          // - 1 box is opened AND not in second chance mode
          // - OR 2 boxes already opened
          const isLockedOut = !isThisOpened && (
            (openedBoxIndices.length === 1 && !isSecondChanceMode) ||
            openedBoxIndices.length >= 2
          );

          const openedOrder = openedBoxIndices.indexOf(index) + 1;

          return (
            <MysteryBox
              key={box.id}
              boxNumber={index + 1}
              themeIndex={box.themeIndex}
              option={box.option}
              isOpening={isThisOpening}
              isOpened={isThisOpened}
              isLockedOut={isLockedOut}
              isSecondChanceMode={isSecondChanceMode && !isThisOpened}
              openedOrder={isThisOpened ? openedOrder : undefined}
              onClick={() => handleBoxClick(index)}
              onRate={onOpenRateModal}
            />
          );
        })}
      </div>

      {/* REVEAL RESULTS SECTION */}

      {/* Case A: Exactly 1 box opened */}
      {openedBoxIndices.length === 1 && firstOption && (
        <div className="w-full max-w-2xl bg-gradient-to-b from-slate-900/95 via-slate-900/98 to-slate-950/98 border-2 border-amber-500/50 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl text-center relative overflow-hidden animate-fade-in">
          {/* Ambient corner glow */}
          <div className="absolute top-0 right-0 w-40 h-40 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-40 h-40 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/90 border border-slate-700 text-slate-200 text-xs font-bold mb-4 shadow">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span className="text-amber-300 uppercase tracking-wide">Destino Revelado</span>
            {lockedTimestamp && (
              <span className="text-slate-400 font-normal">
                · {new Date(lockedTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>

          <h2 className="text-2xl sm:text-4xl font-black text-white mb-2 leading-tight">
            ¡Os toca ir a{' '}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 via-rose-300 to-amber-200">
              {firstOption.name}
            </span>!
          </h2>

          {/* Address / Location */}
          {firstOption.address && (
            <div className="my-3 inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-800/95 border border-emerald-500/50 text-emerald-300 text-sm sm:text-base font-semibold max-w-full shadow-lg">
              <MapPin className="w-5 h-5 text-rose-400 shrink-0 fill-rose-400/20" />
              <span className="break-words text-left">{firstOption.address}</span>
            </div>
          )}

          {firstOption.cuisine && (
            <div className="mb-2">
              <span className="inline-block text-xs font-semibold text-amber-200 bg-amber-950/70 px-3 py-1 rounded-lg border border-amber-500/20">
                🍽️ {firstOption.cuisine}
              </span>
            </div>
          )}

          {firstOption.note && (
            <p className="text-xs sm:text-sm text-slate-300 italic mb-3">
              "{firstOption.note}"
            </p>
          )}

          {/* PREVIOUS VISIT REVIEW & NOTE (If already visited) */}
          {(() => {
            const winnerReview = firstOption ? getReviewForPlace(firstOption.id, firstOption.name) : undefined;
            if (!winnerReview) return null;
            const count = getReviewCount(winnerReview);
            return (
              <div className="my-4 p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-amber-500/20 border-2 border-amber-400/50 text-left shadow-xl animate-fade-in">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-sm">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>Nota Media: {winnerReview.score.toFixed(1)} / 10</span>
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-xs font-bold">
                      Valorado {count} {count === 1 ? 'vez' : 'veces'}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    📅 {new Date(winnerReview.visitedAt).toLocaleDateString()}
                  </span>
                </div>

                {Array.isArray(winnerReview.ratings) && winnerReview.ratings.length > 0 && (
                  <div className="my-2.5 pt-2 border-t border-amber-500/20">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300 block mb-1.5">
                      Valoraciones registradas ({winnerReview.ratings.length}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {winnerReview.ratings.map((r, i) => (
                        <div key={i} className="flex items-center justify-between gap-1.5 bg-slate-950/80 px-2.5 py-1.5 rounded-xl border border-amber-500/20 text-xs">
                          <div className="truncate">
                            <span className="font-bold text-white">👤 {r.authorName}: </span>
                            {r.note && <span className="text-amber-100 italic text-[11px]">«{r.note}»</span>}
                          </div>
                          <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 font-black text-xs shrink-0">
                            {r.score.toFixed(1)} ⭐
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {winnerReview.note && (
                  <div className="mt-2 bg-slate-950/60 p-3 rounded-xl border border-amber-500/20">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300 block mb-0.5">Vuestra opinión conjunta / recomendación:</span>
                    <p className="text-xs sm:text-sm text-amber-100 italic leading-relaxed">
                      "{winnerReview.note}"
                    </p>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Primary Action buttons (Valorar, WhatsApp, Compartir Enlace, Google Maps) */}
          <div className="my-5 flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
            {onOpenRateModal && (
              <button
                onClick={() => onOpenRateModal({ ...firstOption, review: getAuthoritativeReview(firstOption.id, firstOption.name, firstOption.review) })}
                className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-emerald-500 hover:from-amber-300 hover:to-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-950/40 transition-all cursor-pointer transform hover:scale-[1.02] active:scale-95"
                title="Valorar o volver a valorar este restaurante"
              >
                {firstOption && getReviewForPlace(firstOption.id, firstOption.name) ? (
                  <RotateCcw className="w-5 h-5 text-slate-950" />
                ) : (
                  <Star className="w-5 h-5 fill-slate-950 text-slate-950" />
                )}
                <span>
                  {(() => {
                    const rev = firstOption ? getReviewForPlace(firstOption.id, firstOption.name) : undefined;
                    if (!rev) return 'Valorar';
                    return isAdmin
                      ? `Volver a valorar (${rev.score.toFixed(1)}/10) · Editar`
                      : `Volver a valorar (${rev.score.toFixed(1)}/10)`;
                  })()}
                </span>
              </button>
            )}

            <button
              onClick={() => handleWhatsAppNotify(firstOption)}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-400 hover:to-green-500 text-white font-bold text-sm shadow-lg shadow-emerald-950/40 transition-all cursor-pointer transform hover:scale-[1.02] active:scale-95"
            >
              <MessageCircle className="w-5 h-5 fill-current" />
              <span>Avisar por WhatsApp</span>
            </button>

            <button
              onClick={() => handleShareRevealedWinner(firstOption)}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white font-bold text-sm shadow-lg shadow-rose-950/40 transition-all cursor-pointer transform hover:scale-[1.02] active:scale-95"
              title="Compartir enlace del resultado vía Web Share o copiar al portapapeles"
            >
              {copiedShare ? <Check className="w-4 h-4 text-emerald-200" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedShare ? '¡Enlace Copiado!' : 'Compartir Enlace'}</span>
            </button>

            <button
              onClick={() => handleGoogleMaps(firstOption)}
              className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-600/50 shadow-md transition-all cursor-pointer"
            >
              <MapPin className="w-4 h-4 text-rose-400" />
              <span>Ver en Google Maps</span>
            </button>
          </div>

          {/* Second Chance Action: ABRIR UNA MÁS */}
          <div className="my-5 p-4 rounded-2xl bg-slate-950/70 border border-amber-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-inner">
            <div className="text-left">
              <h4 className="text-xs sm:text-sm font-bold text-white flex items-center gap-1.5">
                <Gift className="w-4 h-4 text-amber-400" />
                <span>¿No te convence este sitio o quieres comparar?</span>
              </h4>
              <p className="text-[11px] text-slate-400">
                Tienes la opción de abrir <strong>una caja más</strong> para tener dos alternativas.
              </p>
            </div>

            <button
              onClick={() => {
                setIsSecondChanceMode(true);
                window.scrollTo({ top: 180, behavior: 'smooth' });
              }}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer shadow-md shrink-0 flex items-center justify-center gap-1.5"
            >
              <Gift className="w-4 h-4" />
              <span>Abrir una caja más</span>
            </button>
          </div>

          {/* Location & Interactive Google Map (Super fluid & on-demand) */}
          <div className="my-5 p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-left">
            <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
              <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-rose-400" />
                <span>Ubicación y Mapa</span>
              </span>
              <button
                type="button"
                onClick={() => setShowMapOnWinner(!showMapOnWinner)}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 cursor-pointer transition-colors"
              >
                {showMapOnWinner ? 'Ocultar mapa' : '🗺️ Ver mapa interactivo'}
              </button>
            </div>

            {showMapOnWinner ? (
              <div className="mt-2 rounded-xl overflow-hidden animate-fade-in">
                <RestaurantGoogleMap
                  markers={[{ restaurant: firstOption, badgeColor: 'winner', badgeLabel: 'Opción Elegida' }]}
                  height="240px"
                  zoom={14}
                />
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3 text-xs text-slate-300 pt-1 flex-wrap">
                <span className="truncate max-w-xs">{firstOption.address || 'Ubicación en Google Maps'}</span>
                <button
                  type="button"
                  onClick={() => handleGoogleMaps(firstOption)}
                  className="text-amber-400 hover:text-amber-300 font-bold shrink-0 underline cursor-pointer"
                >
                  Abrir ruta en Google Maps →
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Case B: Two boxes opened! (Comparison card) */}
      {openedBoxIndices.length === 2 && firstOption && secondOption && (
        <div className="w-full max-w-4xl bg-gradient-to-b from-slate-900/95 via-slate-900/98 to-slate-950/98 border-2 border-amber-500/50 rounded-3xl p-6 sm:p-8 shadow-2xl backdrop-blur-2xl text-center relative overflow-hidden animate-fade-in">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold mb-4">
            <Sparkles className="w-3.5 h-3.5" />
            <span>¡2 Opciones Desveladas! Decide cuál prefieres</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black text-white mb-6">
            Dos sitios fantásticos sobre la mesa
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 text-left mb-6">
            {/* Option 1 */}
            <div className={`p-5 rounded-2xl border-2 transition-all ${
              activeWinnerIndex === openedBoxIndices[0]
                ? 'bg-amber-950/30 border-amber-400 shadow-lg shadow-amber-500/10'
                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  Caja #{openedBoxIndices[0] + 1} · Opción A
                </span>
                <button
                  onClick={() => setActiveWinnerIndex(openedBoxIndices[0])}
                  className={`text-xs px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    activeWinnerIndex === openedBoxIndices[0]
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {activeWinnerIndex === openedBoxIndices[0] ? '✓ Elegido' : 'Elegir este'}
                </button>
              </div>

              <h3 className="text-xl font-black text-white mb-1.5">{firstOption.name}</h3>
              {firstOption.address && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 mb-2">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{firstOption.address}</span>
                </div>
              )}
              {firstOption.cuisine && (
                <span className="inline-block text-[11px] font-semibold text-amber-200 bg-amber-950/70 px-2.5 py-0.5 rounded-md border border-amber-500/20 mb-2">
                  {firstOption.cuisine}
                </span>
              )}
              {firstOption.note && (
                <p className="text-xs text-slate-400 italic mb-4">"{firstOption.note}"</p>
              )}

              {/* PREVIOUS REVIEW IF VISITED */}
              {(() => {
                const firstReview = firstOption ? getReviewForPlace(firstOption.id, firstOption.name) : undefined;
                if (!firstReview) return null;
                const count = getReviewCount(firstReview);
                return (
                  <div className="my-2 p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-left">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" />
                        <span>Media: {firstReview.score.toFixed(1)}/10</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-300">
                        Valorado {count} {count === 1 ? 'vez' : 'veces'}
                      </span>
                    </div>
                    {firstReview.note && (
                      <p className="text-xs text-amber-100 italic mt-1 bg-slate-950/40 p-1.5 rounded border border-amber-500/20">
                        "{firstReview.note}"
                      </p>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 pt-3 border-t border-slate-800 flex-wrap">
                {onOpenRateModal && (
                  <button
                    onClick={() => onOpenRateModal({ ...firstOption, review: getAuthoritativeReview(firstOption.id, firstOption.name, firstOption.review) })}
                    className="py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    title="Valorar o volver a valorar este restaurante"
                  >
                    {firstOption && getReviewForPlace(firstOption.id, firstOption.name) ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Star className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {(() => {
                        const r = firstOption ? getReviewForPlace(firstOption.id, firstOption.name) : undefined;
                        if (!r) return 'Valorar';
                        return isAdmin ? `Volver a valorar (${r.score.toFixed(1)} ⭐) · Editar` : `Volver a valorar (${r.score.toFixed(1)} ⭐)`;
                      })()}
                    </span>
                  </button>
                )}
                <button
                  onClick={() => handleWhatsAppNotify(firstOption)}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Avisar con este</span>
                </button>
                <button
                  onClick={() => handleGoogleMaps(firstOption)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Ver en Google Maps"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>

            {/* Option 2 */}
            <div className={`p-5 rounded-2xl border-2 transition-all ${
              activeWinnerIndex === openedBoxIndices[1]
                ? 'bg-amber-950/30 border-amber-400 shadow-lg shadow-amber-500/10'
                : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
            }`}>
              <div className="flex items-center justify-between mb-2">
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Caja #{openedBoxIndices[1] + 1} · Opción B
                </span>
                <button
                  onClick={() => setActiveWinnerIndex(openedBoxIndices[1])}
                  className={`text-xs px-2.5 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                    activeWinnerIndex === openedBoxIndices[1]
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-slate-300 hover:text-white'
                  }`}
                >
                  {activeWinnerIndex === openedBoxIndices[1] ? '✓ Elegido' : 'Elegir este'}
                </button>
              </div>

              <h3 className="text-xl font-black text-white mb-1.5">{secondOption.name}</h3>
              {secondOption.address && (
                <div className="flex items-center gap-1.5 text-xs text-emerald-400 mb-2">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{secondOption.address}</span>
                </div>
              )}
              {secondOption.cuisine && (
                <span className="inline-block text-[11px] font-semibold text-amber-200 bg-amber-950/70 px-2.5 py-0.5 rounded-md border border-amber-500/20 mb-2">
                  {secondOption.cuisine}
                </span>
              )}
              {secondOption.note && (
                <p className="text-xs text-slate-400 italic mb-4">"{secondOption.note}"</p>
              )}

              {/* PREVIOUS REVIEW IF VISITED */}
              {(() => {
                const secondReview = secondOption ? getReviewForPlace(secondOption.id, secondOption.name) : undefined;
                if (!secondReview) return null;
                const count = getReviewCount(secondReview);
                return (
                  <div className="my-2 p-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-left">
                    <div className="flex items-center justify-between flex-wrap gap-1">
                      <span className="text-[11px] font-black text-amber-300 flex items-center gap-1">
                        <Star className="w-3 h-3 fill-current" />
                        <span>Media: {secondReview.score.toFixed(1)}/10</span>
                      </span>
                      <span className="text-[10px] font-bold text-emerald-300">
                        Valorado {count} {count === 1 ? 'vez' : 'veces'}
                      </span>
                    </div>
                    {secondReview.note && (
                      <p className="text-xs text-amber-100 italic mt-1 bg-slate-950/40 p-1.5 rounded border border-amber-500/20">
                        "{secondReview.note}"
                      </p>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center gap-2 pt-3 border-t border-slate-800 flex-wrap">
                {onOpenRateModal && (
                  <button
                    onClick={() => onOpenRateModal({ ...secondOption, review: getAuthoritativeReview(secondOption.id, secondOption.name, secondOption.review) })}
                    className="py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                    title="Valorar o volver a valorar este restaurante"
                  >
                    {secondOption && getReviewForPlace(secondOption.id, secondOption.name) ? (
                      <RotateCcw className="w-3.5 h-3.5" />
                    ) : (
                      <Star className="w-3.5 h-3.5 fill-current" />
                    )}
                    <span>
                      {(() => {
                        const r = secondOption ? getReviewForPlace(secondOption.id, secondOption.name) : undefined;
                        if (!r) return 'Valorar';
                        return isAdmin ? `Volver a valorar (${r.score.toFixed(1)} ⭐) · Editar` : `Volver a valorar (${r.score.toFixed(1)} ⭐)`;
                      })()}
                    </span>
                  </button>
                )}
                <button
                  onClick={() => handleWhatsAppNotify(secondOption)}
                  className="flex-1 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Avisar con este</span>
                </button>
                <button
                  onClick={() => handleGoogleMaps(secondOption)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                  title="Ver en Google Maps"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Google Map Comparison (Super fluid & on-demand) */}
          <div className="my-5 p-4 rounded-2xl bg-slate-950/70 border border-slate-800 text-left">
            <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
              <div>
                <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-rose-400" />
                  <span>Comparativa en Google Maps</span>
                </span>
                <span className="text-[11px] text-slate-400">🔴 Opción A · 🔵 Opción B</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMapOnComparison(!showMapOnComparison)}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 cursor-pointer transition-colors"
              >
                {showMapOnComparison ? 'Ocultar mapa' : '🗺️ Ver mapa comparativo'}
              </button>
            </div>

            {showMapOnComparison && (
              <div className="mt-2 rounded-xl overflow-hidden animate-fade-in">
                <RestaurantGoogleMap
                  markers={[
                    { restaurant: firstOption, badgeColor: 'optionA', badgeLabel: `Opción A: ${firstOption.name}` },
                    { restaurant: secondOption, badgeColor: 'optionB', badgeLabel: `Opción B: ${secondOption.name}` },
                  ]}
                  selectedId={activeWinnerIndex === openedBoxIndices[0] ? firstOption.id : secondOption.id}
                  height="270px"
                />
              </div>
            )}
          </div>

          {/* Comparison Share and New Draw */}
          <div className="pt-3 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={handleShareLink}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white font-bold text-xs sm:text-sm shadow-lg shadow-rose-950/40 cursor-pointer transition-transform active:scale-95"
              title="Compartir enlace corto vía navigator.share o copiar"
            >
              {copiedBoxLink ? <Check className="w-4 h-4 text-emerald-200" /> : <Share2 className="w-4 h-4" />}
              <span>{copiedBoxLink ? '¡Enlace Copiado!' : 'Compartir Enlace'}</span>
            </button>

            <button
              onClick={handleWhatsAppShareGame}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm shadow-md cursor-pointer transition-transform active:scale-95"
            >
              <MessageCircle className="w-4 h-4 fill-current" />
              <span>Enviar por WhatsApp</span>
            </button>

            {onNewDraw && (
              <button
                onClick={onNewDraw}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer border border-slate-700"
              >
                <Shuffle className="w-4 h-4 text-amber-400" />
                <span>Sortear 5 nuevas</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && (
        <div 
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowShareModal(false)}
        >
          <div 
            className="relative w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl p-6 shadow-2xl text-center space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center mx-auto text-slate-950 font-bold shadow-lg">
              <Share2 className="w-6 h-6" />
            </div>

            <h3 className="text-xl font-black text-white">Compartir estas 5 Cajas</h3>
            <p className="text-xs text-slate-300">
              Envía este enlace a tus amigos. Abrirán las cajas secretas, <strong>100% sin registrarse</strong> y sin necesidad de cuenta de Google.
            </p>

            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono text-slate-300 truncate text-left select-all">
              {getShareableUrl()}
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                onClick={handleShareLink}
                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-400 hover:to-amber-400 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg transition-transform active:scale-95"
              >
                <Share2 className="w-4 h-4" />
                <span>{copiedBoxLink ? '¡Enlace Copiado!' : 'Compartir con el móvil (WhatsApp, etc.)'}</span>
              </button>

              <div className="flex gap-2">
                <button
                  onClick={handleWhatsAppShareGame}
                  className="flex-1 py-3 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-transform active:scale-95"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>WhatsApp</span>
                </button>

                <button
                  onClick={handleCopyGameLink}
                  className="flex-1 py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer border border-slate-700 transition-colors"
                >
                  {copiedBoxLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Share2 className="w-4 h-4" />}
                  <span>{copiedBoxLink ? '¡Copiado!' : 'Copiar Enlace'}</span>
                </button>
              </div>
            </div>

            <button
              onClick={() => setShowShareModal(false)}
              className="w-full text-xs text-slate-400 hover:text-white pt-1 cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}

      {/* Floating Toast Notification for Copied Link */}
      {copiedBoxLink && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl bg-emerald-600 text-white text-xs sm:text-sm font-bold flex items-center gap-2.5 shadow-2xl animate-fade-in border border-emerald-400/40">
          <Check className="w-4 h-4 text-white" />
          <span>¡Enlace copiado al portapapeles! Listo para enviar por WhatsApp</span>
        </div>
      )}
    </div>
  );
};
