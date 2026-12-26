import { mkdirSync, writeFileSync } from 'node:fs';
import { seeds } from '../../shared/catalog.js';

const TAU = Math.PI * 2;
function knot(seed, cx, cy, scale) {
  const n=150, m=13, faces=[];
  function point(i,j) {
    const t=i/n*TAU, a=j/m*TAU;
    const p=2, q=3, r=2+0.78*Math.cos(q*t);
    const x=r*Math.cos(p*t), y=r*Math.sin(p*t), z=0.78*Math.sin(q*t);
    const nx=Math.cos(q*t)*Math.cos(p*t), ny=Math.cos(q*t)*Math.sin(p*t), nz=Math.sin(q*t);
    const tx=-Math.sin(p*t), ty=Math.cos(p*t);
    const bx=ty*nz, by=-tx*nz, bz=tx*ny-ty*nx;
    const rad=.43, xx=x+rad*(nx*Math.cos(a)+bx*Math.sin(a)), yy=y+rad*(ny*Math.cos(a)+by*Math.sin(a)), zz=z+rad*(nz*Math.cos(a)+bz*Math.sin(a));
    const X=xx*.92+zz*.39, Z=-xx*.39+zz*.92;
    const Y=yy*.87-Z*.5, D=yy*.5+Z*.87;
    return [cx+X*scale,cy+Y*scale,D];
  }
  for(let i=0;i<n;i++) for(let j=0;j<m;j++) {
    const a=point(i,j), b=point(i+1,j), c=point(i+1,j+1), d=point(i,j+1);
    const depth=(a[2]+b[2]+c[2]+d[2])/4;
    const angle=j/m*TAU;
    const light=Math.max(18,Math.min(250, 105+90*Math.sin(angle*2+i/n*TAU*2)+42*Math.cos(i/n*TAU*7+seed)+20*depth));
    const v=Math.round(light);
    const fill='rgb('+Math.round(v*.89)+','+Math.round(v*.94)+','+Math.min(255,Math.round(v*1.06+12))+')';
    faces.push({depth,svg:'<path d="M'+[a,b,c,d].map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' L')+'Z" fill="'+fill+'" stroke="'+fill+'" stroke-width=".65"/>'});
  }
  return faces.sort((a,b)=>a.depth-b.depth).map(f=>f.svg).join('');
}
function composition(i,cx,cy) {
  const start='<g transform="translate('+cx+' '+cy+')">';
  if(i===1) {
    let s='';
    for(let k=0;k<7;k++){
      const x=Math.sin(k*.8)*20-10,y=107-k*33,w=145-k*10,d=30;
      s+='<g transform="translate('+x+' '+y+')"><path d="M-'+w+' 0 L0 -'+d+' '+w+' 0 0 '+d+'Z" fill="#f3e9ed" stroke="#24232d" stroke-width="2"/><path d="M-'+w+' 0 L0 '+d+' 0 '+(d+17)+' -'+w+' 17Z" fill="#747588"/><path d="M0 '+d+' L'+w+' 0 '+w+' 17 0 '+(d+17)+'Z" fill="#343548"/></g>';
    }
    return start+s+'</g>';
  }
  if(i===2) {
    let s='<g transform="rotate(-12)"><rect x="-145" y="-125" width="290" height="250" fill="#19251d" stroke="#e3f9ac" stroke-width="2"/>';
    for(let k=0;k<8;k++){
      const y=-100+k*29,x=-120+((k*47)%180);
      s+='<path d="M-140 '+y+' H'+x+' V'+(y+12)+' H130" fill="none" stroke="'+(k%2?'#9bcf49':'#e2edb6')+'" stroke-width="'+(i===6?7:3)+'"/><circle cx="-128" cy="'+y+'" r="5" fill="#dff89a"/><circle cx="128" cy="'+(y+12)+'" r="5" fill="#dff89a"/>';
    }
    return start+s+'</g></g>';
  }
  if(i===3) {
    let s='';
    for(let k=0;k<8;k++) s+='<path d="M'+(-155+k*36)+' 95 l58 -190 h18 l-58 190Z" fill="'+['#24262c','#f6e8da','#a84231','#ff9a72'][k%4]+'" stroke="#252329" stroke-width="2"/>';
    return start+s+'<path d="M-155 20 L-78 20 -50 -45 -10 63 30 -60 61 20 150 20" fill="none" stroke="#fff3dd" stroke-width="5"/></g>';
  }
  if(i===4) {
    let s='<g transform="rotate(-13)">';
    for(let y=0;y<4;y++)for(let x=0;x<4;x++) {
      const c=(x+y)%3===0?'#e8e6ff':(x*y)%2?'#646a9a':'#252a47';
      s+='<rect x="'+(-112+x*58)+'" y="'+(-112+y*58)+'" width="52" height="52" fill="'+c+'" stroke="#15192d" stroke-width="2"/><path d="M'+(-109+x*58)+' '+(-108+y*58)+' h44" stroke="#fff" opacity=".3"/>';
    }
    return start+s+'</g></g>';
  }
  if(i===6) {
    let s='<g transform="rotate(-10)">';
    for(let k=0;k<5;k++) {
      const r=125-k*23;
      s+='<path d="M'+(-r)+' '+r+' V'+(-r)+' H'+r+' V'+r+' H'+(-r+13)+'" fill="none" stroke="'+(k%2?'#ededcf':'#33301e')+'" stroke-width="8"/>';
    }
    return start+s+'<text x="0" y="16" fill="#fff2d5" text-anchor="middle" font-family="monospace" font-size="30">07</text></g></g>';
  }
  if(i===7) {
    let s='<g transform="rotate(-9)">';
    for(let k=0;k<5;k++) s+='<text x="-125" y="'+(-65+k*44)+'" font-family="monospace" font-weight="bold" font-size="42" fill="'+(k%2?'#4c242b':'#f1d9d4')+'">'+['01 10 01','24 08 31','17 42 06','33 19 27','04 28 15'][k]+'</text>';
    return start+s+'</g></g>';
  }
  return start+'</g>';
}
function svg(i,hero=false) {
  const w=hero?1440:640,h=hero?440:400, color=seeds[i].color;
  const cx=hero?1080:320,cy=hero?214:192, s=hero?72:61;
  const lines=Array.from({length:15},(_,k)=>'<path d="M'+(k*52-90)+' 0 l-145 '+h+'" stroke="#fff" opacity=".1"/>').join('');
  const ornaments=Array.from({length:5},(_,k)=>'<circle cx="'+cx+'" cy="'+cy+'" r="'+(s*(2.8+k*.42))+'" fill="none" stroke="#fff" opacity="'+(.22-k*.028)+'" stroke-width=".8"/>').join('');
  const central=i===0 || i===5 ? knot(i,cx,cy,s) : composition(i,cx,cy) || Array.from({length:18},(_,k)=>{
    const x=cx+Math.sin(k*2.4+i)*105,y=cy+Math.cos(k*1.7+i)*94,r=22+(k%5)*7;
    const shade=['#F2EFE7','#A8ABB7','#535B69','#242832','#D5D5D2'][(k+i)%5];
    return '<g transform="translate('+x+' '+y+') rotate('+(k*27+i*15)+')"><path d="M0 -'+r+' L'+r+' 0 0 '+r+' -'+r+' 0Z" fill="'+shade+'" stroke="#15171d" stroke-width="1"/><path d="M0 -'+r+' L0 0 '+r+' 0Z" fill="#fff" opacity=".45"/><path d="M0 0 L0 '+r+' -'+r+' 0Z" fill="#08090c" opacity=".5"/></g>';
  }).join('');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="'+(hero?'#08246E':'#16181E')+'"/><stop offset=".55" stop-color="'+color+'"/><stop offset="1" stop-color="'+(hero?'#0635AF':'#191B25')+'"/></linearGradient><pattern id="dots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.1" fill="#08090c" opacity=".48"/></pattern><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".78" numOctaves="3" stitchTiles="stitch"/></filter><linearGradient id="fade"><stop stop-color="#08090c" stop-opacity=".96"/><stop offset=".53" stop-color="#08090c" stop-opacity=".5"/><stop offset=".72" stop-color="#08090c" stop-opacity="0"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#bg)"/>'+lines+'<path d="M0 '+h+' L'+(w*.38)+' 0 '+(w*.51)+' 0 '+(w*.15)+' '+h+'Z" fill="url(#dots)" opacity=".8"/>'+ornaments+'<path d="M'+(cx-245)+' '+cy+'h490 M'+cx+' 15v'+(h-30)+'" stroke="#fff" opacity=".35" stroke-width=".8"/>'+central+'<path d="M0 '+(h*.78)+' L'+w+' '+(h*.60)+'" stroke="#fff" opacity=".25"/><rect width="100%" height="100%" filter="url(#grain)" opacity=".11" style="mix-blend-mode:soft-light"/>'+(hero?'<rect width="100%" height="100%" fill="url(#fade)"/>':'')+'<g fill="none" stroke="#fff" opacity=".65"><path d="M15 27V15h12 M'+(w-27)+' 15h12v12 M15 '+(h-27)+'v12h12 M'+(w-27)+' '+(h-15)+'h12v-12"/></g></svg>';
}
mkdirSync('public/art',{recursive:true});
seeds.forEach((g,i)=>writeFileSync('public/art/'+g.slug+'.svg',svg(i)));
writeFileSync('public/art/featured.svg',svg(0,true));
