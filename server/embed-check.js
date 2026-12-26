import { lookup } from 'node:dns/promises';
import { request } from 'node:https';
import ipaddr from 'ipaddr.js';
import { config } from './config.js';
import { validateExternal } from './importer.js';

export function isPublicAddress(address) {
  try {return ipaddr.parse(address).range()==='unicast';} catch{return false;}
}
export async function checkEmbed(raw) {
  const url=new URL(validateExternal(raw));
  let addresses;
  try {addresses=await lookup(url.hostname,{all:true,verbatim:true});}
  catch {return {status:'unknown',message:'DNS lookup failed. Check the game in preview.'};}
  if(!addresses.length||addresses.some(a=>!isPublicAddress(a.address))) throw new Error('Game host must resolve to public addresses');
  const pinned=addresses[0];
  return new Promise(resolve=>{
    const req=request(url,{
      method:'HEAD',family:pinned.family,autoSelectFamily:false,servername:url.hostname,
      lookup:(_host,_opts,cb)=>cb(null,pinned.address,pinned.family),
      headers:{'User-Agent':'OffsetArcade-EmbedCheck/1.0'}
    },res=>{
      const xfo=String(res.headers['x-frame-options']||'').toLowerCase();
      const csp=String(res.headers['content-security-policy']||'');
      const ancestors=csp.match(/(?:^|;)\s*frame-ancestors\s+([^;]+)/i)?.[1]?.trim().split(/\s+/);
      res.resume();
      if(xfo.includes('deny')||xfo.includes('sameorigin')||ancestors?.includes("'none'"))
        return resolve({status:'blocked',message:'The host declares an embedding restriction.'});
      if(ancestors && !ancestors.some(s=>s==='*'||s===new URL(config.appOrigin).origin||s==='https:')) {
        if(ancestors.every(s=>s==="'self'"||/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(s)))
          return resolve({status:'blocked',message:'The host does not list this site as an allowed ancestor.'});
        return resolve({status:'unknown',message:'The host uses a complex embedding policy. Verify in preview.'});
      }
      if(res.statusCode>=300) return resolve({status:'unknown',message:'The host redirected or rejected HEAD. Verify in preview.'});
      resolve({status:'likely',message:'No blocking headers found on HEAD. Verify in preview.'});
    });
    req.setTimeout(5000,()=>req.destroy(new Error('timeout')));
    req.on('error',()=>resolve({status:'unknown',message:'The host could not be checked. Verify in preview.'}));
    req.end();
  });
}
