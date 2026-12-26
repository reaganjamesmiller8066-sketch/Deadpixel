import React,{useState} from 'react';

export default function InteractiveSticker({kind,label,className='',children}) {
  const [presses,setPresses]=useState(0);
  return <button type="button" className={'interactive-sticker sticker-'+kind+' '+className}
    aria-label={label} title={label} onClick={()=>setPresses(n=>n+1)}>
    <span key={presses} className={'sticker-motion '+(presses?'is-playing':'')} aria-hidden="true">
      {children||<StickerArt kind={kind}/>}
      {presses>0&&<span className="sticker-sparks"><i/><i/><i/><i/></span>}
    </span>
  </button>;
}

function StickerArt({kind}){
  if(kind==='bird')return <svg viewBox="0 0 100 70" fill="currentColor">
    <path d="M4 38c14 2 26 8 36 17-2-17-12-34-26-49 23 8 41 23 50 41 10-11 21-16 36-17-11 8-18 17-22 27 7 3 13 8 18 13-17 0-30-2-41-8-13 7-27 7-43 4l13-10z"/>
  </svg>;
  if(kind==='orbit')return <svg viewBox="0 0 100 80" fill="none" stroke="currentColor" strokeWidth="3">
    <ellipse cx="50" cy="40" rx="45" ry="15" transform="rotate(-28 50 40)"/>
    <ellipse cx="50" cy="40" rx="43" ry="23" transform="rotate(25 50 40)"/>
    <circle cx="50" cy="40" r="9" fill="currentColor"/>
  </svg>;
  return <svg viewBox="0 0 80 80"><path d="M40 2 49 29 78 40 49 50 40 78 29 50 2 40 29 29Z" fill="#fff" stroke="#171815" strokeWidth="2.5"/></svg>;
}
