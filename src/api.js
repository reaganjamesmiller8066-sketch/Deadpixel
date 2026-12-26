let tokenProvider=async()=>null;
export const setTokenProvider=fn=>{tokenProvider=fn;};
export async function uploadFile(path,form,onProgress) {
  const token=await tokenProvider();
  return new Promise((resolve,reject)=>{
    const xhr=new XMLHttpRequest();xhr.open('POST','/api'+path);
    if(token)xhr.setRequestHeader('Authorization','Bearer '+token);
    xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress?.(Math.round(e.loaded/e.total*100));};
    xhr.onload=()=>{let body;try{body=JSON.parse(xhr.responseText);}catch{return reject(new Error('Invalid upload response'));}xhr.status>=200&&xhr.status<300?resolve(body):reject(new Error(body.error||'Upload failed'));};
    xhr.onerror=()=>reject(new Error('Upload failed'));xhr.send(form);
  });
}
export async function request(path,options={}) {
  const token=await tokenProvider();
  const headers=new Headers(options.headers||{});
  if(token) headers.set('Authorization','Bearer '+token);
  if(options.body && !(options.body instanceof FormData)) headers.set('Content-Type','application/json');
  const res=await fetch('/api'+path,{...options,headers,credentials:'same-origin',body:options.body && !(options.body instanceof FormData)?JSON.stringify(options.body):options.body});
  const body=await res.json().catch(()=>({error:'Unexpected server response'}));
  if(!res.ok) throw new Error(body.error||'Request failed');
  return body;
}
export function readRecent() {try{return JSON.parse(localStorage.getItem('offset_recent')||'[]');}catch{return [];}}
export function addRecent(id) {
  try {localStorage.setItem('offset_recent',JSON.stringify([id,...readRecent().filter(x=>x!==id)].slice(0,50)));
    sessionStorage.setItem('offset_session_games',JSON.stringify([...new Set([id,...JSON.parse(sessionStorage.getItem('offset_session_games')||'[]')])].slice(0,100)));}catch{}
}
export function sessionGames(){try{return JSON.parse(sessionStorage.getItem('offset_session_games')||'[]');}catch{return [];}}
