import React from 'react';
import { FoodChoice } from '../types';
import { Sparkles, Lock, Utensils, MapPin, CheckCircle2, Star, RotateCcw } from 'lucide-react';
import { playHoverSound } from '../utils/sound';
import { getAuthoritativeReview, getReviewCount } from '../utils/reviewsService';

interface MysteryBoxProps {
  boxNumber: number; // 1, 2, 3, 4, 5
  themeIndex: number; // 0, 1, 2, 3, 4
  option: FoodChoice;
  isOpening: boolean;
  isOpened: boolean;
  isLockedOut: boolean;
  isSecondChanceMode?: boolean;
  openedOrder?: number;
  onClick: () => void;
  onRate?: (option: FoodChoice) => void;
}

interface BoxTheme {
  name: string;
  gradient: string;
  border: string;
  glow: string;
  ribbon: string;
  accentText: string;
  badgeBg: string;
  cardBg: string;
  label: string;
}

const BOX_THEMES: BoxTheme[] = [
  {
    name: 'Ruby Carmesí',
    gradient: 'from-rose-600 via-red-500 to-amber-600',
    border: 'border-rose-400/50 hover:border-rose-300',
    glow: 'shadow-[0_0_35px_rgba(244,63,94,0.45)]',
    ribbon: 'from-amber-300 via-yellow-200 to-amber-400',
    accentText: 'text-rose-300',
    badgeBg: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    cardBg: 'from-rose-950/90 via-slate-900/90 to-red-950/90',
    label: 'Caja Misterio #1',
  },
  {
    name: 'Esmeralda Menta',
    gradient: 'from-emerald-600 via-teal-500 to-cyan-600',
    border: 'border-emerald-400/50 hover:border-emerald-300',
    glow: 'shadow-[0_0_35px_rgba(16,185,129,0.45)]',
    ribbon: 'from-amber-200 via-yellow-100 to-yellow-300',
    accentText: 'text-emerald-300',
    badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    cardBg: 'from-emerald-950/90 via-slate-900/90 to-teal-950/90',
    label: 'Caja Misterio #2',
  },
  {
    name: 'Amatista Real',
    gradient: 'from-purple-600 via-indigo-500 to-pink-600',
    border: 'border-purple-400/50 hover:border-purple-300',
    glow: 'shadow-[0_0_35px_rgba(168,85,247,0.45)]',
    ribbon: 'from-amber-300 via-yellow-200 to-amber-400',
    accentText: 'text-purple-300',
    badgeBg: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    cardBg: 'from-purple-950/90 via-slate-900/90 to-indigo-950/90',
    label: 'Caja Misterio #3',
  },
  {
    name: 'Oro Cósmico',
    gradient: 'from-amber-500 via-orange-500 to-yellow-500',
    border: 'border-amber-400/50 hover:border-amber-300',
    glow: 'shadow-[0_0_35px_rgba(245,158,11,0.5)]',
    ribbon: 'from-yellow-100 via-white to-amber-200',
    accentText: 'text-amber-300',
    badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    cardBg: 'from-amber-950/90 via-slate-900/90 to-orange-950/90',
    label: 'Caja Misterio #4',
  },
  {
    name: 'Zafiro Océano',
    gradient: 'from-blue-600 via-indigo-500 to-cyan-500',
    border: 'border-blue-400/50 hover:border-blue-300',
    glow: 'shadow-[0_0_35px_rgba(59,130,246,0.5)]',
    ribbon: 'from-cyan-200 via-sky-100 to-blue-300',
    accentText: 'text-blue-300',
    badgeBg: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    cardBg: 'from-blue-950/90 via-slate-900/90 to-indigo-950/90',
    label: 'Caja Misterio #5',
  },
];

