import {readFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {store} from '../server/store.js';
import {storage} from '../server/storage.js';
import {importPackage} from '../server/importer.js';
import {searchTokens} from '../server/catalog.js';
import {validateImage} from '../server/api.js';

const args=process.argv.slice(2);
const manifestPath=args.find(a=>!a.startsWith('--'));
if(!manifestPath)throw new Error('Usage: npm run import:games -- path/to/games.json [--publish]');
const publish=args.includes('--publish'),base=dirname(resolve(manifestPath));
const entrySchema=z.object({
  slug:z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title:z.string().trim().min(2).max(80),
  category:z.string().regex(/^[a-z0-9-]{1,50}$/),
  developer:z.string().trim().min(1).max(80).default('Unknown'),
  package:z.string().min(1),
  icon:z.string().optional(),
  banner:z.string().optional(),
  kind:z.enum(['html5','webgl']).default('html5'),
  short:z.string().trim().min(5).max(160).optional(),
  description:z.string().trim().min(10).max(5000).optional(),
  tags:z.array(z.string().regex(/^[a-z0-9-]{1,32}$/)).max(12).default([]),
  controls:z.string().max(500).default(''),
  instructions:z.string().max(3000).default(''),
  requirements:z.string().max(500).default('')
});
const manifest=JSON.parse(await readFile(resolve(manifestPath),'utf8'));
const entries=Array.isArray(manifest)?manifest:manifest.games;
if(!Array.isArray(entries)||!entries.length)throw new Error('Manifest must contain a games array');
let imported=0,skipped=0,failed=0;
for(const raw of entries){
  try{
    const g=entrySchema.parse(raw);
    const category=await store.get('categories',g.category);
    if(!category||category.virtual)throw new Error('Choose a valid game category');
    if(await store.get('games',g.slug)){console.log('Skipped existing',g.slug);skipped++;continue;}
    const buffer=await readFile(resolve(base,g.package));
    let image,type,bannerImage,bannerType;
    if(g.icon){
      image=await readFile(resolve(base,g.icon));
      type=validateImage({buffer:image,size:image.length});
    }
    if(g.banner){
      bannerImage=await readFile(resolve(base,g.banner));
      bannerType=validateImage({buffer:bannerImage,size:bannerImage.length});
    }
    const result=await importPackage({buffer,gameId:g.slug,kind:g.kind,actor:'batch-import',filename:g.slug+'.zip'});
    let thumbnail='/art/prism-stack.svg',thumbnailKey='';
    if(image){
      thumbnailKey='media/'+g.slug+'/'+randomUUID()+'.'+type.ext;
      await storage.put(thumbnailKey,image,type.mime);
      thumbnail=storage.url(thumbnailKey);
    }
    let banner=thumbnail,bannerKey='';
    if(bannerImage){
      bannerKey='media/'+g.slug+'/'+randomUUID()+'.'+bannerType.ext;
      await storage.put(bannerKey,bannerImage,bannerType.mime);banner=storage.url(bannerKey);
    }
    const short=g.short||g.title+' browser game.';
    const description=g.description||short.padEnd(10,'.');
    const status=publish?'published':'draft';
    const record={title:g.title,slug:g.slug,sortTitle:g.title.toLowerCase(),category:g.category,developer:g.developer,
      short,description,tags:g.tags,controls:g.controls,instructions:g.instructions,requirements:g.requirements,
      source:g.kind,launchUrl:result.launchUrl,importId:result.id,thumbnail,thumbnailKey,banner,bannerKey,
      status,featured:false,createdAt:Date.now(),randomKey:Math.random(),releaseDate:'',
      screenSizes:['desktop'],inputMethods:['keyboard','mouse'],sandboxPermissions:['pointer-lock','forms'],
      playCount:0,favoriteCount:0,rating:0,ratingCount:0,totalDuration:0,sessionCount:0,multiplayer:false,
      searchTokens:searchTokens(g.title,g.tags,g.category,g.developer)};
    await store.atomic(async tx=>{
      if(await tx.get('games',g.slug))throw new Error('Slug already exists');
      const imp=await tx.get('imports',result.id);
      await tx.set('games',g.slug,record);
      if(imp)await tx.set('imports',result.id,{...imp,publication:status});
    });
    await store.set('admin_logs',randomUUID(),{actor:'batch-import',action:'game.import',target:g.slug,createdAt:Date.now()});
    imported++;console.log('Imported',g.slug,status);
  }catch(error){failed++;console.error('Failed',raw?.slug||'entry',error.message);}
}
await store.close();
console.log('Imported:',imported,'Skipped:',skipped,'Failed:',failed);
if(failed)process.exitCode=1;
