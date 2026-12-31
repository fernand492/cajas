import {Alerts,notifyPartner} from './Alerts';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/dm-sans';
import React,{useEffect,useState,useRef} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {runTransaction,writeBatch,onSnapshot,updateDoc,setDoc,query,where} from 'firebase/firestore';
import {auth,login,leave,openPanel,closePanel,bucket,ref,read,guest,moderate,propose,db,addPlace,saveEntry,startDuo,takeTurn,compress} from './pairDb';
import {resolvedPlace,cities,describe,nearest,normalized,summarize,hasOpinion,isOpinion,isMemory,memoryText,diaryZones,groupEscapadas} from './coupleModel.mjs';
import {mix,keyFor} from '../utils/draw.mjs';
import {GameView} from './PublicGame';
import {GiftBox} from './GiftBox';
import {FoodChoice} from '../types';
import {Shuffle} from 'lucide-react';
import {InstallApp} from './InstallApp';
import './couple.css';
import './home.css';
import {Standalone,useInvitations,Invitations,DateNotice} from './Invitations';

const today=()=>new Date().toLocaleDateString('sv-SE');
const format=(t:number)=>new Date(t).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'});
const nickname=()=>{try{return localStorage.getItem('mesa:apodo')||''}catch{return ''}};
const rememberNickname=(name:string)=>{try{localStorage.setItem('mesa:apodo',name)}catch{}};
const reviewCount=(n:number)=>n===1?'1 opinión':n+' opiniones';
const scoreLabel=(score:number)=>score.toLocaleString('es-ES',{maximumFractionDigits:1})+'/10';
const message=(err:any)=>err.code?.startsWith('auth/')?'No se pudo iniciar sesión. Comprueba la conexión y los permisos del navegador.':
  err.code==='permission-denied'?'Acceso restringido. Comprueba los permisos o la hora de apertura.':
  err.code?'No se pudo sincronizar. Comprueba la conexión y vuelve a intentarlo.':err.message;