export const MysteryBox: React.FC<MysteryBoxProps> = ({
  boxNumber,
  themeIndex,
  option,
  isOpening,
  isOpened,
  isLockedOut,
  isSecondChanceMode = false,
  openedOrder,
  onClick,
  onRate,
}) => {
  const theme = BOX_THEMES[themeIndex % BOX_THEMES.length];
  const review = getAuthoritativeReview(option.id, option.name, option.review);

  // Case 1: This box was opened and revealed!
  if (isOpened) {
    return (
      <div className="relative group w-full">
        {/* Glowing backdrop burst */}
        <div className={`absolute -inset-1.5 bg-gradient-to-r ${theme.gradient} rounded-3xl blur-lg opacity-50`} />
        
        <div className={`relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-b ${theme.cardBg} p-5 sm:p-6 shadow-2xl backdrop-blur-sm transition-transform duration-200 transform scale-[1.01]`}>
          {/* Top banner tag */}
          <div className="flex items-center justify-between gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold tracking-wide uppercase bg-amber-500/20 text-amber-300 border border-amber-400/40">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-spin" />
              {openedOrder === 2 ? '¡2ª Opción Revelada!' : openedOrder === 1 ? '¡1ª Opción Revelada!' : '¡Elección Revelada!'}
            </span>
            <span className="text-xs font-medium text-slate-400">
              Caja #{boxNumber}
            </span>
          </div>

          {/* Restaurant highlight */}
          <div className="text-center py-3">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-tr from-amber-400 to-rose-500 text-slate-950 shadow-lg shadow-amber-500/30 mb-3 transform hover:rotate-6 transition-transform">
              <Utensils className="w-8 h-8" />
            </div>

            <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight drop-shadow-md mb-2 break-words">
              {option.name}
            </h3>

            {/* Address display */}
            {option.address && (
              <div className="mt-1 mb-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold max-w-full shadow-inner">
                <MapPin className="w-4 h-4 text-rose-400 shrink-0 fill-rose-400/20" />
                <span className="truncate">{option.address}</span>
              </div>
            )}

            {option.cuisine && (
              <p className="inline-block text-sm font-semibold text-amber-200/90 bg-amber-950/60 px-3 py-1 rounded-lg border border-amber-500/20 mb-2">
                🍽️ {option.cuisine}
              </p>
            )}

            {option.note && (
              <p className="text-xs sm:text-sm text-slate-300 mt-2 italic px-2">
                "{option.note}"
              </p>
            )}

            {/* PREVIOUS VISIT RATING & NOTE (If already visited) */}
            {review && (
              <div className="mt-3.5 p-3 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-amber-500/20 border-2 border-amber-400/50 text-left shadow-lg">
                <div className="flex items-center justify-between mb-1 flex-wrap gap-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-400 text-slate-950 shadow-sm">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>Nota media: {review.score.toFixed(1)}/10</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-[10px] text-emerald-300 font-bold">
                    {(() => {
                      const c = getReviewCount(review);
                      return `Valorado ${c} ${c === 1 ? 'vez' : 'veces'}`;
                    })()}
                  </span>
                </div>
                {review.note && (
                  <p className="text-xs text-amber-100 font-medium italic mt-1.5 leading-relaxed bg-slate-950/50 p-2 rounded-xl border border-amber-500/20">
                    💬 "{review.note}"
                  </p>
                )}
              </div>
            )}
          </div>

          {onRate && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRate({ ...option, review });
              }}
              className="mt-3 w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-transform active:scale-95 cursor-pointer"
              title={review ? 'Volver a valorar este restaurante' : 'Valorar este restaurante con tu nombre'}
            >
              {review ? <RotateCcw className="w-4 h-4" /> : <Star className="w-4 h-4 fill-slate-950 text-slate-950" />}
              <span>{review ? `Volver a valorar (${review.score.toFixed(1)} ⭐)` : 'Valorar'}</span>
            </button>
          )}

          {/* Status sealed indicator */}
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-center gap-2 text-xs font-medium text-emerald-400 bg-emerald-950/40 py-2 px-3 rounded-xl border border-emerald-500/20">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Destino sellado · No hay vuelta atrás</span>
          </div>
        </div>
      </div>
    );
  }

  // Case 2: Another box was already opened (this one is locked out and can't be chosen)
  if (isLockedOut) {
    return (
      <div className="relative opacity-40 grayscale-[0.4] transition-all duration-300 select-none">
        <div className="rounded-2xl border border-white/10 bg-slate-900/60 backdrop-blur-md p-6 sm:p-7 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-800 text-slate-400 mb-3 border border-slate-700/60">
            <Lock className="w-6 h-6" />
          </div>
          <div className="text-sm font-bold text-slate-400">Caja #{boxNumber}</div>
          <p className="text-xs text-slate-500 mt-1">Caja cerrada y sellada</p>
        </div>
      </div>
    );
  }

  // Case 3: Mystery box ready to be clicked or currently rattling
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isOpening}
      className={`group relative w-full text-left focus:outline-none transition-transform duration-150 transform active:scale-95 cursor-pointer ${
        isOpening ? 'animate-box-rattle pointer-events-none' : 'hover:-translate-y-1.5'
      }`}
    >
      {/* Ambient hover glow */}
      <div 
        className={`absolute -inset-1 rounded-2xl bg-gradient-to-r ${theme.gradient} opacity-0 group-hover:opacity-40 blur-md transition-opacity duration-200`} 
      />

      {/* Main 3D Gift Box Card */}
      <div 
        className={`relative overflow-hidden rounded-2xl border-2 ${theme.border} bg-slate-900/90 backdrop-blur-sm p-5 sm:p-6 shadow-xl transition-colors duration-200 ${
          isOpening ? theme.glow : 'group-hover:' + theme.glow
        }`}
      >
        {/* Subtle decorative grid lines */}
        <div className="absolute inset-0 bg-[radial-gradient(#ffffff0a_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

        {/* Top Header */}
        <div className="flex items-center justify-between mb-4">
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider border ${theme.badgeBg}`}>
            Caja #{boxNumber}
          </span>
          {isSecondChanceMode ? (
            <span className="flex items-center gap-1 text-[11px] font-black uppercase tracking-wide text-emerald-300 bg-emerald-500/20 px-2.5 py-0.5 rounded-full border border-emerald-500/40 animate-pulse">
              ¡Ábreme!
            </span>
          ) : (
            <span className="flex items-center gap-1 text-xs text-slate-400 font-medium">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              Sorpresa
            </span>
          )}
        </div>

        {/* 3D Gift Box Graphic */}
        <div className="relative py-4 flex flex-col items-center justify-center">
          {/* Box Lid & Bow */}
          <div className="relative z-10 flex flex-col items-center">
            {/* Golden Bow Ribbons */}
            <div className="flex items-center justify-center gap-1 -mb-1">
              <div className={`w-5 h-4 rounded-full bg-gradient-to-b ${theme.ribbon} border border-amber-200/60 shadow-md transform -rotate-15`} />
              <div className="w-3 h-3 rounded-full bg-amber-400 border border-amber-200 shadow-inner z-10" />
              <div className={`w-5 h-4 rounded-full bg-gradient-to-b ${theme.ribbon} border border-amber-200/60 shadow-md transform rotate-15`} />
            </div>

            {/* Lid */}
            <div className={`w-32 sm:w-36 h-7 rounded-t-lg bg-gradient-to-r ${theme.gradient} border-t-2 border-x-2 border-white/40 shadow-lg relative flex items-center justify-center`}>
              <div className={`w-6 h-full bg-gradient-to-b ${theme.ribbon} shadow-sm`} />
            </div>
          </div>

          {/* Box Body */}
          <div className={`w-28 sm:w-32 h-24 rounded-b-xl bg-gradient-to-br ${theme.gradient} border-2 border-white/20 shadow-2xl relative flex items-center justify-center -mt-0.5 group-hover:scale-105 transition-transform duration-300`}>
            {/* Vertical Ribbon */}
            <div className={`absolute top-0 bottom-0 w-6 bg-gradient-to-b ${theme.ribbon} shadow-inner flex items-center justify-center`} />

            {/* Horizontal Ribbon */}
            <div className={`absolute left-0 right-0 h-4 bg-gradient-to-r ${theme.ribbon} shadow-sm`} />

            {/* Mystery Question Mark Circle */}
            <div className="relative z-10 w-11 h-11 rounded-full bg-slate-950/90 border-2 border-amber-300 shadow-xl flex items-center justify-center group-hover:scale-110 transition-transform">
              <span className="text-xl font-black text-amber-300 animate-pulse">?</span>
            </div>
          </div>
        </div>

        {/* Call to action text below box */}
        <div className="text-center mt-3">
          <p className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors">
            {isOpening ? '¡Abriendo caja...!' : 'Toca para abrir'}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            {isOpening ? 'Descubriendo tu destino...' : '1 oportunidad única'}
          </p>
        </div>
      </div>
    </button>
  );
};
