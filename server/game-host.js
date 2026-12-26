import express from 'express';
import helmet from 'helmet';
import { resolve } from 'node:path';
import { lookup } from 'mime-types';
import { config } from './config.js';
import { storage } from './storage.js';

export function createGameHost() {
  const app=express();app.disable('x-powered-by');
  app.use(helmet({
    xFrameOptions:false,crossOriginResourcePolicy:{policy:'cross-origin'},crossOriginEmbedderPolicy:false,
    contentSecurityPolicy:{directives:{
      defaultSrc:["'self'"],scriptSrc:["'self'","'unsafe-inline'","'unsafe-eval'","'wasm-unsafe-eval'"],
      styleSrc:["'self'","'unsafe-inline'"],imgSrc:["'self'",'data:','blob:'],
      mediaSrc:["'self'",'blob:','data:'],connectSrc:["'self'",'blob:'],workerSrc:["'self'",'blob:'],
      frameAncestors:[config.appOrigin],objectSrc:["'none'"]
    }}
  }));
  // Some imported Hakai games load their engine files from these CDNs.
  // Keep the policy restricted to the imported game paths.
  const gameCdns=["https://cdn.jsdelivr.net","https://cdnjs.cloudflare.com","https://unpkg.com",
    "https://rawcdn.githack.com","https://e3334afd.cf-nate.pages.dev","https://openprocessing.org",
    "https://fonts.googleapis.com","https://fonts.gstatic.com"];
  app.use((req,res,next)=>{
    if(/^\/games\/hakai-[a-z0-9-]+\//.test(req.path)) {
      const sources=["'self'",...gameCdns].join(' ');
      res.setHeader('Content-Security-Policy',[
        "default-src 'self'","script-src "+sources+" 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval'",
        "style-src "+sources+" 'unsafe-inline'","img-src "+sources+" data: blob:",
        "media-src "+sources+" data: blob:","connect-src "+sources+" blob:",
        "font-src "+sources+" data:","worker-src 'self' blob:","object-src 'none'",
        "frame-ancestors "+config.appOrigin
      ].join('; '));
    }
    next();
  });
  app.use((req,res,next)=>{
    res.setHeader('Access-Control-Allow-Origin','*');
    res.setHeader('X-Content-Type-Options','nosniff');next();
  });
  app.use('/builtin',express.static(resolve('public/games/builtin'),{maxAge:config.production?'1h':0}));
  app.get(/^\/(games|media|avatars)\/.+/,async(req,res)=>{
    try {
      const key=decodeURIComponent(req.path.slice(1));
      const data=await storage.stream(key,req.headers.range);
      res.type(data.type||lookup(key)||'application/octet-stream').set('Cache-Control','public, max-age=31536000, immutable');
      res.set('Accept-Ranges','bytes');
      if(data.range)res.status(206).set('Content-Range',data.range);
      if(data.length!==undefined)res.set('Content-Length',String(data.length));
      data.body.on('error',()=>res.destroy());data.body.pipe(res);
    } catch {res.status(404).send('Asset not found');}
  });
  app.use((req,res)=>res.status(404).send('Game asset not found'));
  return app;
}
