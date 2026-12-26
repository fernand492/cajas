export function mix(items, random = Math.random) {
  const result = [...items];
  for (let i=result.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
export function keyFor(place) {
  return place.name.trim().toLocaleLowerCase('es')+'|'+(place.address||'').trim().toLocaleLowerCase('es');
}
export function eligible(list, labels, filters) {
  const unique = new Map();
  for (const p of list) {
    const key=keyFor(p), tag=labels[key]||{};
    if(filters.safe && !['dedicated','checked'].includes(tag.gluten)) continue;
    if(filters.veg && !['vegetarian','vegan'].includes(tag.veg)) continue;
    if(filters.area && p.address!==filters.area) continue;
    if(filters.favorite && !tag.favorite) continue;
    if(filters.fresh && p.review) continue;
    if(filters.price && !(Number(tag.price)>0 && Number(tag.price)<=Number(filters.price))) continue;
    unique.set(key,p);
  }
  return Array.from(unique.values());
}
export function canOpen(index,count,opened,extra,winner,busy) {
  return Number.isInteger(index) && index>=0 && index<count && !busy && winner===null &&
    !opened.includes(index) && (opened.length===0 || (opened.length===1 && extra));
}
