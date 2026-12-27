import React,{useEffect,useState} from 'react';
import {Download} from 'lucide-react';
type Prompt=Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
let pending:Prompt|undefined;
window.addEventListener('beforeinstallprompt',(e:Event)=>{e.preventDefault();pending=e as Prompt;window.dispatchEvent(new Event('mesa-install-ready'))});
export function InstallApp(){
 const standalone=()=>window.matchMedia('(display-mode: standalone)').matches||!!(navigator as any).standalone;
 const [installed,set]=useState(standalone),[available,ready]=useState(!!pending),[help,show]=useState(false);
 useEffect(()=>{const install=()=>{set(true);pending=undefined;ready(false)},change=()=>ready(!!pending);
 window.addEventListener('mesa-install-ready',change);window.addEventListener('appinstalled',install);
 return()=>{window.removeEventListener('mesa-install-ready',change);window.removeEventListener('appinstalled',install)}},[]);
 if(installed)return null;
 return <section className="installBox"><button onClick={async()=>{if(!pending){show(v=>!v);return}try{await pending.prompt();const result=await pending.userChoice;if(result.outcome==='accepted')set(true)}catch{show(true)}finally{pending=undefined;ready(false)}}}><Download size={18}/> {available?'Instalar Cajas Sorpresas':'Añadir al móvil'}</button>
 {help&&<p><b>iPhone:</b> abre la web en Safari, pulsa Compartir y elige «Añadir a pantalla de inicio». <b>Android:</b> abre el menú de Chrome y elige «Instalar aplicación» o «Añadir a pantalla de inicio». Necesitarás conexión para sincronizar las citas y recuerdos.</p>}</section>;
}