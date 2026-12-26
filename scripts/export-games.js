import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {store} from '../server/store.js';
import {storage} from '../server/storage.js';
import {validateImage} from '../server/api.js';
import {config} from '../server/config.js';

if(config.mode!=='local'||config.storage!=='local')throw new Error('Export from the local catalog');
const output=resolve(process.argv[2]||('work/exports/'+Date.now()));
await mkdir(output,{recursive:true});
const games=[];
let cursor;
do{
  const page=await store.query('games',{filters:[['status','==','published']],limit:100,cursor});
  for(const g of page){
    if(!['html5','webgl'].includes(g.source)||!g.importId||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(g.id)){
      console.log('Skipped',g.id,'(no uploaded package)');continue;
    }
    const imp=await store.get('imports',g.importId);
    if(!imp||imp.status!=='ready'){console.log('Skipped',g.id,'(package unavailable)');continue;}
    try{
      const zip=await storage.get('imports/'+imp.id+'.zip',true);
      const entry={slug:g.id,title:g.title,category:g.category,developer:g.developer||'Unknown',
        kind:g.source,package:g.id+'.zip',short:g.short,description:g.description,tags:g.tags||[],
        controls:g.controls||'',instructions:g.instructions||'',requirements:g.requirements||''};
      let icon,banner;
      if(g.thumbnailKey){
        icon=await storage.get(g.thumbnailKey);
        const type=validateImage({buffer:icon,size:icon.length});
        entry.icon=g.id+'.'+type.ext;
      }
      if(g.bannerKey){
        banner=await storage.get(g.bannerKey);
        const type=validateImage({buffer:banner,size:banner.length});
        entry.banner=g.id+'-banner.'+type.ext;
      }
      await writeFile(join(output,entry.package),zip,{flag:'wx'});
      if(icon)await writeFile(join(output,entry.icon),icon,{flag:'wx'});
      if(banner)await writeFile(join(output,entry.banner),banner,{flag:'wx'});
      games.push(entry);console.log('Exported',g.id);
    }catch(error){console.error('Could not export',g.id,error.message);process.exitCode=1;}
  }
  cursor=page.length===100?page.at(-1).id:undefined;
}while(cursor);
await writeFile(join(output,'games.json'),JSON.stringify({games},null,2),{flag:'wx'});
await store.close();
console.log('Exported',games.length,'games to',output);
