import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {initializeApp as clientApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,signInWithEmailAndPassword} from 'firebase/auth';
import {getFirestore,collection,doc,runTransaction} from 'firebase/firestore/lite';
import {randomBytes,createHash} from 'node:crypto';
import webpush from 'web-push';
import type {Express} from 'express';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const kinds=['memory','review','proposal','approved','game','date','edit','reviewEdit'];
export function mountPush(app:Express,config:any){
 const admin=initializeApp({projectId:config.projectId},'alerts');
 const client=clientApp(config,'alerts-service');
 const auth=initializeAuth(client,{persistence:inMemoryPersistence});
 const db=getFirestore(client,config.firestoreDatabaseId||'(default)');
 const devices=collection(db,'_alertDevices'),codes=collection(db,'_alertCodes');
 const keys=doc(db,'_alertConfig/vapid');
 let pending:Promise<unknown>|undefined;
 async function connect(){
  if(auth.currentUser)return;
  const password=process.env.ALERTS_PASSWORD;
  if(!password)throw Object.assign(Error(),{code:'missing-secret'});
  pending??=signInWithEmailAndPassword(auth,'avisos-cajas-03cf2410@example.invalid',password).finally(()=>{pending=undefined});
  await pending;
 }
 app.post('/api/alerts',async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{
 const {device,action,code,kind,sub,topics,enabled}=req.body;
 if(typeof device!=='string'||!/^[-a-f0-9]{36}$/.test(device))return res.sendStatus(400);
 const user=await getAuth(admin).verifyIdToken(req.body.token||req.get('x-firebase-token')||'').catch(()=>null);
 if(!user)return res.sendStatus(401);
 await connect();const id=hash(device),ref=doc(devices,id),now=Date.now();
 const result:any=await runTransaction(db,async tx=>{
 const d=(await tx.get(ref)).data()||{};
 const state={paired:!!d.peer,topics:d.topics||kinds,enabled:!!d.enabled,items:d.items||[]};
 if(action==='status')return state;
 if(action==='invite'&&!d.peer&&now-(d.last||0)>10000){
 const token=randomBytes(8).toString('hex');
 if(d.invite)tx.delete(doc(codes,d.invite));
 tx.set(doc(codes,hash(token)),{id,until:now+600000});
 tx.set(ref,{invite:hash(token),last:now},{merge:true});return {...state,code:token};
 }
 if(action==='join'&&!d.peer&&typeof code==='string'&&/^[a-f0-9]{16}$/.test(code)){
 const ticket=doc(codes,hash(code)),v=(await tx.get(ticket)).data();
 if(!v||v.id===id||v.until<now)return null;
 const other=doc(devices,v.id),a=(await tx.get(other)).data();
 if(!a||a.peer||a.invite!==ticket.id)return null;
 tx.delete(ticket);if(d.invite)tx.delete(doc(codes,d.invite));
 tx.update(other,{invite:null,peer:id});tx.set(ref,{invite:null,peer:v.id},{merge:true});
 return {...state,paired:true};
 }
 if(!d.peer)return null;
 const peer=doc(devices,d.peer);
 if(action==='unlink'){tx.delete(ref);tx.delete(peer);return {paired:false,items:[],topics:kinds,enabled:false}}
 if(action==='key'){
 let k=(await tx.get(keys)).data();if(!k){k=webpush.generateVAPIDKeys();tx.set(keys,k)}
 return {key:k.publicKey};
 }
 if(action==='settings'&&Array.isArray(topics)&&typeof enabled==='boolean'){
 const allowed=kinds.filter(k=>topics.includes(k));
 if(enabled){
 if(!sub||typeof sub.endpoint!=='string'||sub.endpoint.length>2048||!/^https:\/\/(fcm\.googleapis\.com|web\.push\.apple\.com)\/[a-zA-Z0-9_:/.-]+$/.test(sub.endpoint)||!['auth','p256dh'].every(k=>typeof sub.keys?.[k]==='string'&&/^[\w-]{20,100}$/.test(sub.keys[k])))return null;
 }
 tx.update(ref,{topics:allowed,enabled,sub:enabled?{endpoint:sub.endpoint,keys:{auth:sub.keys.auth,p256dh:sub.keys.p256dh}}:null});
 return {...state,topics:allowed,enabled};
 }
 if(action==='read'){tx.update(ref,{items:[]});return {...state,items:[]}}
 if(action==='event'&&kinds.includes(kind)){
 const p=(await tx.get(peer)).data();
 if(p?.peer!==id||!(p.topics||kinds).includes(kind)||now-(d.sent?.[kind]||0)<3000)return {};
 const item={kind,at:now},items=[item,...(p.items||[])].slice(0,40);
 const vapid=p.enabled&&p.sub?(await tx.get(keys)).data():null;
 tx.update(ref,{['sent.'+kind]:now});tx.update(peer,{items});
 return vapid?{vapid,subscription:p.sub,payload:{...item,count:items.length}}:{};
 }
 return null;
 });
 if(!result)return res.sendStatus(409);
 if(result.vapid){
 await webpush.sendNotification(result.subscription,JSON.stringify(result.payload),{TTL:3600,timeout:6000,vapidDetails:{subject:'https://cajas-sorpresa-gastro-856502654671.europe-west2.run.app/',publicKey:result.vapid.publicKey,privateKey:result.vapid.privateKey}});
 return res.json({});
 }
 res.json(result);
  }catch(e:any){res.status(503).json({reason:e.code==='auth/invalid-credential'?'La contraseña técnica no coincide con la cuenta de Firebase.':e.code===7?'Permiso de base de datos denegado.':'Código '+String(e.code||'interno').slice(0,24)})}
 });
}
