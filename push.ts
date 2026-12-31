import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {randomBytes,createHash} from 'node:crypto';
import webpush from 'web-push';
import type {Express} from 'express';
const hash=(v:string)=>createHash('sha256').update(v).digest('hex');
const kinds=['memory','review','proposal','approved','game','date','edit','reviewEdit'];
export function mountPush(app:Express,config:any){
 const admin=initializeApp({projectId:config.projectId},'alerts');
 const db=getFirestore(admin,config.firestoreDatabaseId||'(default)');
 const devices=db.collection('_alertDevices'),codes=db.collection('_alertCodes');
 const keys=db.doc('_alertConfig/vapid');
 app.post('/api/alerts',async(req,res)=>{
 res.set('Cache-Control','no-store');
 try{
 const {device,action,code,kind,sub,topics,enabled}=req.body;
 if(typeof device!=='string'||!/^[-a-f0-9]{36}$/.test(device))return res.sendStatus(400);
 const user=await getAuth(admin).verifyIdToken(req.body.token||req.get('x-firebase-token')||'').catch(()=>null);
 if(!user)return res.sendStatus(401);
 const id=hash(device),ref=devices.doc(id),now=Date.now();
 const result:any=await db.runTransaction(async tx=>{
 const d=(await tx.get(ref)).data()||{};
 const state={paired:!!d.peer,topics:d.topics||kinds,enabled:!!d.enabled,items:d.items||[]};
 if(action==='status')return state;
 if(action==='invite'&&!d.peer&&now-(d.last||0)>10000){
 const token=randomBytes(8).toString('hex');
 if(d.invite)tx.delete(codes.doc(d.invite));
 tx.create(codes.doc(hash(token)),{id,until:now+600000});
 tx.set(ref,{invite:hash(token),last:now},{merge:true});return {...state,code:token};
 }
 if(action==='join'&&!d.peer&&typeof code==='string'&&/^[a-f0-9]{16}$/.test(code)){
 const ticket=codes.doc(hash(code)),v=(await tx.get(ticket)).data();
 if(!v||v.id===id||v.until<now)return null;
 const other=devices.doc(v.id),a=(await tx.get(other)).data();
 if(!a||a.peer||a.invite!==ticket.id)return null;
 tx.delete(ticket);if(d.invite)tx.delete(codes.doc(d.invite));
 tx.update(other,{invite:null,peer:id});tx.set(ref,{invite:null,peer:v.id},{merge:true});
 return {...state,paired:true};
 }
 if(!d.peer)return null;
 const peer=devices.doc(d.peer);
 if(action==='unlink'){tx.delete(ref);tx.delete(peer);return {paired:false,items:[],topics:kinds,enabled:false}}
 if(action==='key'){
 let k=(await tx.get(keys)).data();if(!k){k=webpush.generateVAPIDKeys();tx.create(keys,k)}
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
  }catch(e:any){res.status(503).json({reason:/default credentials|credential/i.test(e.message)?'Falta identidad del servidor.':e.code===7?'Permiso de base de datos denegado.':'Código '+String(e.code||'interno').slice(0,24)})}
 });
}
