import {Rig,loadShirt,rowY,colX,GY} from './scene.js';

const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const GRIP=['Regular','Wide','Close'],FORM=['Good','Leaning','Uneven back'];
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
const stops=$$('.stop'),N=stops.length;
$('#snap').innerHTML='<i></i>'.repeat(N);
let cur=-1,portrait=false;

/* ---------- recordings ---------- */
const [meta,bin]=await Promise.all([fetch('data/sets.json').then(r=>r.json()),fetch('data/sets.bin').then(r=>r.arrayBuffer())]);
const SETS=meta.sets.map(s=>{
  const n=s.len,t=new Uint16Array(bin,s.off,n),d=new Uint8Array(bin,s.off+n*2,n),q=new Uint8Array(bin,s.off+n*3,n*84);
  const reps=s.reps.map(([a,b,k,,,g,f])=>{
    const rows=[0,0,0,0,0,0];for(let i=0;i<42;i++)rows[i/7|0]+=q[k*84+i];
    let u=0,v=0;rows.forEach((x,r)=>{const w=x**5;u+=w*r;v+=w});
    return {a:t[a]/1000,b:t[b-1]/1000,row:u/v,grip:g,form:f}});
  return {...s,t,d,q,reps,dur:t[n-1]/1000};
});
const find=(p,f,n)=>SETS.find(s=>s.p===p&&s.f===f&&s.n===n);
function sample(s,time){
  const ms=time*1000;let lo=0,hi=s.len-1;while(hi-lo>1){const m=(lo+hi)>>1;s.t[m]<=ms?lo=m:hi=m}
  const k=clamp((ms-s.t[lo])/Math.max(1,s.t[hi]-s.t[lo])),c=new Array(42),b=new Array(42);
  for(let i=0;i<42;i++){c[i]=lerp(s.q[lo*84+i],s.q[hi*84+i],k)/255*2.2;b[i]=(lerp(s.q[lo*84+42+i],s.q[hi*84+42+i],k)-128)/127*.2}
  return {c,b};
}
/* the bar touches when the recording says so; its path in between is drawn */
function barAt(s,time){
  const R=s.reps,TOP=12.5,T=1.15;let i=R.findIndex(r=>time<=r.b);
  if(i<0){const r=R[R.length-1];return {row:r.row,lift:TOP*ease(clamp((time-r.b)/T))}}
  const r=R[i];if(time>=r.a)return {row:r.row,lift:0};
  const p=R[i-1],down=TOP*ease(clamp((r.a-time)/T));
  if(!p)return {row:r.row,lift:down};
  const up=TOP*ease(clamp((time-p.b)/T));return {row:lerp(p.row,r.row,ease(clamp((time-p.b)/(r.a-p.b)))),lift:Math.min(up,down)};
}

