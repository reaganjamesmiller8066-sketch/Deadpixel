import React,{useEffect,useState} from 'react';
import InteractiveSticker from './InteractiveSticker.jsx';

export default function EditorialCollage({art}){
  const [reduced,setReduced]=useState(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(()=>{
    const query=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setReduced(query.matches);
    query.addEventListener('change',update);update();
    return()=>query.removeEventListener('change',update);
  },[]);
  return <div className="hero-collage">
    <svg aria-hidden="true" viewBox="0 0 760 400" preserveAspectRatio="xMidYMid slice" className="collage-graphics">
      <defs>
        <pattern id="collage-dots" width="6" height="6" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.25" fill="#1727ed"/></pattern>
        <pattern id="collage-white-dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" fill="#f1f0eb"/></pattern>
        <filter id="collage-grain"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="3" stitchTiles="stitch"/></filter>
      </defs>
      <rect width="760" height="400" fill="#e9e8e1"/>
      <path d="M0 0h88v400H0z M620 0h140v38H620z" fill="#1627ed"/>
      <path d="M92 0h15v400H92z M515 0h15v400h-15z" fill="#f7f5ef"/>
      <path d="M113 29h244v295H113z M458 185h177v190H458z" fill="url(#collage-dots)" opacity=".75"/>
      <path d="M100 28h258v297H100z M456 183h180v194H456z" fill="none" stroke="#1928e9" strokeWidth="1.5"/>
      <circle cx="192" cy="100" r="65" fill="#5a5b58"/>
      <circle cx="659" cy="337" r="112" fill="#a3a6ec" stroke="#1827ed" strokeWidth="15"/>
      <g className="collage-orbits" fill="none" stroke="#2334c9" strokeWidth="1" opacity=".85">
        <ellipse cx="385" cy="206" rx="366" ry="126" transform="rotate(-18 385 206)"/>
        <ellipse cx="385" cy="206" rx="356" ry="152" transform="rotate(15 385 206)"/>
        <ellipse cx="385" cy="206" rx="340" ry="188" transform="rotate(34 385 206)"/>
      </g>
      <path d="M0 0 760 340 M26 0 735 400 M87 0 570 400 M0 303 760 78" fill="none" stroke="#2334c9" strokeWidth="1" opacity=".55"/>
      <g fill="none" stroke="#f1f0eb" strokeWidth="2"><ellipse cx="192" cy="100" rx="91" ry="26" transform="rotate(-26 192 100)"/><ellipse cx="192" cy="100" rx="85" ry="35" transform="rotate(-26 192 100)"/></g>
      <path d="M0 211h83v26H0z M535 68h119v13H535z M564 85h64v6h-64z M115 350h116v11H115z" fill="#1426ec"/>
      <path d="M20 15h92v9H20z M591 383h144v8H591z" fill="#11120f"/>
      <circle cx="115" cy="280" r="29" fill="#10110f"/>
      <path className="collage-dove" d="M562 256c14 5 23 10 31 18-1-12-7-24-18-36 15 6 27 16 35 28 8-8 19-12 33-12-9 6-15 13-18 22 7 4 12 9 15 15-16 2-29 0-41-7-11 5-26 5-43 0l16-8-16-16Z" fill="#f1f0eb" stroke="#2232c6" strokeWidth="1.5"/>
      <path d="M0 360h120v40H0z" fill="url(#collage-white-dots)"/>
      <g fill="none" stroke="#1727ed" strokeWidth="1"><path d="M15 330h110 M60 320v22"/></g>
      <g className="collage-crosshair">
        <g className="crosshair-rotor" fill="none" stroke="#1727ed" strokeWidth="1.5">
          <circle cx="540" cy="110" r="48"/><circle cx="540" cy="110" r="59"/>
          <path d="M478 110h124 M540 48v124"/><circle cx="540" cy="110" r="5" fill="#1727ed"/>
        </g>
      </g>
      {[0,1].map(n=><g key={n} className="travel-star" transform={reduced?'translate('+(n?620:200)+' '+(n?280:110)+')':undefined}>
        {!reduced&&<animateMotion dur={n?'14s':'18s'} begin={n?'-7s':'0s'} repeatCount="indefinite"
          path={n?'M729 298 A356 152 15 1 1 41 114 A356 152 15 1 1 729 298':'M733 93 A366 126 -18 1 1 37 319 A366 126 -18 1 1 733 93'}/>}
        <path d="M0 -15 4 -4 15 0 4 4 0 15 -4 4 -15 0 -4 -4Z" fill={n?'#1627ed':'#fff'} stroke="#171815" strokeWidth="1.6"/>
      </g>)}
      <path d="M382 0h92v15h-92z M405 21h48v4h-48z M0 245h54v5H0z" fill="#171815"/>
      <path d="M365 292h74v18h-74z M389 316h38v5h-38z" fill="#1627ed"/>
      <g fontFamily="monospace" fontSize="9" fill="#171815">
        <text x="114" y="205">FIELD NOTES</text><text x="114" y="217">/ 001 — DP</text>
        <text x="535" y="171">FIG. 02</text>
      </g>
      <rect width="760" height="400" filter="url(#collage-grain)" opacity=".13" style={{mixBlendMode:'multiply'}}/>
    </svg>
    <img className="collage-hand collage-hand-echo" src="/art/deadpixel-hand.webp" alt=""/>
    <InteractiveSticker kind="hand" label="Wiggle the collage hand" className="collage-hand-trigger">
      <img src="/art/deadpixel-hand.webp" alt=""/>
    </InteractiveSticker>
    <InteractiveSticker kind="star" label="Sparkle the star" className="collage-star-trigger"/>
    <InteractiveSticker kind="bird" label="Make the bird fly" className="collage-bird-trigger"/>
    <InteractiveSticker kind="orbit" label="Spin the orbit" className="collage-orbit-trigger"/>
    {art&&<div className="collage-art-inset"><img src={art} alt=""/><span>GAME / 01</span></div>}
    <div className="collage-strip strip-one"/><div className="collage-strip strip-two"/>
    <span className="collage-caption">FIG. 01 / ORBITAL STUDY</span>
  </div>;
}
