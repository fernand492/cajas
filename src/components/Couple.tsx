import React,{useEffect,useState} from 'react';
import {onAuthStateChanged} from 'firebase/auth';
import {onSnapshot,updateDoc,setDoc,query,where,writeBatch} from 'firebase/firestore';
import {auth,login,leave,bucket,ref,read,guest,moderate,propose,db,addPlace,saveEntry,secret,startDuo,takeTurn,compress} from './pairDb';
import {cities,describe,nearest,normalized,summarize} from './coupleModel.mjs';
import {mix,keyFor} from '../utils/draw.mjs';
import {GameView} from './PublicGame';
import {FoodChoice} from '../types';
import './couple.css';

const today=()=>new Date().toLocaleDateString('sv-SE');
const format=(t:number)=>new Date(t).toLocaleString('es-ES',{dateStyle:'medium',timeStyle:'short'});
const message=(err:any)=>err.code?.startsWith('auth/')?'No se pudo iniciar sesión. Comprueba la conexión y los permisos del navegador.':
  err.code==='permission-denied'?'Acceso restringido. Comprueba los permisos o la hora de apertura.':
  err.code?'No se pudo sincronizar. Comprueba la conexión y vuelve a intentarlo.':err.message;
function Album({uid,ids}:{uid:string;ids:string[]}){
  const [images,set]=useState<string[]>([]),[error,fail]=useState('');
  if(!ids?.length)return null;
  if(!images.length)return <button onClick={async()=>{try{
    set(await Promise.all(ids.map(async id=>(await read(uid,'photos',id)).image)));
  }catch{fail('Reintentar carga')}}}>{error||'Ver fotos · '+ids.length}</button>;
  return <div>{images.map((src,i)=><img key={i} src={src} alt={'Recuerdo '+(i+1)}/>)}</div>;
}