/* ---------- views ---------- */
const V={
  hero:{pos:[37,-50,41],tgt:[0,-1,0],up:[0,0,1],fov:28,sx:.205,sy:.02,bench:1,bar:1},
  side:{pos:[47,-46,15],tgt:[0,1,0],up:[0,0,1],fov:29,sx:.225,sy:0,bench:1,bar:1},
  both:{pos:[0,-14,70],tgt:[0,-.8,0],up:[0,1,0],fov:27,sx:.17,sy:0},
  layers:{pos:[-24,-32,27],tgt:[0,3.6,9.4],up:[0,0,1],fov:21.5,sx:.2,sy:-.06,explode:1},
  cell:{pos:[-7,-11,18],tgt:[-1.2,rowY(1)-.6,4.6],up:[0,1,0],fov:22,sx:.1,sy:.13,crop:1},
  scan:{pos:[0,-13,46],tgt:[0,1.6,0],up:[0,1,0],fov:31,sx:.21,sy:0},
  play:{pos:[36,-44,50],tgt:[0,0,0],up:[0,0,1],fov:28,sx:.2,sy:.09,bench:1,bar:1},
  grip:{pos:[0,-20,54],tgt:[0,2,1],up:[0,1,0],fov:29,sx:.205,sy:0},
  form:{pos:[0,-12,54],tgt:[0,2,0],up:[0,1,0],fov:29,sx:.205,sy:0,turn:1},
  worn:{pos:[34,-46,34],tgt:[0,1,0],up:[0,0,1],fov:26,sx:.2,sy:0,bench:1},
  end:{pos:[40,-40,54],tgt:[0,-1.5,0],up:[0,0,1],fov:29,sx:.225,sy:.02,bench:1,bar:1},
};
V.free=V.play;
/* taller screens: the picture fills the space above the words and is cut off where they start */
const NEED={both:.8,layers:.98,cell:.5,scan:.5,grip:.5,form:.5};
const room={top:0,bottom:1};
function measure(){
  const s=stops[cur],col=s&&$('.col',s),flat=s&&$('.flat',s),tr=s&&$('.trace',s),H=innerHeight;if(!col)return;
  if(!portrait){$('#gl').style.clipPath='';if(flat)flat.style.top='';return}
  const words=col.getBoundingClientRect().top-H*.022;
  room.top=tr?tr.getBoundingClientRect().bottom/H:0;room.bottom=words/H;
  $('#gl').style.clipPath=`inset(0 0 ${H-words}px 0)`;
  if(flat&&s.classList.contains('flatstop'))flat.style.top=Math.max(H*.025,(words-flat.offsetHeight)/2)+'px';
}
const fit=k=>{const v=V[k];if(!portrait)return v;
  const a=innerWidth/innerHeight,h=room.bottom-room.top,t=Math.tan(v.fov*Math.PI/360)*Math.max(.9/a,(NEED[k]||.86)/h);
  return {...v,fov:Math.min(75,Math.atan(t)*360/Math.PI),sx:k==='layers'?-.07:0,sy:.5-(room.top+room.bottom)/2}};

/* ---------- 3D ---------- */
let rig=null;
try{rig=new Rig($('#gl'),await loadShirt(),'lab')}catch(e){console.warn(e);document.body.classList.add('nogl')}
const st={v:null,ex:0,turn:0,turnTo:0,bench:1,bar:1,set:find(0,0,2),time:0,grip:2,form:0,press:0,auto:0,side:1,row:1.5,heatF:new Array(42).fill(0),heatB:new Array(42).fill(0)};
const approach=(a,b,k)=>Math.abs(b-a)<1e-4?b:a+(b-a)*k;

function resize(){
  portrait=innerWidth/innerHeight<1;
  if(rig){rig.size(innerWidth,innerHeight,Math.min(devicePixelRatio||1,portrait?2:1.75));st.v=null}
  measure();
  $$('[data-trace] canvas').forEach(c=>{c.width=0});drawTrace();dirty=true;
}
let dirty=true,last=0,scanT=0;
function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)/1000||0);last=now;step(dt);
}
const label=[];
function step(dt){
  const key=stops[cur]?.dataset.v;if(!key||document.hidden)return;
  const live=key==='hero'||key==='play'||key==='free'||key==='end'||key==='side';
  if(live&&!(still&&key!=='free'&&key!=='play')){st.time+=dt;if(st.time>st.set.dur+.8)st.time=0}
  if(key==='play'||key==='free')drawTrace();
  if(key==='free')say();
  if(key==='none'||!rig)return;
  const k=still?1:1-Math.exp(-dt*4.2),K=still?1:1-Math.exp(-dt*9),v=fit(key);
  if(!st.v)st.v=JSON.parse(JSON.stringify(v));
  for(const f of ['pos','tgt','up'])for(let i=0;i<3;i++)st.v[f][i]=approach(st.v[f][i],v[f][i],k);
  for(const f of ['fov','sx','sy'])st.v[f]=approach(st.v[f],v[f],k);
  st.ex=approach(st.ex,v.explode||0,k);
  if(key==='both'&&!still&&!st.held){st.auto+=dt;if(st.auto>3.6){st.auto=0;setSide(-st.side)}}
  st.turn=approach(st.turn,key==='both'?(st.side<0?1:0):key==='scan'?(scanT>41&&scanT<83?1:0):(v.turn||0),k);
  st.bench=approach(st.bench,v.bench||0,k*1.4>1?1:k*1.4);st.bar=approach(st.bar,v.bar||0,k*1.4>1?1:k*1.4);
  let F=null,B=null,row=0,lift=0;rig.front.u.scan.value=rig.back.u.scan.value=-1;
  if(live){
    const t=key==='side'?st.set.reps[1].a+.25+.1*Math.sin(performance.now()/500):Math.min(st.time,st.set.dur);
    const s=sample(st.set,t),b=barAt(st.set,t);F=s.c.map(x=>x/1.75);B=s.b.map(x=>x/.12);row=b.row;lift=b.lift;
  }else if(key==='grip'){F=meta.grip[st.grip].flat().map(x=>x/1.3);row=[2.5,4,1.5][st.grip];lift=6.5}
  else if(key==='form')B=meta.unload[st.form].flat().map(x=>x/.1);
  else if(key==='cell'){F=new Array(42).fill(0);F[7+2]=st.press}
  else if(key==='scan'&&!still){scanT=(scanT+dt*13)%84;rig.front.u.scan.value=scanT<42?Math.floor(scanT):-1;rig.back.u.scan.value=scanT>=42?Math.floor(scanT)-42:-1}
  else if(key==='both'){F=meta.grip[0].flat().map(x=>x/1.5)}
  const kk=live||key==='cell'?1:K;
  for(let i=0;i<42;i++){st.heatF[i]=lerp(st.heatF[i],F?F[i]:0,kk);st.heatB[i]=lerp(st.heatB[i],B?B[i]:0,kk)}
  rig.heat(rig.front,st.heatF);rig.heat(rig.back,st.heatB);
  st.row=live&&lift===0?row:approach(st.row,row,live?1:K);
  rig.body.rotation.y=Math.PI*ease(st.turn);rig.explode(rig.front,ease(clamp(st.ex)));
  rig.fade(rig.bench,st.bench);rig.fade(rig.bar,st.bar);rig.floor.material.opacity=rig.th.floor*st.bench;
  rig.placeBar(rowY(st.row),lift+(1-ease(st.bar))*8);
  rig.look(st.v);rig.render();annotate(key);
}

