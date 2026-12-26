import { store } from '../../server/store.js';
import { searchTokens } from '../../server/catalog.js';
import { seeds } from '../../shared/catalog.js';
for (const seed of seeds) {
  const g=await store.get('games',seed.slug);
  if(g?.source==='builtin' && g.developer==='Offset Studio') {
    const developer='Deadpixel Studio';
    await store.set('games',g.id,{...g,developer,searchTokens:searchTokens(g.title,g.tags,g.category,developer)});
  }
}
await store.close();
console.log('Built-in studio credits updated.');
