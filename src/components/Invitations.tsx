import {notifyPartner} from './Alerts';
import React,{useEffect,useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {auth,guest} from './pairDb';
import {resolvedPlace,describe} from './coupleModel.mjs';
import {writeBatch,onSnapshot,collection} from 'firebase/firestore';
import {db,ref,read,secret,reviseDate,compress} from './pairDb';
import {mix} from '../utils/draw.mjs';
import {BOX_COLORS,GiftArtwork} from './GiftBox';
import './invitation.css';

const stamp=(ms:number)=>new Date(ms).toLocaleString('es-ES',{dateStyle:'long',timeStyle:'short'});
const fragment=(d:any)=>'#cita/'+(d.private?'p':'a')+'/'+d.id;
const manageUrl=(d:any)=>location.origin+location.pathname+'#gestion/'+(d.private?'p':'a')+'/'+d.id;
const urlFor=(d:any)=>location.origin+location.pathname+fragment(d);
const storageKey='mesa:invitaciones:1';
function saved(){
  try{return (JSON.parse(localStorage.getItem(storageKey)||'[]') as string[]).filter(s=>/^[a-zA-Z0-9]{20}$/.test(s)).slice(0,20)}
  catch{return []}
}
function keep(id:string){
  try{localStorage.setItem(storageKey,JSON.stringify([id,...saved().filter(s=>s!==id)].slice(0,20)))}catch{}
}
export function useInvitations(uid:string,publicDates:any[],go:(s:string)=>void,setCity:(s:string)=>void){
  const [privateList,setList]=useState<any[]>([]),[focus,select]=useState(''),[info,note]=useState('');
  function remember(d:any){
    if(d.private){keep(d.id);setList(list=>[d,...list.filter(a=>a.id!==d.id)])}
    select(fragment(d));note('');
  }
  useEffect(()=>{
    if(!uid)return;
    const stops=saved().map(id=>onSnapshot(ref(uid,'privateDates',id),snap=>{
      setList(list=>[...list.filter(a=>a.id!==id),...(snap.exists()?[{...snap.data(),id,private:true}]:[])]);
    }));
    return ()=>stops.forEach(stop=>stop());
  },[uid,focus]);
  const all=[...publicDates,...privateList].sort((a,b)=>a.unlock.toMillis()-b.unlock.toMillis());
  const remove=(d:any)=>{if(d.private){setList(l=>l.filter(a=>a.id!==d.id));try{localStorage.setItem(storageKey,JSON.stringify(saved().filter(id=>id!==d.id)))}catch{}}};
  return {all,focus,info,remember,remove};
}
function Clock({at}: {at:number}){
  const [now,set]=useState(Date.now);
  useEffect(()=>{const timer=setInterval(()=>set(Date.now()),1000);return ()=>clearInterval(timer)},[]);
  const n=Math.max(0,Math.ceil((at-now)/1000));
  const pad=(v:number)=>String(Math.floor(v)).padStart(2,'0');
  return <div className="countDate">{n?(n>=86400?Math.floor(n/86400)+' d ':'')+pad(n/3600%24)+':'+pad(n/60%60)+':'+pad(n%60):'¡Ya puedes abrirla!'}</div>;
}
// A one-off destination lives only in the time-locked surprise, never in the catalogue.
const customPrefix='one-off:';
function OneOff({value}:{value:string}){
  try{
    const [name,address]=JSON.parse(value.slice(customPrefix.length));
    if(typeof name==='string'&&typeof address==='string'&&name.trim()&&address.trim()){
      const url='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name+' '+address);
      return <section><small>Vuestra cita</small><h2>{name}</h2><p>{address}</p><a href={url} target="_blank" rel="noopener noreferrer">Mapa ↗</a></section>;
    }
  }catch{}
  return <p>No se pudo leer el destino de esta cita.</p>;
}
const covers:Record<string,string>={romantic:'Una noche especial',outdoors:'Una aventura juntos',night:'Luces de la ciudad'};
function Cover({value}:any){
  if(typeof value==='string'&&value.startsWith('data:image/jpeg;base64,'))return <img className="dateCover" src={value} alt="Portada de la invitación"/>;
  if(covers[value])return <div className={'dateTheme '+value} aria-hidden="true"><span>{value==='romantic'?'♡':value==='outdoors'?'☀':'✦'}</span></div>;
  return null;
}
function rememberDate(d:any,place:string,found:any){
  let title=found?.name||'Nuestra cita',id=found?.id||'';
  if(place.startsWith(customPrefix)){try{title=JSON.parse(place.slice(customPrefix.length))[0];id=''}catch{}}
  const draft={city:d.city,title:String(title).slice(0,90),place:id,note:'',date:new Date().toLocaleDateString('sv-SE')};
  try{sessionStorage.setItem('mesa:recuerdo:cita',JSON.stringify(draft));location.hash='recuerdo';}catch{alert('Abre el diario para guardar vuestro recuerdo.')}
}
function Invitation({d,uid,busy,admin,run,card,find,remove,now,solo=false,loadPlace}:any){
  const [place,reveal]=useState(''),[opening,animate]=useState(false),[copied,copy]=useState(''),[extras,setExtras]=useState<any>({});
  const at=d.unlock.toMillis(),url=urlFor(d);
  return <article className="invitation">
    <Cover value={d.cover}/>
    <small>{d.private?'Solo con enlace':'Pública'} · {d.city} · {stamp(at)}</small>
    {d.from&&<b>De {d.from}</b>}
    <h2>{d.hint||'Tengo una sorpresa para ti'}</h2>
    {d.dedication&&<p className="dedication">{d.dedication}</p>}
    {d.outfit&&<p>Qué ponerte · {d.outfit}</p>}
    {place?<>{place.startsWith(customPrefix)?<OneOff value={place}/>:card(find(place))}
      {extras.meeting&&<p><b>Punto de encuentro</b> {extras.meeting}</p>}
      {extras.after&&<p><b>Después de la cita</b> {extras.after}</p>}
      <button onClick={()=>rememberDate(d,place,find(place))}>Guardar en el diario</button>
      </>:<>
      <div aria-hidden="true" className={'dateGift '+(opening?'opening':'')} style={{'--tone':BOX_COLORS[0]} as React.CSSProperties}><GiftArtwork symbol="♥"/></div>
      <Clock at={at}/>
      <button className="hot" disabled={busy||now<at} onClick={()=>run(async()=>{
        const info=await read(uid,d.private?'privateSurprises':'surprises',d.id);
        if(!info)throw Error('Esta cita ya no está disponible.');
        if(solo&&!info.place.startsWith(customPrefix))await loadPlace(info.place);
        animate(true);
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(r=>setTimeout(r,850));
        setExtras(info);reveal(info.place);
      })}>{now<at?'Se abrirá a la hora indicada':'Descubrir destino'}</button>
    </>}
    {!solo&&<><div className="row">
      <button onClick={async()=>{try{await navigator.clipboard.writeText(url);copy('Enlace copiado')}catch{copy('Selecciona el enlace para copiarlo')}}}>Copiar enlace</button>
      <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent('💌 Tengo una cita secreta para ti. Abre tu invitación aquí '+url)}>Enviar por WhatsApp</a>
    </div>
    {copied&&<small>{copied}</small>}
    <input aria-label="Enlace de la cita" readOnly value={url} onFocus={e=>e.target.select()}/>
    </>}
    {!solo&&d.creator===uid&&now<at&&<a href={manageUrl(d)}>Editar cita · enlace de gestión</a>}
    {admin&&<button onClick={()=>{if(confirm('¿Retirar esta cita y desactivar el enlace?'))run(async()=>{
      const batch=writeBatch(db);
      for(const n of d.private?['privateDates','privateSurprises']:['dates','surprises'])batch.delete(ref(uid,n,d.id));
      await batch.commit();remove(d);
    })}}>Retirar cita</button>}
  </article>
}
export function Invitations(props:any){
  const {uid,city,dates,run,busy,list,veg,now}=props;
  const visible=dates.all.filter(d=>d.city===city).sort((a,b)=>{
    const rank=(d:any)=>fragment(d)===dates.focus?0:d.unlock.toMillis()>=now?1:2;
    return rank(a)-rank(b)||(rank(a)===2?-1:1)*(a.unlock.toMillis()-b.unlock.toMillis())
  });
  const tile=(d:any)=><Invitation {...props} key={fragment(d)} d={d} remove={dates.remove}/>;
  return <>
    <h1>Cita secreta</h1>
    {dates.info&&<p>{dates.info}</p>}
    {visible.slice(0,1).map(tile)}
    <DateForm {...props} />
    {visible.slice(1).map(tile)}
  </>
}
function localInput(ms:number){const d=new Date(ms);return new Date(ms-d.getTimezoneOffset()*60000).toISOString().slice(0,19)}
function DateForm({uid,city,dates,run,busy,list,veg,editing,onDone}:any){
  const [hidden,hide]=useState(!!editing?.private);
  const [choice,choose]=useState(editing?'keep':'');
  const pool=list.filter(p=>!veg||p.veg);
  return <form onSubmit={e=>{
      e.preventDefault();const el=e.currentTarget,d=new FormData(el);
      const field=(k:string)=>String(d.get(k)||'').trim();
      run(async()=>{
        const when=new Date(field('time')).getTime();
        if(!(when>Date.now()))throw Error('Elige una fecha futura.');
        let destination:string|undefined;
        if(field('place')==='keep'&&editing){destination=undefined}
        else if(['custom','activity'].includes(field('place'))){
          const name=field('venue'),address=field('location');
          if(!name||!address)throw Error('Indica el nombre del plan y la localidad o dirección.');
          destination=customPrefix+JSON.stringify([name,address]);
          if(new TextEncoder().encode(destination).length>1100)throw Error('Acorta el nombre o la dirección.');
        }else{
          const chosen=field('place')==='random'?mix(pool)[0]:pool.find(p=>p.id===field('place'));
          if(!chosen)throw Error('Elige un restaurante o escribe uno para esta cita.');
          destination=chosen.id;
        }
        const file=d.get('coverPhoto');
        const cover=file instanceof File&&file.size?await compress(file,180000):field('cover')==='keep'?editing?.cover||'':field('cover');
        const fields={city,cover,hint:field('hint'),outfit:field('outfit'),dedication:field('dedication'),from:field('from')};
        const locked:any={};
        if(destination!==undefined)locked.place=destination;
        for(const k of ['meeting','after'])if(!editing||field(k)||d.has('clear_'+k))locked[k]=field(k);
        if(editing){await reviseDate(uid,editing,when,fields,locked);onDone();}
        else {const item=await secret(uid,destination!,when,fields,hidden,locked);notifyPartner('date');dates.remember(item);el.reset();choose('');hide(false);window.scrollTo(0,0);}
      },editing?'Cita actualizada.':hidden?'Cita privada creada. Envía el enlace para que pueda verla.':'Cita publicada. Ya aparece en Inicio.');
    }}>
      <h2>{editing?'Editar cita':'Preparar sorpresa'}</h2>
      <label>Destino<select name="place" value={choice} onChange={e=>choose(e.target.value)} required>
        <option value="" disabled>Elige el restaurante o plan</option>
        {editing&&<option value="keep">Mantener destino actual</option>}
        <option value="custom">Escribir otro restaurante</option>
        <option value="activity">Otro plan · cine, paseo, excursión…</option>
        <optgroup label={'Restaurantes de '+city}>{pool.map(p=><option key={p.id} value={p.id}>{p.name} · {p.address}</option>)}</optgroup>
        {pool.length>0&&<option value="random">Sorpresa para los dos · al azar</option>}
      </select></label>
      {['custom','activity'].includes(choice)&&<>
        <label>{choice==='activity'?'Nombre del plan':'Nombre del restaurante'}<input name="venue" autoComplete="off" maxLength={90} required/></label>
        <label>Localidad o dirección<input name="location" autoComplete="off" placeholder="Calle, número y localidad" maxLength={150} required/></label>
        <small>Solo para esta cita. No necesita aprobación y no se añadirá al catálogo. Al abrir la sorpresa podrás ver el destino en Google Maps.</small>
      </>}
      {veg&&choice!=='custom'&&<small>Solo sitios con opciones vegetarianas.</small>}
      <label>Cuándo se puede abrir<input name="time" defaultValue={editing?localInput(editing.unlock.toMillis()):undefined} type="datetime-local" step="1" required/></label>
      <label>Firma opcional<input name="from" defaultValue={editing?.from} maxLength={40} placeholder="Tu nombre o apodo"/></label>
      <label>Pista visible antes de abrir<textarea name="hint" defaultValue={editing?.hint} maxLength={250} placeholder="Esta noche viajamos a Italia…"/></label>
      <label>Dedicatoria<textarea name="dedication" defaultValue={editing?.dedication} maxLength={300} placeholder="Por todas las primeras veces que nos quedan."/></label>
      <label>Cómo vestirse<input name="outfit" defaultValue={editing?.outfit} maxLength={120} placeholder="Algo cómodo para pasear"/></label>
      <label>Portada<select name="cover" defaultValue={editing?'keep':''}>
        {editing&&<option value="keep">Mantener portada</option>}<option value="">Sin portada</option>
        {Object.entries(covers).map(([v,label])=><option key={v} value={v}>{label}</option>)}
      </select></label>
      <label>O sube una foto de portada<input type="file" name="coverPhoto" accept="image/*"/></label>
      <small>La portada se verá antes de abrir la sorpresa.</small>
      <label>Punto de encuentro opcional<input name="meeting" maxLength={200} placeholder={editing?'Vacío conserva el actual':'Dónde os encontráis'}/></label>
      {editing&&<label><input type="checkbox" name="clear_meeting"/> Quitar punto de encuentro</label>}
      <label>Actividad después de la cita<input name="after" maxLength={220} placeholder={editing?'Vacío conserva la actual':'Paseo, cine, postre…'}/></label>
      {editing&&<label><input type="checkbox" name="clear_after"/> Quitar actividad posterior</label>}
      <small>El punto de encuentro y la actividad posterior se revelarán a la hora indicada.</small>
      {!editing&&<label><input type="checkbox" checked={hidden} onChange={e=>hide(e.target.checked)}/> Privada · solo con enlace</label>}
      <p>{hidden?'No aparece en el listado público. Envía el enlace por WhatsApp. Cualquiera que lo reciba podrá abrir la invitación. Este navegador recuerda las últimas 20 privadas.':'La firma, la pista y la dedicatoria serán públicas. La cita aparecerá en Inicio para quienes entren con el enlace general.'} El destino se desbloquea a la hora elegida.</p>
      <button className="hot" disabled={busy}>{editing?'Guardar cambios':'Preparar cita'}</button>
    </form>
}
export function DateNotice({dates,now,open}:any){
  const upcoming=dates.all.filter(d=>d.unlock.toMillis()>now);
  const d=upcoming[0]||dates.all.filter(d=>now-d.unlock.toMillis()<86400000).at(-1);
  if(!d)return null;
  return <button className="noticeDate" onClick={()=>open(d)}>💌 {d.from?'Cita de '+d.from:'Cita secreta'} · {d.city} {upcoming.length>1?' (+'+(upcoming.length-1)+')':''}<small>{d.unlock.toMillis()>now?stamp(d.unlock.toMillis()):'Ya puedes descubrir el destino'}</small></button>
}

