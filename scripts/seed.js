import { seed } from '../server/catalog.js';
import { store } from '../server/store.js';
await seed(); await store.close(); console.log('Catalog seeded.');
