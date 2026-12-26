const games={
  'chrome-drift':['Chrome Drift','orbit','Move around the ring. Dodge incoming fragments and collect gold energy.'],
  'prism-stack':['Prism Stack','stack','Drop each moving prism onto the tower. Overhangs are trimmed.'],
  'circuit-trace':['Circuit Trace','trace','Start at the top-left node and visit every node once.'],
  'signal-rush':['Signal Rush','signal','Match the highlighted number before the signal changes.'],
  'mono-puzzle':['Mono Puzzle','lights','Turn every tile dark. Each move toggles nearby tiles.'],
  'tidal-forms':['Tidal Forms','bubbles','Guide your light through the drifting energy field.'],
  'vector-vault':['Vector Vault','maze','Navigate the maze from the blue start to the gold exit.'],
  'cipher-sprint':['Cipher Sprint','cipher','Solve ten number ciphers. Signed-in runs can enter the verified leaderboard.']
};
const id=new URLSearchParams(location.search).get('game');
const [title,mode,description]=games[id]||['Unknown game','','Game unavailable.'];
const $=id=>document.getElementById(id);
const canvas=$('canvas'),ctx=canvas.getContext('2d'),W=800,H=440,TAU=Math.PI*2;
$('title').textContent=title;$('message').textContent=title;$('help').textContent=description;
const hints={orbit:'← → / A D / drag to orbit',stack:'Space / tap to drop',trace:'Arrow keys / tap adjacent nodes',signal:'Press 1–4 / tap a signal',lights:'Select a tile to toggle neighbors',bubbles:'Arrow keys / drag to move',maze:'Arrow keys / directional buttons',cipher:'Enter each answer'};
$('hint').textContent=hints[mode]||'';
let running=false,last=0,time=0,score=0,state={},keys=new Set(),pointer=null,challenge=null,answers=[];
const parentOrigin=(()=>{try{return new URL(document.referrer).origin;}catch{return '';}})();
function request(type,payload={}) {
  return new Promise(resolve=>{
    if(!parentOrigin||parent===window)return resolve(null);
    const requestId=crypto.randomUUID();
    const timer=setTimeout(()=>{window.removeEventListener('message',receive);resolve(null);},8000);
    function receive(e){if(e.source===parent&&e.origin===parentOrigin&&e.data?.requestId===requestId&&e.data?.type==='offset:response'){clearTimeout(timer);window.removeEventListener('message',receive);resolve(e.data.result);}}
    window.addEventListener('message',receive);parent.postMessage({type,requestId,...payload},parentOrigin);
  });
}
function text(s,x,y,size=18,color='#f1f0eb',align='center'){ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui';ctx.textAlign=align;ctx.fillText(s,x,y);}
function circle(x,y,r,c){ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=c;ctx.fill();}
function grid(){
  ctx.fillStyle='#141827';ctx.fillRect(0,0,W,H);ctx.strokeStyle='#252b40';ctx.lineWidth=1;
  for(let x=0;x<W;x+=32){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke();}
  for(let y=0;y<H;y+=32){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke();}
}
function finish(message){running=false;$('message').textContent=message;$('help').textContent='Score: '+score+' · '+description;$('start').textContent='Play again →';$('overlay').hidden=false;}
function rand(n){return Math.floor(Math.random()*n);}
function makeMaze(){
  const cols=12,rows=7,cells=Array.from({length:cols*rows},()=>({walls:[true,true,true,true],seen:false})),stack=[0];cells[0].seen=true;
  const dx=[0,1,0,-1],dy=[-1,0,1,0];
  while(stack.length){const i=stack.at(-1),x=i%cols,y=Math.floor(i/cols),opts=[];
    for(let d=0;d<4;d++){const nx=x+dx[d],ny=y+dy[d],j=ny*cols+nx;if(nx>=0&&nx<cols&&ny>=0&&ny<rows&&!cells[j].seen)opts.push([d,j]);}
    if(!opts.length){stack.pop();continue;}const [d,j]=opts[rand(opts.length)];cells[i].walls[d]=false;cells[j].walls[(d+2)%4]=false;cells[j].seen=true;stack.push(j);
  }return {cols,rows,cells,pos:0};
}
function toggle(i){const n=5,x=i%n,y=Math.floor(i/n);for(const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){const a=x+dx,b=y+dy;if(a>=0&&a<n&&b>=0&&b<n)state.tiles[b*n+a]^=1;}}
function reset(){
  running=true;time=0;score=0;last=0;keys.clear();pointer=null;$('overlay').hidden=true;$('cipher').hidden=true;
  state={angle:0,obstacles:[],energy:[],spawn:0,player:{x:400,y:220},bubbles:[],blocks:[{x:300,w:200}],moving:0,dir:1,signal:1,signalTime:0,
    tiles:Array(25).fill(0),path:[0],pos:0};
  if(mode==='lights'){for(let k=0;k<12;k++)toggle(rand(25));if(!state.tiles.some(Boolean))toggle(12);}
  if(mode==='maze')state.maze=makeMaze();
  if(mode==='bubbles')for(let k=0;k<16;k++)state.bubbles.push({x:40+rand(720),y:30+rand(380),phase:rand(60)});
  if(mode==='cipher')startCipher();
  canvas.focus();requestAnimationFrame(frame);
}
async function startCipher(){
  challenge=await request('offset:challenge');answers=[];
  if(!challenge) {
    const qs=Array.from({length:10},()=>{const a=2+rand(28),b=2+rand(18);return {text:a+' + '+b,answer:a+b};});
    challenge={questions:qs.map(q=>q.text),practice:qs.map(q=>q.answer)};
  }
  $('cipher').hidden=false;$('question').textContent=challenge.questions[0];$('progress').textContent='1 / 10';$('answer').value='';$('answer').focus();
}
$('cipher').addEventListener('submit',async e=>{
  e.preventDefault();if(!challenge)return;
  answers.push(Number($('answer').value));$('answer').value='';
  if(answers.length<10){$('question').textContent=challenge.questions[answers.length];$('progress').textContent=(answers.length+1)+' / 10';return;}
  $('cipher').hidden=true;
  if(challenge.id){const r=await request('offset:submit',{id:challenge.id,answers});score=r?.score||0;finish(r?'Verified run complete':'Submission unavailable');}
  else {score=answers.filter((v,i)=>v===challenge.practice[i]).length*1000;finish('Practice complete');}
});
function drop(){
  if(!running||mode!=='stack')return;
  const top=state.blocks.at(-1),x=Math.max(top.x,state.moving),right=Math.min(top.x+top.w,state.moving+top.w);
  if(right<=x){finish('Tower complete');return;}
  state.blocks.push({x,w:right-x});score++;state.dir*=-1;state.moving=state.dir>0?0:800-(right-x);
  if(state.blocks.length>=12)finish('Tower complete');
}
function selectSignal(n){
  if(!running||mode!=='signal')return;
  if(n===state.signal){score++;state.signal=1+rand(4);state.signalTime=0;}
  else {score=Math.max(0,score-1);}
}
function move(dx,dy){
  if(!running)return;
  if(mode==='maze'){
    const m=state.maze,d=dy<0?0:dx>0?1:dy>0?2:3;
    if(!m.cells[m.pos].walls[d]){m.pos+=dy*m.cols+dx;score++;if(m.pos===m.cols*m.rows-1)finish('Exit found');}
  }
  if(mode==='trace'){
    const n=5,p=state.path.at(-1),x=p%n+dx,y=Math.floor(p/n)+dy,j=y*n+x;
    if(x>=0&&x<n&&y>=0&&y<n&&!state.path.includes(j)){state.path.push(j);score=state.path.length;if(score===25)finish('Circuit complete');}
  }
}
document.addEventListener('keydown',e=>{
  if(e.target.tagName==='INPUT')return;
  const k=e.key.toLowerCase();keys.add(k);
  if(['arrowup','arrowdown','arrowleft','arrowright',' ','w','a','s','d'].includes(k))e.preventDefault();
  if(!running && k===' '){reset();return;}
  if(k===' '&&!e.repeat)drop();
  if(mode==='signal'&&/^[1-4]$/.test(k)&&!e.repeat)selectSignal(Number(k));
  const dir={arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1],arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0]}[k];
  if(dir&&!e.repeat)move(...dir);
});
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>keys.clear());
function pos(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
canvas.addEventListener('pointerdown',e=>{
  if(!running)return;pointer=pos(e);canvas.setPointerCapture(e.pointerId);
  if(mode==='stack')drop();
  if(mode==='signal'){const n=Math.floor(pointer.x/200)+1;if(n>=1&&n<=4)selectSignal(n);}
  if(mode==='lights'||mode==='trace'){
    const n=5,sz=70,ox=225,oy=45,x=Math.floor((pointer.x-ox)/sz),y=Math.floor((pointer.y-oy)/sz),i=y*n+x;
    if(x>=0&&x<n&&y>=0&&y<n){
      if(mode==='lights'){toggle(i);score++;if(!state.tiles.some(Boolean))finish('Grid cleared');}
      else {const p=state.path.at(-1);if(Math.abs(x-p%n)+Math.abs(y-Math.floor(p/n))===1&&!state.path.includes(i)){state.path.push(i);score=state.path.length;if(score===25)finish('Circuit complete');}}
    }
  }
});
canvas.addEventListener('pointermove',e=>{if(pointer)pointer=pos(e);});
canvas.addEventListener('pointerup',()=>pointer=null);canvas.addEventListener('pointercancel',()=>pointer=null);
$('start').onclick=reset;$('start').disabled=false;$('restart').onclick=()=>{running=false;reset();};
function touchButtons(){
  const list=mode==='orbit'?['↶','↷']:mode==='maze'||mode==='trace'?['↑','←','↓','→']:mode==='stack'?['Drop']:mode==='signal'?['1','2','3','4']:[];
  for(const label of list){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{
    if(mode==='orbit'){if(running)state.angle+=label==='↶'?-.25:.25;}
    else if(mode==='stack')drop();else if(mode==='signal')selectSignal(+label);else {const d={'↑':[0,-1],'←':[-1,0],'↓':[0,1],'→':[1,0]}[label];move(...d);}
  };
    if(mode==='orbit'){
      const key=label==='↶'?'a':'d';
      b.addEventListener('pointerdown',e=>{b.setPointerCapture(e.pointerId);keys.add(key);});
      for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,()=>keys.delete(key));
    }
    $('touch').append(b);}
}
touchButtons();
function update(dt){
  time+=dt;
  if(mode==='orbit'){
    state.angle+=(Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a')))*dt*3;
    if(pointer)state.angle=Math.atan2(pointer.y-220,pointer.x-400);
    state.spawn-=dt;if(state.spawn<=0){state.spawn=1.05;state.obstacles.push({a:Math.random()*TAU,r:260});if(rand(2))state.energy.push({a:Math.random()*TAU,r:250});}
    for(const o of [...state.obstacles,...state.energy])o.r-=dt*65;
    const hit=o=>Math.abs(o.r-140)<16&&Math.abs(Math.atan2(Math.sin(o.a-state.angle),Math.cos(o.a-state.angle)))<.17;
    if(state.obstacles.some(hit)){score=Math.floor(time*10)+score;finish('Drift ended');}
    state.energy=state.energy.filter(o=>{if(hit(o)){score+=50;return false;}return o.r>0;});
    state.obstacles=state.obstacles.filter(o=>o.r>0);
  }
  if(mode==='stack'){const w=state.blocks.at(-1).w;state.moving+=state.dir*dt*(180+score*20);if(state.moving<0||state.moving+w>W){state.dir*=-1;state.moving=Math.max(0,Math.min(W-w,state.moving));}}
  if(mode==='signal'){state.signalTime+=dt;if(state.signalTime>1.8){state.signalTime=0;state.signal=1+rand(4);score=Math.max(0,score-1);}}
  if(mode==='bubbles'){
    const p=state.player;p.x+=(Number(keys.has('arrowright')||keys.has('d'))-Number(keys.has('arrowleft')||keys.has('a')))*dt*190;
    p.y+=(Number(keys.has('arrowdown')||keys.has('s'))-Number(keys.has('arrowup')||keys.has('w')))*dt*190;
    if(pointer){p.x+=(pointer.x-p.x)*Math.min(1,dt*7);p.y+=(pointer.y-p.y)*Math.min(1,dt*7);}
    p.x=Math.max(10,Math.min(W-10,p.x));p.y=Math.max(10,Math.min(H-10,p.y));
    for(const b of state.bubbles){b.x+=Math.sin(time*.5+b.phase)*dt*22;b.y+=Math.cos(time*.7+b.phase)*dt*18;
      if(Math.hypot(b.x-p.x,b.y-p.y)<19){score++;b.x=20+rand(760);b.y=20+rand(400);}}
  }
}
function draw(){
  grid();
  if(!running)return;
  if(mode==='orbit'){
    ctx.strokeStyle='#4b68c9';ctx.lineWidth=2;ctx.beginPath();ctx.arc(400,220,140,0,TAU);ctx.stroke();
    circle(400,220,45,'#252e54');circle(400,220,30,'#0647f8');
    for(const o of state.obstacles)circle(400+Math.cos(o.a)*o.r,220+Math.sin(o.a)*o.r,12,'#ff7555');
    for(const o of state.energy)circle(400+Math.cos(o.a)*o.r,220+Math.sin(o.a)*o.r,8,'#e7d35f');
    circle(400+Math.cos(state.angle)*140,220+Math.sin(state.angle)*140,12,'#f1f0eb');
  } else if(mode==='stack'){
    state.blocks.forEach((b,i)=>{ctx.fillStyle=i%2?'#b2b6ff':'#0647f8';ctx.fillRect(b.x,410-i*32,b.w,29);});
    ctx.fillStyle='#f3a4d5';ctx.fillRect(state.moving,410-state.blocks.length*32,state.blocks.at(-1).w,29);
  } else if(mode==='trace'||mode==='lights'){
    const n=5,sz=70,ox=225,oy=45;
    for(let i=0;i<25;i++){const x=ox+i%n*sz,y=oy+Math.floor(i/n)*sz;
      ctx.fillStyle=mode==='lights'?(state.tiles[i]?'#5373ff':'#252b40'):(state.path.includes(i)?'#0647f8':'#252b40');ctx.fillRect(x+3,y+3,sz-6,sz-6);
      if(mode==='trace')circle(x+35,y+35,6,i===0?'#e7d35f':'#aab4d5');
    }
    if(mode==='trace'&&state.path.length>1){ctx.strokeStyle='#b7f04b';ctx.lineWidth=5;ctx.beginPath();state.path.forEach((i,k)=>{const x=ox+i%5*sz+35,y=oy+Math.floor(i/5)*sz+35;k?ctx.lineTo(x,y):ctx.moveTo(x,y);});ctx.stroke();}
  } else if(mode==='signal'){
    for(let i=1;i<=4;i++){ctx.fillStyle=i===state.signal?'#0647f8':'#292e42';ctx.fillRect((i-1)*200+12,120,176,190);text(i,(i-1)*200+100,240,60);}
    ctx.fillStyle='#b7f04b';ctx.fillRect(20,350,760*Math.max(0,1-state.signalTime/1.8),6);
  } else if(mode==='bubbles'){
    for(const b of state.bubbles){circle(b.x,b.y,10,'#61c8c5');circle(b.x,b.y,4,'#dff8f2');}
    circle(state.player.x,state.player.y,12,'#0647f8');circle(state.player.x,state.player.y,5,'#fff');
  } else if(mode==='maze'){
    const m=state.maze,s=54,ox=(W-m.cols*s)/2,oy=(H-m.rows*s)/2;
    ctx.strokeStyle='#9aa9dc';ctx.lineWidth=2;
    m.cells.forEach((c,i)=>{const x=ox+i%m.cols*s,y=oy+Math.floor(i/m.cols)*s;
      const edges=[[x,y,x+s,y],[x+s,y,x+s,y+s],[x,y+s,x+s,y+s],[x,y,x,y+s]];
      c.walls.forEach((v,d)=>{if(v){const [a,b,e,f]=edges[d];ctx.beginPath();ctx.moveTo(a,b);ctx.lineTo(e,f);ctx.stroke();}});
    });
    circle(ox+(m.cols-.5)*s,oy+(m.rows-.5)*s,12,'#e7d35f');circle(ox+(m.pos%m.cols+.5)*s,oy+(Math.floor(m.pos/m.cols)+.5)*s,12,'#0647f8');
  }
}
function frame(ts){
  if(!running)return;const dt=last?Math.min(.04,(ts-last)/1000):0;last=ts;
  update(dt);draw();
  $('stat').textContent=mode==='orbit'?'SCORE '+(score+Math.floor(time*10)):'SCORE '+score;
  if(running)requestAnimationFrame(frame);
}
grid();
