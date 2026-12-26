import { store } from '../server/store.js';
import { categories } from '../shared/catalog.js';
const category=categories.find(c=>c.slug==='all-games');
if(!await store.get('categories',category.slug)) {
  await store.set('categories',category.slug,{...category,createdAt:Date.now()});
}
await store.close();
console.log('All Games category is ready.');