export function Standalone({hash,original,manage=false}:any){
  const [,kind,id]=/^#(?:cita|gestion)\/([pa])\/([a-zA-Z0-9]{20})$/.exec(hash)||[];
  const [uid,setUid]=useState(''),[date,setDate]=useState<any>(),[busy,lock]=useState(false);
  const [now,tick]=useState(Date.now),[error,fail]=useState(''),[place,setPlace]=useState<any>(),[catalog,setCatalog]=useState<any[]>([]);
  useEffect(()=>onAuthStateChanged(auth,u=>{
    if(u)setUid(u.uid);else guest().catch(()=>fail('No se pudo conectar. Recarga la página.'));
  }),[]);
  useEffect(()=>{
    if(!uid||!id)return;
    const timer=setInterval(()=>tick(Date.now()),1000);
    let active=true,received=false;
    read(uid,kind==='p'?'privateDates':'dates',id).then(data=>{
      if(active&&!received&&data)setDate({...data,id,private:kind==='p'});
    }).catch(()=>{});
    const stop=onSnapshot(ref(uid,kind==='p'?'privateDates':'dates',id),{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache){
        received=true;setDate(snap.exists()?{...snap.data(),id,private:kind==='p'}:null);
      }
    },()=>fail('No se pudo cargar la invitación. Revisa la conexión.'));
    return ()=>{active=false;stop();clearInterval(timer)};
  },[uid,id,kind]);
  useEffect(()=>{if(!manage||!uid)return;return onSnapshot(collection(db,'tables','main','places'),snap=>setCatalog(snap.docs.map(d=>resolvedPlace({...d.data(),id:d.id}))))},[manage,uid]);
  async function run(task:any){
    lock(true);fail('');
    try{await task()}catch{fail('No se pudo abrir. Comprueba la hora y la conexión y vuelve a intentarlo.')}finally{lock(false)}
  }
  function card(p:any){
    if(!p||p.hidden)return <p>Este lugar ya no está disponible.</p>;
    const url=/^https:\/\//.test(p.mapsUrl||'')?p.mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+p.address);
    return <section><small>Vuestra cita</small><h2>{p.name}</h2><p>{p.address}</p><p>{describe(p)}</p><a href={url} target="_blank" rel="noreferrer">Mapa ↗</a></section>;
  }
  return <div className="pair soloDate"><main>
    {manage&&date?<>{date.creator===uid&&now<date.unlock.toMillis()?<DateForm {...{uid,busy,run}} city={date.city} list={[...original.map(p=>({...p,city:'Cádiz'})),...catalog].filter(p=>p.city===date.city&&!p.hidden)} editing={date} onDone={()=>{location.hash=fragment(date)}}/>:<article>La edición solo está disponible antes de la apertura y desde el navegador que creó la cita.</article>}<a href={urlFor(date)}>Ver invitación</a></>:!id||date===null?<article>Esta invitación ya no está disponible.</article>:date?
      <Invitation solo {...{uid,busy,run,now,card}} d={date} find={()=>place} loadPlace={async(key:string)=>setPlace(resolvedPlace(await read(uid,'places',key))||original.find(p=>p.id===key))}/>
      :!error&&<p>Abriendo invitación…</p>}
    {error&&<p role="alert">{error}</p>}
  </main></div>;
}
