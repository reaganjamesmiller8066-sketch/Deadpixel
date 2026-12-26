import yauzl from 'yauzl';
import { lookup } from 'mime-types';
import { randomUUID, createHash } from 'node:crypto';
import { config } from './config.js';
import { storage } from './storage.js';
import { store } from './store.js';

const allowed = new Set(['html','htm','js','mjs','css','json','png','jpg','jpeg','webp','gif','svg','ico','mp3','ogg','wav','m4a','mp4','webm','woff','woff2','ttf','wasm','data','bin','mem','pack','atlas','txt','xml','map','glb','gltf','ktx2','basis','unityweb']);
export function validateEntry(name, attrs=0) {
  if (!name || name.length>240 || /[\\%:#?\x00-\x1f]/.test(name) || name.startsWith('/') ||
      name.split('/').some(s=>s==='..'||s==='.'||s.startsWith('.')||(!s && !name.endsWith('/'))) ||
      !/^[a-zA-Z0-9_./ -]+$/.test(name) || ((attrs>>>16)&0xf000)===0xa000) throw new Error('Unsafe archive entry: '+name);
  if (!name.endsWith('/') && !allowed.has(name.split('.').pop().toLowerCase())) throw new Error('Unsupported file: '+name);
}
export function inspectZip(buffer,webgl=false) {
  if (buffer.length>config.maxZip || buffer.length<4 || buffer.readUInt32LE(0)!==0x04034b50) return Promise.reject(new Error('Expected a ZIP archive under 100 MB'));
  return new Promise((resolve,reject)=>{
    yauzl.fromBuffer(buffer,{lazyEntries:true,validateEntrySizes:true,strictFileNames:true},(err,zip)=>{
      if(err) return reject(err);
      const files=[], seen=new Set(); let total=0, count=0, done=false;
      const fail=e=>{ if(!done){done=true;zip.close();reject(e);} };
      zip.on('error',fail);
      zip.on('entry',entry=>{
        try {
          const name=entry.fileName; validateEntry(name,entry.externalFileAttributes);
          if(++count>5000) throw new Error('Too many archive entries');
          if(name.endsWith('/')) {zip.readEntry();return;}
          const key=name.toLowerCase(); if(seen.has(key)) throw new Error('Duplicate archive path: '+name); seen.add(key);
          if(entry.generalPurposeBitFlag & 1) throw new Error('Encrypted archives are unsupported');
          total+=entry.uncompressedSize;
          if(total>config.maxExtract || entry.uncompressedSize>150*1024*1024 || (entry.uncompressedSize>1024*1024 && entry.uncompressedSize/Math.max(1,entry.compressedSize)>200)) throw new Error('Archive exceeds extraction limits');
          zip.openReadStream(entry,(e,stream)=>{
            if(e) return fail(e);
            const chunks=[]; let length=0;
            stream.on('data',chunk=>{length+=chunk.length;if(length>entry.uncompressedSize){stream.destroy(new Error('Invalid entry size'));return;} chunks.push(chunk);});
            stream.on('error',fail);
            stream.on('end',()=>{if(done)return;files.push({name,body:Buffer.concat(chunks),type:lookup(name)||'application/octet-stream'});zip.readEntry();});
          });
        } catch(e){fail(e);}
      });
      zip.on('end',()=>{
        if(done)return;
        try {
          const entries=files.filter(f=>/(^|\/)index\.html$/i.test(f.name));
          const html=files.filter(f=>/\.html?$/i.test(f.name));
          const entry=entries.find(f=>f.name.toLowerCase()==='index.html') || (entries.length===1?entries[0]:null) || (html.length===1?html[0]:null);
          if(!entry || !entry.body.length) throw new Error('Include a nonempty index.html or a single HTML game file');
          if(webgl && (!files.some(f=>/\.wasm$/i.test(f.name)) || !files.some(f=>/\.js$/i.test(f.name)) || !files.some(f=>/\.data$/i.test(f.name)))) throw new Error('WebGL requires .wasm, .js and .data files');
          done=true;resolve({files,entry:entry.name,total});
        } catch(e){fail(e);}
      });
      zip.readEntry();
    });
  });
}
export function validateExternal(raw) {
  let url; try {url=new URL(raw);} catch {throw new Error('Invalid game URL');}
  if(url.protocol!=='https:' || url.username || url.password || url.port || !config.externalHosts.includes(url.hostname.toLowerCase()) ||
    /^(localhost|[\d.]+|\[.*\])$/i.test(url.hostname)) throw new Error('Use HTTPS on an explicitly allowed game hostname');
  if([new URL(config.appOrigin).hostname,new URL(config.gameOrigin).hostname].includes(url.hostname)) throw new Error('External host must be separate');
  return url.href;
}
export async function importPackage({buffer,gameId,kind,actor,filename}) {
  const id=randomUUID(), hash=createHash('sha256').update(buffer).digest('hex');
  const record={createdAt:Date.now(),gameId,actor,filename:filename.slice(0,180),size:buffer.length,hash,kind,status:'validating',errors:[],publication:'draft'};
  await store.set('imports',id,record);
  const prefix='games/'+gameId+'/'+id+'/';
  try {
    await storage.put('imports/'+id+'.zip',buffer,'application/zip',true);
    const duplicate=await store.query('imports',{filters:[['hash','==',hash],['status','==','ready']],limit:1});
    const parsed=await inspectZip(buffer,kind==='webgl');
    for(const f of parsed.files) await storage.put(prefix+f.name,f.body,f.type);
    await store.set('imports',id,{...record,status:'ready',entry:prefix+parsed.entry,prefix,files:parsed.files.length,extractedSize:parsed.total,duplicateOf:duplicate[0]?.id||'',validation:'Archive paths, sizes and entry point validated'});
    return {id,launchUrl:storage.url(prefix+parsed.entry),prefix};
  } catch(e) {
    await storage.deletePrefix(prefix).catch(()=>{});
    await store.set('imports',id,{...record,status:'failed',errors:[e.message]});
    throw new Error(e.message);
  }
}
