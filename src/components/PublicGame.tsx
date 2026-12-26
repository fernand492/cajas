import {describe} from './coupleModel.mjs';
import React, {useEffect,useRef,useState} from 'react';
import {FoodChoice,SurpriseGameData} from '../types';

import {canOpen} from '../utils/draw.mjs';

import {Heart, Settings, Gift, Star, Shuffle, X, Volume2, VolumeX} from 'lucide-react';

import { playShakeSuspense, playRevealFanfare, toggleMute, getMuteState } from '../utils/sound';
import { fireCelebration } from '../utils/confetti';


interface GameViewProps {
  paired?:boolean;
  onStart?:()=>void;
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
  catalog:FoodChoice[];
  onFiltered:(p:FoodChoice[])=>void;
}

const captions=['Y tú conmigo.','Hoy el destino pone la mesa.','Otra aventura gastronómica juntos.','La mejor parte es contigo.'];
const titles={result:'Vuestra elección',settings:'Ajustes',filters:'Nuevo sorteo',labels:'Fichas y favoritos',history:'Nuestros destinos'};
type Page=keyof typeof titles;
type Visit={at:number;name:string;address?:string;box:number};
function Sheet({close,title,children}:{close:()=>void;title:string;children:React.ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    const old=document.body.style.overflow;
    document.body.style.overflow='hidden';
    dialog.showModal();
    return ()=>{dialog.close();document.body.style.overflow=old};
  },[]);
  return <dialog ref={ref} aria-label={title} className="g-sheet" onCancel={e=>{e.preventDefault();close()}}
    onClick={e=>{if(e.target===ref.current)close()}}>
    <div><header><h2>{title}</h2><button aria-label="Cerrar" onClick={close}><X size={20}/></button></header>{children}</div>
  </dialog>
}

export function GameView({onStart,paired,gameData,catalog,onFiltered,onOpenedPlacesChange,isRecipientMode,isAdmin,onGoToCreator,onOpenRateModal,isCreatorPreview}:GameViewProps){
  const options=gameData.options;
  const gameKey=gameData.id+'::'+gameData.createdAt+'::'+options.map(o=>o.id).join('|');
  const boxes=options;
  const [winner,choose]=useState<number|null>(null);
  const [opened,reveal]=useState<number[]>([]);
  const [extra,joker]=useState(false);
  const [busy,animate]=useState<number|null>(null);
  const [page,show]=useState<Page|null>(null);
  const [muted,mute]=useState(getMuteState);
  const [map,showMap]=useState(false);
  const [caption]=useState(()=>paired?captions[Math.floor(Math.random()*captions.length)]:'Elige una para descubrirlo.');
  const timer=useRef<number|undefined>(undefined);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  const result=winner!==null?[winner]:opened;
  const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function open(i:number){
    if(!canOpen(i,boxes.length,opened,extra,winner,busy!==null))return;
    onStart?.();
    animate(i);
    timer.current=window.setTimeout(()=>{
      animate(null);reveal([...opened,i]);joker(false);showMap(false);show('result');
      if(!reduce())fireCelebration();
      playRevealFanfare();
    },reduce()?0:850);
    playShakeSuspense();
  }
  function confirm(i:number){
    if(winner!==null || !opened.includes(i))return;
    choose(i);joker(false);showMap(false);
  }
  const comparing=opened.length===2 && winner===null;
  const visibleCount=boxes.length;
  return <section className="g-game">
    <div className="g-intro">
      <div className="g-kicker"><Heart size={13} fill="currentColor"/> {isCreatorPreview?'Vista previa':paired?'Una mesa para dos':'Cajas sorpresa'}</div>
      <h1>{gameData.title||'¿Dónde comemos hoy?'}</h1>
      <p aria-live="polite">{busy!==null?'Abriendo la caja '+(busy+1)+'…':extra?'Comodín activo. Elige otra caja.':winner!==null?'Hoy vamos a '+boxes[winner].name:opened.length?'Vuelve a ver el resultado para decidir.':(visibleCount===5?'Cinco cajas. Un destino. ':visibleCount+' cajas. ')+caption}</p>
    </div>
    <div className={'g-grid '+(visibleCount%2?'odd':'')} style={{'--count':Math.min(5,visibleCount)} as React.CSSProperties}>
      {boxes.map((p,i)=>{
        const seen=opened.includes(i),enabled=canOpen(i,visibleCount,opened,extra,winner,busy!==null);
        return <button key={i} style={{'--tone':['#fa4766','#23c5ab','#b082ff','#ff9f3f','#599bff'][i%5]} as React.CSSProperties}
          className={'g-card '+(busy===i?'opening ':'')+(seen?'seen':'')}
          disabled={busy!==null||(!seen&&!enabled)} aria-label={seen?'Ver resultado, caja '+(i+1):'Abrir caja '+(i+1)}
          onClick={()=>seen?show('result'):open(i)}>
          <span className="g-number">CAJA 0{i+1}</span>
          {seen?<strong>{winner===i?'♥ ':''}{p.name}</strong>:<span aria-hidden className="g-gift"><i/><b/><em/><u>?</u></span>}
        </button>
      })}
    </div>
    {!!opened.length && <button className="g-return" disabled={busy!==null} onClick={()=>show('result')}>{comparing?'Comparar restaurantes':'Ver resultado'}</button>}
    {extra && <button className="g-return" disabled={busy!==null} onClick={()=>{joker(false);show('result')}}>Cancelar comodín</button>}
    <button onClick={()=>mute(toggleMute())}>Sonido {muted?'desactivado':'activado'}</button>
    {page&&<Sheet key={page} close={()=>show(null)} title={page==='result'?(winner!==null?'¡Ya tenemos mesa elegida!':comparing?'¿Con cuál os quedáis?':'Vuestra sorpresa'):titles[page]}>
      {page==='result'&&<>
        {result.map(i=>{
          const p=boxes[i],rating=p.review;
          const url=p.mapsUrl&&/^https?:\/\//i.test(p.mapsUrl)?p.mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+(p.address||''));
          return <article key={i}><small>CAJA {i+1} {rating?' · ★ '+rating.score.toFixed(1)+'/10':''}</small>
            <h3>{p.name}</h3><p>{[p.address,p.cuisine].filter(Boolean).join(' · ')}</p>
            <p>{describe(p)}</p>
            {winner===null?<button className="primary" onClick={()=>confirm(i)}>{comparing?'Elegir este':'Elegimos este sitio'}</button>:
              <a className="primary" target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent('¡Hoy vamos a '+p.name+'! '+url)}>Enviar destino por WhatsApp</a>}
            <div className="g-actions"><a href={url} target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
              <button onClick={()=>{show(null);onOpenRateModal?.(p)}}>Valorar</button></div>
          </article>
        })}
        {winner===null&&!comparing&&visibleCount>1&&<button onClick={()=>{joker(true);show(null)}}>Usar comodín · abrir otra caja</button>}

      </>}
    </Sheet>}
  </section>
}
