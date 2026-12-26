import { writeFileSync } from 'node:fs';
const indexes=[],seen=new Set();
function add(collection,equal=[],array='',order='createdAt',direction='DESCENDING') {
  const fields=equal.filter(f=>f!==order).map(fieldPath=>({fieldPath,order:'ASCENDING'}));
  if(array)fields.push({fieldPath:array,arrayConfig:'CONTAINS'});
  fields.push({fieldPath:order,order:direction});
  if(fields.length<2)return;
  const key=JSON.stringify([collection,fields]);if(seen.has(key))return;seen.add(key);
  indexes.push({collectionGroup:collection,queryScope:'COLLECTION',fields});
}
for(const category of [false,true])for(const array of ['','tags','searchTokens'])
  for(const [order,dir] of [['createdAt','DESCENDING'],['playCount','DESCENDING'],['rating','DESCENDING'],['sortTitle','ASCENDING']])
    add('games',['status',...(category?['category']:[])],array,order,dir);
add('games',['status'], '', 'randomKey','ASCENDING');
add('games',['status','multiplayer']);
for(const c of ['favorites','play_sessions','user_achievements'])add(c,['uid']);
add('imports',['hash','status']);add('imports',['gameId']);add('reports',['status']);
for(const season of [false,true])for(const game of [false,true])for(const period of ['','weekKey','monthKey']) {
  add('score_submissions',['verified',...(season?['seasonId']:[]),...(game?['gameId']:[]),...(period?[period]:[])],'','score');
}
add('score_submissions',['uid','verified'],'','score');
writeFileSync('firestore.indexes.json',JSON.stringify({indexes,fieldOverrides:[]},null,2)+'\n');
console.log('Generated '+indexes.length+' indexes.');