export default function Couple({original}:{exit?:()=>void;original:FoodChoice[]}){
  const [uid,setUid]=useState(''),[admin,grant]=useState(false),[error,fail]=useState('');
  useEffect(()=>onAuthStateChanged(auth,user=>{
    grant(false);set(old=>({...old,proposals:[]}));
    setUid(user?.uid||'');
    if(!user){guest().catch(e=>fail(message(e)));return}
    if(!user.isAnonymous){
      read(user.uid,'proposals','check').then(()=>{
        if(auth.currentUser?.uid===user.uid){grant(true);fail('')}
      }).catch(()=>{fail('Esta cuenta no tiene acceso al panel.');leave()});
    }
  }),[]);
  const device=uid;
  const [city,setCity]=useState(()=>{try{return localStorage.getItem('gastro:city')==='Sevilla'?'Sevilla':'Cádiz'}catch{return 'Cádiz'}});
  const [tab,setTab]=useState('Inicio'),[q,search]=useState(''),[veg,plant]=useState(false);
  const [msg,say]=useState(''),[busy,lock]=useState(false),[selected,select]=useState('');
  const [data,set]=useState<Record<string,any[]>>({});
  const [round,deal]=useState<any>(null),[now,tick]=useState(Date.now);
  const [gift,unwrap]=useState<Record<string,string>>({});
  const [sync,signal]=useState<Record<string,boolean>>({});
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),10000);
    const stops=uid?['places','entries','games','dates',...(admin?['proposals']:[])].map(name=>onSnapshot(name==='entries'?query(bucket(uid,name),where('visible','==',true)):bucket(uid,name),{includeMetadataChanges:true},snap=>{
      signal(old=>({...old,[name]:!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites}));
      set(old=>({...old,[name]:snap.docs.map(d=>({...d.data(),id:d.id}))}));
    },e=>say(message(e)))):[];
    return ()=>{clearInterval(timer);stops.forEach(stop=>stop())}
  },[uid,admin]);
  const ready=uid&&['places','entries','games','dates'].every(k=>!!data[k]);
  const entries=(data.entries||[]).filter(e=>e.city===city).sort((a,b)=>b.date.localeCompare(a.date)||(b.at?.toMillis()||0)-(a.at?.toMillis()||0));
  const merged=new Map<string,any>(original.map(p=>[p.id,{...p,description:describe(p),city:'Cádiz'}]));
  for(const p of data.places||[])merged.set(p.id,p);
  const list=Array.from(merged.values()).filter(p=>!p.hidden).filter(p=>p.city===city).map(p=>summarize(p,entries)).sort((a,b)=>a.name.localeCompare(b.name,'es'));
  const find=(id:string)=>list.find(p=>p.id===id);
  const game=data.games?.find(g=>g.city===city);
  const dates=(data.dates||[]).filter(d=>d.city===city).sort((a,b)=>b.unlock.toMillis()-a.unlock.toMillis());
  const shown=list.filter(p=>(!veg||p.veg)&&normalized(p.name+' '+p.address+' '+p.description).includes(normalized(q)));
  function go(next:string){setTab(next);say('');search('');select('');deal(null);window.scrollTo(0,0)}
  function change(c:string){try{localStorage.setItem('gastro:city',c)}catch{}setCity(c);plant(false);go('Sitios')}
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
  const record=(id:string)=>{go('Recuerdo');select(id)};
  const options=list.map(p=><option key={p.id} value={p.id}>{p.name} · {p.address}</option>);
  function card(p:any){
    if(!p)return <p>No se encuentra la ficha.</p>;
    const url=/^https?:\/\//i.test(p.mapsUrl||'')?p.mapsUrl:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent([p.name,p.address,p.city].join(' '));
    return <article key={p.id}>
      <small>{p.address} {p.mean>0?' · ★ '+p.mean+'/10':''}{p.veg?' · Vegetariano':''}</small>
      <h2>{p.name}</h2><p>{describe(p)}</p>{p.previousNotes&&<details><summary>Notas anteriores</summary>{p.previousNotes}</details>}
      <div className="row"><button onClick={()=>record(p.id)}>Valorar o añadir visita</button><a href={url} target="_blank" rel="noopener noreferrer">Mapa ↗</a>
      {admin&&<><button onClick={()=>{go('Editar');select(p.id)}}>Editar</button>
      <button onClick={()=>{if(confirm('¿Retirar este sitio del catálogo?'))run(()=>setDoc(ref(uid,'places',p.id),{hidden:true},{merge:true}))}}>Retirar</button></>}</div>
    </article>
  }
  function draw(mode:string){
    const pool=list.filter(p=>(!veg||p.veg)&&(mode!=='Aventura'||!p.visited));
    if(!pool.length){say('No hay sitios para este sorteo. Añade un lugar o cambia el filtro.');return}
    const options=mix(pool).slice(0,5).map(p=>({...p,note:describe(p),review:p.mean?{score:p.mean}:undefined}));
    deal({id:crypto.randomUUID(),title:mode+' · '+city,createdAt:Date.now(),options});say('');
  }
  const editing=tab==='Editar'?find(selected):null;
  const form=(e:React.FormEvent<HTMLFormElement>)=>{e.preventDefault();return new FormData(e.currentTarget)};
  const pending=(admin?data.proposals||[]:[]).filter(p=>!p.status&&p.createdAt).sort((a,b)=>a.createdAt.toMillis()-b.createdAt.toMillis());
  const home=React.useMemo(()=>({id:crypto.randomUUID(),creatorName:'Nuestra mesa',title:'¿Dónde comemos hoy?',createdAt:Date.now(),options:mix(list).slice(0,5).map(p=>({...p,review:p.mean?{score:p.mean}:undefined}))}),[city,tab,JSON.stringify(list)]);
  return <div className="pair">
    <header><b>♡ &nbsp; Nuestra mesa</b>
      {admin?<><button onClick={()=>go('Panel')}>Panel · {pending.length}</button><button onClick={()=>{go('Inicio');leave()}}>Salir</button></>:<button aria-label="Acceso administrador" onClick={()=>login().catch(e=>fail(message(e)))}>Admin</button>}
    </header>
    {error&&<p role="alert">{error}</p>}
    <div className="row cities">{cities.map(c=><button key={c} disabled={busy} aria-pressed={city===c} onClick={()=>change(c)}>{c}</button>)}<button disabled={busy} onClick={locate}>Cerca de mí</button></div>
    <small role="status">{ready&&Object.entries(sync).every(([k,v])=>v||(!admin&&k==='proposals'))?'● Sincronizado':'Sincronizando…'}</small>
    <nav>{['Inicio','Sitios','Jugar','Diario','Citas'].map(t=><button key={t} disabled={busy} aria-pressed={tab===t} onClick={()=>go(t)}>{t}</button>)}</nav>
    {msg&&<p role="alert">{msg}</p>}
    {<main key={city+tab}>
      {tab==='Inicio'&&(home.options.length?<GameView key={home.id} paired gameData={home} catalog={list} onFiltered={()=>{}} onOpenRateModal={p=>record(p?.id||'')}/>:<button onClick={()=>go('Añadir')}>Propón el primer sitio de {city}</button>)}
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
              await moderate(uid,p.id,ok)
            },ok?'Sitio publicado.':'Propuesta rechazada.')}>{ok?'Aprobar':'Rechazar'}</button>)}</div></article>})}
        <p>En Sitios puedes editar y retirar fichas. En Diario puedes ocultar publicaciones.</p>
      </>}
      {tab==='Sitios'&&<>
        <div className="row"><h1>{city} <small>{list.length}</small></h1><button className="hot" onClick={()=>go('Añadir')}>+ Añadir sitio</button></div>
        <input aria-label="Buscar" type="search" value={q} placeholder="Buscar por nombre, zona o descripción" onChange={e=>search(e.target.value)}/>
        <label><input type="checkbox" checked={veg} onChange={e=>plant(e.target.checked)}/> Con opciones vegetarianas</label>
        {shown.map(card)}
        {!shown.length&&<p>{list.length?'No hay coincidencias.':'Aún no hay sitios en '+city+'. Puedes proponer el primero.'}</p>}

      </>}
      {(tab==='Añadir'||tab==='Editar')&&<form onSubmit={e=>{
        const d=form(e),field=(k:string)=>String(d.get(k)||'').trim();
        run(async()=>{
          const p={city,name:field('name'),address:field('address')||city,cuisine:field('cuisine'),description:field('description'),veg:d.has('veg'),visited:admin&&d.has('visited'),mapsUrl:field('maps')};
          if(list.some(a=>a.id!==editing?.id&&normalized(a.name)===normalized(p.name)&&normalized(a.address)===normalized(p.address)))throw Error('Ya tenéis este restaurante en la lista.');
          if(!p.name)throw Error('Escribe el nombre del sitio.');
          if(p.mapsUrl&&!/^https:\/\/(maps\.app\.goo\.gl|maps\.google\.com|www\.google\.com\/maps|goo\.gl\/maps)\//.test(p.mapsUrl))throw Error('Usa un enlace de Google Maps o deja el campo vacío.');
          if(!admin)await propose(uid,p);else if(editing)await setDoc(ref(uid,'places',editing.id),p);else await addPlace(uid,p);
          go('Sitios');
        },admin?'Ficha guardada.':'Propuesta enviada. Plazo de revisión de 48 horas. Solo aparecerá si se aprueba.');
      }}>
        <h1>{admin?tab:'Proponer sitio'} en {city}</h1>
        {!admin&&<p>Propón un sitio sin gluten o con opciones sin gluten. El administrador tiene 48 horas para revisarlo. Solo aparecerá en el catálogo y el sorteo cuando lo apruebe.</p>}
        <label>Nombre<input name="name" required maxLength={90} defaultValue={editing?.name}/></label>
        <label>Localidad o dirección<input name="address" maxLength={140} defaultValue={editing?.address||city}/></label>
        <label>Tipo de cocina<input name="cuisine" maxLength={65} defaultValue={editing?.cuisine}/></label>
        <label>Descripción breve<textarea name="description" placeholder="Qué os apetece probar, ambiente o especialidad" maxLength={260} defaultValue={editing?.description}/></label>
        <label>Enlace del mapa<input type="url" maxLength={600} name="maps" defaultValue={editing?.mapsUrl}/></label>
        <label><input type="checkbox" name="veg" defaultChecked={editing?.veg}/> Opciones vegetarianas</label>
        {admin&&<label><input type="checkbox" name="visited" defaultChecked={editing?.visited}/> Ya hemos estado</label>}
        <button className="hot" disabled={busy}>{admin?'Guardar sitio':'Enviar propuesta'}</button>
      </form>}

      {tab==='Diario'&&<>
        <div className="row"><h1>Diario</h1><button className="hot" onClick={()=>record('')}>+ Recuerdo</button></div>
        {!entries.length&&<p>Guardad cualquier momento de {city}, con o sin restaurante.</p>}
        {entries.map(e=><article key={e.id}>
          <small>{e.date}{e.score?' · ★ '+e.score+'/10':''}</small>
          <h2>{find(e.place)?.name||e.title||city}</h2><p>{e.note}</p>
          <Album uid={uid} ids={e.photos}/>{admin&&<button onClick={()=>run(()=>updateDoc(ref(uid,'entries',e.id),{visible:false}))}>Ocultar publicación</button>}
        </article>)}
      </>}
      {tab==='Recuerdo'&&<form onSubmit={e=>{
        const d=form(e);
        run(async()=>{
          const files=d.getAll('photos').filter((file):file is File=>file instanceof File&&file.size>0);
          if(files.length>4)throw Error('Selecciona hasta cuatro fotos por recuerdo.');
          const score=Number(d.get('score')),note=String(d.get('note')).trim();
          if(!selected&&score)throw Error('Elige un restaurante para guardar una puntuación.');
          if(!selected&&!note&&!files.length)throw Error('Añade una foto o un comentario.');
          const photos:string[]=[];
          for(const file of files)photos.push(await compress(file));
          await saveEntry(uid,{city,place:selected,date:String(d.get('date')),note,score,at:Date.now()},photos);
          go('Diario');
        },'Recuerdo publicado.');
      }}>
        <h1>Un recuerdo de {city}</h1>
        <label>Restaurante opcional<select value={selected} onChange={e=>select(e.target.value)}><option value="">Un momento cualquiera</option>{options}</select></label>
        <label>Fecha<input type="date" name="date" defaultValue={today()} max={today()} required/></label>
        {selected&&<label>Valoración del 1 al 10<input type="number" step="0.1" min="1" max="10" name="score" placeholder="Opcional"/></label>}
        <label>Comentario<textarea name="note" maxLength={2000}/></label>
        <label>Fotos de cualquier momento<input type="file" name="photos" multiple accept="image/*"/></label>
        <small>Hasta 4 fotos. Cualquier persona con el enlace podrá ver las fotos, la valoración y el comentario.</small>
        <button disabled={busy} className="hot">{busy?'Guardando…':'Publicar recuerdo'}</button>
      </form>}
      {tab==='Jugar'&&!round&&<>
        <h1>¿Cómo elegimos?</h1>
        <label><input type="checkbox" checked={veg} onChange={e=>plant(e.target.checked)}/> Solo con opciones vegetarianas</label>
        <button className="mode" onClick={()=>draw('Clásico')}>Clásico<small>Elige una caja y guarda un comodín.</small></button>
        <button className="mode" onClick={()=>draw('Aventura')}>Aventura<small>Solo sitios sin visitas ni valoraciones guardadas.</small></button>
        <button className="mode" onClick={()=>go('Dúo')}>Tú y yo<small>Una caja por dispositivo. La partida es compartida por ciudad.</small></button>
        <button className="mode" onClick={()=>go('Citas')}>Cita secreta<small>Una pista y un destino que se abre a su hora.</small></button>
      </>}
      {tab==='Jugar'&&round&&<>
        <button onClick={()=>deal(null)}>‹ Cambiar de modo</button>
        <GameView paired gameData={round} catalog={list} onFiltered={()=>{}} onOpenRateModal={p=>record(p?.id||'')}/>
      </>}
      {tab==='Dúo'&&<>
        <h1>Tú y yo</h1><p>Abrid {city} y este modo en dos dispositivos. Hay una partida pública por ciudad. Cada uno elige una caja distinta. Si no coincidís al votar, decide el azar.</p>
        {(!game||game.winner!=null)&&<button disabled={busy} className="hot" onClick={()=>run(async()=>{
          const ids=mix(list.filter(p=>!veg||p.veg)).slice(0,5).map(p=>p.id);
          if(ids.length<2)throw Error('Necesitáis dos restaurantes como mínimo.');
          await startDuo(uid,city,ids);
        })}>Iniciar partida</button>}
        {game&&game.winner!=null&&<><small>{game.tie?'Desempate al azar':'¡Habéis coincidido!'}</small>{card(find(game.ids[game.winner]))}</>}
        {game&&game.winner==null&&game.picks.length<2&&<>
          <div className="pair-boxes">{game.ids.map((id,i)=><button key={id} disabled={busy||game.picks.some(p=>p.device===device||p.index===i)} onClick={()=>run(()=>takeTurn(uid,game,device,i,'pick'))}>🎁 Caja {i+1}</button>)}</div>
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
      {tab==='Citas'&&<>
        <h1>Cita secreta</h1>
        {dates.map(d=><article key={d.id}>
          <small>{format(d.unlock.toMillis())}</small>
          {admin&&<button onClick={()=>run(async()=>{const b=writeBatch(db);for(const n of ['dates','surprises'])b.delete(ref(uid,n,d.id));await b.commit()})}>Retirar cita</button>}
          <h2>{d.hint||'Tengo una sorpresa para ti'}</h2>
          {gift[d.id]?card(find(gift[d.id])):<button disabled={busy||now<d.unlock.toMillis()} onClick={()=>run(async()=>{
            const info=await read(uid,'surprises',d.id);unwrap({...gift,[d.id]:info.place});
          })}>{now<d.unlock.toMillis()?'Se abrirá a la hora indicada':'Descubrir destino'}</button>}
        </article>)}
        <form onSubmit={e=>{
          const el=e.currentTarget,d=form(e);
          run(async()=>{
            const at=new Date(String(d.get('time'))).getTime();
            if(!(at>Date.now()))throw Error('Elige una fecha futura.');
            await secret(uid,city,String(d.get('place')),at,String(d.get('hint')).trim());el.reset();
          },'Cita publicada.');
        }}>
          <h2>Preparar sorpresa</h2>
          <label>Destino<select name="place" required><option value="">Elige un sitio de {city}</option>{list.filter(p=>!veg||p.veg).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Cuándo se puede abrir<input name="time" type="datetime-local" required/></label>
          <label>Pista visible para todos. Cualquiera verá el destino cuando llegue la hora.<textarea maxLength={250} name="hint" placeholder="El sábado, a las ocho. Ponte algo cómodo…"/></label>
          <button className="hot" disabled={busy}>Preparar cita</button>
        </form>
      </>}
    </main>}
  </div>
}
