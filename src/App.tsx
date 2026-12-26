import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SurpriseGameData, FoodChoice, SavedMapPlace, RestaurantReview } from './types';
import {
  getCodeOrPayloadFromUrl,
  fetchGameByCode,
  decodeGameData,
  getRecommendedShareOrigin,
} from './utils/shareUrl';
import {
  getSavedMapPlaces,
  pickRandomFivePlaces,
} from './utils/mapsParser';
import {
  subscribeToAdminAuth,
  logoutAdmin,
} from './utils/adminAuth';
import {
  DEFAULT_SHARED_GAME_CODE,
  fetchAdminPlacesFromFirestore,
  subscribeToAdminPlaces,
  fetchSharedGameFromFirestore,
  subscribeToDefaultSharedGame,
  saveSharedGameToFirestore,
} from './utils/cloudStore';
import { CreatorForm } from './components/CreatorForm';
import { GameView } from './components/GameView';
import { RestaurantManagerModal } from './components/RestaurantManagerModal';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AdminLoginModal } from './components/AdminLoginModal';
import { RateVisitModal } from './components/RateVisitModal';
import { GitHubModal } from './components/GitHubModal';
import { FloatingFoodBackground } from './components/FloatingFoodBackground';
import {
  Loader2,
  AlertCircle,
  Database,
  ShieldCheck,
  Github,
  Shuffle,
  Lock,
  LogOut,
  Star,
} from 'lucide-react';
import { APIProvider } from '@vis.gl/react-google-maps';
import {
  getReviewForPlace,
  getAuthoritativeReview,
  subscribeToReviews,
  startRealtimeReviewsSync,
} from './utils/reviewsService';

