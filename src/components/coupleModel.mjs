export const cities=['Cádiz','Sevilla'];
export const diaryZones=[...cities,'Escapadas'];
export function nearest(lat,lon){
  const d=(a,b)=>Math.hypot((lat-a)*111,(lon-b)*89);
  const c=d(36.53,-6.29),s=d(37.39,-5.99);
  return Math.min(c,s)>100?null:c<s?'Cádiz':'Sevilla';
}
export const describe=p=>p.description?.trim() ||
  (p.cuisine ? 'En '+(p.address||p.city||'Cádiz')+' encontrarás '+p.cuisine.replaceAll(' & ',' y ').toLowerCase()+'.' : 'Un lugar para descubrir juntos en '+(p.address||p.city||'Cádiz')+'.');
export const normalized=s=>s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/\s+/g,' ');
// Old entries combined a visit, an opinion and photographs. Keep all their data,
 // but separate the two views without guessing an author's identity.
export const hasOpinion=e=>!!e.place&&(e.kind==='review'||(!e.kind&&(e.score>0||!!e.note?.trim())));
export const isOpinion=e=>hasOpinion(e)&&!e.reviewHidden;
export const isMemory=e=>!e.memoryHidden&&e.kind!=='review'&&(!hasOpinion(e)||!!(e.title?.trim()||e.photos?.length||e.memoryNote?.trim()));
export const memoryText=e=>hasOpinion(e)?e.memoryNote||'':e.note||'';
export function summarize(p,entries){
  const visits=entries.filter(e=>e.place===p.id);
  const opinions=visits.filter(isOpinion);
  const scored=opinions.filter(e=>Number.isFinite(e.score)&&e.score>0&&e.score<=10);
  const previousCount=Math.max(0,Number(p.previousCount)||0);
  const previousScore=Number(p.previousScore)||0;
  const previousScored=previousScore>0&&previousScore<=10?previousCount:0;
  const scoredCount=scored.length+previousScored;
  const total=scored.reduce((sum,e)=>sum+e.score,0)+previousScored*previousScore;
  return {...p,visited:!!(p.visited||previousCount||visits.length),mean:scoredCount?Number((total/scoredCount).toFixed(1)):0,
    opinionCount:opinions.length+previousCount,scoredCount,previousCount,previousScore};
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

// Normalize only the grouping key. The stored destination spelling is never rewritten.
export function groupEscapadas(entries){
  const groups=new Map();
  const trips=entries.filter(e=>e.city==='Escapadas'&&isMemory(e)).slice().sort((a,b)=>
    String(b.date||'').localeCompare(String(a.date||''))||(b.at?.toMillis?.()||0)-(a.at?.toMillis?.()||0));
  for(const entry of trips){
    const destination=String(entry.destination||'').trim().replace(/\s+/g,' ')||'Sin destino';
    const key=normalized(destination);
    if(!groups.has(key))groups.set(key,{key,destination,entries:[]});
    groups.get(key).entries.push(entry);
  }
  return Array.from(groups.values());
}
