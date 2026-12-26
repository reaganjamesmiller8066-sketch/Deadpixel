import { mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { config } from './config.js';

const root = resolve(config.dataDir,'objects');
let s3;
if (config.storage === 'r2') {
  const { R2_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKeyId, R2_SECRET_ACCESS_KEY: secretAccessKey, R2_BUCKET: bucket, R2_PRIVATE_BUCKET: privateBucket } = process.env;
  if (!account || !accessKeyId || !secretAccessKey || !bucket || !privateBucket) throw new Error('R2 configuration is incomplete');
  s3 = new S3Client({ region:'auto', endpoint:'https://'+account+'.r2.cloudflarestorage.com', credentials:{accessKeyId,secretAccessKey} });
}
function safe(key) {
  if (!/^[a-zA-Z0-9_./ -]+$/.test(key) || key.split('/').some(s=>!s || s==='.' || s==='..')) throw new Error('Invalid storage key');
  return key;
}
const bucket = priv => priv ? process.env.R2_PRIVATE_BUCKET : process.env.R2_BUCKET;
export const storage = {
  async put(key,body,type,priv=false) {
    safe(key);
    if (s3) await s3.send(new PutObjectCommand({Bucket:bucket(priv),Key:key,Body:body,ContentType:type,CacheControl:priv?'private, no-store':'public, max-age=31536000, immutable'}));
    else { const path=join(root,priv?'private':'public',key); await mkdir(dirname(path),{recursive:true}); await writeFile(path,body); }
  },
  async get(key,priv=false) {
    safe(key);
    if (s3) { const r=await s3.send(new GetObjectCommand({Bucket:bucket(priv),Key:key})); return Buffer.from(await r.Body.transformToByteArray()); }
    return readFile(join(root,priv?'private':'public',key));
  },
  async stream(key,range) {
    safe(key);
    if(s3) {const r=await s3.send(new GetObjectCommand({Bucket:bucket(false),Key:key,...(range?{Range:range}:{})}));return {body:r.Body,type:r.ContentType,length:r.ContentLength,range:r.ContentRange};}
    const path=join(root,'public',key),info=await stat(path);
    if(!info.isFile())throw new Error('Not a file');
    if(range) {
      const match=/^bytes=(\d*)-(\d*)$/.exec(range);
      if(!match||(!match[1]&&!match[2]))throw new Error('Invalid range');
      const start=match[1]?Number(match[1]):Math.max(0,info.size-Number(match[2]));
      const end=match[1]&&match[2]?Math.min(Number(match[2]),info.size-1):info.size-1;
      if(start>end||start>=info.size)throw new Error('Invalid range');
      return {body:createReadStream(path,{start,end}),length:end-start+1,range:'bytes '+start+'-'+end+'/'+info.size};
    }
    return {body:createReadStream(path),length:info.size};
  },
  async delete(key,priv=false) {
    safe(key);
    if (s3) await s3.send(new DeleteObjectCommand({Bucket:bucket(priv),Key:key}));
    else await rm(join(root,priv?'private':'public',key),{force:true});
  },
  async deletePrefix(prefix) {
    safe(prefix.replace(/\/$/,''));
    if(!/^games\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+\/$/.test(prefix)) throw new Error('Invalid game prefix');
    if (!s3) {
      const base=resolve(root,'public'), target=resolve(base,prefix);
      if(!target.startsWith(base+(/[\\/]$/.test(base)?'':(process.platform==='win32'?'\\':'/')))) throw new Error('Invalid deletion target');
      await rm(target,{recursive:true,force:true}); return;
    }
    let token;
    do {
      const r=await s3.send(new ListObjectsV2Command({Bucket:bucket(false),Prefix:prefix,ContinuationToken:token}));
      for (const o of r.Contents||[]) await storage.delete(o.Key);
      token=r.NextContinuationToken;
    } while(token);
  },
  url(key) { return config.gameOrigin+'/'+safe(key).split('/').map(encodeURIComponent).join('/'); },
  localPublicRoot:join(root,'public')
};