/* leader labels tied to points on the model */
const LAB={
  cell:[[()=>[colX(2),rowY(1),rig.H.f(colX(2),rowY(1))+.45],.13,-.2,'Row 2, column 3']],
  side:[[()=>[-6,rowY(st.row),rig.bar.position.z],-.02,-.2,'Bar on the chest'],[()=>[4.6,-1,-4.9],-.125,.26,'Back on the bench']],
  layers:[['Film',4],['Six fabric strips',3],['Velostat',2],['Seven fabric strips',1],['Film',0]].map(([t,i])=>[()=>[3.9,GY,rig.front.position.z+rig.front.layers5[i].position.z+5.2],.05,0,t]),
};
function annotate(key){
  const L=LAB[key],o=$('#ov');if(!L){if(o.childNodes.length)o.replaceChildren();return}
  const fs=parseFloat(getComputedStyle(document.documentElement).fontSize);let h='';
  const a=key==='cell'?1:key==='layers'?clamp((st.ex-.6)/.35):clamp(st.bar*1.5-.5);
  for(const [p,dx,dy,t] of L){const s=rig.project(p()),x=s[0]*innerWidth,y=s[1]*innerHeight,X=Math.min(x+dx*(portrait?1.2:.9)*innerWidth,innerWidth-(t.length*.5*(portrait?1.35:1.25)+1.2)*fs),Y=y+dy*(portrait?.5:.9)*innerHeight,r=dx>0;
    h+=`<g opacity="${a.toFixed(2)}"><circle cx="${x}" cy="${y}" r="${.28*fs}"/><path d="M${x} ${y}L${X} ${Y}"/><text x="${X+(r?.5:0)*fs}" y="${Y+(r?.4:(dy<0?-.5:1.4))*fs}" ${r?'':'text-anchor="middle"'}>${t}</text></g>`}
  o.innerHTML=h;
}

