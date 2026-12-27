import {initializeApp,getApps} from 'firebase/app';
import {getAuth,signInAnonymously,GoogleAuthProvider,signInWithPopup,signOut} from 'firebase/auth';
import {getFirestore,deleteDoc,collection,addDoc,serverTimestamp,doc,getDocFromServer,runTransaction,setDoc,writeBatch,Timestamp} from 'firebase/firestore';
import config from '../../firebase-applet-config.json';
import {play,normalized} from './coupleModel.mjs';

const app=getApps().find(a=>a.name==='public-table') || initializeApp(config,'public-table');
export const auth=getAuth(app);
export const db=getFirestore(app,config.firestoreDatabaseId);
export const guest=()=>signInAnonymously(auth);
export const login=()=>signInWithPopup(auth,new GoogleAuthProvider());
export const leave=()=>signOut(auth);
export const bucket=(uid:string,name:string)=>collection(db,'tables','main',name);
export const ref=(uid:string,name:string,id:string)=>doc(bucket(uid,name),id);
export const read=async(uid:string,name:string,id:string)=>{
  const target=ref(uid,name,id);
  // Una transacción genera una consulta nueva, independiente de las escuchas abiertas.
  const snapshot=(name==='surprises'||name==='privateSurprises')?await runTransaction(db,tx=>tx.get(target)):await getDocFromServer(target);
  return snapshot.data();
};
export function propose(uid:string,item:any){
  return addDoc(bucket(uid,'proposals'),{...item,visited:false,createdAt:serverTimestamp()});
}
export function moderate(uid:string,id:string,approve:boolean){
  return runTransaction(db,async tx=>{
    const proposal=ref(uid,'proposals',id);
    const data=(await tx.get(proposal)).data();
    if(!data||data.status)throw Error('Esta propuesta ya se revisó.');
    const {createdAt,...item}=data;
    if(approve){
      const target=ref(uid,'places','approved_'+id);
      tx.set(target,item);
    }
    tx.update(proposal,{status:approve?'approved':'rejected',reviewedAt:serverTimestamp()});
  });
}

export async function addPlace(uid:string,item:any){
  const key=crypto.randomUUID();
  const target=ref(uid,'places',key);
  await runTransaction(db,async tx=>{
    if((await tx.get(target)).exists())throw Error('Este restaurante ya está en la lista.');
    tx.set(target,item);
  });
}
export async function saveEntry(uid:string,data:any,photos:string[]){
  const batch=writeBatch(db), target=doc(bucket(uid,'entries'));
  const ids=photos.map(image=>{
    const dst=doc(bucket(uid,'photos'));
    batch.set(dst,{image,entry:target.id});
    return dst.id;
  });
  batch.set(target,{...data,creator:uid,photos:ids,at:serverTimestamp(),visible:true});
  await batch.commit();
}
export async function secret(uid:string,place:string,when:number,fields:any,hidden:boolean,extras:any={}){
  const batch=writeBatch(db),target=doc(bucket(uid,hidden?'privateDates':'dates')),unlock=Timestamp.fromMillis(when);
  batch.set(target,{...fields,creator:uid,unlock});
  batch.set(ref(uid,hidden?'privateSurprises':'surprises',target.id),{place,unlock,...extras});
  await batch.commit();
  return {...fields,creator:uid,unlock,id:target.id,private:hidden};
}
export function startDuo(uid:string,city:string,ids:string[]){
  return setDoc(ref(uid,'games',city),{city,round:crypto.randomUUID(),ids,picks:[],votes:[],winner:null});
}
export async function takeTurn(uid:string,game:any,device:string,index:number,kind:string){
  const target=ref(uid,'games',game.city),random=Math.random();
  const commit=()=>runTransaction(db,async tx=>{
    const current=(await tx.get(target)).data();
    if(current?.round!==game.round)throw Error('Hay una partida nueva. Vuelve a elegir.');
    tx.set(target,play(current,device,index,kind,()=>random));
  });
  // Las reglas pueden evaluar el estado posterior a un turno simultáneo antes de que el SDK detecte el conflicto.
  try{await commit()}catch(e){
    if(e.code!=='permission-denied')throw e;
    await commit();
  }
}
export async function compress(file:File,limit=650000){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image(); img.src=url; await img.decode();
    const canvas=document.createElement('canvas');
    for(let edge=1440;edge>=480;edge-=240){
      const size=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*size));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*size));
      const ctx=canvas.getContext('2d')!;
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const data=canvas.toDataURL('image/jpeg',.81);
      if(data.length<limit)return data;
    }
  }finally{URL.revokeObjectURL(url)}
  throw Error('Prueba con una foto más pequeña.');
}

export async function openPanel(uid:string,pin:string,setup:boolean){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('mesa-panel-v2:'+pin));
  const proof=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(setup){
    const batch=writeBatch(db);
    batch.set(ref(uid,'panelKeys',uid),{proof});
    batch.set(ref(uid,'panelReady',uid),{ready:true});
    await batch.commit();
  }
  await setDoc(ref(uid,'panelSessions',uid),{proof,at:serverTimestamp()});
}
export const closePanel=(uid:string)=>deleteDoc(ref(uid,'panelSessions',uid));

export async function reviseDate(uid:string,d:any,when:number,fields:any,locked:any){
  const batch=writeBatch(db),unlock=Timestamp.fromMillis(when);
  batch.update(ref(uid,d.private?'privateDates':'dates',d.id),{...fields,unlock});
  batch.update(ref(uid,d.private?'privateSurprises':'surprises',d.id),{...locked,unlock});
  await batch.commit();
}