export default function App() {
  const [activeGame, setActiveGame] = useState<SurpriseGameData | null>(null);
  const [viewMode, setViewMode] = useState<'create' | 'play' | 'preview' | 'restaurants' | 'admin'>('play');
  const [isRecipient, setIsRecipient] = useState<boolean>(false);
  const [isLoadingLink, setIsLoadingLink] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin session & modals
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [pendingAdminDestination, setPendingAdminDestination] = useState<'admin' | 'restaurants' | 'github' | null>(null);
  const [isManagerOpen, setIsManagerOpen] = useState<boolean>(false);
  const [isAdminOpen, setIsAdminOpen] = useState<boolean>(false);
  const [isGithubOpen, setIsGithubOpen] = useState<boolean>(false);

  const [isRateModalOpen, setIsRateModalOpen] = useState<boolean>(false);
  const [ratingPlace, setRatingPlace] = useState<FoodChoice | null>(null);
  const [openedPlaces, setOpenedPlaces] = useState<FoodChoice[]>([]);
  const [allPlaces, setAllPlaces] = useState<SavedMapPlace[]>([]);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);

  const openRateModal = useCallback((place?: FoodChoice | null) => {
    setRatingPlace(place || null);
    setIsRateModalOpen(true);
  }, []);

  const closeRateModal = useCallback(() => {
    setIsRateModalOpen(false);
    setRatingPlace(null);
  }, []);

  const isInitializedRef = useRef(false);
  const lastProcessedUrlRef = useRef<string>('');
  const isAdminRef = useRef<boolean>(false);
  const authCheckedRef = useRef<boolean>(false);
  const placesUnsubRef = useRef<(() => void) | null>(null);
  const defaultGameSeededRef = useRef<boolean>(false);

  // Clean 5-box public URL (always opens the 5 mystery boxes, never admin)
  const { publicOrigin } = getRecommendedShareOrigin();
  const publicShareUrl = publicOrigin
    ? `${publicOrigin}/`
    : (typeof window !== 'undefined' ? `${window.location.origin}/` : '');

  // Ensure Firestore real-time reviews listener is running
  useEffect(() => {
    startRealtimeReviewsSync();
  }, []);

  // Listen for Google Maps quota exceeded event
  useEffect(() => {
    const handleQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuota);
  }, []);

  const cleanAdminUrlIfNeeded = useCallback(() => {
    const path = (window.location.pathname || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();
    const hasAdminRoute =
      path.includes('/admin') ||
      path.includes('/restaurantes') ||
      path.includes('/mis-restaurantes') ||
      hash.includes('admin') ||
      hash.includes('restaurantes') ||
      hash.includes('lugares') ||
      hash.includes('places') ||
      hash.includes('github');

    if (hasAdminRoute) {
      window.history.replaceState(null, '', window.location.search || '/');
    }
  }, []);

  const enrichPlacesWithReviews = useCallback((list: SavedMapPlace[]): SavedMapPlace[] => {
    return list.map(p => ({
      ...p,
      review: getReviewForPlace(p.id, p.name),
    }));
  }, []);

  const enrichGameWithReviews = useCallback((game: SurpriseGameData): SurpriseGameData => {
    return {
      ...game,
      options: (game.options || []).map(opt => ({
        ...opt,
        review: getAuthoritativeReview(opt.id, opt.name, opt.review),
      })),
    };
  }, []);

  // Sync places from Cloud Firestore ONLY when authenticated as admin
  const refreshPlacesFromCloud = useCallback(async (forceAuthorized = false): Promise<SavedMapPlace[]> => {
    if (!forceAuthorized && !isAdminRef.current) {
      setAllPlaces([]);
      return [];
    }

    try {
      const cloudPlaces = await fetchAdminPlacesFromFirestore();
      const enriched = enrichPlacesWithReviews(cloudPlaces);
      setAllPlaces(enriched);
      return enriched;
    } catch (err) {
      console.warn('Could not load places from Firestore:', err);
      const fallback = enrichPlacesWithReviews(getSavedMapPlaces());
      setAllPlaces(fallback);
      return fallback;
    }
  }, [enrichPlacesWithReviews]);

  const handleRouteCheck = useCallback((authedOverride?: boolean) => {
    const path = (window.location.pathname || '').toLowerCase();
    const hash = (window.location.hash || '').toLowerCase();

    let requestedDest: 'admin' | 'restaurants' | 'github' | null = null;
    if (path.includes('/admin') || hash.includes('admin')) {
      requestedDest = 'admin';
    } else if (
      path.includes('/restaurantes') ||
      path.includes('/mis-restaurantes') ||
      hash.includes('restaurantes') ||
      hash.includes('lugares') ||
      hash.includes('places')
    ) {
      requestedDest = 'restaurants';
    } else if (hash.includes('github')) {
      requestedDest = 'github';
    }

    if (!requestedDest) return;

    const authed = typeof authedOverride === 'boolean' ? authedOverride : isAdminRef.current;

    if (authed) {
      if (requestedDest === 'admin') setIsAdminOpen(true);
      else if (requestedDest === 'restaurants') setIsManagerOpen(true);
      else if (requestedDest === 'github') setIsGithubOpen(true);
    } else if (authCheckedRef.current || typeof authedOverride === 'boolean') {
      setViewMode('play');
      setIsAdminOpen(false);
      setIsManagerOpen(false);
      setIsGithubOpen(false);
      setPendingAdminDestination(requestedDest);
      setIsLoginModalOpen(true);
    }
  }, []);

  // Helper to create a game with 5 random restaurants chosen for the boxes
  const generateNewDrawGame = useCallback((sourcePlaces?: SavedMapPlace[]): SurpriseGameData => {
    const saved = sourcePlaces && sourcePlaces.length >= 2 ? sourcePlaces : getSavedMapPlaces();
    const picked = (pickRandomFivePlaces(saved) || []).map(opt => ({
      ...opt,
      review: getReviewForPlace(opt.id, opt.name),
    }));
    return {
      id: `game_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: '¿Dónde comemos hoy?',
      creatorName: '',
      options: picked,
      createdAt: Date.now(),
    };
  }, []);

  // Subscribe to Firebase Admin Auth state + wire hash/popstate route guard
  useEffect(() => {
    const unsubAuth = subscribeToAdminAuth(async ({ isAdmin: authed, ready }) => {
      if (!ready) return;
      authCheckedRef.current = true;
      isAdminRef.current = authed;
      setIsAdmin(authed);

      if (placesUnsubRef.current) {
        placesUnsubRef.current();
        placesUnsubRef.current = null;
      }

      if (authed) {
        const cloudPlaces = await refreshPlacesFromCloud(true);
        placesUnsubRef.current = subscribeToAdminPlaces(list => {
          setAllPlaces(enrichPlacesWithReviews(list));
        });

        // If default_shared does not exist in Firestore yet, seed it once as Admin
        if (!getCodeOrPayloadFromUrl() && !defaultGameSeededRef.current) {
          defaultGameSeededRef.current = true;
          const existingDefault = await fetchSharedGameFromFirestore(DEFAULT_SHARED_GAME_CODE);
          if (!existingDefault) {
            const initialDraw = generateNewDrawGame(cloudPlaces);
            const cloudSeedGame: SurpriseGameData = {
              ...initialDraw,
              id: `box_${DEFAULT_SHARED_GAME_CODE}`,
            };
            try {
              await saveSharedGameToFirestore(DEFAULT_SHARED_GAME_CODE, cloudSeedGame);
              setActiveGame(enrichGameWithReviews(cloudSeedGame));
            } catch (err) {
              console.warn('Could not seed default shared game in Firestore:', err);
            }
          }
        }
      } else {
        setAllPlaces([]);
        setIsAdminOpen(false);
        setIsManagerOpen(false);
        setIsGithubOpen(false);
      }

      handleRouteCheck(authed);
    });

    const onRouteChange = () => {
      if (authCheckedRef.current) {
        handleRouteCheck();
      }
    };

    window.addEventListener('hashchange', onRouteChange);
    window.addEventListener('popstate', onRouteChange);
    return () => {
      unsubAuth();
      if (placesUnsubRef.current) {
        placesUnsubRef.current();
        placesUnsubRef.current = null;
      }
      window.removeEventListener('hashchange', onRouteChange);
      window.removeEventListener('popstate', onRouteChange);
    };
  }, [
    handleRouteCheck,
    refreshPlacesFromCloud,
    enrichPlacesWithReviews,
    enrichGameWithReviews,
    generateNewDrawGame,
  ]);

  // Check URL parameters or hash on mount and on history navigation
  useEffect(() => {
    const handleUrlCheck = async () => {
      const currentUrlSignature = window.location.search + window.location.hash + window.location.pathname;
      if (isInitializedRef.current && lastProcessedUrlRef.current === currentUrlSignature) {
        return;
      }
      lastProcessedUrlRef.current = currentUrlSignature;
      isInitializedRef.current = true;

      const detected = getCodeOrPayloadFromUrl();
      if (!detected) {
        setIsRecipient(false);
        // 1. Load default_shared directly from Cloud Firestore so all devices/networks match
        try {
          const cloudGame = await fetchSharedGameFromFirestore(DEFAULT_SHARED_GAME_CODE);
          if (cloudGame && cloudGame.options && cloudGame.options.length >= 2) {
            setActiveGame(enrichGameWithReviews(cloudGame));
            setViewMode('play');
            setIsLoadingLink(false);
            return;
          }
        } catch {
          // fallback below
        }

        // 2. Fallback to backend shared game if Firestore hasn't been seeded by Admin yet
        try {
          const res = await fetch('/api/shared-game');
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.game && data.game.options && data.game.options.length >= 2) {
              setActiveGame(enrichGameWithReviews(data.game));
              setViewMode('play');
              setIsLoadingLink(false);
              return;
            }
          }
        } catch {
          // fallback
        }

        setActiveGame(prev => prev || generateNewDrawGame());
        setViewMode('play');
        return;
      }

      setIsRecipient(true);
      setLoadError(null);

      // 1. If payload is available in URL, decode immediately in 0ms
      if (detected.payloadValue) {
        const decoded = decodeGameData(detected.payloadValue);
        if (decoded) {
          setActiveGame(enrichGameWithReviews(decoded));
          setViewMode('play');
          setIsLoadingLink(false);
          return;
        }
      }

      // 2. If short code only, fetch from Cloud Firestore / backend API
      if (detected.type === 'code' && detected.codeValue) {
        setIsLoadingLink(true);
        try {
          let game = await fetchGameByCode(detected.codeValue);
          if (!game || !game.options || game.options.length < 2) {
            game = generateNewDrawGame();
          }
          setActiveGame(enrichGameWithReviews(game));
          setViewMode('play');
          setLoadError(null);
        } catch {
          const fallbackGame = generateNewDrawGame();
          setActiveGame(fallbackGame);
          setViewMode('play');
          setLoadError(null);
        } finally {
          setIsLoadingLink(false);
        }
        return;
      }

      // 3. Fallback: guarantee 5 boxes are immediately displayed
      setActiveGame(prev => prev || generateNewDrawGame());
      setViewMode('play');
      setIsLoadingLink(false);
    };

    handleUrlCheck();
    window.addEventListener('popstate', handleUrlCheck);
    window.addEventListener('hashchange', handleUrlCheck);
    return () => {
      window.removeEventListener('popstate', handleUrlCheck);
      window.removeEventListener('hashchange', handleUrlCheck);
    };
  }, [generateNewDrawGame, enrichGameWithReviews]);

  // Real-time listener on default_shared so root "/" syncs live across networks & devices
  useEffect(() => {
    if (getCodeOrPayloadFromUrl()) return;
    return subscribeToDefaultSharedGame(cloudGame => {
      if (cloudGame && cloudGame.options && cloudGame.options.length >= 2) {
        setActiveGame(enrichGameWithReviews(cloudGame));
      }
    });
  }, [enrichGameWithReviews]);

  // Global real-time review sync: instantly updates activeGame and allPlaces on save or delete
  useEffect(() => {
    return subscribeToReviews(() => {
      setActiveGame(prev => {
        if (!prev) return null;
        const updated = prev.options.map(opt => {
          const rev = getReviewForPlace(opt.id, opt.name);
          return { ...opt, review: rev };
        });
        return { ...prev, options: updated };
      });
      setAllPlaces(prev => {
        if (prev.length === 0) return prev;
        return prev.map(p => {
          const rev = getReviewForPlace(p.id, p.name);
          return { ...p, review: rev };
        });
      });
    });
  }, []);

  const handleOpenAdminLogin = (destination: 'admin' | 'restaurants' | 'github' = 'admin') => {
    if (isAdminRef.current) {
      if (destination === 'restaurants') setIsManagerOpen(true);
      else if (destination === 'github') setIsGithubOpen(true);
      else setIsAdminOpen(true);
      return;
    }
    setPendingAdminDestination(destination);
    setIsLoginModalOpen(true);
  };

  const handleCloseLoginModal = () => {
    setIsLoginModalOpen(false);
    setPendingAdminDestination(null);
    if (!isAdminRef.current) {
      cleanAdminUrlIfNeeded();
    }
  };

  const handleAdminLoginSuccess = async () => {
    isAdminRef.current = true;
    setIsAdmin(true);
    setIsLoginModalOpen(false);
    const dest = pendingAdminDestination || 'admin';
    setPendingAdminDestination(null);
    await refreshPlacesFromCloud(true);

    if (dest === 'restaurants') {
      setIsManagerOpen(true);
    } else if (dest === 'github') {
      setIsGithubOpen(true);
    } else {
      setIsAdminOpen(true);
    }
  };

  const handleAdminLogout = async () => {
    await logoutAdmin();
    isAdminRef.current = false;
    setIsAdmin(false);
    setIsAdminOpen(false);
    setIsManagerOpen(false);
    setIsGithubOpen(false);
    setIsLoginModalOpen(false);
    setPendingAdminDestination(null);
    setAllPlaces([]);
    setViewMode('play');
    cleanAdminUrlIfNeeded();
  };

  const handleNewRandomDraw = async () => {
    const sourcePlaces = allPlaces.length >= 2 ? allPlaces : getSavedMapPlaces();
    const freshGame = generateNewDrawGame(sourcePlaces);

    if (isAdminRef.current) {
      const cloudGame: SurpriseGameData = {
        ...freshGame,
        id: `box_${DEFAULT_SHARED_GAME_CODE}`,
      };
      setActiveGame(cloudGame);
      setViewMode('play');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      try {
        await saveSharedGameToFirestore(DEFAULT_SHARED_GAME_CODE, cloudGame);
      } catch (err) {
        console.warn('Could not persist new draw to Firestore:', err);
      }
      return;
    }

    // For guests: local instant random draw (never triggers Firestore permission errors)
    setActiveGame(freshGame);
    setViewMode('play');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyFiveFromManager = async (chosenPlaces: FoodChoice[]) => {
    const freshGame: SurpriseGameData = {
      id: isAdminRef.current
        ? `box_${DEFAULT_SHARED_GAME_CODE}`
        : `game_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: '¿Dónde comemos hoy?',
      creatorName: '',
      options: chosenPlaces.map(opt => ({
        ...opt,
        review: getReviewForPlace(opt.id, opt.name),
      })),
      createdAt: Date.now(),
    };
    setActiveGame(freshGame);
    setViewMode('play');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (isAdminRef.current) {
      try {
        await saveSharedGameToFirestore(DEFAULT_SHARED_GAME_CODE, freshGame);
      } catch (err) {
        console.warn('Could not save selected 5 places to Firestore:', err);
      }
    }
  };

  const handleGameCreated = (data: SurpriseGameData) => {
    setActiveGame(enrichGameWithReviews(data));
  };

  const handlePreview = (data: SurpriseGameData) => {
    setActiveGame(enrichGameWithReviews(data));
    setViewMode('preview');
    setIsRecipient(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToCreator = () => {
    if (!isAdminRef.current) {
      handleOpenAdminLogin('admin');
      return;
    }
    window.history.pushState(null, '', window.location.pathname);
    setViewMode('create');
    setIsRecipient(false);
    setLoadError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToPlay = () => {
    if (!activeGame) {
      setActiveGame(generateNewDrawGame());
    }
    setViewMode('play');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReviewSaved = (savedReview: RestaurantReview) => {
    if (activeGame) {
      const updatedOptions = activeGame.options.map(opt => {
        if (
          opt.id === savedReview.placeId ||
          opt.name.toLowerCase().trim() === savedReview.placeName.toLowerCase().trim()
        ) {
          return { ...opt, review: savedReview };
        }
        return opt;
      });
      setActiveGame({ ...activeGame, options: updatedOptions });
    }
    setAllPlaces(prev =>
      prev.map(p => {
        if (
          p.id === savedReview.placeId ||
          p.name.toLowerCase().trim() === savedReview.placeName.toLowerCase().trim()
        ) {
          return { ...p, review: savedReview };
        }
        return p;
      })
    );
  };

  const handleReviewDeleted = (placeId: string, placeName?: string) => {
    const normName = placeName ? placeName.toLowerCase().trim() : '';
    if (activeGame) {
      const updatedOptions = activeGame.options.map(opt => {
        const matches =
          opt.id === placeId ||
          (normName && opt.name.toLowerCase().trim() === normName) ||
          (opt.review &&
            (opt.review.placeId === placeId ||
              (normName && opt.review.placeName.toLowerCase().trim() === normName)));
        if (matches) {
          const { review, ...rest } = opt;
          return rest;
        }
        return opt;
      });
      setActiveGame({ ...activeGame, options: updatedOptions });
    }
    setAllPlaces(prev =>
      prev.map(p => {
        const matches =
          p.id === placeId ||
          (normName && p.name.toLowerCase().trim() === normName) ||
          (p.review &&
            (p.review.placeId === placeId ||
              (normName && p.review.placeName.toLowerCase().trim() === normName)));
        if (matches) {
          const { review, ...rest } = p;
          return rest;
        }
        return p;
      })
    );
  };

  const handlePlacesUpdated = async () => {
    if (!isAdminRef.current) return;
    const freshPlaces = await refreshPlacesFromCloud(true);
    const mapByName = new Map(freshPlaces.map(p => [p.name.toLowerCase().trim(), p]));
    const mapById = new Map(freshPlaces.map(p => [p.id, p]));

    if (activeGame) {
      const updatedOptions = activeGame.options.map(opt => {
        const match = mapById.get(opt.id) || mapByName.get(opt.name.toLowerCase().trim());
        const freshReview = getReviewForPlace(opt.id, opt.name);
        if (match) {
          return {
            ...opt,
            name: match.name,
            address: match.address,
            cuisine: match.cuisine,
            note: match.note,
            mapsUrl: match.mapsUrl,
            review: freshReview,
          };
        }
        return {
          ...opt,
          review: freshReview,
        };
      });

      setActiveGame(prev => (prev ? { ...prev, options: updatedOptions } : null));
    }
  };

  return (
    <APIProvider apiKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''} libraries={['marker', 'places']}>
      <div className="min-h-screen text-slate-100 flex flex-col relative font-sans selection:bg-amber-400 selection:text-slate-950">
        {/* Google Maps Quota Reached Banner (Sticky Top) */}
        {quotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Animated Glowing Food Background */}
        <FloatingFoodBackground />

        {/* Sticky Top Navigation Bar */}
        <header className="sticky top-0 z-40 w-full bg-slate-950/85 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-6 py-2.5 shadow-md">
          <div className="max-w-5xl mx-auto flex items-center justify-between gap-2.5">
            <div
              className="flex items-center gap-2 cursor-pointer select-none min-w-0"
              onClick={() => {
                setViewMode('play');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-400 to-rose-500 flex items-center justify-center text-slate-950 font-bold shadow text-base shrink-0">
                🎁
              </div>
              <div className="min-w-0">
                <span className="font-black text-xs sm:text-sm text-white tracking-tight block leading-tight truncate">
                  Cajas Sorpresa Gastro
                </span>
                <span className="text-[10px] text-slate-400 hidden sm:block -mt-0.5 truncate">
                  ¿Dónde comemos hoy?
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                onClick={() => {
                  setViewMode('play');
                  if (viewMode === 'play') {
                    handleNewRandomDraw();
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0 ${
                  viewMode === 'play'
                    ? 'bg-amber-400 text-slate-950 font-black shadow-md'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30'
                }`}
                title="Sortear 5 cajas sorpresa nuevas"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>🎲 Cajas</span>
              </button>

              <button
                onClick={() => openRateModal(null)}
                className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-black bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 border border-amber-300/60 transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0"
                title="Valorar un restaurante con tu nombre y puntuación"
              >
                <Star className="w-3.5 h-3.5 fill-slate-950 text-slate-950" />
                <span>Valorar</span>
              </button>

              {isAdmin ? (
                <>
                  <button
                    onClick={() => setIsManagerOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      isManagerOpen
                        ? 'bg-emerald-500 text-slate-950 font-black shadow-md'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                    }`}
                    title="Ver y editar la lista de restaurantes guardados"
                  >
                    <Database className="w-3.5 h-3.5" />
                    <span>Mis Restaurantes</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono hidden sm:inline ${
                        isManagerOpen
                          ? 'bg-slate-950 text-emerald-300'
                          : 'bg-slate-900 text-emerald-300 border border-slate-700'
                      }`}
                    >
                      {allPlaces.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setIsAdminOpen(true)}
                    className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-sm active:scale-95 whitespace-nowrap shrink-0 ${
                      isAdminOpen
                        ? 'bg-amber-400 text-slate-950 font-black shadow-md'
                        : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40'
                    }`}
                    title="Abrir Panel de Administrador"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Panel Admin</span>
                  </button>

                  <button
                    onClick={() => setIsGithubOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl text-xs font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Descargar código .zip o subir a GitHub"
                  >
                    <Github className="w-3.5 h-3.5 text-white" />
                    <span className="hidden md:inline">GitHub</span>
                  </button>

                  <button
                    onClick={handleAdminLogout}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Cerrar sesión de administrador"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Cerrar sesión</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={() => handleOpenAdminLogin('admin')}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-slate-400 hover:text-amber-300 border border-slate-800 transition-colors cursor-pointer shrink-0"
                  aria-label="Acceso administrador"
                  title="Acceso administrador"
                >
                  <Lock className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex-1 flex flex-col justify-center items-center py-6 px-3 sm:px-6">
          {/* Loading spinner for short links */}
          {isLoadingLink && (
            <div className="text-center p-8 bg-slate-900/80 backdrop-blur-md rounded-3xl border border-slate-800 shadow-2xl">
              <Loader2 className="w-10 h-10 text-amber-400 animate-spin mx-auto mb-3" />
              <h2 className="text-lg font-bold text-white">Abriendo tus cajas sorpresa...</h2>
              <p className="text-xs text-slate-400 mt-1">Sin necesidad de registro · Un segundo</p>
            </div>
          )}

          {/* Load Error with Recovery Actions */}
          {!isLoadingLink && loadError && (
            <div className="w-full max-w-lg p-6 sm:p-7 bg-slate-900/95 border-2 border-amber-500/40 rounded-3xl text-center shadow-2xl backdrop-blur-md animate-fade-in">
              <div className="w-14 h-14 rounded-2xl bg-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-3.5 border border-amber-500/30 shadow-lg shadow-amber-500/10">
                <AlertCircle className="w-7 h-7" />
              </div>
              <h3 className="text-xl font-black text-white mb-1.5">No encontramos esas cajas específicas</h3>
              <p className="text-xs sm:text-sm text-slate-300 mb-6 leading-relaxed">
                {loadError} <br className="hidden sm:inline" />
                ¡No te preocupes! Puedes sortear 5 cajas sorpresa nuevas al azar para jugar ahora mismo.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  onClick={handleNewRandomDraw}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 transition-all cursor-pointer transform hover:scale-105 active:scale-95"
                >
                  <span>🎲 Abrir 5 Cajas Nuevas al Azar</span>
                </button>

                {isAdmin && (
                  <>
                    <button
                      onClick={() => {
                        setLoadError(null);
                        setIsManagerOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs border border-slate-700 transition-colors cursor-pointer"
                    >
                      <span>🏪 Mis Restaurantes</span>
                    </button>

                    <button
                      onClick={handleGoToCreator}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs border border-amber-500/30 transition-colors cursor-pointer"
                    >
                      <span>✍️ Crear Cajas</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Creator Mode (Admin Only) */}
          {!isLoadingLink && !loadError && isAdmin && viewMode === 'create' && (
            <div className="w-full">
              <div className="max-w-4xl mx-auto px-4 mb-4 flex justify-between items-center">
                <button
                  onClick={handleGoToPlay}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                >
                  ← Volver al Juego de las Cajas
                </button>
                <button
                  onClick={() => setIsManagerOpen(true)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 transition-colors cursor-pointer"
                >
                  🏪 Ver Mis Restaurantes
                </button>
              </div>
              <CreatorForm
                initialData={activeGame}
                onGameCreated={handleGameCreated}
                onPreview={handlePreview}
              />
            </div>
          )}

          {/* Full View for Restaurants Management (Admin Only) */}
          {!isLoadingLink && !loadError && isAdmin && viewMode === 'restaurants' && (
            <div className="w-full max-w-4xl mx-auto py-2 animate-fade-in">
              <RestaurantManagerModal
                isOpen={true}
                isEmbedded={true}
                onClose={() => setViewMode('play')}
                onSelectFivePlaces={handleApplyFiveFromManager}
                onPlacesUpdated={handlePlacesUpdated}
                onOpenRateModal={(place) => openRateModal(place)}
              />
            </div>
          )}

          {/* Full View for Admin Panel (Admin Only) */}
          {!isLoadingLink && !loadError && isAdmin && viewMode === 'admin' && (
            <div className="w-full max-w-4xl mx-auto py-2 animate-fade-in">
              <AdminPanelModal
                isOpen={true}
                isEmbedded={true}
                isAdmin={isAdmin}
                shareUrl={publicShareUrl}
                onClose={() => setViewMode('play')}
                onLoginSuccess={handleAdminLoginSuccess}
                onLogout={handleAdminLogout}
                places={allPlaces}
                onPlacesUpdated={handlePlacesUpdated}
                onReviewDeleted={handleReviewDeleted}
                onReviewSaved={handleReviewSaved}
                onOpenRateModal={(place) => openRateModal(place)}
              />
            </div>
          )}

          {/* Game Mode (Main Game / Recipient / Preview) */}
          {!isLoadingLink && !loadError && (viewMode === 'play' || viewMode === 'preview' || !isAdmin) && activeGame && (
            <GameView
              gameData={activeGame}
              isRecipientMode={isRecipient}
              isAdmin={isAdmin}
              onGoToCreator={isAdmin && !isRecipient ? handleGoToCreator : undefined}
              onNewDraw={handleNewRandomDraw}
              onOpenRestaurantManager={isAdmin ? () => setIsManagerOpen(true) : undefined}
              onOpenAdminPanel={isAdmin ? () => setIsAdminOpen(true) : undefined}
              onOpenRateModal={openRateModal}
              onOpenedPlacesChange={setOpenedPlaces}
              isCreatorPreview={viewMode === 'preview'}
            />
          )}
        </main>

        {/* Restaurant Database Management Modal (Admin Only) */}
        <RestaurantManagerModal
          isOpen={isAdmin && isManagerOpen}
          onClose={() => setIsManagerOpen(false)}
          onSelectFivePlaces={handleApplyFiveFromManager}
          onPlacesUpdated={handlePlacesUpdated}
          onOpenRateModal={(place) => openRateModal(place)}
        />

        {/* Admin Panel Modal (Admin Only) */}
        <AdminPanelModal
          isOpen={isAdmin && isAdminOpen}
          isAdmin={isAdmin}
          shareUrl={publicShareUrl}
          onClose={() => setIsAdminOpen(false)}
          onLoginSuccess={handleAdminLoginSuccess}
          onLogout={handleAdminLogout}
          places={allPlaces}
          onPlacesUpdated={handlePlacesUpdated}
          onReviewDeleted={handleReviewDeleted}
          onReviewSaved={handleReviewSaved}
          onOpenRateModal={(place) => openRateModal(place)}
        />

        {/* Admin Login Modal */}
        <AdminLoginModal
          isOpen={isLoginModalOpen && !isAdmin}
          onClose={handleCloseLoginModal}
          onLoginSuccess={handleAdminLoginSuccess}
        />

        {/* Rate Visit Modal ("Ya Fuimos") */}
        <RateVisitModal
          isOpen={isRateModalOpen}
          isAdmin={isAdmin}
          onClose={closeRateModal}
          restaurant={ratingPlace}
          openedPlaces={openedPlaces}
          adminPlaces={isAdmin ? allPlaces : []}
          onReviewSaved={handleReviewSaved}
          onReviewDeleted={handleReviewDeleted}
        />

        {/* GitHub Export Modal (Admin Only) */}
        <GitHubModal
          isOpen={isAdmin && isGithubOpen}
          onClose={() => setIsGithubOpen(false)}
        />

        {/* Bottom Footer */}
        <footer className="w-full py-5 text-center text-xs text-slate-500 border-t border-slate-900/60 backdrop-blur-sm">
          <div className="flex items-center justify-center gap-3 sm:gap-4 flex-wrap px-4">
            <span className="font-semibold text-slate-400">🎁 5 Cajas Sorpresa Gastro</span>
            {isAdmin && (
              <>
                <span>·</span>
                <button
                  onClick={() => setIsManagerOpen(true)}
                  className="text-emerald-400 hover:text-emerald-300 font-bold transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline"
                  title="Abrir base de datos de Mis Restaurantes"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Mis Restaurantes ({allPlaces.length})</span>
                </button>
                <span>·</span>
                <button
                  onClick={() => setIsAdminOpen(true)}
                  className="text-amber-400 hover:text-amber-300 font-bold transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline"
                  title="Abrir Panel de Administrador"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Panel Admin</span>
                </button>
                <span>·</span>
                <button
                  onClick={() => setIsGithubOpen(true)}
                  className="text-slate-300 hover:text-white font-bold transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline"
                  title="Ver instrucciones y descargar zip para GitHub"
                >
                  <Github className="w-3.5 h-3.5" />
                  <span>Código en GitHub</span>
                </button>
                <span>·</span>
                <button
                  onClick={handleAdminLogout}
                  className="text-rose-400 hover:text-rose-300 font-bold transition-colors cursor-pointer inline-flex items-center gap-1 hover:underline"
                  title="Cerrar sesión de administrador"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Cerrar sesión</span>
                </button>
              </>
            )}
          </div>
        </footer>
      </div>
    </APIProvider>
  );
}