/* ---------- live trace ---------- */
function drawTrace(){
  const box=stops[cur]&&$('[data-trace]',stops[cur]);if(!box)return;
  const c=$('canvas',box)||box.appendChild(document.createElement('canvas')),r=Math.min(2,devicePixelRatio||1),w=box.clientWidth,h=box.clientHeight;
  if(c.width!==Math.round(w*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
  const g=c.getContext('2d'),s=st.set,fs=parseFloat(getComputedStyle(document.documentElement).fontSize),pt=fs*1.9;g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);
  const top=s.top??=Math.max(...s.d)/255*2.4-.35,X=t=>t/s.dur*w,Y=v=>h-fs*.2-(clamp(v,-.2,top)+.2)/(top+.2)*(h-pt-fs*.2),D=i=>s.d[i]/255*2.4-.4;
  g.font=`600 ${fs*1.2}px Sofia,Arial`;
  s.reps.forEach((p,i)=>{const x=X(p.a),ww=Math.max(3,X(p.b)-x);g.fillStyle='rgba(216,8,54,.2)';g.fillRect(x,pt,ww,h-pt);if(st.time>=p.a){g.fillStyle='#191512';g.textAlign='center';g.fillText(i+1,x+ww/2,fs*1.3)}});
  g.strokeStyle='#191512';g.lineWidth=1;g.setLineDash([5,5]);g.beginPath();g.moveTo(0,Y(.2));g.lineTo(w,Y(.2));g.stroke();g.setLineDash([]);
  const run=(a,b,al)=>{g.globalAlpha=al;g.beginPath();for(let i=a;i<b;i++){const x=X(s.t[i]/1000),y=Y(D(i));i===a?g.moveTo(x,y):g.lineTo(x,y)}g.stroke();g.globalAlpha=1};
  g.lineWidth=2.4;g.lineJoin='round';let m=0;while(m<s.len&&s.t[m]/1000<=st.time)m++;run(0,s.len,.28);run(0,m,1);
  g.fillStyle='#191512';g.fillRect(X(Math.min(st.time,s.dur))-1,pt,2,h-pt);
}

/* ---------- pick a set ---------- */
let said='';
function say(){
  const s=st.set,done=s.reps.filter(r=>st.time>r.b+.05),r=done[done.length-1],id=done.length+'|'+SETS.indexOf(s);if(id===said)return;said=id;
  $('#call').textContent=r?`${GRIP[r.grip]}, ${FORM[r.form].toLowerCase()}`:'Hold still';
  let n='Waiting for the first rep';
  if(r){const g=r.grip===s.p,f=r.form===s.f;n=`Rep ${done.length}: `+(g&&f?'both right':g?`grip right, form wrong`:f?'form right, grip wrong':'both wrong')}
  $('#callnote').textContent=n;
}
function pick(p,f,n){st.set=find(p,f,n);st.time=0;said='';
  for(const [id,v] of [['#pg',p],['#pf',f],['#ps',n]])$$(id+' .btn').forEach(b=>{const on=+b.dataset.k===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  $('#seen').textContent=n===1?'One of the nine test sets. The model trained only on sets 2 to 5.':'The model trained on every set except this one. That is the easier test.';
}
const chosen=()=>[st.set.p,st.set.f,st.set.n];
for(const [id,i] of [['#pg',0],['#pf',1],['#ps',2]])$(id).onclick=e=>{const b=e.target.closest('.btn');if(!b)return;const c=chosen();c[i]=+b.dataset.k;pick(...c)};

/* ---------- small controls ---------- */
const mark=(sel,attr,v)=>$$(sel+' .btn').forEach(b=>{const on=+b.dataset[attr]===v;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
function setSide(s){st.side=s;$$('[data-side]').forEach(b=>b.classList.toggle('on',+b.dataset.side===s))}
$$('[data-side]').forEach(b=>b.onclick=()=>{st.held=true;setSide(+b.dataset.side)});setSide(1);
$('#gripb').onclick=e=>{const b=e.target.closest('.btn');if(b){st.grip=+b.dataset.g;mark('#gripb','g',st.grip)}};mark('#gripb','g',2);
$('#formb').onclick=e=>{const b=e.target.closest('.btn');if(b){st.form=+b.dataset.f;mark('#formb','f',st.form);formFig()}};mark('#formb','f',0);
$('#press').oninput=e=>{st.press=e.target.value/1000;const v=2.64-(2.64-1.19)*st.press,r=660*v/(3.3-v);$('#vv').textContent=v.toFixed(2);$('#rr').textContent=(Math.round(r/10)*10).toLocaleString('en');wiper(v)};

/* ---------- flat figures ---------- */
const INK='#191512',RED='#d80836',WHITE='#f7f5f1';
function formFig(){
  const v=meta.unload.map(m=>m[0].reduce((a,b)=>a+b)/7);
  $('#formfig').innerHTML=`<svg viewBox="0 0 290 112" style="display:block;width:100%;margin-top:1.8rem" role="img" aria-label="Top back row lifts 0.065 volts on good reps, 0.081 when leaning, 0.008 when uneven">`+v.map((x,i)=>`<g opacity="${i===st.form?1:.45}"><text x="0" y="${25+i*36}" font-size="12.5" ${i===st.form?'font-weight="600"':''}>${FORM[i]}</text><rect x="84" y="${10+i*36}" width="${x*1700}" height="22" fill="${INK}"/><text class="xc" x="${92+x*1700}" y="${28+i*36}" font-size="21">${x.toFixed(3)} V</text></g>`).join('')+'</svg>';
}
let wiper=()=>{};
function divider(){
  $('#divider').innerHTML=`<svg viewBox="0 0 200 230" role="img" aria-label="Voltage divider: 3.3 volts, 660 ohms, the reading, the Velostat, ground">
  <g fill="none" stroke="${INK}" stroke-width="2"><path d="M60 26V48l-8 4 16 8-16 8 16 8-16 8 16 8-8 4V128"/><path d="M60 168V200M46 200h28M51 206h18M56 212h8"/><path d="M60 114h74"/></g>
  <rect id="ve" x="42" y="128" width="36" height="40" fill="#191a1d"/><rect id="vp" x="42" y="128" width="36" height="40" fill="${RED}" opacity="0"/><circle cx="60" cy="114" r="4" fill="${INK}"/>
  <g font-size="13"><text x="60" y="18" text-anchor="middle">3.3 V</text><text x="78" y="76">660 Ω</text><text x="88" y="152">Velostat</text><text x="60" y="227" text-anchor="middle">ground</text><text x="140" y="98">reads</text></g><text class="xc" id="vt" x="139" y="124" font-size="27">2.64 V</text></svg>`;
  wiper=v=>{$('#vt').textContent=v.toFixed(2)+' V';$('#vp').setAttribute('opacity',st.press.toFixed(2))};
}
function traces(){
  const W=880,H=portrait?1080:690,amp=portrait?46:30,L=portrait?0:92,T=34,cw=(W-L)/3,ch=(H-T)/3;let h='';
  FORM.forEach((f,i)=>h+=`<text x="${L+i*cw+4}" y="20" font-size="${portrait?30:21}" font-weight="600">${f}</text>`);
  const order=[2,0,1];
  order.forEach((p,j)=>{h+=portrait?'':`<text x="0" y="${T+j*ch+ch/2+4}" font-size="21" font-weight="600">${GRIP[p]}</text>`;
    for(let f=0;f<3;f++)for(let n=1;n<=5;n++){const s=find(p,f,n),x0=L+f*cw+4,w=cw-22,y=T+j*ch+n*(ch-26)/5+(portrait?14:6);let d='';
      for(let i=0;i<s.len;i++){const v=clamp(s.d[i]/255*2.4-.4,0,1.7);d+=(i?'L':'M')+(x0+s.t[i]/1000/29*w).toFixed(1)+' '+(y-v*amp).toFixed(1)}
      h+=`<path d="${d}" fill="${WHITE}" fill-opacity=".0" stroke="${INK}" stroke-width="${portrait?2.6:1.6}" stroke-linejoin="round"/>`}
    h+=`<path d="M0 ${T+j*ch}H${W-14}" stroke="${INK}" stroke-width="2"/>`});
  if(portrait)order.forEach((p,j)=>h+=`<text x="${W-16}" y="${T+j*ch+32}" text-anchor="end" font-size="28">${GRIP[p]}</text>`);
  $('#traces').innerHTML=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chest pressure over time for all 45 recorded sets">${h}</svg>`;
}
/* one mark per form: level, tilted, broken */
const glyph=(f,x,y,s,on=true)=>{const a=on?`fill="${INK}"`:`fill="none" stroke="${INK}" stroke-width="1.6"`;
  return f===0?`<rect x="${x-s/2}" y="${y-s/2}" width="${s}" height="${s}" ${a}/>`:f===1?`<path d="M${x-s*.62} ${y+s/2}L${x-s*.18} ${y-s/2}H${x+s*.62}L${x+s*.18} ${y+s/2}Z" ${a}/>`:`<path d="M${x-s/2} ${y-s/2}h${s*.38}v${s}h-${s*.38}zM${x+s*.12} ${y-s*.2}h${s*.38}v${s*.7}h-${s*.38}z" ${a}/>`};
let test=0;
function clock(){
  const W=880,t0=4.5,t1=41.5,X=t=>10+(t-t0)/(t1-t0)*860,fz=portrait?30:20;let h='';
  FORM.forEach((f,i)=>{const x=[0,150,portrait?345:300][i];h+=glyph(i,x+14,14,22)+`<text x="${x+34}" y="${14+fz*.34}" font-size="${fz}">${f}</text>`});
  const Y=150;h+=`<path d="M0 ${Y+34}H880" stroke="${INK}" stroke-width="2"/>`;
  const S=[...SETS].sort((a,b)=>a.t0-b.t0);let prev=-99,lane=0;
  S.forEach(s=>{const x=X(s.t0);lane=x-prev<20?lane+1:0;if(!lane)prev=x;h+=glyph(s.f,x,Y+14-lane*28,19,test===0||s.n===1)});
  const f9=S.filter(s=>s.n===1),a=X(f9[0].t0)-16,b=X(f9[8].t0)+16;
  h+=`<path d="M${a} ${Y+50}V${Y+58}H${b}V${Y+50}" fill="none" stroke="${INK}" stroke-width="2"/><text x="${a}" y="${Y+58+fz*1.2}" font-size="${fz}">First nine, mixed up</text><text x="880" y="${Y+58+fz*1.2}" text-anchor="end" font-size="${fz}">Every set, in the order we recorded it</text>`;
  const Q=test?[['Clock only',33],['The shirt',78]]:[['Clock only',98],['The shirt',84]],y0=330;
  Q.forEach(([n,v],i)=>{const y=y0+i*130;h+=`<text x="0" y="${y+56}" font-size="${fz*1.15}" font-weight="600">${n}</text><rect x="170" y="${y}" width="${v*5}" height="86" fill="${i?RED:INK}"/><text class="xc" x="${184+v*5}" y="${y+72}" font-size="92">${v}%</text>`});
  h+=`<path d="M${170+33.3*5} ${y0-14}V${y0+232}" stroke="${WHITE}" stroke-width="2.5" stroke-dasharray="6 6"/><text x="${170+33.3*5}" y="${y0+232+fz*1.1}" text-anchor="middle" font-size="${fz}">guessing</text>`;
  $('#clock').innerHTML=`<svg viewBox="0 0 880 610" role="img" aria-label="Form accuracy by set. Clock only: 98 percent on any set, 33 percent on the first nine. The shirt: 84 and 78 percent.">${h}</svg>`;mark('#testb','t',test);
}
$('#testb').onclick=e=>{const b=e.target.closest('.btn');if(b){test=+b.dataset.t;clock()}};
function results(){
  const W=880,fz=portrait?28:19;let h='';
  [['Grip','9 of 9 sets','93% of reps',GRIP,'grip','p'],['Form','7 of 9 sets','66% of reps',FORM,'form','f']].forEach(([n,big,small,lab,k,t],c)=>{
    const x0=c*460,cw=134,y0=236;
    h+=`<text x="${x0}" y="28" font-size="${fz*1.2}" font-weight="600">${n}</text><text class="xc" x="${x0-3}" y="124" font-size="${108}" >${big.replace(' sets','')}</text><text x="${x0}" y="162" font-size="${fz*1.1}">sets, ${small}</text>`;
    lab.forEach((l,j)=>{h+=`<text x="${x0+j*cw+4}" y="${y0-14}" font-size="${fz}">${l}</text>`;
      const row=SETS.filter(s=>s.n===1&&s[t]===j).flatMap(s=>s.reps),y=y0+j*138;h+=`<path d="M${x0} ${y}H${x0+402}" stroke="${INK}" stroke-width="2"/>`;
      for(let q=0;q<3;q++){const m=row.filter(r=>r[k]===q).length;for(let i=0;i<m;i++)h+=`<rect x="${x0+q*cw+5+(i%5)*23}" y="${y+38+(i/5|0)*23}" width="18" height="18" ${q===j?`fill="${INK}"`:`fill="none" stroke="${RED}" stroke-width="3"`}/>`}
      h+=`<text x="${x0+2}" y="${y+26}" font-size="${fz*.92}">${l} reps</text>`});
  });
  h+=`<g font-size="${fz}"><rect x="1" y="668" width="16" height="16" fill="${INK}"/><text x="26" y="${676+fz*.34}">called right</text><rect x="${portrait?240:172}" y="668" width="16" height="16" fill="none" stroke="${RED}" stroke-width="3"/><text x="${portrait?266:198}" y="${676+fz*.34}">called wrong, in the column it was called</text></g>`;
  $('#results').innerHTML=`<svg viewBox="0 0 ${W} 700" role="img" aria-label="Grip: 9 of 9 sets, 93 percent of reps. Form: 7 of 9 sets, 66 percent of reps.">${h}</svg>`;
}
const flats=()=>{divider();formFig();traces();clock();results()};

/* ---------- moving between stops ---------- */
function show(i){
  if(i===cur)return;const was=cur;cur=i;stops.forEach((s,k)=>{s.classList.toggle('on',k===i);s.inert=k!==i});
  $('#prog').style.width=i/(N-1)*100+'%';$('#num').textContent=`${i+1} / ${N}`;
  const v=stops[i].dataset.v;$('#gl').classList.toggle('off',v==='none');$('#gl').classList.toggle('crop',v==='cell');if(v==='none')$('#ov').replaceChildren();
  if(v==='hero'||v==='end'||v==='side'){st.set=find(0,0,2);st.time=st.set.reps[0].a-1.3}
  if(v==='play'){st.set=find(2,0,3);st.time=0}
  if(v==='free')pick(...(was<0||stops[was]?.dataset.v==='free'?chosen():[1,0,1]));
  measure();
  history.replaceState(null,'',i?'#'+(i+1):location.pathname+location.search);
  drawTrace();
}
const go=(i,smooth=true)=>{i=clamp(i,0,N-1);scrollTo({top:i*$('#snap i').offsetHeight,behavior:smooth&&!still?'smooth':'instant'})};
let target=null,tt;
const nav=d=>{target=clamp((target??cur)+d,0,N-1);clearTimeout(tt);tt=setTimeout(()=>target=null,900);go(target)};
addEventListener('scroll',()=>show(clamp(Math.round(scrollY/$('#snap i').offsetHeight),0,N-1)),{passive:true});
addEventListener('keydown',e=>{if(e.target.matches('input')&&/Arrow|Home|End|Page/.test(e.key)||e.metaKey||e.ctrlKey||e.altKey)return;
  const f=e.key===' '&&e.target.matches('button,a');if(f)return;
  if(['ArrowRight','ArrowDown','PageDown',' '].includes(e.key)){e.preventDefault();nav(1)}else if(['ArrowLeft','ArrowUp','PageUp'].includes(e.key)){e.preventDefault();nav(-1)}else if(e.key==='Home'){e.preventDefault();go(0)}else if(e.key==='End'){e.preventDefault();go(N-1)}});
document.addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(!b)return;const g=b.dataset.go;g==='next'?nav(1):g==='prev'?nav(-1):g==='first'?go(0):go(stops.indexOf($('#'+g)))});
let rt;addEventListener('resize',()=>{clearTimeout(rt);const i=cur;rt=setTimeout(()=>{const p=portrait;resize();if(p!==portrait)flats();go(i,false)},120)});

portrait=innerWidth/innerHeight<1;flats();
const start=clamp((parseInt(location.hash.slice(1))||1)-1,0,N-1);
show(start);go(start,false);resize();document.fonts.ready.then(()=>{measure();drawTrace()});
/* ?film stops the clock so a frame can be stepped and photographed */
if(new URLSearchParams(location.search).has('film')){window.__st=st;window.__step=s=>{for(let i=0;i<s;i++)step(1/30)};window.__settle=n=>{const r=rig&&rig.render;if(rig)rig.render=()=>{};for(let i=0;i<n;i++)step(1/30);if(rig){rig.render=r;step(1/30)}};document.title='ok'}
else requestAnimationFrame(frame);
