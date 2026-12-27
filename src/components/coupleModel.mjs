export const cities=['Cádiz','Sevilla'];
export function nearest(lat,lon){
  const d=(a,b)=>Math.hypot((lat-a)*111,(lon-b)*89);
  const c=d(36.53,-6.29),s=d(37.39,-5.99);
  return Math.min(c,s)>100?null:c<s?'Cádiz':'Sevilla';
}
export const describe=p=>p.description?.trim() ||
  (p.cuisine ? 'En '+(p.address||p.city||'Cádiz')+' encontrarás '+p.cuisine.replaceAll(' & ',' y ').toLowerCase()+'.' : 'Un lugar para descubrir juntos en '+(p.address||p.city||'Cádiz')+'.');
export const normalized=s=>s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
export function summarize(p,entries){
  const visits=entries.filter(e=>e.place===p.id);
  const scored=visits.filter(e=>e.score>0);
  const n=p.previousCount||0;
  const total=scored.reduce((sum,e)=>sum+e.score,0)+n*(p.previousScore||0);
  return {...p,visited:!!(p.visited||n||visits.length),mean:total?Number((total/(scored.length+n)).toFixed(1)):0};
}
export function play(game,device,index,kind,random=Math.random){
  if(!game || game.winner!=null || !Number.isInteger(index)||index<0||index>=game.ids.length)throw Error('Esta partida ha cambiado.');
  const picks=game.picks, votes=game.votes;
  if(kind==='pick'){
    if(picks.length>=2 || picks.some(p=>p.device===device || p.index===index))throw Error('Caja ya elegida. Prueba otra.');
    return {...game,picks:[...picks,{device,index}]};
  }
  if(picks.length!==2||!picks.some(p=>p.device===device)||!picks.some(p=>p.index===index)||votes.some(v=>v.device===device))throw Error('No es tu turno.');
  const next=[...votes,{device,index}];
  const tie=next.length===2&&next[0].index!==next[1].index;
  return {...game,votes:next,tie,winner:next.length===2?next[tie&&random()<0.5?0:1].index:null};
}

export function resolvedPlace(p){
  if(p?.name!=='Bodega La Niña L´Antonio'||p.city!=='Sevilla'||p.address?.trim()!=='Sevilla')return p;
  const address='Calle del Ángel, 39, Camas, Sevilla';
  return {...p,address,mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+address)};
}
