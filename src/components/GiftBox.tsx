import React from 'react';

// Shared by all the games and the private invitation.
export const BOX_COLORS=['#fa4766','#23c5ab','#b082ff','#ff9f3f','#599bff'] as const;
export function GiftArtwork({symbol='?'}:{symbol?:string}){
  return <span aria-hidden="true" className="g-gift"><i/><b/><em/><u>{symbol}</u></span>;
}
export function GiftBox({index,label,onClick,disabled=false,opening=false,openedName,chosen=false}:{index:number;label:string;onClick:()=>void;disabled?:boolean;opening?:boolean;openedName?:string;chosen?:boolean}){
  return <button type="button" className={'g-card'+(opening?' opening':'')+(openedName?' seen':'')+(chosen?' chosen':'')} style={{'--tone':BOX_COLORS[index%BOX_COLORS.length]} as React.CSSProperties} aria-label={label} disabled={disabled} onClick={onClick}>
    <span className="g-number">CAJA {String(index+1).padStart(2,'0')}</span>
    {openedName?<strong>{openedName}</strong>:<GiftArtwork symbol={chosen?'✓':'?'}/>}
    {chosen&&<span className="g-picked">Elegida</span>}
  </button>
}
