import React,{useEffect,useState} from 'react';
import {writeBatch} from 'firebase/firestore';
import {db,ref,read,secret} from './pairDb';
import {mix} from '../utils/draw.mjs';
import './invitation.css';

const stamp=(ms:number)=>new Date(ms).toLocaleString('es-ES',{dateStyle:'long',timeStyle:'short'});
const fragment=(d:any)=>'#cita/'+(d.private?'p':'a')+'/'+d.id;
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
    let active=true;
    async function open(){
      const hash=location.hash;
      const match=/^#cita\/([pa])\/([a-zA-Z0-9]{20})$/.exec(hash);
      if(!match)return;
      const [,kind,id]=match,hidden=kind==='p';
      go('Citas');note('Abriendo invitación…');
      try{
        const data=await read(uid,hidden?'privateDates':'dates',id);
        if(!active||hash!==location.hash)return;
        if(!data)throw Error();
        setCity(data.city);remember({...data,id,private:hidden});
        history.replaceState(null,'',location.pathname+location.search);
      }catch{if(active)note('No se pudo abrir la invitación. Comprueba el enlace y la conexión.')}
    }
    open();window.addEventListener('hashchange',open);
    for(const id of saved())read(uid,'privateDates',id).then(data=>{
      if(active&&data)setList(list=>list.some(a=>a.id===id)?list:[...list,{...data,id,private:true}])
    }).catch(()=>{});
    return ()=>{active=false;window.removeEventListener('hashchange',open)};
  },[uid]);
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
function Invitation({d,uid,busy,admin,run,card,find,remove,now}:any){
  const [place,reveal]=useState(''),[opening,animate]=useState(false),[copied,copy]=useState('');
  const at=d.unlock.toMillis(),url=urlFor(d);
  return <article className="invitation">
    <small>{d.private?'Solo con enlace':'Pública'} · {d.city} · {stamp(at)}</small>
    {d.from&&<b>De {d.from}</b>}
    <h2>{d.hint||'Tengo una sorpresa para ti'}</h2>
    {d.dedication&&<p className="dedication">{d.dedication}</p>}
    {d.outfit&&<p>Qué ponerte · {d.outfit}</p>}
    {place?card(find(place)):<>
      <div aria-hidden className={'presentDate '+(opening?'openDate':'')}><i/><span>♥</span></div>
      <Clock at={at}/>
      <button className="hot" disabled={busy||now<at} onClick={()=>run(async()=>{
        const info=await read(uid,d.private?'privateSurprises':'surprises',d.id);
        if(!info)throw Error('Esta cita ya no está disponible.');
        animate(true);
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)await new Promise(r=>setTimeout(r,850));
        reveal(info.place);
      })}>{now<at?'Se abrirá a la hora indicada':'Descubrir destino'}</button>
    </>}
    <div className="row">
      <button onClick={async()=>{try{await navigator.clipboard.writeText(url);copy('Enlace copiado')}catch{copy('Selecciona el enlace para copiarlo')}}}>Copiar enlace</button>
      <a target="_blank" rel="noopener noreferrer" href={'https://wa.me/?text='+encodeURIComponent('💌 Tengo una cita secreta para ti. Abre tu invitación aquí '+url)}>Enviar por WhatsApp</a>
    </div>
    {copied&&<small>{copied}</small>}
    <input aria-label="Enlace de la cita" readOnly value={url} onFocus={e=>e.target.select()}/>
    {admin&&<button onClick={()=>{if(confirm('¿Retirar esta cita y desactivar el enlace?'))run(async()=>{
      const batch=writeBatch(db);
      for(const n of d.private?['privateDates','privateSurprises']:['dates','surprises'])batch.delete(ref(uid,n,d.id));
      await batch.commit();remove(d);
    })}}>Retirar cita</button>}
  </article>
}
export function Invitations(props:any){
  const {uid,city,dates,run,busy,list,veg,now}=props;
  const [hidden,hide]=useState(false);
  const pool=list.filter(p=>!veg||p.veg);
  const visible=dates.all.filter(d=>d.city===city).sort((a,b)=>{
    const rank=(d:any)=>fragment(d)===dates.focus?0:d.unlock.toMillis()>=now?1:2;
    return rank(a)-rank(b)||(rank(a)===2?-1:1)*(a.unlock.toMillis()-b.unlock.toMillis())
  });
  const tile=(d:any)=><Invitation {...props} key={fragment(d)} d={d} remove={dates.remove}/>;
  return <>
    <h1>Cita secreta</h1>
    {dates.info&&<p>{dates.info}</p>}
    {visible.slice(0,1).map(tile)}
    <form onSubmit={e=>{
      e.preventDefault();const el=e.currentTarget,d=new FormData(el);
      const field=(k:string)=>String(d.get(k)||'').trim();
      run(async()=>{
        const when=new Date(field('time')).getTime();
        if(!(when>Date.now()))throw Error('Elige una fecha futura.');
        const chosen=field('place')==='random'?mix(pool)[0]:pool.find(p=>p.id===field('place'));
        if(!chosen)throw Error('No hay sitios disponibles para esta cita.');
        const fields={city,hint:field('hint'),outfit:field('outfit'),dedication:field('dedication'),from:field('from')};
        const item=await secret(uid,chosen.id,when,fields,hidden);
        dates.remember(item);el.reset();hide(false);window.scrollTo(0,0);
      },hidden?'Cita privada creada. Envía el enlace para que pueda verla.':'Cita publicada. Ya aparece en Inicio.');
    }}>
      <h2>Preparar sorpresa</h2>
      <label>Destino<select name="place" required><option value="">Elige un sitio de {city}</option>
        {pool.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="random">Que el azar elija por los dos</option></select></label>
      {veg&&<small>Solo sitios con opciones vegetarianas.</small>}
      <label>Cuándo se puede abrir<input name="time" type="datetime-local" step="1" required/></label>
      <label>Firma opcional<input name="from" maxLength={40} placeholder="Tu nombre o apodo"/></label>
      <label>Pista visible antes de abrir<textarea name="hint" maxLength={250} placeholder="Esta noche viajamos a Italia…"/></label>
      <label>Dedicatoria<textarea name="dedication" maxLength={300} placeholder="Por todas las primeras veces que nos quedan."/></label>
      <label>Cómo vestirse<input name="outfit" maxLength={120} placeholder="Algo cómodo para pasear"/></label>
      <label><input type="checkbox" checked={hidden} onChange={e=>hide(e.target.checked)}/> Privada · solo con enlace</label>
      <p>{hidden?'No aparece en el listado público. Envía el enlace por WhatsApp. Cualquiera que lo reciba podrá abrir la invitación. Este navegador recuerda las últimas 20 privadas.':'La firma, la pista y la dedicatoria serán públicas. La cita aparecerá en Inicio para quienes entren con el enlace general.'} El destino se desbloquea a la hora elegida.</p>
      <button className="hot" disabled={busy}>Preparar cita</button>
    </form>
    {visible.slice(1).map(tile)}
  </>
}
export function DateNotice({dates,now,open}:any){
  const upcoming=dates.all.filter(d=>d.unlock.toMillis()>now);
  const d=upcoming[0]||dates.all.filter(d=>now-d.unlock.toMillis()<86400000).at(-1);
  if(!d)return null;
  return <button className="noticeDate" onClick={()=>open(d)}>💌 {d.from?'Cita de '+d.from:'Cita secreta'} · {d.city} {upcoming.length>1?' (+'+(upcoming.length-1)+')':''}<small>{d.unlock.toMillis()>now?stamp(d.unlock.toMillis()):'Ya puedes descubrir el destino'}</small></button>
}
