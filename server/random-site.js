import { categories } from '../shared/catalog.js';
import { listGames } from './catalog.js';

// The same address produces the same selection while the catalog is unchanged.
function randomFromSeed(seed){
  let value=2166136261;
  for(const ch of seed)value=Math.imul(value^ch.charCodeAt(0),16777619)>>>0;
  return ()=>{
    value=(value+0x6D2B79F5)>>>0;
    let t=Math.imul(value^(value>>>15),1|value);
    t^=t+Math.imul(t^(t>>>7),61|t);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}
function shuffle(items,random){
  const result=[...items];
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
const styles=[
  {word:'Neon',color:'#254dff'},
  {word:'Solar',color:'#db6925'},
  {word:'Violet',color:'#8149d6'},
  {word:'Electric',color:'#087e91'},
  {word:'Crimson',color:'#c52c42'},
  {word:'Midnight',color:'#4354a9'}
];
export async function generateSite(seed){
  if(!/^[a-z0-9]{12,40}$/.test(seed))return null;
  const random=randomFromSeed(seed);
  const genres=categories.filter(c=>!c.virtual);
  const lists=await Promise.all(genres.map(c=>listGames({category:c.slug,limit:24,sort:'az'})));
  const available=genres.map((category,i)=>({category,games:lists[i].items})).filter(x=>x.games.length);
  if(!available.length)return {seed,title:'DEADPIXEL discovery',games:[],color:styles[0].color};
  const selected=available[Math.floor(random()*available.length)];
  const style=styles[Math.floor(random()*styles.length)];
  return {seed,title:style.word+' '+selected.category.title,category:selected.category.slug,
    description:selected.category.description,color:style.color,games:shuffle(selected.games,random).slice(0,12)};
}
