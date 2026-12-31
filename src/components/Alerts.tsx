import React,{useEffect,useState,useRef} from 'react';
import {Bell} from 'lucide-react';
import {auth} from './pairDb';
const labels={memory:'Recuerdos y fotos',review:'Valoraciones',proposal:'Propuestas',approved:'Sitios aprobados',game:'Partidas',date:'Citas secretas',edit:'Cambios en recuerdos',reviewEdit:'Cambios en opiniones'};
const target={memory:'Diario',review:'Sitios',proposal:'Sitios',approved:'Sitios',game:'Jugar',date:'Citas',edit:'Diario',reviewEdit:'Sitios'};
const key='mesa:alerts';
async function api(action:string,fields={}){
 let device=localStorage.getItem(key);
 if(!device){device=crypto.randomUUID();localStorage.setItem(key,device)}
 await auth.authStateReady();const token=await auth.currentUser?.getIdToken();
 if(!token)throw Error('Espera a que la app indique Sincronizado.');
 const r=await fetch('/api/alerts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,device,token,...fields}),keepalive:true});
 if(!r.ok)throw Error(({401:'Sesión no válida. Vuelve a abrir la app.',409:'Código caducado o ya utilizado. Espera 10 segundos para generar otro.',503:'El servidor no pudo acceder a Firebase. '+(await r.json().catch(()=>({}))).reason} as any)[r.status]||'Servicio de avisos no disponible ('+r.status+').');if(!r.headers.get('content-type')?.includes('application/json'))throw Error('El servidor de avisos no está activo.');return r.json();
}
export function notifyPartner(kind:string){
 try{if(localStorage.getItem(key))void api('event',{kind}).catch(()=>{})}catch{}
}
export function Alerts({go,uid}:{go:(v:string)=>void,uid:string}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [s,set]=useState<any>({items:[],topics:Object.keys(labels)}),[code,input]=useState(''),[msg,say]=useState(''),[busy,lock]=useState(false);
 function apply(data:any){set(data);if(!data.items.length)navigator.clearAppBadge?.().catch(()=>{})}
 async function run(task:()=>Promise<any>){lock(true);say('');try{apply(await task())}catch(e){say(e instanceof Error&&e.message||'Abre la app desde la pantalla de inicio y permite las notificaciones.')}finally{lock(false)}}
 useEffect(()=>{
 if(!uid)return;
 function sync(){try{if(localStorage.getItem(key))api('status').then(data=>set((old:any)=>data.paired?data:{...data,code:old.code})).catch(()=>{})}catch{}}
 sync();const params=new URLSearchParams(location.search),k=params.get('aviso');
 if(k&&Object.hasOwn(target,k)){go(target[k]);params.delete('aviso');history.replaceState(null,'',location.pathname+(params.size?'?'+params:'')+location.hash)}
 window.addEventListener('focus',sync);navigator.serviceWorker?.addEventListener('message',sync);
 return ()=>{window.removeEventListener('focus',sync);navigator.serviceWorker?.removeEventListener('message',sync)}
 },[uid]);
 async function settings(enabled:boolean,topics:string[]){
 let sub;
 if(enabled){
 if(!('PushManager' in window)||!('Notification' in window)||await Notification.requestPermission()!=='granted')throw Error();
 const {key}=await api('key'),reg=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Abre la app instalada desde la pantalla de inicio.')),8000))]);
 sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
 }
 return api('settings',{enabled,topics,sub});
 }
 return <><button type="button" aria-label="Avisos" onClick={()=>{dialog.current?.showModal();run(()=>api('status'))}}><Bell size={18}/>{s.items.length||''}</button>
 <dialog ref={dialog} style={{margin:'auto',width:'min(92vw,400px)',maxHeight:'85dvh',border:0,borderRadius:22,padding:20,background:'#fff9f0',color:'#352336'}}>
 <div style={{display:'grid',gap:12}}>
 <div className="row"><strong>Avisos de pareja</strong><button onClick={()=>dialog.current?.close()}>Cerrar</button></div>
 {msg&&<p role="alert">{msg}</p>}
 {!s.paired?<><p>Genera un código en un móvil e introdúcelo en el otro. Solo sirve una vez durante 10 minutos.</p>
 {s.code&&<code style={{fontSize:19,userSelect:'all'}}>{s.code}</code>}
 <button disabled={busy} onClick={()=>run(()=>api('invite'))}>Generar código</button>
 <input placeholder="Código del otro móvil" value={code} onChange={e=>input(e.target.value)}/>
 <button disabled={busy||!code} onClick={()=>run(()=>api('join',{code:code.trim().toLowerCase()}))}>Vincular</button>
 <button disabled={busy} onClick={()=>run(()=>api('status'))}>Comprobar vínculo</button></>:<>
 <p>En iPhone, abre la app desde la pantalla de inicio. En Android usa Chrome.</p>
 <label><input type="checkbox" disabled={busy} checked={!!s.enabled} onChange={()=>run(()=>settings(!s.enabled,s.topics))}/> Avisos en este móvil</label>
 <small>Al silenciarlos, la campana seguirá recogiendo las categorías elegidas.</small>
 {Object.entries(labels).map(([k,v])=><label key={k}><input type="checkbox" disabled={busy} checked={s.topics.includes(k)} onChange={()=>run(()=>settings(s.enabled,s.topics.includes(k)?s.topics.filter(x=>x!==k):[...s.topics,k]))}/> {v}</label>)}
 <strong>Novedades pendientes ({s.items.length})</strong>
 {s.items.map(i=><button key={i.at+i.kind} onClick={()=>{dialog.current?.close();go(target[i.kind])}}>{labels[i.kind]} · {new Date(i.at).toLocaleString('es-ES')}</button>)}
 {!!s.items.length&&<button disabled={busy} onClick={()=>run(()=>api('read'))}>Marcar todas como leídas</button>}
 <button disabled={busy} onClick={()=>{if(confirm('¿Desvincular los dos móviles y vaciar sus avisos?'))run(()=>api('unlink'))}}>Desvincular</button>
 </>}
 </div></dialog></>
}
