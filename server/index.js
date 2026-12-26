import express from 'express';
import helmet from 'helmet';
import { resolve } from 'node:path';
import { config } from './config.js';
import { store } from './store.js';
import { seed } from './catalog.js';
import { api } from './api.js';
import { admin } from './admin.js';
import { createGameHost } from './game-host.js';

if(process.env.GAME_HOST_ONLY==='1') {
  createGameHost().listen(config.gamePort,()=>console.log('Isolated game host listening on '+config.gamePort));
} else {
  if(config.mode==='local' && !await store.get('site_settings','home')) await seed();
  const app=express();app.disable('x-powered-by');
  if(process.env.TRUST_PROXY_HOPS) app.set('trust proxy',Number(process.env.TRUST_PROXY_HOPS));
  app.use(helmet({contentSecurityPolicy:false,crossOriginEmbedderPolicy:false}));
  app.use((req,res,next)=>{
    const frames=[config.gameOrigin,...config.externalHosts.map(h=>'https://'+h)].join(' ');
    const connect=config.production?"'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com":"'self' ws: http: https:";
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'"+(config.production?'':" 'unsafe-inline'")+"; style-src 'self' 'unsafe-inline'; img-src 'self' "+config.gameOrigin+" data: blob:; connect-src "+connect+"; frame-src "+frames+"; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    next();
  });
  app.use(express.json({limit:'64kb'}));
  app.use('/api/admin',(req,res,next)=>{
    const origin=req.headers.origin;
    if(!['GET','HEAD'].includes(req.method) && ((origin&&origin!==new URL(config.appOrigin).origin)||req.headers['sec-fetch-site']==='cross-site')) return res.status(403).json({error:'Invalid origin'});
    next();
  });
  // The admin router shares the same authenticated API middleware.
  api.use('/admin',admin);
  app.use('/api',api);
  app.use('/api',(req,res)=>res.status(404).json({error:'Endpoint not found'}));
  if(!config.production && process.env.SERVE_BUILD!=='1') {
    const {createServer}=await import('vite');
    const vite=await createServer({server:{middlewareMode:true,hmr:{port:config.port+2}},appType:'spa'});
    app.use(vite.middlewares);
  } else {
    app.use(express.static(resolve('dist'),{maxAge:'1h'}));
    app.get('/{*path}',(req,res)=>res.sendFile(resolve('dist/index.html')));
  }
  app.use((err,req,res,next)=>{
    if(res.headersSent)return next(err);
    const expected=err.name==='ZodError'||err.name==='MulterError'||err.constructor===Error;
    if(!expected) console.error(err);
    const message=err.name==='ZodError'?'Invalid input. Check the fields and try again.':expected?err.message:'An unexpected error occurred.';
    res.status(expected?400:500).json({error:message});
  });
  app.listen(config.port,'0.0.0.0',()=>console.log('DEADPIXEL listening at '+config.appOrigin));
  if(!config.production && process.env.NO_GAME_HOST!=='1') createGameHost().listen(config.gamePort,()=>console.log('Game host at '+config.gameOrigin));
  const stop=async()=>{await store.close();process.exit(0);};
  process.on('SIGINT',stop);process.on('SIGTERM',stop);
}