function Album({uid,ids,entry,admin,run,auto=false}:any){
  const [images,set]=useState<string[]>([]),[error,fail]=useState(''),[loading,load]=useState(false),[active,zoom]=useState(-1);
  async function fetchPhotos(){if(loading||!ids?.length)return;load(true);try{set(await Promise.all(ids.map(async id=>(await read(uid,'photos',id)).image)));fail('')}catch{fail('Reintentar carga')}finally{load(false)}}
  useEffect(()=>{if(auto)fetchPhotos()},[auto]);
  useEffect(()=>{if(active<0)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')zoom(-1)};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[active]);
  if(!ids?.length)return null;
  if(!images.length)return <button disabled={loading} onClick={fetchPhotos}>{loading?'Cargando fotos…':error||'Ver fotos · '+ids.length}</button>;
  return <><div className='memoryPhotos'>{images.map((src,i)=><div key={ids[i]}><button className='photoTile' aria-label={'Ampliar foto '+(i+1)} onClick={()=>zoom(i)}><img src={src} alt={'Recuerdo '+(i+1)} loading='lazy'/></button>
    {admin&&<button onClick={()=>{
      if(!confirm('¿Eliminar esta foto definitivamente?'))return;
      run(()=>runTransaction(db,async tx=>{
        const target=ref(uid,'entries',entry),photo=ref(uid,'photos',ids[i]);
        const data=(await tx.get(target)).data();
        if(!data?.photos.includes(ids[i])||(await tx.get(photo)).data()?.entry!==entry)throw Error('La foto ha cambiado.');
        tx.update(target,{photos:data.photos.filter(k=>k!==ids[i])});tx.delete(photo);
      }),'Foto eliminada.');
    }}>Quitar foto</button>}</div>)}</div>{active>=0&&<div className='photoViewer' role='dialog' aria-modal='true' aria-label='Foto ampliada' onClick={()=>zoom(-1)}><button type='button' autoFocus onClick={()=>zoom(-1)}>Cerrar foto</button><img src={images[active]} alt={'Recuerdo '+(active+1)}/><div className='row' onClick={e=>e.stopPropagation()}><button disabled={active===0} onClick={()=>zoom(i=>i-1)}>Anterior</button><button disabled={active===images.length-1} onClick={()=>zoom(i=>i+1)}>Siguiente</button></div></div>}</>;
}

// Existing records keep their date; trips additionally permit correcting their destination and date. Photos remain intact.
type EntryFields=Record<string,string|number>;
function EntryEditor({entry,from,close,save}:{entry:any;from:'opinion'|'memory';close:()=>void;save:(fields:EntryFields)=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return ()=>{if(el?.open)el.close()}},[]);
  const opinion=from==='opinion',title=opinion?'Editar opinión':'Editar recuerdo';
  const escapada=!opinion&&entry.city==='Escapadas'&&entry.kind==='memory';
  const canName=opinion&&entry.kind==='review',noteKey=!opinion&&hasOpinion(entry)?'memoryNote':'note';
  return <dialog ref={dialog} className="g-sheet entryEditor" aria-label={title} onCancel={e=>{e.preventDefault();if(!saving)close()}}>
    <div><header><h2>{title}</h2><button disabled={saving} onClick={close} aria-label="Cerrar editor">✕</button></header>
      <form onSubmit={async e=>{
        e.preventDefault();if(saving)return;setSaving(true);setError('');
        try{
          const d=new FormData(e.currentTarget),note=String(d.get('note')||'').trim();
          const fields:EntryFields={[noteKey]:note};
          if(opinion){
            fields.score=Number(d.get('score'));
            if(canName){fields.authorName=String(d.get('authorName')||'').trim();if(!fields.authorName)throw Error('Escribe tu nombre o apodo.');}
            if(!fields.score&&!note)throw Error('Conserva una puntuación o comentario.');
          }else{
            fields.title=String(d.get('title')||'').trim();
            if(escapada){
              const destination=String(d.get('destination')||'').trim(),date=String(d.get('date')||'');
              if(!destination||destination.length>120)throw Error('Escribe un destino de hasta 120 caracteres.');
              if(!date||date>today())throw Error('Selecciona una fecha válida.');
              fields.destination=destination;fields.date=date;
            }
            if(!escapada&&!note&&!fields.title&&!entry.photos?.length&&!entry.place)throw Error('Conserva algún texto o foto en este recuerdo.');
          }
          await save(fields);close();
        }catch(e){setError(message(e))}finally{setSaving(false)}
      }}>
        {escapada&&<><label>Destino<input name="destination" required maxLength={120} defaultValue={entry.destination||''}/></label><label>Fecha<input type="date" name="date" required max={today()} defaultValue={entry.date}/></label></>}
        {!opinion&&<label>Título del recuerdo<input name="title" defaultValue={entry.title||''} maxLength={90}/></label>}
        {canName&&<label>Nombre o apodo<input name="authorName" required maxLength={40} defaultValue={entry.authorName||''}/></label>}
        {opinion&&<label>Valoración del 1 al 10<input type="number" step="0.1" min="1" max="10" name="score" defaultValue={entry.score||''} placeholder="Opcional"/></label>}
        <label>{escapada?'Comentario o relato':'Comentario'}<textarea name="note" maxLength={2000} rows={5} defaultValue={entry[noteKey]||''}/></label>
        {entry.photos?.length>0&&<small>{escapada?'Se conservarán las fotografías originales.':'Se conservarán las fotos y la fecha original.'}</small>}
        {error&&<p role="alert">{error}</p>}
        <div className="row"><button type="button" disabled={saving} onClick={close}>Cancelar</button><button type="submit" className="hot" disabled={saving}>{saving?'Guardando…':'Guardar cambios'}</button></div>
      </form>
    </div>
  </dialog>
}

const locations:Record<string,string>={
  rest_1:'San Fernando',rest_2:'San Fernando',
  rest_6:'Chiclana de la Frontera',
  rest_8:'Jerez de la Frontera',rest_9:'Jerez de la Frontera',rest_10:'Jerez de la Frontera',
  rest_11:'Jerez de la Frontera',rest_12:'Jerez de la Frontera',
  rest_13:'El Puerto de Santa María',
  rest_21:'Puerto Real',rest_23:'Puerto Real'
};
const cuisines:Record<string,string>={
  rest_1:'Cocina peruana',rest_11:'Hamburguesas y cocina americana',rest_21:'Tapas y cocina internacional'
};
function corrected(p:FoodChoice){
  const address=locations[p.id];
  if(!address)return p;
  const cuisine=cuisines[p.id]||p.cuisine;
  return {...p,address,cuisine,note:describe({address,cuisine}),
    mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+address)};
}
export default function Couple(props:{exit?:()=>void;original:FoodChoice[]}){
  const [hash,setHash]=useState(location.hash);
  useEffect(()=>{
    const change=()=>setHash(location.hash);
    window.addEventListener('hashchange',change);
    return ()=>window.removeEventListener('hashchange',change);
  },[]);
  const original=props.original.map(corrected);
  return /^#(?:cita|gestion)\//.test(hash)?<Standalone key={hash} hash={hash} original={original} manage={hash.startsWith('#gestion/')}/>:<Table key={hash==='#recuerdo'?'recuerdo':'mesa'} original={original} fromDate={hash==='#recuerdo'}/>;
}
function Table({original,fromDate}:{exit?:()=>void;original:FoodChoice[];fromDate?:boolean}){
  const [draft,setDraft]=useState<any>(()=>{try{return fromDate?JSON.parse(sessionStorage.getItem('mesa:recuerdo:cita')||'null'):null}catch{return null}});
  const [setup,configure]=useState<boolean|null>(null);
  const [uid,setUid]=useState(''),[admin,grant]=useState(false),[error,fail]=useState('');
  useEffect(()=>onAuthStateChanged(auth,user=>{
    configure(null);grant(false);set(old=>({...old,proposals:[],privateDates:[]}));
    setUid(user?.uid||'');
    if(!user){guest().catch(e=>fail(message(e)));return}
    fail('');
    if(!user.isAnonymous)read(user.uid,'panelReady',user.uid).then(data=>{
      if(auth.currentUser?.uid===user.uid)configure(!data);
    }).catch(()=>fail('No se pudo comprobar el acceso. Usa la cuenta de Google del administrador.'));

  }),[]);
  useEffect(()=>{
    if(!admin)return;
    const timer=setTimeout(()=>{grant(false);go('Jugar');say('El panel se ha cerrado tras 30 minutos.')},1800000);
    return ()=>clearTimeout(timer);
  },[admin]);
  const device=uid;
  const [city,setCity]=useState(()=>{try{return (draft?.city||localStorage.getItem('gastro:city'))==='Sevilla'?'Sevilla':'Cádiz'}catch{return 'Cádiz'}});
  const [tab,setTab]=useState(draft?'Recuerdo':'Jugar'),[q,search]=useState(''),[veg,plant]=useState(false);
  const [msg,say]=useState(''),[busy,lock]=useState(false),[selected,select]=useState(draft?.place||'');
  const [albumMode,setAlbumMode]=useState('Cronología'),[albumCity,setAlbumCity]=useState('Actual'),[albumMonth,setAlbumMonth]=useState(''),[albumLimit,setAlbumLimit]=useState(12);
  const [memoryZone,setMemoryZone]=useState(draft?.city||city),[destinationQuery,setDestinationQuery]=useState('');
  const diaryZone=albumCity==='Actual'?city:albumCity;
  const [data,set]=useState<Record<string,any[]>>({});
  const [mode,setMode]=useState<'Clásico'|'Aventura'|'Tú y yo'>('Clásico'),[now,tick]=useState(Date.now);
  const [ratedOnly,setRatedOnly]=useState(false),[openOpinion,setOpenOpinion]=useState('');
  const [entryEdit,setEntryEdit]=useState<{entry:any;from:'opinion'|'memory'}|null>(null);
  const [homeFrozen,freezeHome]=useState<any>(null),[homeNonce,reshuffle]=useState(0);
  const [sync,signal]=useState<Record<string,boolean>>({});
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),1000);
    const stops=uid?['places','entries','games','dates',...(admin?['proposals','privateDates']:[])].map(name=>onSnapshot(name==='entries'?query(bucket(uid,name),where('visible','==',true)):bucket(uid,name),{includeMetadataChanges:true},snap=>{
      signal(old=>({...old,[name]:!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites}));
      set(old=>({...old,[name]:snap.docs.map(d=>({...d.data(),id:d.id}))}));
    },e=>say(message(e)))):[];
    return ()=>{clearInterval(timer);stops.forEach(stop=>stop())}
  },[uid,admin]);
  const ready=uid&&['places','entries','games','dates'].every(k=>!!data[k]);
  const allEntries=(data.entries||[]).slice().sort((a,b)=>b.date.localeCompare(a.date)||(b.at?.toMillis()||0)-(a.at?.toMillis()||0));
  const entries=allEntries.filter(e=>e.city===city).sort((a,b)=>b.date.localeCompare(a.date)||(b.at?.toMillis()||0)-(a.at?.toMillis()||0));
  const merged=new Map<string,any>(original.map(p=>[p.id,{...p,description:describe(p),city:'Cádiz'}]));
  for(const p of data.places||[])merged.set(p.id,resolvedPlace(p));
  const list=Array.from(merged.values()).filter(p=>!p.hidden).filter(p=>p.city===city).map(p=>summarize(p,entries)).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const find=(id:string)=>list.find(p=>p.id===id);
  const game=data.games?.find(g=>g.city===city);
  const dates=useInvitations(uid,data.dates||[],go,setCity);
  const shown=list.filter(p=>(!veg||p.veg)&&(!ratedOnly||p.opinionCount>0||p.previousNotes)&&normalized(p.name+' '+p.address+' '+p.description).includes(normalized(q)));
  function clearDraft(){if(draft){setDraft(null);try{sessionStorage.removeItem('mesa:recuerdo:cita');history.replaceState(null,'',location.pathname+location.search)}catch{}}}
  function resetDraw(){freezeHome(null);reshuffle(n=>n+1);say('')}
  function go(next:string){if(next!=='Recuerdo')clearDraft();if(next==='Jugar'&&tab!=='Jugar')setMode('Clásico');setTab(next);say('');search('');select('');setOpenOpinion('');setEntryEdit(null);resetDraw();window.scrollTo(0,0)}
  function change(c:string){try{localStorage.setItem('gastro:city',c)}catch{}setCity(c);plant(false);go(tab==='Jugar'?'Jugar':'Sitios')}
  async function run(task:()=>Promise<any>,done=''){
    if(busy)return;
    if(!uid||!navigator.onLine){say('Conecta a internet para guardar los cambios.');return}
    lock(true);say('');
    try{await task();say(done)}catch(e){say(message(e))}finally{lock(false)}
  }
  function locate(){
    if(!navigator.geolocation){say('Puedes elegir la ciudad manualmente.');return}
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const c=nearest(coords.latitude,coords.longitude);
      if(c&&window.confirm('¿Abrir '+c+'?'))change(c);
      if(!c)say('Estás lejos de ambas zonas. Elige la ciudad que prefieras.');
    },()=>say('No se pudo consultar la ubicación. Elige Cádiz o Sevilla.'),{timeout:8000});
  }
  const record=(id:string,zone=city)=>{clearDraft();go('Recuerdo');setMemoryZone(zone);select(id)};
  function chooseDiaryZone(zone:string){setAlbumCity(zone);setDestinationQuery('');setAlbumLimit(12)}
  function showSavedMemory(zone:string){go('Diario');chooseDiaryZone(zone);setAlbumMonth('');setAlbumMode('Cronología')}
  const review=(id:string)=>{if(!find(id))return;clearDraft();go('Valoración');select(id)};
  function returnToOpinion(id:string){go('Sitios');search(find(id)?.name||'');setRatedOnly(false);plant(false);setOpenOpinion(id)}
  function hideOpinion(e:any){if(confirm('¿Retirar esta opinión? Si tiene fotos o un recuerdo, se conservarán.'))run(()=>updateDoc(ref(uid,'entries',e.id),isMemory(e)?{reviewHidden:true}:{visible:false}),'Opinión retirada.')}
  function hideMemory(e:any){if(confirm('¿Ocultar este recuerdo? Si tiene una opinión asociada, seguirá en Sitios.'))run(()=>updateDoc(ref(uid,'entries',e.id),hasOpinion(e)&&!e.reviewHidden?{memoryHidden:true}:{visible:false}),'Recuerdo ocultado.')}
  const options=Array.from(merged.values()).filter(p=>!p.hidden&&p.city===memoryZone).sort((a,b)=>a.name.localeCompare(b.name,'es')).map(p=><option key={p.id} value={p.id}>{p.name} · {p.address}</option>);
  const canEdit=(e:any)=>!!uid&&(admin||e.creator===uid);
  function editButton(e:any,from:'opinion'|'memory'){return canEdit(e)?<button type="button" className="editOpinion" disabled={busy} onClick={()=>setEntryEdit({entry:e,from})}>{from==='opinion'?'Editar opinión':'Editar recuerdo'}</button>:null}
  function card(p:any){
    if(!p)return <p>No se encuentra la ficha.</p>;
    const opinions=allEntries.filter(e=>e.place===p.id&&isOpinion(e));
    const hasOpinions=opinions.length>0||p.previousCount>0||!!p.previousNotes;
    const url=/^https?:\/\//i.test(p.mapsUrl||'')?p.mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([p.name,p.address,p.city].join(' '));
    return <article key={p.id} className="placeCard">
      <small>{p.address}{p.veg?' · Vegetariano':''}</small>
      <h2>{p.name}</h2><p>{describe(p)}</p>
      {hasOpinions?<details className="placeOpinions" open={openOpinion===p.id?true:undefined} onToggle={e=>{if(openOpinion===p.id&&!e.currentTarget.open)setOpenOpinion('')}}>
        <summary><span className="reviewSummary"><span>{p.mean>0?<b className="ratingScore">★ {scoreLabel(p.mean)}</b>:<b>Sin puntuación</b>} </span><span className="reviewLink">{p.opinionCount>0?`Ver opiniones (${p.opinionCount})`:'Ver opiniones anteriores'}</span></span></summary>
        <div>{opinions.map(e=><section key={e.id} className="placeOpinion">
          <div className="opinionHeader"><strong>{e.authorName?.trim()||'Sin autor identificado'}</strong>{e.score>0?<b className="ratingScore">★ {scoreLabel(e.score)}</b>:<small>Sin puntuación</small>}</div>
          <small>{new Date(e.date+'T12:00:00').toLocaleDateString('es-ES',{dateStyle:'long'})}</small>
          {e.note&&<p>{e.note}</p>}
          <div className="opinionActions">{editButton(e,'opinion')}{admin&&e.score>0&&<button onClick={()=>{if(confirm('¿Quitar solo la puntuación y conservar el comentario?'))run(()=>updateDoc(ref(uid,'entries',e.id),{score:0}),'Valoración retirada.')}}>Quitar valoración</button>}{admin&&<button onClick={()=>hideOpinion(e)}>Retirar opinión</button>}</div>
        </section>)}
        {(p.previousCount>0||p.previousNotes)&&<section className="placeOpinion historicalOpinion"><strong>Opiniones anteriores · Sin autor identificado</strong>{p.previousCount>0&&<small>{reviewCount(p.previousCount)}{p.previousScore>0?' · Media '+scoreLabel(p.previousScore):''} · Histórico</small>}{p.previousNotes&&<p>{p.previousNotes}</p>}{p.previousCount>0&&<small>No se guardaron las puntuaciones individuales de este resumen.</small>}</section>}</div>
      </details>:<small className="unrated">Aún sin opiniones</small>}
      <div className="row"><button className="hot" onClick={()=>review(p.id)}>Valorar</button><button onClick={()=>record(p.id)}>Guardar recuerdo</button><a href={url} target="_blank" rel="noopener noreferrer">Mapa ↗</a>
      {admin&&<><button onClick={()=>{go('Editar');select(p.id)}}>Editar ficha y notas</button>
      <button onClick={()=>{if(confirm('¿Retirar este sitio del catálogo?'))run(()=>setDoc(ref(uid,'places',p.id),{hidden:true},{merge:true}))}}>Retirar</button></>}</div>
    </article>
  }
  const editing=tab==='Editar'?find(selected):null;
  const form=(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();return new FormData(e.currentTarget)};
  const upcoming=admin?[...(data.dates||[]),...(data.privateDates||[]).map(d=>({...d,private:true}))].filter(d=>d.unlock.toMillis()>now).sort((a,b)=>a.unlock.toMillis()-b.unlock.toMillis()):[];
  const pending=(admin?data.proposals||[]:[]).filter(p=>!p.status&&p.createdAt).sort((a,b)=>a.createdAt.toMillis()-b.createdAt.toMillis());
  const destinations=groupEscapadas(allEntries.filter(isMemory));
  const journal=(diaryZone==='Todas'?allEntries:allEntries.filter(e=>e.city===diaryZone)).filter(isMemory)
    .filter(e=>!albumMonth||e.date.startsWith(albumMonth)).filter(e=>albumMode!=='Álbum'||e.photos?.length)
    .filter(e=>diaryZone!=='Escapadas'||!destinationQuery.trim()||normalized(e.destination||'').includes(normalized(destinationQuery)));
  const visibleJournal=journal.slice(0,albumLimit);
  function memoryCard(e:any,grouped=false){
    return <article key={e.id} className="memoryCard">
      <small>{new Date(e.date+'T12:00:00').toLocaleDateString('es-ES',{dateStyle:'long'})}{!grouped?' · '+(e.city==='Escapadas'?e.destination||'Escapadas':e.city):''}</small>
      <h2>{e.title||(grouped?'Recuerdo':e.destination)||merged.get(e.place)?.name||'Un momento juntos'}</h2>
      {e.title&&merged.get(e.place)?.name&&<small>{merged.get(e.place)?.name}</small>}
      {memoryText(e)&&<p>{memoryText(e)}</p>}
      <Album key={JSON.stringify(e.photos)} uid={uid} entry={e.id} ids={e.photos} admin={admin} run={run} auto={albumMode==='Álbum'}/>
      {editButton(e,'memory')}
      {admin&&<button onClick={()=>hideMemory(e)}>Ocultar publicación</button>}
    </article>
  }
  const pool=list.filter(p=>(!veg||p.veg)&&(mode!=='Aventura'||!p.visited));
  const home=React.useMemo(()=>({id:crypto.randomUUID(),creatorName:'Nuestra mesa',title:mode==='Aventura'?'¿Qué sitio nuevo descubrimos?':'¿Dónde comemos hoy?',createdAt:Date.now(),options:mix(pool).slice(0,5).map(p=>({...p,review:p.mean?{score:p.mean}:undefined}))}),[city,mode,homeNonce,JSON.stringify(pool)]);
  const homeDraw=homeFrozen||home;
  return <div className="pair">
    <header><b>♡ &nbsp; Nuestra mesa</b><Alerts uid={uid} go={go}/>
      {admin?<><button onClick={()=>go('Panel')}>Panel · {pending.length}</button><button onClick={()=>{run(async()=>{await closePanel(uid);grant(false);go('Jugar')})}}>Salir</button></>:<button aria-label="Acceso administrador" onClick={()=>go('Acceso')}>Admin</button>}
    </header>
    <nav>{['Jugar','Sitios','Diario','Citas'].map(t=><button key={t} disabled={busy} aria-pressed={tab===t} onClick={()=>go(t)}>{t}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}
    {!['Diario','Recuerdo'].includes(tab)&&<div className="row cities">{cities.map(c=><button key={c} disabled={busy} aria-pressed={city===c} onClick={()=>change(c)}>{c}</button>)}<button disabled={busy} onClick={locate}>Cerca de mí</button></div>}
    <small role="status">{ready&&Object.entries(sync).every(([k,v])=>v||(!admin&&['proposals','privateDates'].includes(k)))?'● Sincronizado':'Sincronizando…'}</small>

    {msg&&<p role="alert">{msg}</p>}
    {<main key={city+tab}>
      {tab==='Jugar'&&<>
        <div className="gameModes" role="group" aria-label="Modalidades de juego">{(['Clásico','Aventura','Tú y yo'] as const).map(m=><button type="button" key={m} disabled={busy} aria-pressed={mode===m} onClick={()=>{if(mode!==m){setMode(m);resetDraw()}}}>{m}</button>)}</div>
        {mode!=='Tú y yo'&&<>
          {homeDraw.options.length?<GameView key={homeDraw.id} paired gameData={homeDraw} catalog={list} onStart={()=>{if(!homeFrozen)notifyPartner('game');freezeHome(homeDraw)}} onFiltered={()=>{}} onOpenRateModal={p=>review(p?.id||'')}/>:<p>{!ready?'Cargando las cajas de '+city+'…':mode==='Aventura'?'No quedan sitios sin visitar para esta selección. Prueba Clásico o cambia el filtro.':'No hay sitios para esta selección. Cambia el filtro o añade uno.'}</p>}
          <div className="row homeActions"><button disabled={busy||!pool.length} onClick={resetDraw}><Shuffle size={17}/> Nuevo sorteo</button></div>
        </>}
        {(mode!=='Tú y yo'||!game||game.winner!=null)&&<label className="gameFilter"><input type="checkbox" checked={veg} onChange={e=>{plant(e.target.checked);resetDraw()}}/> Solo con opciones vegetarianas</label>}
      </>}
      {tab==='Acceso'&&!admin&&<form onSubmit={e=>{
        const pin=String(form(e).get('pin'));
        run(async()=>{
          if(setup===null)return;
          try{await openPanel(uid,pin,setup);configure(false)}catch(err){if(err.code==='permission-denied')throw Error('PIN incorrecto o navegador sin autorizar.');throw err}
          grant(true);go('Panel');
        });
      }}>
        <h1>Administración</h1>
        {auth.currentUser?.isAnonymous?<><p>Autoriza este navegador una vez con tu cuenta de Google. Después solo necesitarás el PIN mientras se conserve la sesión.</p>
        <button type="button" onClick={()=>login().catch(e=>fail(message(e)))}>Autorizar navegador</button></>:<>
        {setup===true&&<p>Primera vez. Elige el PIN que usarás para entrar desde tus navegadores autorizados.</p>}
        <label>PIN de administrador<input name="pin" inputMode="numeric" autoComplete="off" type="password" required minLength={4} maxLength={12}/></label>
        <button className="hot" disabled={busy||setup===null}>{setup?'Guardar PIN y entrar':'Entrar al panel'}</button>
        <button type="button" onClick={()=>leave()}>Olvidar este navegador</button></>}
      </form>}
      {admin&&tab==='Panel'&&<>
        <h1>Propuestas pendientes</h1>
        <p>Revisión en 48 horas. Las propuestas vencidas siguen pendientes hasta que decidas.</p>
        {!pending.length&&<p>Todo al día.</p>}
        {pending.map(p=>{
          const due=p.createdAt.toMillis()+48*3600000;
          return <article key={p.id}><small>{p.city} · {due<=now?'Plazo vencido':'Quedan '+Math.ceil((due-now)/60000/60)+' h'} · {format(due)}</small>
            <h2>{p.name}</h2><p>{p.address} · {p.cuisine} {p.veg?' · Vegetariano':''}</p><p>{p.description}</p>
            {p.mapsUrl&&<a href={p.mapsUrl} target="_blank" rel="noopener noreferrer">Mapa ↗</a>}
            <div className="row">{[true,false].map(ok=><button key={String(ok)} disabled={busy} className={ok?'hot':''} onClick={()=>run(async()=>{
              if(ok&&Array.from(merged.values()).some(a=>!a.hidden&&a.city===p.city&&normalized(a.name)===normalized(p.name)&&normalized(a.address)===normalized(p.address)))throw Error('Este sitio ya está en el catálogo.');
              await moderate(uid,p.id,ok);if(ok)notifyPartner('approved');
            },ok?'Sitio publicado.':'Propuesta rechazada.')}>{ok?'Aprobar':'Rechazar'}</button>)}</div></article>})}
        <div className="row"><button onClick={()=>go('Sitios')}>Gestionar sitios y opiniones</button><button onClick={()=>go('Diario')}>Gestionar recuerdos y fotos</button></div>
        <h2>Citas pendientes</h2>
        {upcoming.length===0&&<p>No hay citas pendientes.</p>}
        {upcoming.map(d=><article key={String(d.private)+d.id}>
          <small>{d.private?'Privada':'Pública'} · {d.city} · {format(d.unlock.toMillis())}</small>
          <b>{d.from||'Sin firma'}</b><p>{d.hint}</p>
          <button disabled={busy} onClick={()=>{
            if(confirm('¿Cancelar la cita y desactivar su enlace?'))run(async()=>{
              const batch=writeBatch(db);
              for(const name of d.private?['privateDates','privateSurprises']:['dates','surprises'])batch.delete(ref(uid,name,d.id));
              await batch.commit();dates.remove(d);
            },'Cita cancelada.');
          }}>Cancelar cita</button></article>)}
      </>}
      {tab==='Sitios'&&<>
        <div className="row"><h1>{city} <small>{list.length}</small></h1><button className="hot" onClick={()=>go('Añadir')}>+ Añadir sitio</button></div>
        <input aria-label="Buscar" type="search" value={q} placeholder="Buscar por nombre, zona o descripción" onChange={e=>search(e.target.value)}/>
        <div className="siteFilters"><label><input type="checkbox" checked={veg} onChange={e=>plant(e.target.checked)}/> Con opciones vegetarianas</label><label><input type="checkbox" checked={ratedOnly} onChange={e=>setRatedOnly(e.target.checked)}/> Con opiniones</label></div>
        {shown.map(card)}
        {!shown.length&&<p>{list.length?'No hay coincidencias.':'Aún no hay sitios en '+city+'. Puedes proponer el primero.'}</p>}

      </>}
      {(tab==='Añadir'||tab==='Editar')&&<form onSubmit={e=>{
        const d=form(e),field=(k:string)=>String(d.get(k)||'').trim();
        run(async()=>{
          const p={city,name:field('name'),address:field('address')||city,cuisine:field('cuisine'),description:field('description'),veg:d.has('veg'),visited:admin&&d.has('visited'),mapsUrl:field('maps')};
          if(editing&&editing.mapsUrl===p.mapsUrl&&(editing.name!==p.name||editing.address!==p.address))p.mapsUrl="";
          if(list.some(a=>a.id!==editing?.id&&normalized(a.name)===normalized(p.name)&&normalized(a.address)===normalized(p.address)))throw Error('Ya tenéis este restaurante en la lista.');
          if(!p.name)throw Error('Escribe el nombre del sitio.');
          if(p.mapsUrl&&!/^https:\/\/(maps\.app\.goo\.gl|maps\.google\.com|www\.google\.com\/maps|goo\.gl\/maps)\//.test(p.mapsUrl))throw Error('Usa un enlace de Google Maps o deja el campo vacío.');
          if(!admin){await propose(uid,p);notifyPartner('proposal')}else if(editing)await setDoc(ref(uid,'places',editing.id),p,{merge:true});else await addPlace(uid,p);
          go('Sitios');
        },admin?'Ficha guardada.':'Propuesta enviada. Plazo de revisión de 48 horas. Solo aparecerá si se aprueba.');
      }}>
        <h1>{admin?tab:'Proponer sitio'} en {city}</h1>
        {!admin&&<p>Propón un sitio sin gluten o con opciones sin gluten. El administrador tiene 48 horas para revisarlo. Solo aparecerá en el catálogo y el sorteo cuando lo apruebe.</p>}
        <label>Nombre<input name="name" required maxLength={90} defaultValue={editing?.name}/></label>
        <label>Localidad o dirección<input name="address" maxLength={140} defaultValue={editing?.address||city}/></label>
        <label>Tipo de cocina<input name="cuisine" maxLength={65} defaultValue={editing?.cuisine}/></label>
        <label>Descripción breve o notas<textarea name="description" placeholder="Qué os apetece probar, ambiente o especialidad" maxLength={260} defaultValue={editing?.description}/></label>
        <label>Enlace del mapa<input type="url" maxLength={600} name="maps" defaultValue={editing?.mapsUrl}/></label>
        <label><input type="checkbox" name="veg" defaultChecked={editing?.veg}/> Opciones vegetarianas</label>
        {admin&&<label><input type="checkbox" name="visited" defaultChecked={editing?.visited}/> Ya hemos estado</label>}
        <button className="hot" disabled={busy}>{admin?'Guardar sitio':'Enviar propuesta'}</button>
      </form>}

      {tab==='Diario'&&<>
        <div className="row"><h1>Diario</h1><button className="hot" disabled={busy} onClick={()=>record('',diaryZone==='Todas'?city:diaryZone)}>+ Recuerdo</button></div>
        <div className="diaryZones" role="group" aria-label="Zonas del diario">
          {[...diaryZones,'Todas'].map(zone=><button key={zone} type="button" disabled={busy} aria-pressed={diaryZone===zone} onClick={()=>chooseDiaryZone(zone)}>{zone}</button>)}
        </div>
        <div className="journalControls">
          <div className="row">{['Cronología','Álbum'].map(m=><button key={m} aria-pressed={albumMode===m} onClick={()=>{setAlbumMode(m);setAlbumLimit(12)}}>{m}</button>)}</div>
          <div className="row diaryFilters">
            {diaryZone==='Escapadas'&&<label>Destino<input type="search" value={destinationQuery} placeholder="Buscar destino" onChange={e=>{setDestinationQuery(e.target.value);setAlbumLimit(12)}}/></label>}
            <label>Mes<input type="month" value={albumMonth} onChange={e=>{setAlbumMonth(e.target.value);setAlbumLimit(12)}}/></label>
          </div>
        </div>
        {!journal.length&&<p>{albumMode==='Álbum'?'No hay fotografías en esta selección.':diaryZone==='Escapadas'?(destinationQuery||albumMonth?'No hay recuerdos para esta búsqueda.':'Guardad vuestro primer viaje o excursión con + Recuerdo.'):'Guardad cualquier momento, con o sin restaurante.'}</p>}
        {diaryZone==='Escapadas'?groupEscapadas(visibleJournal).map(group=><section className="escapeGroup" key={group.key}>
          <div className="escapeHeading"><h2>{group.destination}</h2><small>{group.entries.length===1?'1 recuerdo':group.entries.length+' recuerdos'}</small></div>
          {group.entries.map(e=>memoryCard(e,true))}
        </section>):visibleJournal.map(e=>memoryCard(e))}
        {journal.length>albumLimit&&<button onClick={()=>setAlbumLimit(n=>n+12)}>Ver más recuerdos</button>}
      </>}
      {tab==='Valoración'&&find(selected)&&<form onSubmit={e=>{
        const d=form(e),place=selected;
        run(async()=>{
          const authorName=String(d.get('authorName')||'').trim(),score=Number(d.get('score')),note=String(d.get('note')||'').trim();
          if(!authorName||authorName.length>40)throw Error('Escribe un nombre o apodo de hasta 40 caracteres.');
          if(!Number.isFinite(score)||score<1||score>10)throw Error('La puntuación debe estar entre 1 y 10.');
          await saveEntry(uid,{city,place,title:'',date:String(d.get('date')),note,score,kind:'review',authorName},[]);notifyPartner('review');
          rememberNickname(authorName);returnToOpinion(place);
        },'Opinión publicada.');
      }}>
        <div className="row"><h1>Valorar</h1><button type="button" onClick={()=>returnToOpinion(selected)}>Volver</button></div>
        <h2>{find(selected)?.name}</h2>
        <label>Nombre o apodo<input name="authorName" required maxLength={40} defaultValue={nickname()} placeholder="Como quieres aparecer" autoComplete="nickname"/></label>
        <small>Este nombre se verá junto a tu opinión. No necesitas una cuenta.</small>
        <label>Valoración del 1 al 10<input name="score" type="number" step="0.1" min="1" max="10" required placeholder="Ej. 8,5" inputMode="decimal"/></label>
        <label>Comentario<textarea name="note" maxLength={2000} rows={4} placeholder="¿Qué tal la experiencia?"/></label>
        <label>Fecha<input type="date" name="date" defaultValue={today()} max={today()} required/></label>
        <button disabled={busy} className="hot">{busy?'Guardando…':'Publicar opinión'}</button>
      </form>}
      {tab==='Recuerdo'&&<form onSubmit={e=>{
        const d=form(e);
        run(async()=>{
          const files=d.getAll('photos').filter((file):file is File=>file instanceof File&&file.size>0);
          if(files.length>4)throw Error('Selecciona hasta cuatro fotos por recuerdo.');
          const note=String(d.get('note')||'').trim(),title=String(d.get('title')||'').trim();
          const isEscape=memoryZone==='Escapadas',destination=String(d.get('destination')||'').trim(),date=String(d.get('date')||'');
          if(isEscape&&(!destination||destination.length>120))throw Error('Escribe un destino de hasta 120 caracteres.');
          if(!date||date>today())throw Error('Selecciona una fecha válida.');
          if(!isEscape&&!selected&&!note&&!files.length&&!title)throw Error('Añade una foto o un comentario.');
          const photos:string[]=[];
          for(const file of files)photos.push(await compress(file));
          await saveEntry(uid,{city:memoryZone,place:memoryZone==='Escapadas'?'':selected,title,date,note,score:0,kind:'memory',at:Date.now(),...(isEscape?{destination}:{})},photos);notifyPartner('memory');
          showSavedMemory(memoryZone);
        },'Recuerdo publicado.');
      }}>
        <div className="row"><h1>{memoryZone==='Escapadas'?'Nueva escapada':'Un recuerdo de '+memoryZone}</h1><button type="button" disabled={busy} onClick={()=>go('Diario')}>Volver</button></div>
        <label>Zona del recuerdo<select value={memoryZone} onChange={e=>{setMemoryZone(e.target.value);select('')}}>{diaryZones.map(zone=><option key={zone}>{zone}</option>)}</select></label>
        {memoryZone==='Escapadas'&&<><label>Destino<input name="destination" list="escapeDestinations" required maxLength={120} placeholder="Ej. Lisboa, Madrid o un pueblo"/></label><datalist id="escapeDestinations">{destinations.map(g=><option key={g.key} value={g.destination}/>)}</datalist></>}
        <label>Título del recuerdo<input name='title' maxLength={90} defaultValue={draft?.title||''} placeholder='Un momento especial'/></label>
        {memoryZone!=='Escapadas'&&<label>Restaurante opcional<select value={selected} onChange={e=>select(e.target.value)}><option value="">Un momento cualquiera</option>{options}</select></label>}
        <label>Fecha<input type="date" name="date" defaultValue={draft?.date||today()} max={today()} required/></label>
        <label>{memoryZone==='Escapadas'?'Comentario o relato':'Comentario'}<textarea name="note" rows={memoryZone==='Escapadas'?6:undefined} maxLength={2000} defaultValue={draft?.note||''} placeholder={memoryZone==='Escapadas'?'Lo que vivimos, lo que descubrimos…':undefined}/></label>
        <label>Fotos de cualquier momento<input type="file" name="photos" multiple accept="image/*"/></label>
        <small>Hasta 4 fotos. Cualquier persona con el enlace podrá ver las fotos y las anotaciones.</small>
        <button disabled={busy} className="hot">{busy?'Guardando…':'Publicar recuerdo'}</button>
      </form>}
      {tab==='Jugar'&&mode==='Tú y yo'&&<>
        <h1>Tú y yo</h1><p>Abrid {city} y este modo en dos dispositivos. Hay una partida pública por ciudad. Cada uno elige una caja distinta. Si no coincidís al votar, decide el azar.</p>
        {(!game||game.winner!=null)&&<button disabled={busy} className="hot" onClick={()=>run(async()=>{
          const ids=mix(list.filter(p=>!veg||p.veg)).slice(0,5).map(p=>p.id);
          if(ids.length<2)throw Error('Necesitáis dos restaurantes como mínimo.');
          await startDuo(uid,city,ids);notifyPartner('game');
        })}>Iniciar partida</button>}
        {game&&game.winner!=null&&<><small>{game.tie?'Desempate al azar':'¡Habéis coincidido!'}</small>{card(find(game.ids[game.winner]))}</>}
        {game&&game.winner==null&&game.picks.length<2&&<>
          <section className="g-game duoGame"><div className={'g-grid '+(game.ids.length%2?'odd':'')} style={{'--count':Math.min(5,game.ids.length)} as React.CSSProperties}>
            {game.ids.map((id,i)=><GiftBox key={id} index={i} label={(game.picks.some(p=>p.index===i)?'Caja elegida ':'Abrir caja ')+(i+1)} chosen={game.picks.some(p=>p.index===i)} disabled={busy||game.picks.some(p=>p.device===device||p.index===i)} onClick={()=>run(()=>takeTurn(uid,game,device,i,'pick'))}/>)}
          </div></section>
          {game.picks.some(p=>p.device===device)&&<p>Ya has elegido. Esperando la otra caja…</p>}
        </>}
        {game&&game.winner==null&&game.picks.length===2&&<>
          {game.picks.map(({index})=><article key={index}><h2>{find(game.ids[index])?.name}</h2>
            <p>{find(game.ids[index])?.description}</p>
            <button disabled={busy||game.votes.some(v=>v.device===device)} onClick={()=>run(()=>takeTurn(uid,game,device,index,'vote'))}>Votar esta opción</button></article>)}
          {game.votes.some(v=>v.device===device)&&<p>Esperando el otro voto…</p>}
        </>}
        {game&&game.winner==null&&<button disabled={busy} onClick={()=>{if(window.confirm('¿Reiniciar la partida de ambos móviles?'))run(()=>startDuo(uid,city,mix(game.ids)))}}>Reiniciar partida</button>}
      </>}
      {tab==='Jugar'&&<><DateNotice dates={dates} now={now} open={d=>{setCity(d.city);dates.remember(d);go('Citas')}}/><InstallApp/></>}
      {tab==='Citas'&&<Invitations {...{uid,city,dates,run,busy,list,veg,now,admin,card,find}}/>}
    </main>}
    {entryEdit&&canEdit(entryEdit.entry)&&<EntryEditor key={entryEdit.entry.id+entryEdit.from} entry={entryEdit.entry} from={entryEdit.from} close={()=>setEntryEdit(null)} save={async fields=>{
      const e=entryEdit.entry;
      await runTransaction(db,async tx=>{
        const target=ref(uid,'entries',e.id),current=(await tx.get(target)).data();
        if(!current||!current.visible)throw Error('Esta publicación ya no está disponible.');
        if(Object.keys(fields).some(key=>current[key]!==e[key]))throw Error('La publicación ha cambiado. Cierra el editor y vuelve a abrirlo.');
        tx.update(target,fields);
      });
      notifyPartner(e.kind==='review'||e.score>0?'reviewEdit':'edit');say('Cambios guardados.');
    }}/>}
  </div>
}
