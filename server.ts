import {mountPush} from './push';
import config from './firebase-applet-config.json';
import express from 'express';
import path from 'node:path';
const app=express();
app.use(express.json({limit:'8kb'}));
mountPush(app,config);
const prod=process.env.NODE_ENV==='production';
if(prod){
  app.use(express.static(path.resolve('dist')));
  app.get('*',(_,res)=>res.sendFile(path.resolve('dist/index.html')));
}else{
  const {createServer}=await import('vite');
  const vite=await createServer({server:{middlewareMode:true},appType:'spa'});
  app.use(vite.middlewares);
}
app.listen(Number(process.env.PORT||(prod?8080:3000)), '0.0.0.0');
