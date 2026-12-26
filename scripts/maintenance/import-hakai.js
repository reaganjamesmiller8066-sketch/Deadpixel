// Import staged Hakai ZIPs and matching PNGs. Existing catalog entries are preserved.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { store } from '../../server/store.js';
import { storage } from '../../server/storage.js';
import { importPackage } from '../../server/importer.js';
import { searchTokens } from '../../server/catalog.js';
import { validateImage } from '../../server/api.js';
import { randomUUID } from 'node:crypto';

const stage=process.argv[2];
if(!stage) throw new Error('Pass the staging directory');
const entries=JSON.parse(await readFile(join(stage,'manifest.json'),'utf8'));
for(const item of entries) {
  const id='hakai-'+item.slug;
  if(await store.get('games',id)) {console.log('Skipped existing',id);continue;}
  try {
    const buffer=await readFile(join(stage,item.slug+'.zip'));
    const result=await importPackage({buffer,gameId:id,kind:'html5',actor:'local-import',filename:item.slug+'.zip'});
    let thumbnail='/art/prism-stack.svg',thumbnailKey='';
    if(item.icon) {
      const image=await readFile(join(stage,item.icon));
      const type=validateImage({buffer:image,size:image.length});
      thumbnailKey='media/'+id+'/'+randomUUID()+'.'+type.ext;
      await storage.put(thumbnailKey,image,type.mime);thumbnail=storage.url(thumbnailKey);
    }
    const short=item.title+' browser game.';
    const game={title:item.title,slug:id,sortTitle:item.title.toLowerCase(),category:item.category,
      tags:['hakai'],description:short,short,developer:'Unknown',releaseDate:'',createdAt:Date.now(),
      randomKey:Math.random(),status:'published',featured:false,source:'html5',launchUrl:result.launchUrl,
      importId:result.id,thumbnail,thumbnailKey,banner:thumbnail,controls:'Controls vary by game. Follow the in-game instructions.',
      instructions:'Launch the game and follow the on-screen instructions.',requirements:'JavaScript and an internet connection may be required.',
      screenSizes:['desktop'],inputMethods:['keyboard','mouse'],sandboxPermissions:['pointer-lock','forms'],
      playCount:0,favoriteCount:0,rating:0,ratingCount:0,totalDuration:0,sessionCount:0,multiplayer:false};
    game.searchTokens=searchTokens(game.title,game.tags,game.category,game.developer);
    await store.set('games',id,game);
    const imp=await store.get('imports',result.id);await store.set('imports',result.id,{...imp,publication:'published'});
    await store.set('admin_logs',randomUUID(),{actor:'local-import',action:'game.import',target:id,createdAt:Date.now()});
    console.log('Imported',id);
  } catch(e) {console.log('Failed',id,e.message);}
}
await store.close();
