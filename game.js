// Ο ΝΟΣΤΟΣ — a cozy myth exploration game. Οδυσσέας, Ιθάκη, Κύκλωπας, Σειρήνες, Σκύλλα, Χάρυβδη.
// Art direction: chunky vibrant low-poly (Animal-Crossing-style), tilted top-down camera.
import * as THREE from 'three';
import { ISLANDS, FLATS, heightAt, islandAt, waveY, noise2 } from './worldmath.js';

/* ============================== boot ============================== */
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xbfd9e8, 130, 460);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 1200);

const isTouch = matchMedia('(pointer: coarse)').matches;
let DPR = Math.min(devicePixelRatio || 1, isTouch ? 1.6 : 2);
function applySize() {
  renderer.setPixelRatio(DPR);
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', applySize); applySize();

/* ============================== utils ============================== */
const V3 = (x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,k)=>a+(b-a)*k;
const damp=(a,b,l,dt)=>lerp(a,b,1-Math.exp(-l*dt));
const rand=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const angLerp=(a,b,k)=>{ let d=(b-a)%(Math.PI*2); if(d>Math.PI)d-=Math.PI*2; if(d<-Math.PI)d+=Math.PI*2; return a+d*k; };
const $=id=>document.getElementById(id);

/* ============================== flags / save ============================== */
const flags = {
  metEumaeus:false, sheep:0, hasBoat:false, metAthena:false,
  hasWine:false, cycSleep:false, freed1:false, freed2:false,
  sailorsFreed:false, hasWax:false, athenaAdvice:false,
  scyllaPass:false, greetedTurtle:false, won:false,
};
const SAVE_KEY='nostos_save_v1';
let saveTod=null;
function save(){ try{ localStorage.setItem(SAVE_KEY, JSON.stringify({flags, px:player.x, pz:player.z, tod, muted:Au.muted})); }catch(e){} }
function loadSave(){ try{ const s=JSON.parse(localStorage.getItem(SAVE_KEY)); if(s&&s.flags) return s; }catch(e){} return null; }
function clearSave(){ try{ localStorage.removeItem(SAVE_KEY); }catch(e){} }

/* ============================== audio ============================== */
const Au = {
  ctx:null, master:null, muted:false, padTimer:0, chord:0, sirenGain:null, snoreOn:false,
  init(){ if(this.ctx) return; try{
    this.ctx = new (window.AudioContext||window.webkitAudioContext)();
    this.master = this.ctx.createGain(); this.master.gain.value = this.muted?0:0.9;
    this.master.connect(this.ctx.destination);
    // waves: looping filtered noise with slow swell
    const nb=this.ctx.createBuffer(1,this.ctx.sampleRate*2,this.ctx.sampleRate), d=nb.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=Math.random()*2-1;
    const src=this.ctx.createBufferSource(); src.buffer=nb; src.loop=true;
    const lp=this.ctx.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=420;
    const g=this.ctx.createGain(); g.gain.value=0.06;
    const lfo=this.ctx.createOscillator(); lfo.frequency.value=0.09;
    const lg=this.ctx.createGain(); lg.gain.value=0.035; lfo.connect(lg); lg.connect(g.gain);
    src.connect(lp); lp.connect(g); g.connect(this.master); src.start(); lfo.start();
  }catch(e){} },
  now(){ return this.ctx?this.ctx.currentTime:0; },
  tone(f0,f1,dur,type,vol,when=0){ if(!this.ctx)return; const t=this.now()+when;
    const o=this.ctx.createOscillator(), g=this.ctx.createGain(); o.type=type;
    o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(Math.max(1,f1),t+dur);
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(vol,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t+dur+0.05); },
  pluck(){ this.tone(rand(520,780),rand(780,1040),0.22,'triangle',0.16); },
  chime(){ [523,659,784].forEach((f,i)=>this.tone(f,f*1.01,0.5,'sine',0.14,i*0.11)); },
  fanfare(){ [392,523,659,784].forEach((f,i)=>this.tone(f,f,0.6,'triangle',0.16,i*0.14)); },
  roar(){ this.tone(120,38,1.1,'sawtooth',0.34); this.tone(90,30,1.2,'square',0.2,0.06); },
  gulp(){ this.tone(300,90,0.16,'sine',0.2); this.tone(240,70,0.16,'sine',0.2,0.24); this.tone(200,60,0.2,'sine',0.2,0.5); },
  splash(big=1){ if(!this.ctx)return; const t=this.now();
    const n=this.ctx.createBufferSource(), b=this.ctx.createBuffer(1,this.ctx.sampleRate*0.4,this.ctx.sampleRate), d=b.getChannelData(0);
    for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1)*(1-i/d.length);
    n.buffer=b; const f=this.ctx.createBiquadFilter(); f.type='lowpass'; f.frequency.value=900*big;
    const g=this.ctx.createGain(); g.gain.value=0.22*big; n.connect(f); f.connect(g); g.connect(this.master); n.start(t); },
  gull(){ const n=2+(Math.random()<0.5?1:0); for(let i=0;i<n;i++) this.tone(rand(1150,1400),rand(650,800),0.16,'sine',0.05,i*0.22); },
  pad(){ if(!this.ctx)return; const CH=[[261.6,329.6,392],[220,261.6,329.6],[174.6,220,349.2],[196,246.9,392]];
    const c=CH[this.chord++%CH.length]; this.chord%=CH.length;
    c.forEach(f=>{ const t=this.now(); const o=this.ctx.createOscillator(),g=this.ctx.createGain();
      o.type='triangle'; o.frequency.value=f*0.5;
      g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(0.035,t+2.2);
      g.gain.linearRampToValueAtTime(0.0001,t+7.5); o.connect(g); g.connect(this.master); o.start(t); o.stop(t+7.6); }); },
  snore(on){ if(!this.ctx||on===this.snoreOn)return; this.snoreOn=on;
    if(on){ const loop=()=>{ if(!this.snoreOn)return; this.tone(75,55,0.7,'sawtooth',0.08); this.tone(60,90,0.5,'sawtooth',0.05,0.9); this._sn=setTimeout(loop,1600); }; loop(); }
    else clearTimeout(this._sn); },
  siren(on){ if(!this.ctx)return;
    if(on&&!this.sirenGain){ const o1=this.ctx.createOscillator(),o2=this.ctx.createOscillator(),g=this.ctx.createGain();
      o1.type='sine';o2.type='sine';o1.frequency.value=587;o2.frequency.value=590;
      const lfo=this.ctx.createOscillator(),lg=this.ctx.createGain(); lfo.frequency.value=0.35; lg.gain.value=110;
      lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      g.gain.value=0.0001; g.gain.linearRampToValueAtTime(0.05,this.now()+1.5);
      o1.connect(g);o2.connect(g);g.connect(this.master); o1.start();o2.start();lfo.start();
      this.sirenGain={o1,o2,lfo,g}; }
    else if(!on&&this.sirenGain){ const s=this.sirenGain; this.sirenGain=null;
      try{ s.g.gain.linearRampToValueAtTime(0.0001,this.now()+0.8);
        setTimeout(()=>{try{s.o1.stop();s.o2.stop();s.lfo.stop();}catch(e){}},900);}catch(e){} } },
};

/* ============================== input ============================== */
const keys={}; let joy={on:false,id:-1,ox:0,oy:0,x:0,y:0};
let pinchD=0;
addEventListener('keydown',e=>{
  if([' ','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)) e.preventDefault();
  keys[e.key.toLowerCase()]=1;
  if(e.key==='e'||e.key==='E'||e.key==='Enter'||e.key===' '){ if(dlgOpen){ advDlg(); } else if(promptIt) doInteract(); }
  if(e.key==='m'||e.key==='M') toggleMute();
  if(e.key==='Escape'){ $('help').classList.add('hidden'); }
});
addEventListener('keyup',e=>{ keys[e.key.toLowerCase()]=0; });
canvas.addEventListener('contextmenu',e=>e.preventDefault());
const joyEl=$('joy'), knobEl=$('knob');
canvas.addEventListener('pointerdown',e=>{
  if(state!=='play') return;
  if(e.clientX<innerWidth*0.5 && !joy.on){ joy={on:true,id:e.pointerId,ox:e.clientX,oy:e.clientY,x:0,y:0};
    joyEl.style.left=(e.clientX-64)+'px'; joyEl.style.top=(e.clientY-64)+'px'; joyEl.classList.add('on'); }
}, {passive:true});
addEventListener('pointermove',e=>{
  if(joy.on&&e.pointerId===joy.id){ const dx=e.clientX-joy.ox, dy=e.clientY-joy.oy, l=Math.hypot(dx,dy), m=Math.min(l,52);
    const a=Math.atan2(dy,dx); joy.x=Math.cos(a)*m/52; joy.y=Math.sin(a)*m/52;
    knobEl.style.transform=`translate(${Math.cos(a)*m}px,${Math.sin(a)*m}px)`; }
}, {passive:true});
function joyEnd(e){ if(joy.on&&e.pointerId===joy.id){ joy={on:false,id:-1,ox:0,oy:0,x:0,y:0}; joyEl.classList.remove('on'); knobEl.style.transform='translate(0,0)'; } }
addEventListener('pointerup',joyEnd,{passive:true}); addEventListener('pointercancel',joyEnd,{passive:true});
addEventListener('wheel',e=>{ camH=clamp(camH+e.deltaY*0.01,9,24); },{passive:true});
addEventListener('touchmove',e=>{ if(e.touches.length===2){ const d=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
  if(pinchD>0) camH=clamp(camH-(d-pinchD)*0.03,9,24); pinchD=d; } },{passive:true});
addEventListener('touchend',()=>{ pinchD=0; },{passive:true});
function moveInput(){ let x=0,y=0;
  if(keys['w']||keys['arrowup'])y-=1; if(keys['s']||keys['arrowdown'])y+=1;
  if(keys['a']||keys['arrowleft'])x-=1; if(keys['d']||keys['arrowright'])x+=1;
  x+=joy.x; y+=joy.y; let l=Math.hypot(x,y);
  if(l<0.16){ x=0;y=0;l=0; }                    // deadzone: kills touch-joystick jitter
  else if(l>1){x/=l;y/=l;} return {x,y};
}

/* ============================== sky, sun, clouds ============================== */
const hemi=new THREE.HemisphereLight(0xbfe3ff,0x8a9a6a,0.75); scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff3d6,1.15); sun.castShadow=true;
sun.shadow.mapSize.set(isTouch?1024:2048,isTouch?1024:2048);
sun.shadow.camera.left=-45;sun.shadow.camera.right=45;sun.shadow.camera.top=45;sun.shadow.camera.bottom=-45;
sun.shadow.camera.near=1;sun.shadow.camera.far=260; sun.shadow.bias=-0.0006;
scene.add(sun); scene.add(sun.target);
const lantern=new THREE.PointLight(0xffb45e,0,26,2); lantern.position.set(-9.4,4.6,33.5); scene.add(lantern);

const skyMat=new THREE.ShaderMaterial({ side:THREE.BackSide, depthWrite:false, fog:false,
  uniforms:{ uTop:{value:new THREE.Color(0x2f6fb2)}, uMid:{value:new THREE.Color(0x7fb8dd)},
    uBot:{value:new THREE.Color(0xcfe3ec)}, uSunDir:{value:V3(0,1,0)}, uSunCol:{value:new THREE.Color(0xfff3d6)} },
  vertexShader:`varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader:`varying vec3 vDir; uniform vec3 uTop,uMid,uBot,uSunCol; uniform vec3 uSunDir;
    void main(){ float h=vDir.y; vec3 c=mix(uBot,uMid,smoothstep(-0.10,0.14,h)); c=mix(c,uTop,smoothstep(0.14,0.6,h));
      float d=dot(normalize(vDir),normalize(uSunDir));
      c+=uSunCol*(smoothstep(0.9992,0.9997,d)*1.4 + pow(max(d,0.0),160.0)*0.5);
      gl_FragColor=vec4(c,1.0); }`});
const skyMesh=new THREE.Mesh(new THREE.SphereGeometry(700,24,16),skyMat); skyMesh.frustumCulled=false; scene.add(skyMesh);

function cloudTexture(){ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d');
  for(const [cx,cy,r] of [[64,74,40],[40,80,26],[90,82,28],[58,60,24],[78,64,20]]){
    const g=x.createRadialGradient(cx,cy,2,cx,cy,r); g.addColorStop(0,'rgba(255,255,255,0.95)'); g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g; x.beginPath(); x.arc(cx,cy,r,0,7); x.fill(); }
  const t=new THREE.CanvasTexture(c); return t; }
const cloudTex=cloudTexture(); const clouds=[];
for(let i=0;i<10;i++){ const op=rand(0.5,0.8);
  const m=new THREE.SpriteMaterial({map:cloudTex,transparent:true,opacity:op,fog:false,depthWrite:false});
  const s=new THREE.Sprite(m); s.scale.set(rand(40,80),rand(16,26),1); s.userData.baseOp=op;
  s.position.set(rand(-380,380),rand(46,86),rand(-380,380)); scene.add(s); clouds.push(s); }

const starGeo=new THREE.BufferGeometry(); { const p=[]; for(let i=0;i<320;i++){ const a=rand(Math.PI*2),e=rand(0.12,1.4),r=640;
  p.push(Math.cos(a)*Math.cos(e)*r, Math.sin(e)*r, Math.sin(a)*Math.cos(e)*r); } starGeo.setAttribute('position',new THREE.Float32BufferAttribute(p,3)); }
const starMat=new THREE.PointsMaterial({color:0xffffff,size:2.2,sizeAttenuation:false,transparent:true,opacity:0,fog:false,depthWrite:false});
scene.add(new THREE.Points(starGeo,starMat));

/* ============================== water ============================== */
// GLSL copy of heightAt() generated from ISLANDS/FLATS so shore foam & depth
// tint always match the real terrain. Vertex formula MUST match waveY().
const terrGLSL=(()=>{ const f=v=>v.toFixed(4);
  let s=`float n2(vec2 p){ return sin(p.x*0.11+sin(p.y*0.13)*2.1)*0.5 + sin(p.y*0.09+sin(p.x*0.07)*1.7)*0.5; }
float terrainH(vec2 p){ float h=0.0; float d; float b; float n;\n`;
  for(const I of ISLANDS)
    s+=`d=distance(p,vec2(${f(I.x)},${f(I.z)}))/${f(I.r)};
if(d<1.0){ b=pow(cos(d*1.5707963),1.6); n=0.72+0.28*n2(p*0.6+vec2(${f(I.seed*17.3)},${f(I.seed*31.7)})); h=max(h,${f(I.h)}*b*n); }\n`;
  s+=`h-=1.2;\n`;
  for(const F of FLATS)
    s+=`d=distance(p,vec2(${f(F.x)},${f(F.z)}))/${f(F.r)};
if(d<1.0){ float k=clamp((d-0.35)/0.65,0.0,1.0); k=k*k*(3.0-2.0*k); h=${f(F.h)}*(1.0-k)+h*k; }\n`;
  return s+`return h; }\n`; })();
const waterMat=new THREE.ShaderMaterial({ transparent:true, fog:false,
  uniforms:{ uT:{value:0}, uDeep:{value:new THREE.Color(0x14608f)}, uShal:{value:new THREE.Color(0x4fb3c9)},
    uSunDir:{value:V3(0,1,0)}, uSunCol:{value:new THREE.Color(0xfff3d6)}, uGlint:{value:1.0} },
  vertexShader:`uniform float uT; varying vec3 vN; varying vec3 vW;
    float wav(vec2 p){ return sin(p.x*0.08+uT*1.1)*0.28 + sin(p.y*0.06-uT*0.9+1.3)*0.22 + sin((p.x+p.y)*0.045+uT*0.7)*0.18; }
    void main(){ vec3 p=position; float y=wav(p.xz); p.y+=y;
      float e=0.6; float hx=wav(p.xz+vec2(e,0.0))-y; float hz=wav(p.xz+vec2(0.0,e))-y;
      vN=normalize(vec3(-hx/e,1.0,-hz/e)); vW=p;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
  fragmentShader:`varying vec3 vN; varying vec3 vW; uniform vec3 uDeep,uShal,uSunCol,uSunDir; uniform float uGlint,uT;
    `+terrGLSL+`
    void main(){ vec3 V=normalize(cameraPosition-vW); vec3 N=normalize(vN);
      float fr=pow(1.0-max(dot(V,N),0.0),2.0);
      float th=terrainH(vW.xz);
      float sh=1.0-smoothstep(0.12,1.0,-th);                        // 1 at shore, 0 in deep sea
      vec3 c=mix(uDeep,uShal,clamp(sh*0.8+fr*0.35+0.06,0.0,1.0));
      vec3 R=reflect(-normalize(uSunDir),N);
      c+=uSunCol*pow(max(dot(R,V),0.0),90.0)*uGlint;
      // thin, broken surf lines hugging the waterline
      float band=smoothstep(-0.45,-0.06,th)*(1.0-smoothstep(0.12,0.4,th));
      float tex=0.5+0.5*sin(th*30.0-uT*1.7+n2(vW.xz*2.6)*2.6);
      float foam=band*smoothstep(0.42,0.92,tex);
      c=mix(c,vec3(0.93,0.97,1.0),foam*0.75);
      float alpha=max(mix(0.94,0.62,sh),foam*0.85);
      gl_FragColor=vec4(c,alpha); }`});
{ const g=new THREE.PlaneGeometry(1100,1100,120,120); g.rotateX(-Math.PI/2);
  const w=new THREE.Mesh(g,waterMat); w.position.y=0; scene.add(w); }

/* ============================== terrain ============================== */
const terrainMat=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
function terrainColor(h,slope,x,z){
  const j=noise2(x*2.1,z*2.1)*0.045;
  let c=new THREE.Color();
  if(h<0.42) c.setHex(0xecd9a0);                                  // sand
  else if(h<1.1) c.setHex(0xbcd07e).lerp(new THREE.Color(0x8fca66),clamp((h-0.42)/0.7,0,1));
  else if(h<4.5) c.setHex(0x7cc25e);                              // vibrant grass
  else c.setHex(0x5da854);
  if(slope>0.62||h>6.4) c.lerp(new THREE.Color(0x9a9284),clamp((slope-0.5)*1.6,0,0.85)); // rock
  c.offsetHSL(0,0,j); return c;
}
for(let ii=0;ii<ISLANDS.length;ii++){
  const I=ISLANDS[ii], size=I.r*2.5, seg=Math.max(36,Math.floor(I.r*1.1));
  const g=new THREE.PlaneGeometry(size,size,seg,seg); g.rotateX(-Math.PI/2);
  const pos=g.attributes.position, col=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)+I.x, z=pos.getZ(i)+I.z;
    let h=Math.max(heightAt(x,z),-2.6);
    pos.setY(i,h);
    const e=0.9, sx=(heightAt(x+e,z)-heightAt(x-e,z))/(2*e), sz=(heightAt(x,z+e)-heightAt(x,z-e))/(2*e);
    const sl=Math.hypot(sx,sz); const c=terrainColor(h,sl,x,z); col.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3)); g.computeVertexNormals();
  const m=new THREE.Mesh(g,terrainMat); m.position.set(I.x,0,I.z); m.receiveShadow=true; scene.add(m);
}

/* merged-static-geometry helper: parts=[{geo, x,y,z, rx,ry,rz, sx,sy,sz, color}] */
function mergeParts(parts){
  const P=[],N=[],C=[];
  for(const p of parts){
    const g=(p.geo.index?p.geo.toNonIndexed():p.geo.clone());
    const m=new THREE.Matrix4().compose(
      V3(p.x||0,p.y||0,p.z||0),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx||0,p.ry||0,p.rz||0)),
      V3(p.sx??1,p.sy??1,p.sz??1));
    g.applyMatrix4(m);
    P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array);
    const c=new THREE.Color(p.color); const n=g.attributes.position.count;
    for(let i=0;i<n;i++) C.push(c.r,c.g,c.b);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  geo.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3));
  return geo;
}
const vegMat=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true});
function addMerged(parts,shadow=true){ if(!parts.length)return null;
  const m=new THREE.Mesh(mergeParts(parts),vegMat); m.castShadow=shadow; m.receiveShadow=true; scene.add(m); return m; }

/* ============================== collision ============================== */
// static circle & box colliders, registered as props are generated
const colCircles=[], colBoxes=[];
function addColC(x,z,r){ colCircles.push({x,z,r}); }
function addColB(x0,x1,z0,z1,fence=false){ colBoxes.push({x0,x1,z0,z1,fence}); }
function resolveCollide(px,pz,pr,skipFence=false){
  for(const c of colCircles){ const dx=px-c.x, dz=pz-c.z, rr=c.r+pr;
    if(dx>rr||dx<-rr||dz>rr||dz<-rr) continue;
    const d=Math.hypot(dx,dz);
    if(d<rr){ if(d<1e-4){ px+=rr; } else { const k=(rr-d)/d; px+=dx*k; pz+=dz*k; } } }
  for(const b of colBoxes){ if(skipFence&&b.fence) continue;
    const x0=b.x0-pr,x1=b.x1+pr,z0=b.z0-pr,z1=b.z1+pr;
    if(px>x0&&px<x1&&pz>z0&&pz<z1){
      const dl=px-x0,dr=x1-px,dn=pz-z0,ds=z1-pz, m=Math.min(dl,dr,dn,ds);
      if(m===dl)px=x0; else if(m===dr)px=x1; else if(m===dn)pz=z0; else pz=z1; } }
  return [px,pz];
}
function pushOut(p,cx,cz,rr){ const dx=p[0]-cx, dz=p[1]-cz, d=Math.hypot(dx,dz);
  if(d<rr&&d>1e-4){ const k=(rr-d)/d; p[0]+=dx*k; p[1]+=dz*k; } }

/* vegetation + rocks per island */
const CYL=(rt,rb,h,s=6)=>new THREE.CylinderGeometry(rt,rb,h,s);
const SPH=(r,d=1)=>new THREE.IcosahedronGeometry(r,d);
const CONE=(r,h,s=6)=>new THREE.ConeGeometry(r,h,s);
const BOX=(x,y,z)=>new THREE.BoxGeometry(x,y,z);
for(let ii=0;ii<ISLANDS.length;ii++){
  const I=ISLANDS[ii], parts=[], rocks=[], flowers=[];
  const nTree=Math.floor(I.r*0.9);
  for(let i=0;i<nTree;i++){
    const a=rand(Math.PI*2), rr=rand(0.25,0.85)*I.r, x=I.x+Math.cos(a)*rr, z=I.z+Math.sin(a)*rr;
    const h=heightAt(x,z); if(h<1.3||h>I.h*0.82) continue;
    let nearFlat=false; for(const F of FLATS){ if(Math.hypot(x-F.x,z-F.z)<F.r*0.85) nearFlat=true; }
    if(nearFlat) continue;
    const s=rand(0.8,1.4);
    addColC(x,z,0.5*s);
    if(Math.random()<0.55){ // cypress
      parts.push({geo:CYL(0.10*s,0.14*s,0.9*s),x,y:h+0.4*s,z,color:0x7a5230});
      parts.push({geo:CONE(0.55*s,2.4*s,7),x,y:h+2.0*s,z,color:0x2e7d46});
      parts.push({geo:CONE(0.38*s,1.5*s,7),x,y:h+3.1*s,z,color:0x35924f});
    } else { // olive
      parts.push({geo:CYL(0.14*s,0.2*s,1.1*s),x,y:h+0.5*s,z,rz:rand(-0.15,0.15),color:0x8a6544});
      parts.push({geo:SPH(0.85*s,1),x,y:h+1.6*s,z,sy:0.8,color:0x6fae5c});
      parts.push({geo:SPH(0.5*s,1),x:x+0.5*s,y:h+1.3*s,z:z+0.2*s,color:0x83bd6a});
    }
  }
  for(let i=0;i<I.r*0.5;i++){ const a=rand(Math.PI*2),rr=rand(0.3,0.95)*I.r,x=I.x+Math.cos(a)*rr,z=I.z+Math.sin(a)*rr;
    const h=heightAt(x,z); if(h<0.5)continue; const s=rand(0.3,1.1);
    if(s>0.45) addColC(x,z,s*0.8);
    rocks.push({geo:SPH(s,0),x,y:h+s*0.3,z,ry:rand(3),color:0x9a948a}); }
  for(let i=0;i<I.r*1.6;i++){ const a=rand(Math.PI*2),rr=rand(0.15,0.92)*I.r,x=I.x+Math.cos(a)*rr,z=I.z+Math.sin(a)*rr;
    const h=heightAt(x,z); if(h<0.6||h>5.5)continue;
    const gc=[0x8fca66,0x7cc25e,0x9ed474][Math.floor(rand(3))];
    flowers.push({geo:CONE(0.16,0.42,4),x,y:h+0.18,z,ry:rand(3),color:gc}); }
  for(let i=0;i<I.r*1.2;i++){ const a=rand(Math.PI*2),rr=rand(0.2,0.9)*I.r,x=I.x+Math.cos(a)*rr,z=I.z+Math.sin(a)*rr;
    const h=heightAt(x,z); if(h<0.9||h>5.5)continue;
    const col=[0xff7eb6,0xffd166,0xff8c69,0xc792ff,0xfff3f0][Math.floor(rand(5))];
    flowers.push({geo:CYL(0.02,0.02,0.35),x,y:h+0.17,z,color:0x3f8f4a});
    flowers.push({geo:SPH(0.09,0),x,y:h+0.38,z,color:col}); }
  addMerged(parts); addMerged(rocks); addMerged(flowers,false);
}

/* ============================== farmstead (Ithaca) ============================== */
{
  const parts=[];
  // Ευμαίος hut
  parts.push({geo:BOX(5.4,3,4.4),x:-14,y:heightAt(-14,30)+1.5,z:30,color:0xf3ead6});
  parts.push({geo:BOX(6.2,0.5,5.2),x:-14,y:heightAt(-14,30)+3.2,z:30,color:0xc96f4a});
  parts.push({geo:BOX(1.2,2,0.3),x:-14,y:heightAt(-14,30)+1,z:32.25,color:0x4a6fa5});
  parts.push({geo:BOX(0.9,0.9,0.2),x:-12.4,y:heightAt(-14,30)+1.8,z:32.25,color:0x87b5d9});
  // Πηνελόπη house (bigger, white+blue)
  parts.push({geo:BOX(7,3.6,5.6),x:12,y:heightAt(12,29)+1.8,z:29,color:0xf7f2e4});
  parts.push({geo:BOX(7.8,0.6,6.4),x:12,y:heightAt(12,29)+3.9,z:29,color:0x3f6fa8});
  parts.push({geo:BOX(1.4,2.4,0.3),x:12,y:heightAt(12,29)+1.2,z:31.85,color:0x2e5a8a});
  parts.push({geo:BOX(1,1,0.2),x:9.8,y:heightAt(12,29)+2.1,z:31.85,color:0x9cc8e8});
  parts.push({geo:BOX(1,1,0.2),x:14.2,y:heightAt(12,29)+2.1,z:31.85,color:0x9cc8e8});
  parts.push({geo:CYL(0.3,0.3,1.4),x:14.6,y:heightAt(12,29)+4.6,z:27.6,color:0xcf8352});
  // lantern post
  parts.push({geo:CYL(0.08,0.1,2.6),x:-9.4,y:heightAt(-9,33)+1.3,z:33.5,color:0x6b4a2e});
  // Athena olive tree (big, glowing-ish)
  parts.push({geo:CYL(0.35,0.5,2.6),x:-6,y:heightAt(-6,44)+1.3,z:44,color:0x8a6544});
  parts.push({geo:SPH(2.3,1),x:-6,y:heightAt(-6,44)+3.8,z:44,sy:0.85,color:0x7fb35f});
  parts.push({geo:SPH(1.3,1),x:-4.4,y:heightAt(-6,44)+3.1,z:44.6,color:0x93c873});
  addMerged(parts);
  // lamp glow mesh
  const lamp=new THREE.Mesh(SPH(0.22,1),new THREE.MeshBasicMaterial({color:0xffd9a0}));
  lamp.position.set(-9.4,heightAt(-9,33)+2.75,33.5); scene.add(lamp);
  // sheep pen fence (Ευμαίος)
  const fence=[]; const px=-15,pz=37;
  for(let i=0;i<=6;i++){ const x=px-6+i*2;
    if(Math.abs(x-px)>1.2){ fence.push({geo:CYL(0.09,0.11,1.1),x,y:heightAt(x,pz-5)+0.5,z:pz-5,color:0x8a6544});
      fence.push({geo:CYL(0.09,0.11,1.1),x,y:heightAt(x,pz+5)+0.5,z:pz+5,color:0x8a6544}); } }
  for(let i=1;i<=4;i++){ const z=pz-5+i*2;
    fence.push({geo:CYL(0.09,0.11,1.1),x:px-6,y:heightAt(px-6,z)+0.5,z,color:0x8a6544});
    if(Math.abs(z-pz)>1.2) fence.push({geo:CYL(0.09,0.11,1.1),x:px+6,y:heightAt(px+6,z)+0.5,z,color:0x8a6544}); }
  // north/south/west rails solid; the east side (facing the farm) has an open gate
  for(const zz of [pz-5,pz+5]){
    fence.push({geo:BOX(12,0.12,0.12),x:px,y:heightAt(px,zz)+0.85,z:zz,color:0xa37650});
    addColB(px-6.1,px+6.1,zz-0.18,zz+0.18,true); }
  fence.push({geo:BOX(0.12,0.12,10),x:px-6,y:heightAt(px-6,pz)+0.85,z:pz,color:0xa37650});
  addColB(px-6.18,px-5.82,pz-5,pz+5,true);
  for(const sz of [-1,1]){ const rz=pz+sz*3.65;
    fence.push({geo:BOX(0.12,0.12,2.7),x:px+6,y:heightAt(px+6,rz)+0.85,z:rz,color:0xa37650});
    addColB(px+5.82,px+6.18,rz-1.35,rz+1.35,true); }
  addMerged(fence);
  // solid props: houses, olive tree trunk, lantern post
  addColB(-16.7,-11.3,27.8,32.2);   // καλύβα Ευμαίου
  addColB(8.5,15.5,26.2,31.8);      // σπίτι Πηνελόπης
  addColC(-6,44,0.9); addColC(-9.4,33.5,0.3);
  // dock planks into the sea
  const dock=[];
  for(let z=42;z<=57;z+=1.2) dock.push({geo:BOX(3.2,0.18,1.05),x:0,y:0.62,z,color:0xa37650});
  for(const z of [44,50,56]) for(const x of [-1.4,1.4]) dock.push({geo:CYL(0.14,0.16,2.2),x,y:-0.2,z,color:0x7a5230});
  addMerged(dock);
}
const PEN_C={x:-15,z:37,r:6};
function groundAt(x,z){ // terrain or dock deck
  let g=heightAt(x,z);
  if(x>-1.7&&x<1.7&&z>41.5&&z<57.5) g=Math.max(g,0.72);
  return g;
}

/* ============================== Cyclops grotto & props ============================== */
const GROTTO={x:150,z:-60}, CAMP={x:151,z:-48}, WINE={x:145.5,z:-62.5}, SPEN={x:157,z:-64};
{
  const parts=[];
  // horseshoe of dark cliffs around the grotto (opening to the south)
  for(let i=0;i<9;i++){ const a=Math.PI*(0.15+0.7*i/9); const x=GROTTO.x+Math.cos(a)*13, z=GROTTO.z-Math.sin(a)*13+4;
    const h=heightAt(x,z), s=rand(2.6,4.2);
    addColC(x,z,s*0.75);
    parts.push({geo:SPH(s,0),x,y:h+s*0.5,z,ry:rand(3),color:0x6f6a63}); }
  // cave mouth: dark disc backdrop
  // wine barrel
  parts.push({geo:CYL(0.7,0.8,1.4,10),x:WINE.x,y:heightAt(WINE.x,WINE.z)+0.7,z:WINE.z,color:0x7a4a2e});
  parts.push({geo:CYL(0.72,0.72,0.16,10),x:WINE.x,y:heightAt(WINE.x,WINE.z)+0.75,z:WINE.z,color:0x4a2e1c});
  // campfire
  parts.push({geo:CYL(0.9,1.1,0.3,8),x:CAMP.x,y:heightAt(CAMP.x,CAMP.z)+0.15,z:CAMP.z,color:0x5a554e});
  // sailor pen (logs)
  for(let i=0;i<5;i++){ const x=SPEN.x-2.4+i*1.2;
    parts.push({geo:CYL(0.12,0.14,1.5),x,y:heightAt(x,SPEN.z-1.8)+0.7,z:SPEN.z-1.8,color:0x8a6544});
    parts.push({geo:CYL(0.12,0.14,1.5),x,y:heightAt(x,SPEN.z+1.8)+0.7,z:SPEN.z+1.8,color:0x8a6544}); }
  addColC(WINE.x,WINE.z,1.0); addColC(CAMP.x,CAMP.z,1.2);
  addColB(SPEN.x-2.6,SPEN.x+2.6,SPEN.z-1.95,SPEN.z-1.65);
  addColB(SPEN.x-2.6,SPEN.x+2.6,SPEN.z+1.65,SPEN.z+1.95);
  addMerged(parts);
  const cave=new THREE.Mesh(new THREE.CircleGeometry(4.2,20),new THREE.MeshBasicMaterial({color:0x0a0d12}));
  cave.position.set(GROTTO.x,heightAt(GROTTO.x,GROTTO.z-9)+3.4,GROTTO.z-11.5); scene.add(cave);
}
const fireLight=new THREE.PointLight(0xff8c4a,1.2,18,2); fireLight.position.set(CAMP.x,heightAt(CAMP.x,CAMP.z)+1.2,CAMP.z); scene.add(fireLight);
// campfire flames (additive cones, flicker in update)
const flameMat=new THREE.MeshBasicMaterial({color:0xff9a3d,transparent:true,opacity:0.85,blending:THREE.AdditiveBlending,depthWrite:false});
const flame=new THREE.Mesh(CONE(0.45,1.1,7),flameMat);
flame.position.set(CAMP.x,heightAt(CAMP.x,CAMP.z)+0.8,CAMP.z); scene.add(flame);
const flameCore=new THREE.Mesh(CONE(0.22,0.7,6),new THREE.MeshBasicMaterial({color:0xffe9a8,transparent:true,opacity:0.9,blending:THREE.AdditiveBlending,depthWrite:false}));
flameCore.position.set(CAMP.x,heightAt(CAMP.x,CAMP.z)+0.62,CAMP.z); scene.add(flameCore);

/* Siren rocks: sirens placed later (characters) */

/* ============================== character factory ============================== */
const skinMat=new THREE.MeshLambertMaterial({color:0xe8b98a,flatShading:true});
function makeHuman({tunic=0xf3e2c8,skin=0xe8b98a,hair=0x5a4030,h=1,beard=null,dress=false,staff=false,laurel=false,gold=false}){
  const g=new THREE.Group(); const parts=[];
  const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const body=new THREE.Mesh(dress?CONE(0.42*h,1.15*h,8):CYL(0.30*h,0.40*h,0.9*h,8),M(tunic));
  body.position.y=(dress?0.58:0.75)*h; body.castShadow=true; g.add(body);
  const belt=new THREE.Mesh(new THREE.TorusGeometry(0.31*h,0.05*h,6,10),M(gold?0xd9a13b:0x6b4a2e));
  belt.rotation.x=Math.PI/2; belt.position.y=0.85*h; g.add(belt);
  const head=new THREE.Mesh(SPH(0.34*h,1),M(skin)); head.position.y=(dress?1.42:1.5)*h; head.castShadow=true; g.add(head);
  const eyeM=new THREE.MeshBasicMaterial({color:0x241a12});
  const ey1=new THREE.Mesh(SPH(0.05*h,0),eyeM); ey1.position.set(-0.12*h,(dress?1.47:1.55)*h,0.31*h); g.add(ey1);
  const ey2=ey1.clone(); ey2.position.x=0.12*h; g.add(ey2);
  const hairM=new THREE.Mesh(SPH(0.36*h,1),M(hair)); hairM.position.set(0,(dress?1.5:1.58)*h,-0.06*h); hairM.scale.set(1,0.75,1); g.add(hairM);
  if(beard){ const b=new THREE.Mesh(SPH(0.2*h,1),M(beard)); b.position.set(0,1.38*h,0.22*h); b.scale.set(1.1,0.8,0.9); g.add(b); }
  if(laurel){ const l=new THREE.Mesh(new THREE.TorusGeometry(0.3*h,0.045*h,6,12),M(0x5da854)); l.rotation.x=Math.PI/2.3; l.position.y=1.72*h; g.add(l); }
  const legM=M(0x6b4a2e);
  const l1=new THREE.Mesh(CYL(0.09*h,0.1*h,0.5*h),legM); l1.position.set(-0.14*h,0.25*h,0); g.add(l1);
  const l2=l1.clone(); l2.position.x=0.14*h; g.add(l2);
  const a1=new THREE.Mesh(CYL(0.07*h,0.08*h,0.55*h),M(skin)); a1.position.set(-0.4*h,1.0*h,0); g.add(a1);
  const a2=a1.clone(); a2.position.x=0.4*h; g.add(a2);
  if(staff){ const s=new THREE.Mesh(CYL(0.04*h,0.05*h,1.7*h),M(0x7a5230)); s.position.set(0.5*h,0.9*h,0.1*h); s.rotation.z=0.12; g.add(s); }
  g.userData={head,body,a1,a2,l1,l2};
  return g;
}
function walkAnim(g,ph,amt=1){ const u=g.userData;
  u.l1.rotation.x=Math.sin(ph)*0.7*amt; u.l2.rotation.x=-Math.sin(ph)*0.7*amt;
  u.a1.rotation.x=-Math.sin(ph)*0.5*amt; u.a2.rotation.x=Math.sin(ph)*0.5*amt;
  u.body.position.y=(u.body.geometry.type==='ConeGeometry'?0.58:0.75)+Math.abs(Math.sin(ph))*0.05*amt;
}

/* player — Οδυσσέας */
const player={ x:0,z:47,y:0,heading:Math.PI,speed:0,walkPh:0,island:0,
  group:makeHuman({tunic:0x3f8f8a,skin:0xe8b98a,hair:0x4a3220,beard:0x4a3220,laurel:true}) };
scene.add(player.group);
player.group.traverse(o=>{o.castShadow=true;});

/* NPCs */
const npcs={};
function addNPC(id,x,z,human,face=0){ const g=makeHuman(human); g.position.set(x,groundAt(x,z),z); g.rotation.y=face;
  g.traverse(o=>{o.castShadow=true;}); scene.add(g); npcs[id]={g,x,z,bob:rand(9)}; return npcs[id]; }
addNPC('eumaeus',-13,33.5,{tunic:0xa37650,skin:0xd9a97e,hair:0x6e5f4d,beard:0x8a8274,staff:true},0.6);
addNPC('athena',-6,47,{tunic:0xf3ead6,skin:0xf0c9a0,hair:0xd9a13b,dress:true,gold:true},2.6);
addNPC('penelope',10,32.5,{tunic:0x7fb3c9,skin:0xf0c9a0,hair:0x3a2a1a,dress:true},-2.4);
// owl on Athena's shoulder
{ const owl=new THREE.Group();
  const b=new THREE.Mesh(SPH(0.16,1),new THREE.MeshLambertMaterial({color:0xb8a98f,flatShading:true})); owl.add(b);
  const e1=new THREE.Mesh(SPH(0.045,0),new THREE.MeshBasicMaterial({color:0x222})); e1.position.set(-0.06,0.06,0.13); owl.add(e1);
  const e2=e1.clone(); e2.position.x=0.06; owl.add(e2);
  owl.position.set(0.42,1.62,0.1); npcs.athena.g.add(owl); npcs.athena.owl=owl; }

/* sailors (captured on Cyclops island) */
const sailors=[
  { g:makeHuman({tunic:0x4a6fa5,skin:0xd9a97e,hair:0x3a2a1a}), x:SPEN.x-1, z:SPEN.z, freed:false, home:V3(147,-1,-16) },
  { g:makeHuman({tunic:0xc9853f,skin:0xe8b98a,hair:0x222,beard:0x222}, ), x:SPEN.x+1, z:SPEN.z+0.5, freed:false, home:V3(153,-1,-17) },
];
for(const s of sailors){ s.g.position.set(s.x,heightAt(s.x,s.z),s.z); s.g.rotation.y=Math.PI; s.g.scale.setScalar(0.95);
  s.g.traverse(o=>{o.castShadow=true;}); scene.add(s.g); }

/* sheep (quest) */
const SPECIES_GR={sheep:'προβατάκι'};
const sheepList=[];
function makeSheep(){ const g=new THREE.Group();
  const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const body=new THREE.Mesh(SPH(0.55,1),M(0xf2ede2)); body.scale.set(1.15,0.9,0.85); body.position.y=0.55; g.add(body);
  const head=new THREE.Mesh(BOX(0.3,0.28,0.34),M(0x4a3f35)); head.position.set(0,0.72,0.5); g.add(head);
  const e1=new THREE.Mesh(BOX(0.1,0.06,0.14),M(0x4a3f35)); e1.position.set(-0.2,0.8,0.48); g.add(e1);
  const e2=e1.clone(); e2.position.x=0.2; g.add(e2);
  const tail=new THREE.Mesh(SPH(0.12,0),M(0xf2ede2)); tail.position.set(0,0.6,-0.48); g.add(tail);
  for(const [lx,lz] of [[-0.25,0.25],[0.25,0.25],[-0.25,-0.25],[0.25,-0.25]]){
    const l=new THREE.Mesh(CYL(0.05,0.06,0.4),M(0x4a3f35)); l.position.set(lx,0.2,lz); g.add(l); }
  g.userData={head,body}; g.traverse(o=>{o.castShadow=true;}); return g; }
for(const [i,[sx,sz]] of [[20,-18],[-24,6],[14,22]].entries()){
  const g=makeSheep(); g.position.set(sx,heightAt(sx,sz),sz); scene.add(g);
  sheepList.push({id:'sheep'+i,g,x:sx,z:sz,heading:rand(6.28),mode:'wander',t:rand(2),tx:sx,tz:sz,following:false,penned:false,bob:rand(9)});
}

/* Κύκλωπας Πολύφημος */
const cyclops={ x:150,z:-55,heading:0,mode:'patrol',wp:0,t:0,tx:0,tz:0,g:new THREE.Group() };
{
  const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const g=cyclops.g;
  const body=new THREE.Mesh(SPH(1.15,1),M(0xc9a06b)); body.scale.set(1,1.15,0.9); body.position.y=1.7; g.add(body);
  const cloth=new THREE.Mesh(CYL(1.0,1.2,0.8,8),M(0x6e4f33)); cloth.position.y=1.15; g.add(cloth);
  const head=new THREE.Mesh(SPH(0.78,1),M(0xc9a06b)); head.position.y=3.35; g.add(head);
  const brow=new THREE.Mesh(BOX(0.9,0.18,0.3),M(0x8a6a44)); brow.position.set(0,3.62,0.55); g.add(brow);
  const eyeW=new THREE.Mesh(SPH(0.3,1),new THREE.MeshBasicMaterial({color:0xf5f0e0})); eyeW.position.set(0,3.42,0.62); g.add(eyeW);
  const pupil=new THREE.Mesh(SPH(0.13,1),new THREE.MeshBasicMaterial({color:0x3a2a1a})); pupil.position.set(0,3.42,0.86); g.add(pupil);
  const hair=new THREE.Mesh(SPH(0.8,1),M(0x3a2a1a)); hair.position.set(0,3.65,-0.15); hair.scale.set(1,0.6,1); g.add(hair);
  const a1=new THREE.Mesh(CYL(0.24,0.28,1.5,7),M(0xc9a06b)); a1.position.set(-1.25,2.0,0); a1.rotation.z=0.25; g.add(a1);
  const a2=a1.clone(); a2.position.x=1.25; a2.rotation.z=-0.25; g.add(a2);
  const club=new THREE.Mesh(CYL(0.14,0.3,1.8,7),M(0x7a5230)); club.position.set(1.7,2.1,0.3); club.rotation.z=-0.5; g.add(club);
  const l1=new THREE.Mesh(CYL(0.3,0.34,1.1,7),M(0xba9263)); l1.position.set(-0.5,0.55,0); g.add(l1);
  const l2=l1.clone(); l2.position.x=0.5; g.add(l2);
  g.userData={head,pupil,a1,a2,l1,l2,body};
  // vision cone (fair stealth — the player sees what he sees)
  const coneGeo=(()=>{ const r=15,half=0.62,seg=18,v=[0,0,0],idx=[];
    for(let i=0;i<=seg;i++){ const a=-half+2*half*i/seg; v.push(Math.sin(a)*r,0,Math.cos(a)*r); }
    for(let i=1;i<=seg;i++) idx.push(0,i,i+1);
    const gg=new THREE.BufferGeometry(); gg.setAttribute('position',new THREE.Float32BufferAttribute(v,3)); gg.setIndex(idx); return gg; })();
  cyclops.cone=new THREE.Mesh(coneGeo,new THREE.MeshBasicMaterial({color:0xffb45e,transparent:true,opacity:0.10,depthWrite:false,side:THREE.DoubleSide}));
  cyclops.cone.position.y=0.25; g.add(cyclops.cone);
  g.traverse(o=>{if(o!==cyclops.cone)o.castShadow=true;});
  g.position.set(cyclops.x,heightAt(cyclops.x,cyclops.z),cyclops.z); scene.add(g);
  cyclops.wps=[[150,-52],[162,-50],[158,-64],[144,-62],[146,-50]];
}

/* sirens on their rocks */
const sirenList=[];
for(let i=0;i<3;i++){
  const I=ISLANDS[2], a=1.2+i*1.1, x=I.x+Math.cos(a)*I.r*0.55, z=I.z+Math.sin(a)*I.r*0.55;
  const g=new THREE.Group(); const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const body=new THREE.Mesh(SPH(0.4,1),M(0xc98bb0)); body.scale.set(0.9,1.2,0.8); body.position.y=0.7; g.add(body);
  const head=new THREE.Mesh(SPH(0.26,1),M(0xf0c9a0)); head.position.y=1.35; g.add(head);
  const sEyeM=new THREE.MeshBasicMaterial({color:0x241a12});
  const se1=new THREE.Mesh(SPH(0.04,0),sEyeM); se1.position.set(-0.09,1.39,0.24); g.add(se1);
  const se2=se1.clone(); se2.position.x=0.09; g.add(se2);
  const hair=new THREE.Mesh(SPH(0.3,1),M([0xd9a13b,0x8a4a6b,0x3f6fa8][i])); hair.position.set(0,1.45,-0.05); hair.scale.set(1,0.8,1); g.add(hair);
  const w1=new THREE.Mesh(BOX(0.5,0.3,0.06),M(0xf3ead6)); w1.position.set(-0.4,0.9,-0.1); w1.rotation.z=0.5; g.add(w1);
  const w2=w1.clone(); w2.position.x=0.4; w2.rotation.z=-0.5; g.add(w2);
  g.userData={w1,w2,hair}; g.position.set(x,heightAt(x,z),z); g.traverse(o=>{o.castShadow=true;});
  scene.add(g); sirenList.push({g,x,z,ph:rand(9)});
}
// music notes above sirens
const noteTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  x.font='48px serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillStyle='#ffe9a8'; x.fillText('♪',32,34);
  return new THREE.CanvasTexture(c); })();
const noteSprites=[];
for(const s of sirenList){ for(let i=0;i<2;i++){ const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:noteTex,transparent:true,opacity:0.8,depthWrite:false}));
  sp.scale.set(0.8,0.8,1); scene.add(sp); noteSprites.push({sp,s,ph:rand(9),r:rand(1.5,3)}); } }

/* Σκύλλα — heads on the two strait cliffs */
const scylla={ heads:[], cd:0 };
for(const [ii,side] of [[3,1],[4,-1]]){
  const I=ISLANDS[ii];
  for(let k=0;k<3;k++){
    const pivot=new THREE.Group(); const a=side>0?0.9:Math.PI-0.9; const bx=I.x+Math.cos(a)*I.r*0.55, bz=I.z+Math.sin(a)*I.r*0.55;
    const by=heightAt(I.x,I.z)*0.55+2+k*1.2;
    pivot.position.set(bx,by,bz);
    const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
    const neck=new THREE.Mesh(CYL(0.22,0.34,3.6,7),M(0x4c7048)); neck.position.y=1.8; pivot.add(neck);
    const head=new THREE.Group(); head.position.y=3.7;
    const skull=new THREE.Mesh(SPH(0.5,1),M(0x557a50)); head.add(skull);
    const jaw=new THREE.Mesh(CONE(0.3,0.7,6),M(0xc03b2e)); jaw.rotation.x=Math.PI/2.2; jaw.position.set(0,-0.1,0.55); head.add(jaw);
    const e1=new THREE.Mesh(SPH(0.09,0),new THREE.MeshBasicMaterial({color:0xffe28a})); e1.position.set(-0.2,0.2,0.38); head.add(e1);
    const e2=e1.clone(); e2.position.x=0.2; head.add(e2);
    pivot.add(head); pivot.rotation.x=0.9; pivot.lookAt(V3(71,1,127)); // aim at the lane
    pivot.userData={head,baseRotX:pivot.rotation.x,off:k*1.13+(ii*2.3)};
    pivot.traverse(o=>{o.castShadow=true;}); scene.add(pivot);
    scylla.heads.push({pivot,off:k*1.13+ii*2.7,lunging:false});
  }
}
const STRAIT=V3(71,0,127);

/* Χάρυβδη — roaming whirlpool (path stays in deep water, clear of every shore) */
const CHARY_C={x:70,z:-90,r:30};
const chary={ x:CHARY_C.x+CHARY_C.r,z:CHARY_C.z,a:0, g:new THREE.Group() };
{
  for(let i=0;i<4;i++){ const ring=new THREE.Mesh(new THREE.TorusGeometry(2.2+i*2.2,0.35,8,28),
    new THREE.MeshLambertMaterial({color:i%2?0x0e4a6e:0x1a7aa8,flatShading:true}));
    ring.rotation.x=Math.PI/2; ring.position.y=0.15-i*0.12; chary.g.add(ring); }
  const dark=new THREE.Mesh(new THREE.CircleGeometry(2.4,20),new THREE.MeshBasicMaterial({color:0x04121e}));
  dark.rotation.x=-Math.PI/2; dark.position.y=0.12; chary.g.add(dark);
  chary.g.position.set(chary.x,0,chary.z); scene.add(chary.g);
}

/* γέρο-χελώνα (friend) */
const turtle={ x:100,z:105,a:0,g:new THREE.Group() };
{ const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const shell=new THREE.Mesh(SPH(0.9,1),M(0x5d8a52)); shell.scale.set(1.2,0.55,1.5); shell.position.y=0.5; turtle.g.add(shell);
  const head=new THREE.Mesh(SPH(0.3,1),M(0x8fae7a)); head.position.set(0,0.55,1.35); turtle.g.add(head);
  for(const [fx,fz] of [[-0.9,0.8],[0.9,0.8],[-0.9,-0.8],[0.9,-0.8]]){
    const f=new THREE.Mesh(BOX(0.5,0.14,0.7),M(0x8fae7a)); f.position.set(fx,0.3,fz); turtle.g.add(f); }
  turtle.g.traverse(o=>{o.castShadow=true;}); scene.add(turtle.g); }

/* dolphins (ambient) */
const dolphins=[];
function spawnDolphins(bx,bz,heading){
  for(let s=0;s<=40;s+=8) if(heightAt(bx+Math.sin(heading)*s,bz+Math.cos(heading)*s)>-1.2) return; // stay in open water
  for(let i=0;i<3;i++){ const M=new THREE.MeshLambertMaterial({color:0x7a9ab8,flatShading:true});
    const g=new THREE.Group();
    const b=new THREE.Mesh(SPH(0.4,1),M); b.scale.set(0.7,0.6,1.8); g.add(b);
    const fin=new THREE.Mesh(CONE(0.16,0.5,4),M); fin.position.set(0,0.42,-0.2); g.add(fin);
    const tail=new THREE.Mesh(BOX(0.5,0.08,0.3),M); tail.position.set(0,0,-0.85); g.add(tail);
    scene.add(g);
    dolphins.push({g,t:-i*0.35,bx,bz,heading,side:i%2?1:-1,life:9});
  }
}

/* ============================== boat ============================== */
const boat={ x:5,z:59,y:0,heading:0,v:0,onBoat:false,unlocked:false,g:new THREE.Group() };
{
  const M=(c)=>new THREE.MeshLambertMaterial({color:c,flatShading:true});
  const hull=new THREE.Mesh(CYL(0.9,0.55,4.6,8),M(0x7a5230)); hull.rotation.z=Math.PI/2; hull.rotation.y=Math.PI/2; hull.scale.z=0.62; hull.position.y=0.45; boat.g.add(hull);
  const bow=new THREE.Mesh(CONE(0.55,1.2,8),M(0x7a5230)); bow.rotation.x=-Math.PI/2.3; bow.position.set(0,0.55,2.6); boat.g.add(bow);
  const stern=new THREE.Mesh(CONE(0.5,0.9,8),M(0x6b4a2e)); stern.rotation.x=Math.PI/2.4; stern.position.set(0,0.6,-2.5); boat.g.add(stern);
  const eye=new THREE.Mesh(SPH(0.14,1),new THREE.MeshBasicMaterial({color:0xf5f0e0})); eye.position.set(0.34,0.72,2.15); boat.g.add(eye);
  const eyeP=new THREE.Mesh(SPH(0.07,1),new THREE.MeshBasicMaterial({color:0x1c4f8a})); eyeP.position.set(0.36,0.72,2.25); boat.g.add(eyeP);
  const eye2=eye.clone(); eye2.position.x=-0.34; boat.g.add(eye2); const eyeP2=eyeP.clone(); eyeP2.position.x=-0.36; boat.g.add(eyeP2);
  const mast=new THREE.Mesh(CYL(0.07,0.09,3.4),M(0x5a3a22)); mast.position.set(0,2.1,0.4); boat.g.add(mast);
  const sailGeo=new THREE.PlaneGeometry(2.2,1.8,6,4); sailGeo.translate(0,0,0);
  { const p=sailGeo.attributes.position; for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i); p.setZ(i,Math.sin((x/2.2+0.5)*Math.PI)*0.35); } sailGeo.computeVertexNormals(); }
  const sail=new THREE.Mesh(sailGeo,new THREE.MeshLambertMaterial({color:0xf3e2b8,side:THREE.DoubleSide,flatShading:true}));
  sail.position.set(0,2.2,0.4); boat.g.add(sail);
  const stripe=new THREE.Mesh(new THREE.PlaneGeometry(2.2,0.3),new THREE.MeshLambertMaterial({color:0x3f6fa8,side:THREE.DoubleSide}));
  stripe.position.set(0,2.0,0.42); boat.g.add(stripe);
  for(const bz of [-1,0.6]){ const bench=new THREE.Mesh(BOX(1.5,0.12,0.4),M(0x8a6544)); bench.position.set(0,0.72,bz); boat.g.add(bench); }
  boat.g.traverse(o=>{o.castShadow=true;});
  boat.g.position.set(boat.x,0,boat.z); boat.g.visible=false; scene.add(boat.g);
}

/* ============================== particles ============================== */
class PSys{
  constructor(n,mat){ this.n=n; this.pos=new Float32Array(n*3).fill(-999); this.vel=new Float32Array(n*3); this.life=new Float32Array(n); this.head=0;
    this.geo=new THREE.BufferGeometry(); this.geo.setAttribute('position',new THREE.BufferAttribute(this.pos,3));
    this.pts=new THREE.Points(this.geo,mat); this.pts.frustumCulled=false; scene.add(this.pts); }
  spawn(x,y,z,vx,vy,vz,life){ const i=this.head++%this.n;
    this.pos[i*3]=x;this.pos[i*3+1]=y;this.pos[i*3+2]=z; this.vel[i*3]=vx;this.vel[i*3+1]=vy;this.vel[i*3+2]=vz; this.life[i]=life; }
  update(dt,g=0){ for(let i=0;i<this.n;i++){ if(this.life[i]<=0)continue; this.life[i]-=dt;
      if(this.life[i]<=0){ this.pos[i*3+1]=-999; continue; }
      this.vel[i*3+1]-=g*dt; this.pos[i*3]+=this.vel[i*3]*dt; this.pos[i*3+1]+=this.vel[i*3+1]*dt; this.pos[i*3+2]+=this.vel[i*3+2]*dt; }
    this.geo.attributes.position.needsUpdate=true; }
}
const splashP=new PSys(160,new THREE.PointsMaterial({color:0xdff2ff,size:0.4,transparent:true,opacity:0.9,depthWrite:false}));
const sparkleP=new PSys(120,new THREE.PointsMaterial({color:0xffd76a,size:0.34,transparent:true,opacity:0.95,depthWrite:false,blending:THREE.AdditiveBlending}));
function burstSplash(x,y,z,n=12,big=1){ for(let i=0;i<n;i++) splashP.spawn(x,y,z,rand(-3,3)*big,rand(2,6)*big,rand(-3,3)*big,rand(0.4,0.9)); Au.splash(big); }
function burstSparkle(x,y,z,n=10){ for(let i=0;i<n;i++) sparkleP.spawn(x,y,z,rand(-1.5,1.5),rand(1,3.5),rand(-1.5,1.5),rand(0.6,1.2)); }
// zzz sprites for sleeping cyclops
const zTex=(()=>{ const c=document.createElement('canvas'); c.width=c.height=64; const x=c.getContext('2d');
  x.font='bold 44px serif'; x.textAlign='center'; x.fillStyle='#bcd7ff'; x.fillText('z',32,40); return new THREE.CanvasTexture(c); })();
const zSprites=[]; for(let i=0;i<3;i++){ const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:zTex,transparent:true,opacity:0,depthWrite:false}));
  sp.scale.set(0.9,0.9,1); scene.add(sp); zSprites.push({sp,ph:i*1.3}); }

/* fireflies — drift over Ithaca grass after dark */
const FF_N=42, ffAnchors=[];
for(let i=0;i<FF_N;i++){ let x=0,z=20,h=2;
  for(let k=0;k<40;k++){ const tx=rand(-48,48), tz=rand(-48,48), th=heightAt(tx,tz);
    if(th>1&&th<5){ x=tx; z=tz; h=th; break; } }
  ffAnchors.push({x,z,h,ph:rand(9),r:rand(0.6,2.6)}); }
const ffPos=new Float32Array(FF_N*3);
const ffGeo=new THREE.BufferGeometry(); ffGeo.setAttribute('position',new THREE.BufferAttribute(ffPos,3));
const ffMat=new THREE.PointsMaterial({color:0xd9ffa0,size:0.34,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});
const ffPts=new THREE.Points(ffGeo,ffMat); ffPts.frustumCulled=false; scene.add(ffPts);
function updateFireflies(){
  ffMat.opacity=clamp((nightF-0.35)*2,0,0.9);
  if(ffMat.opacity<=0.01){ ffPts.visible=false; return; }
  ffPts.visible=true;
  for(let i=0;i<FF_N;i++){ const a=ffAnchors[i];
    ffPos[i*3]=a.x+Math.sin(t*0.5+a.ph)*a.r;
    ffPos[i*3+1]=a.h+0.7+Math.sin(t*0.9+a.ph*2)*0.4;
    ffPos[i*3+2]=a.z+Math.cos(t*0.4+a.ph)*a.r; }
  ffGeo.attributes.position.needsUpdate=true;
}

/* butterflies — flutter over Ithaca meadows by day */
const butterflies=[];
{ const wingG=new THREE.PlaneGeometry(0.22,0.3); wingG.rotateX(-Math.PI/2);
  for(let i=0;i<6;i++){ let x=6,z=14,h=2;
    for(let k=0;k<40;k++){ const tx=rand(-40,40), tz=rand(-40,40), th=heightAt(tx,tz);
      if(th>1.2&&th<4.5){ x=tx; z=tz; h=th; break; } }
    const g=new THREE.Group();
    const m=new THREE.MeshBasicMaterial({color:[0xffb3d9,0xffe28a,0x9ad9ff][i%3],side:THREE.DoubleSide});
    const p1=new THREE.Group(), p2=new THREE.Group();
    const w1=new THREE.Mesh(wingG,m); w1.position.x=-0.12; p1.add(w1);
    const w2=new THREE.Mesh(wingG,m); w2.position.x=0.12; p2.add(w2);
    g.add(p1); g.add(p2); scene.add(g);
    butterflies.push({g,p1,p2,x,z,t:rand(9),ph:rand(9),r:rand(1.5,4),px:x,pz:z}); }
}
function updateButterflies(dt){
  const show=nightF<0.6;
  for(const b of butterflies){ b.g.visible=show; if(!show) continue;
    b.t+=dt;
    const x=b.x+Math.cos(b.t*0.55+b.ph)*b.r, z=b.z+Math.sin(b.t*0.4+b.ph)*b.r;
    const y=heightAt(x,z)+1.1+Math.sin(b.t*1.3+b.ph)*0.35;
    b.g.position.set(x,y,z);
    if(Math.hypot(x-b.px,z-b.pz)>0.001) b.g.rotation.y=Math.atan2(x-b.px,z-b.pz);
    b.px=x; b.pz=z;
    const f=Math.sin(b.t*13)*0.85; b.p1.rotation.z=f; b.p2.rotation.z=-f; }
}

/* ============================== UI helpers ============================== */
const toastEl=$('toast'); let toastT=0;
function toast(msg,dur=3.2){ toastEl.textContent=msg; toastEl.classList.add('on'); toastT=dur; }
const bubbleEl=$('bubble'); let bubbleT=0, bubbleTarget=null;
function bubble(obj,text,dur=2.4){ bubbleEl.textContent=text; bubbleEl.classList.add('on'); bubbleT=dur; bubbleTarget=obj; }
function projectToScreen(x,y,z){ const v=V3(x,y,z).project(camera);
  return {x:(v.x*0.5+0.5)*innerWidth, y:(-v.y*0.5+0.5)*innerHeight, ok:v.z<1}; }

/* dialogue */
const dlgEl=$('dlg'), dlgName=$('dlgName'), dlgText=$('dlgText');
let dlgOpen=false, dlgLines=[], dlgI=0, dlgChars=0, dlgEnd=null, dlgColor='#ffd76a';
function openDlg(name,color,lines,onEnd){ dlgOpen=true; moveLock=true; dlgLines=lines; dlgI=0; dlgChars=0; dlgEnd=onEnd||null;
  dlgName.textContent=name; dlgName.style.background=color; dlgText.textContent=''; dlgEl.classList.add('on'); }
function advDlg(){ if(!dlgOpen)return;
  const full=dlgLines[dlgI];
  if(dlgChars<full.length){ dlgChars=full.length; dlgText.textContent=full; return; }
  dlgI++; dlgChars=0;
  if(dlgI>=dlgLines.length){ dlgOpen=false; moveLock=false; dlgEl.classList.remove('on'); const f=dlgEnd; dlgEnd=null; if(f)f(); }
}
dlgEl.addEventListener('pointerdown',advDlg);

/* objective */
const objEl=$('obj');
function updateObjective(){
  let s='';
  if(!flags.metEumaeus) s='Μίλα στον Ευμαίο, τον βοσκό';
  else if(flags.sheep<3) s=`Βρες τα πρόβατα του Ευμαίου (${flags.sheep}/3) — χαίδεψέ τα και οδήγησέ τα στο μαντρί`;
  else if(!flags.hasBoat) s='Μίλα ξανά στον Ευμαίο';
  else if(!flags.metAthena) s='Μίλα στην Αθηνά κάτω από την ελιά';
  else if(!flags.sailorsFreed){ if(!flags.hasWine) s='Νησί του Κύκλωπα: βρες το κρασί στο γκρότο — πρόσεχε το μάτι του!';
    else if(!flags.cycSleep) s='Ρίξε το κρασί στη φωτιά του Κύκλωπα για να τον νανουρίσεις';
    else s='Ο Κύκλωπας κοιμάται! Ελευθέρωσε τους ναύτες'; }
  else if(!flags.athenaAdvice) s='Γύρνα στην Αθηνά για συμβουλή';
  else if(!flags.won) s='Πέρασε τα στενά της Σκύλλας και γύρνε στην Πηνελόπη';
  else s='Ο Νόστος ολοκληρώθηκε — εξερεύνησε ελεύθερα!';
  objEl.textContent='◈ '+s;
}
/* inventory pills */
const invEl=$('inv');
function updateInv(){ const pills=[];
  if(flags.hasWine) pills.push('🍷 Κρασί');
  if(flags.hasWax) pills.push('🕯 Κερί');
  // innerHTML is safe here: pills are hardcoded literals, never user input.
  invEl.innerHTML=pills.map(p=>`<span class="pill">${p}</span>`).join(''); }

/* ============================== interactions ============================== */
let promptIt=null, moveLock=false, cutscene=false;
const actBtn=$('actBtn'), promptEl=$('prompt');
function setPrompt(it){ promptIt=it;
  if(it){ actBtn.textContent=it.label; actBtn.classList.add('on'); promptEl.textContent=(isTouch?'':'[E]  ')+it.label; promptEl.classList.add('on'); }
  else { actBtn.classList.remove('on'); promptEl.classList.remove('on'); } }
actBtn.addEventListener('pointerdown',e=>{ e.stopPropagation(); if(dlgOpen){advDlg();return;} doInteract(); });
function doInteract(){ if(!promptIt)return; const f=promptIt.act; setPrompt(null); f(); }

function dist2(x,z,x2,z2){ return Math.hypot(x-x2,z-z2); }
function nearestThing(list, getXZ, maxD){ let best=null,bd=maxD;
  for(const it of list){ const [x,z]=getXZ(it); const d=dist2(player.x,player.z,x,z); if(d<bd){bd=d;best=it;} } return best; }

function buildPrompt(){
  if(cutscene||dlgOpen||state!=='play') return setPrompt(null);
  if(boat.onBoat){
    // near any island shore -> disembark
    for(const I of ISLANDS){ if(dist2(boat.x,boat.z,I.x,I.z)<I.r+13) return setPrompt({label:'Αποβίβαση ⚓',act:disembark}); }
    return setPrompt(null);
  }
  // sheep
  const sh=nearestThing(sheepList.filter(s=>!s.penned&&!s.following),s=>[s.x,s.z],2.4);
  if(sh) return setPrompt({label:'Χάιδεψε το προβατάκι 🐑',act:()=>petSheep(sh)});
  // NPCs
  const npcList=Object.entries(npcs).map(([id,n])=>({id,n}));
  const np=nearestThing(npcList,o=>[o.n.x,o.n.z],2.8);
  if(np) return setPrompt({label:'Μίλα σε '+NPC_GR[np.id][0],act:()=>talkTo(np.id)});
  // sailors
  if(flags.cycSleep){
    const s=nearestThing(sailors.filter(s=>!s.freed),s=>[s.g.position.x,s.g.position.z],2.8);
    if(s) return setPrompt({label:'Ελευθέρωσε τον ναύτη ⛓',act:()=>freeSailor(s)});
  }
  // wine barrel
  if(flags.metAthena&&!flags.hasWine&&!flags.cycSleep&&dist2(player.x,player.z,WINE.x,WINE.z)<2.6)
    return setPrompt({label:'Πάρε το κρασί 🍷',act:takeWine});
  // campfire (give wine)
  if(flags.hasWine&&!flags.cycSleep&&dist2(player.x,player.z,CAMP.x,CAMP.z)<3.2)
    return setPrompt({label:'Ρίξε το κρασί στη φωτιά 🍷',act:giveWine});
  // boat board
  if(boat.unlocked&&dist2(player.x,player.z,boat.x,boat.z)<4.6)
    return setPrompt({label:'Επιβίβαση ⛵',act:boardBoat});
  return setPrompt(null);
}
const NPC_GR={
  eumaeus:['τον Ευμαίο','#a37650'], athena:['την Αθηνά','#d9a13b'], penelope:['την Πηνελόπη','#7fb3c9'],
};

/* sheep quest */
function petSheep(s){ s.following=true; s.mode='follow'; burstSparkle(s.x,1.4,s.z,8); Au.pluck();
  toast('Το προβατάκι σε ακολουθεί! Οδήγησέ το στο μαντρί του Ευμαίου.'); }
function checkSheepDelivery(){ for(const s of sheepList){
  if(s.following&&!s.penned&&dist2(s.x,s.z,PEN_C.x,PEN_C.z)<PEN_C.r){
    s.penned=true; s.following=false; s.mode='pen'; flags.sheep++; Au.chime(); burstSparkle(s.x,1.5,s.z,14);
    toast(`Το προβατάκι μπήκε στο μαντρί! (${flags.sheep}/3)`); updateObjective(); save();
    if(flags.sheep>=3) setTimeout(()=>toast('Ο Ευμαίος θα θέλει να σε δει!',3.5),1200);
  } } }

/* NPC dialogues */
function talkTo(id){
  if(id==='eumaeus'){
    if(!flags.metEumaeus){ flags.metEumaeus=true;
      openDlg('Ευμαίος','#a37650',[
        'Οδυσσέα! Γύρισες επιτέλους στην Ιθάκη, αφέντη μου!',
        'Ο Ποσειδώνας τρόμαξε τα πρόβατά μου και σκορπίσαν στους λόφους.',
        'Φέρε μου και τα 3 πίσω στο μαντρί και η παλιά μου βάρκα είναι δική σου.',
        'Πλησίασέ τα απαλά και χαίδεψέ τα — θα σε ακολουθήσουν.',
      ],()=>{ updateObjective(); save(); });
    } else if(flags.sheep<3){ openDlg('Ευμαίος','#a37650',[
        `Ακόμα ${3-flags.sheep} λείπουν. Ψάξε στους λόφους γύρω από τη φάρμα.`,
        'Τα πρόβατα αγαπούν το χαΐδεμα — μετά σε ακολουθούν παντού.']);
    } else if(!flags.hasBoat){ flags.hasBoat=true; boat.unlocked=true; boat.g.visible=true;
      burstSparkle(boat.x,2,boat.z,20); Au.fanfare();
      openDlg('Ευμαίος','#a37650',[
        'Ήσουν πάντα ο καλύτερος βοσκός της Ιθάκης!',
        'Η βάρκα σε περιμένει δεμένη στον προβλήτα, νοτιά από τη φάρμα.',
        'Η θάλασσα όμως κρύβει τέρατα... μίλα πρώτα στην Αθηνά κάτω από την ελιά.',
      ],()=>{ updateObjective(); save(); toast('Απέκτησες τη Βάρκα! ⛵'); });
    } else openDlg('Ευμαίος','#a37650',['Η φάρμα είναι πάντα σπίτι σου, αφέντη.']);
  }
  if(id==='athena'){
    if(!flags.metAthena){ flags.metAthena=true;
      openDlg('Αθηνά','#d9a13b',[
        'Οδυσσέα. Η γηραιά ελιά χαίρεται που σε ξαναβλέπει.',
        'Βόρεια, στο νησί του Κύκλωπα, ο Πολύφημος κρατά φυλακισμένους δύο ναύτες σου.',
        'Το μάτι του βλέπει ό,τι κινείται στο γκρότο — απόφυγέ το, ή βρες τρόπο να τον νανουρίσεις.',
        'Λέγεται πως στο σπήλαιό του κρύβει γλυκό κρασί...',
      ],()=>{ updateObjective(); save(); });
    } else if(flags.sailorsFreed&&!flags.athenaAdvice){ flags.athenaAdvice=true; flags.hasWax=true; updateInv();
      openDlg('Αθηνά','#d9a13b',[
        'Μπράβο, Ουτιέ μου — η σύνεση νίκησε τη βία.',
        'Οι ναύτες σου έδωσαν κερί: με βουλωμένα αυτιά, το τραγούδι των Σειρήνων δεν σε αγγίζει.',
        'Στην επιστροφή πρόσεχε τη Σκύλλα στα στενά — χτυπά με ρυθμό. Μάθε τον ρυθμό της.',
        'Και απόφυγε τη δίνη της Χάρυβδης. Τώρα πήγαινε — η Πηνελόπη σε περιμένει.',
      ],()=>{ updateObjective(); save(); toast('🕯 Το κερί προστατεύει από τις Σειρήνες'); });
    } else if(flags.athenaAdvice) openDlg('Αθηνά','#d9a13b',['Η Ιθάκη είναι περήφανη για σένα. Να προσέχεις τη Σκύλλα στα στενά.']);
    else openDlg('Αθηνά','#d9a13b',['Οι ναύτες σου σε χρειάζονται, Οδυσσέα. Βόρεια, στο νησί του Κύκλωπα.']);
  }
  if(id==='penelope'){
    if(flags.sailorsFreed&&!flags.won){ flags.won=true;
      openDlg('Πηνελόπη','#7fb3c9',[
        'Είκοσι χρόνια σε κέντηζα και σε ξέκενταζα στους αργαλειούς μου...',
        'Κανένας θνητός, κανένα τέρας, κανένα κύμα δεν σε κράτησε μακριά μου.',
        'Καλώς όρισες σπίτι, Οδυσσέα.',
      ],()=>{ finale(); save(); });
    } else if(flags.won) openDlg('Πηνελόπη','#7fb3c9',['Ο κήπος μας ανθίζει ξανά, Οδυσσέα.']);
    else openDlg('Πηνελόπη','#7fb3c9',['Οδυσσέα... οι ναύτες σου ακόμα λείπουν. Φέρ’ τους σπίτι, και μετά ξεκουράσου.']);
  }
}

/* wine & cyclops */
function takeWine(){ flags.hasWine=true; updateInv(); Au.pluck(); burstSparkle(WINE.x,heightAt(WINE.x,WINE.z)+1.5,WINE.z,10);
  toast('Πήρες το γλυκό κρασί! 🍷'); updateObjective(); save(); }
let tl=null;
function runTimeline(steps){ tl={steps,t:0,i:0}; cutscene=true; }
function giveWine(){ flags.hasWine=false; updateInv();
  runTimeline([
    {t:0.1, fn:()=>{ cyclops.mode='goto'; cyclops.tx=CAMP.x-1.5; cyclops.tz=CAMP.z-1.5; bubble(cyclops,'ΜΜΜ... ΚΡΑΣΙ;'); }},
    {t:2.6, fn:()=>{ cyclops.mode='drink'; Au.gulp(); bubble(cyclops,'ΓΛΥΚΟ ΚΡΑΣΙ!'); burstSparkle(CAMP.x,heightAt(CAMP.x,CAMP.z)+2,CAMP.z,8); }},
    {t:4.6, fn:()=>{ bubble(cyclops,'ΟΥΤΙΣ... ΚΑΛΟ ΚΡΑΣΙ... ΝΑΝΙ ΝΑΝΙ...'); }},
    {t:6.4, fn:()=>{ cyclops.mode='sleep'; flags.cycSleep=true; Au.snore(true); toast('Ο Πολύφημος αποκοιμήθηκε! 💤'); updateObjective(); save(); }},
    {t:7.4, fn:()=>{ cutscene=false; }},
  ]);
}
function freeSailor(s){ s.freed=true; Au.chime(); burstSparkle(s.g.position.x,s.g.position.y+2,s.g.position.z,12);
  if(s===sailors[0]) flags.freed1=true; else flags.freed2=true;
  openDlg('Ναύτης','#4a6fa5',[
    'Ελευθερία! Ευχαριστούμε, καπετάνιε!',
    flags.freed1&&flags.freed2
      ? 'Πάρε κερί για τα αυτιά σου — το τραγούδι των Σειρήνων παρασύρει τις βάρκες στα βράχια!'
      : 'Ελευθέρωσε και τον συνάδελφό μου πριν ξυπνήσει ο Πολύφημος!',
  ],()=>{
    // walk to beach
    s.walkTo=true;
    if(flags.freed1&&flags.freed2&&!flags.sailorsFreed){ flags.sailorsFreed=true; flags.hasWax=true; updateInv();
      Au.fanfare(); toast('🕯 Πήρες κερί — οι Σειρήνες δεν σε αγγίζουν πια!'); updateObjective(); save(); }
  });
}

/* boat board/disembark */
function boardBoat(){ boat.onBoat=true; burstSplash(boat.x,0.4,boat.z,8,0.8);
  toast(isTouch?'Πλέεις! Το joystick είναι το πηδάλιο — μπρος/πίσω & στροφή.':'Πλέεις! WASD/βέλη είναι το πηδάλιο.',4); }
function disembark(){
  // find landing point toward island center
  let best=null,bd=1e9;
  for(const I of ISLANDS){ const d=dist2(boat.x,boat.z,I.x,I.z)-I.r; if(d<bd){bd=d;best=I;} }
  const dir={x:(best.x-boat.x),z:(best.z-boat.z)}; const l=Math.hypot(dir.x,dir.z)||1; dir.x/=l; dir.z/=l;
  for(let s=0;s<best.r+14;s+=0.8){ const x=boat.x+dir.x*s, z=boat.z+dir.z*s;
    if(heightAt(x,z)>0.55){ player.x=x; player.z=z; boat.onBoat=false; burstSplash(x,0.5,z,6,0.7);
      toast(zoneName(islandAt(x,z))); return; } }
  toast('Πολύ ρηχά εδώ — πλησίασε αλλού.',2.4);
}
function zoneName(i){ return ['Ιθάκη 🏝','Νησί του Κύκλωπα 👁','Βράχοι των Σειρήνων 🎶','Στενά της Σκύλλας 🐍','Στενά της Σκύλλας 🐍'][i]||'Πέλαγος 🌊'; }

/* turtle greeting (from boat or shore) */
function greetTurtle(){ flags.greetedTurtle=true; burstSparkle(turtle.g.position.x,1.6,turtle.g.position.z,10); Au.pluck();
  bubble(turtle.g,'...'); toast('Η γέρο-χελώνα σε κοιτάζει σοφά και γέρνει το κεφάλι.'); save(); }

/* finale */
function finale(){ Au.fanfare(); state='finale';
  $('finStats').textContent=`Πρόβατα: 3/3 · Ναύτες: 2/2 · Σκύλλα: ${flags.scyllaPass?'περάσαμε σωστά':'την γλιτώσαμε'} · Χελώνα: ${flags.greetedTurtle?'φίλη μας':'της επόμενης φοράς'}`;
  $('finale').classList.remove('hidden'); }
$('finBtn').addEventListener('click',()=>{ $('finale').classList.add('hidden'); state='play'; updateObjective(); });

/* caught by cyclops */
let catchCd=0;
function caught(){ if(catchCd>0)return; catchCd=3; Au.roar(); shakeT=0.7;
  runTimeline([
    {t:0.1, fn:()=>{ bubble(cyclops,'ΩΡΡΡ! ΜΙΚΡΕ ΘΝΗΤΕ!'); cyclops.mode='chase'; }},
    {t:0.9, fn:()=>{ $('fade').classList.add('on'); }},
    {t:1.4, fn:()=>{ player.x=150; player.z=-13; cyclops.mode='patrol'; cyclops.wp=0; burstSplash(150,0.5,-13,10,1); }},
    {t:2.0, fn:()=>{ $('fade').classList.remove('on'); toast('Σε πέταξε στην παραλία! Απόφυγε τον κώνο της όρασής του...',4); cutscene=false; }},
  ]);
}

/* ============================== camera rig ============================== */
let camYaw=-0.35, camH=14, shakeT=0;
function updateCamera(dt){
  const tgt=boat.onBoat?V3(boat.x,1.2,boat.z):V3(player.x,player.y+1.1,player.z);
  const h=camH*(boat.onBoat?1.25:1);
  const off=V3(Math.sin(camYaw)*0.574*h, 0.82*h, Math.cos(camYaw)*0.574*h);
  const des=tgt.clone().add(off);
  if(shakeT>0){ shakeT-=dt; des.x+=rand(-1,1)*shakeT*0.7; des.y+=rand(-1,1)*shakeT*0.5; des.z+=rand(-1,1)*shakeT*0.7; }
  camera.position.lerp(des,1-Math.exp(-6*dt));
  camera.lookAt(tgt);
  skyMesh.position.copy(camera.position);
}

/* ============================== day cycle ============================== */
let tod=0.34; const DAY_LEN=300;
const KEYS=[ // tod, top, mid, bot(fog), sunCol, sunInt, hemiInt, night, waterDeep, waterShal
  [0.00,0x060d1f,0x101c33,0x1b2a44,0x223355,0.05,0.14,1.0,0x06182e,0x0e2a44],
  [0.23,0x060d1f,0x101c33,0x1b2a44,0x223355,0.05,0.14,1.0,0x06182e,0x0e2a44],
  [0.28,0x2e4a7a,0xc98d5e,0xf0b47a,0xffb36b,0.75,0.4,0.1,0x9a6a63,0xd9a06a],
  [0.50,0x2f6fb2,0x7fb8dd,0xcfe3ec,0xfff3d6,1.2,0.8,0.0,0x14608f,0x4fb3c9],
  [0.74,0x2f6fb2,0x7fb8dd,0xcfe3ec,0xfff3d6,1.0,0.7,0.0,0x14608f,0x4fb3c9],
  [0.80,0x3a3f7d,0xd77a5e,0xf2a56b,0xff9d5c,0.6,0.38,0.25,0x8f5f6e,0xe08a5e],
  [0.88,0x101c3a,0x27355c,0x3a4a6e,0x8a7a9c,0.15,0.2,0.85,0x101f3a,0x27355c],
  [1.00,0x060d1f,0x101c33,0x1b2a44,0x223355,0.05,0.14,1.0,0x06182e,0x0e2a44],
];
const _c1=new THREE.Color(),_c2=new THREE.Color();
function keyLerp(idx,tod,out){ let a=KEYS[0],b=KEYS[KEYS.length-1];
  for(let i=0;i<KEYS.length-1;i++){ if(tod>=KEYS[i][0]&&tod<=KEYS[i+1][0]){a=KEYS[i];b=KEYS[i+1];break;} }
  const k=(tod-a[0])/Math.max(0.0001,b[0]-a[0]); out.k=k; out.a=a; out.b=b; }
const _kc={k:0,a:null,b:null};
function applyDay(dt){
  tod=(tod+dt/DAY_LEN)%1; keyLerp(0,tod,_kc); const {k,a,b}=_kc;
  const lerpC=(ia,ib)=>_c1.setHex(ia).lerp(_c2.setHex(ib),k);
  skyMat.uniforms.uTop.value.copy(lerpC(a[1],b[1]));
  skyMat.uniforms.uMid.value.copy(lerpC(a[2],b[2]));
  skyMat.uniforms.uBot.value.copy(lerpC(a[3],b[3]));
  skyMat.uniforms.uSunCol.value.copy(lerpC(a[4],b[4]));
  waterMat.uniforms.uDeep.value.copy(lerpC(a[8],b[8]));   // η θάλασσα «φοράει» την ώρα της μέρας —
  waterMat.uniforms.uShal.value.copy(lerpC(a[9],b[9]));   // η steep κάμερα δεν δείχνει ορίζοντα
  const fogC=lerpC(a[3],b[3]).clone(); scene.fog.color.copy(fogC); renderer.setClearColor(fogC);
  const night=lerp(a[7],b[7],k);
  const az=(tod-0.25)*Math.PI*2, el=Math.sin(az);
  const sd=V3(Math.cos(az)*0.55,Math.max(el,-0.2),Math.sin(az)*0.55).normalize();
  skyMat.uniforms.uSunDir.value.copy(sd); waterMat.uniforms.uSunDir.value.copy(sd);
  waterMat.uniforms.uSunCol.value.copy(skyMat.uniforms.uSunCol.value);
  waterMat.uniforms.uGlint.value=lerp(a[5],b[5],k)*1.1;
  sun.intensity=lerp(a[5],b[5],k); sun.color.copy(lerpC(a[4],b[4]));
  hemi.intensity=lerp(a[6],b[6],k);
  const focus=boat.onBoat?boat:player;
  sun.position.set(focus.x+sd.x*90,Math.max(sd.y,0.08)*140,focus.z+sd.z*90);
  sun.target.position.set(focus.x,0,focus.z);
  starMat.opacity=night*0.9;
  lantern.intensity=night*2.2+0.15;
  // clouds pick up sunset color, dim at night
  const bright=1-night*0.72;
  _c1.set(0xffffff).lerp(skyMat.uniforms.uSunCol.value,clamp(0.8-el,0,0.85)*0.6);
  for(const c of clouds){ c.material.color.setRGB(_c1.r*bright,_c1.g*bright,_c1.b*bright);
    c.material.opacity=c.userData.baseOp*(1-night*0.55); }
  return night;
}

/* ============================== main update ============================== */
let state='title', t=0, lastT=0, gullT=rand(6,14), dolT=rand(8,16), nightF=0;
function update(dt){
  t+=dt;
  waterMat.uniforms.uT.value=t;
  nightF=applyDay(dt);
  // clouds drift
  for(const c of clouds){ c.position.x+=dt*1.1; if(c.position.x>420)c.position.x=-420; }
  // timeline
  if(tl){ tl.t+=dt; while(tl.i<tl.steps.length&&tl.steps[tl.i].t<=tl.t){ tl.steps[tl.i].fn(); tl.i++; } }
  if(catchCd>0)catchCd-=dt;
  // ambient audio timers
  gullT-=dt; if(gullT<0){ gullT=rand(9,22); if(!boat.onBoat||Math.random()<0.7) Au.gull(); }
  Au.padTimer-=dt; if(Au.padTimer<0){ Au.padTimer=7.5; Au.pad(); }

  if(state==='play'||state==='finale'){
    if(boat.onBoat) updateBoat(dt); else updatePlayer(dt);
    updateSheep(dt); updateCyclops(dt); updateNPCs(dt); updateSirens(dt); updateScylla(dt);
    updateChary(dt); updateTurtle(dt); updateDolphins(dt);
    buildPrompt(); checkSheepDelivery();
  }
  updateCamera(dt);
  // particles & sprites
  splashP.update(dt,9); sparkleP.update(dt,-0.5);
  for(const n of noteSprites){ n.ph+=dt; const y=2.2+Math.sin(n.ph*1.4)*0.4+n.ph%3*0.9;
    n.sp.position.set(n.s.x+Math.sin(n.ph*0.9)*n.r*0.3, n.s.g.position.y+y, n.s.z+Math.cos(n.ph*0.7)*n.r*0.3);
    n.sp.material.opacity=0.5+0.4*Math.sin(n.ph*2); }
  for(const z of zSprites){ z.ph+=dt;
    if(flags.cycSleep){ const p=(z.ph%3)/3; z.sp.position.set(cyclops.x+1.5+p*1.4, cyclops.g.position.y+4.4+p*1.6, cyclops.z);
      z.sp.material.opacity=(1-p)*0.85; z.sp.scale.setScalar(0.6+p*0.9); } else z.sp.material.opacity=0; }
  updateFireflies(); updateButterflies(dt);
  // campfire flicker
  fireLight.intensity=(1.0+Math.sin(t*11.3)*0.18+Math.sin(t*23.7)*0.12)*(0.7+nightF*1.1);
  flame.scale.set(1+Math.sin(t*11)*0.12,1+Math.sin(t*13.7)*0.22,1+Math.cos(t*10.3)*0.12);
  flameCore.scale.y=1+Math.sin(t*15.1)*0.25;
  flameMat.opacity=0.7+Math.sin(t*17)*0.15;
  // toast/bubble timers
  if(toastT>0){ toastT-=dt; if(toastT<=0) toastEl.classList.remove('on'); }
  if(bubbleT>0){ bubbleT-=dt; if(bubbleT<=0) bubbleEl.classList.remove('on'); }
  if(bubbleTarget&&bubbleT>0){ const o=bubbleTarget.g||bubbleTarget;
    const p=projectToScreen(o.position!==undefined?o.position.x:(bubbleTarget.x), (o.position?o.position.y:heightAt(bubbleTarget.x,bubbleTarget.z))+(bubbleTarget===cyclops?4.6:2.6), o.position?o.position.z:bubbleTarget.z);
    bubbleEl.style.left=p.x+'px'; bubbleEl.style.top=(p.y-70)+'px'; }
  // dialogue typewriter
  if(dlgOpen){ const full=dlgLines[dlgI];
    if(dlgChars<full.length){ dlgChars=Math.min(full.length,dlgChars+dt*34); dlgText.textContent=full.slice(0,Math.floor(dlgChars)); } }
}

function updatePlayer(dt){
  if(moveLock||cutscene){ walkAnim(player.group,player.walkPh,0.0); return; }
  const inp=moveInput(); const f={x:-Math.sin(camYaw),z:-Math.cos(camYaw)}, r={x:-f.z,z:f.x};
  let mx=f.x*-inp.y+r.x*inp.x, mz=f.z*-inp.y+r.z*inp.x;
  const ml=Math.hypot(mx,mz);
  if(ml>0.01){ mx/=ml;mz/=ml;
    const sp=6.4; const nx=player.x+mx*sp*dt, nz=player.z+mz*sp*dt;
    if(groundAt(nx,nz)>0.18){ player.x=nx; player.z=nz; }
    else { // slide along shore
      if(groundAt(nx,player.z)>0.18) player.x=nx;
      else if(groundAt(player.x,nz)>0.18) player.z=nz;
    }
    player.heading=angLerp(player.heading,Math.atan2(mx,mz),1-Math.exp(-12*dt));
    player.walkPh+=dt*10;
    player.speed=damp(player.speed,sp,8,dt);
  } else player.speed=damp(player.speed,0,10,dt);
  { // collision vs props & characters (skip if a push would land us in the sea)
    const ox=player.x, oz=player.z;
    const p=resolveCollide(player.x,player.z,0.45);
    for(const n of Object.values(npcs)) pushOut(p,n.x,n.z,1.0);
    pushOut(p,cyclops.x,cyclops.z,1.8);
    if(p[0]!==ox||p[1]!==oz){
      if(groundAt(p[0],p[1])>0.15){ player.x=p[0]; player.z=p[1]; } }
  }
  player.y=groundAt(player.x,player.z);
  player.group.position.set(player.x,player.y,player.z);
  player.group.rotation.y=player.heading;
  walkAnim(player.group,player.walkPh,clamp(player.speed/6,0,1));
  player.island=islandAt(player.x,player.z);
  // zone toasts
  if(player.island!==player._lastIsland){ player._lastIsland=player.island;
    if(player.island===1) toast('Νησί του Κύκλωπα 👁 — πρόσεχε το μάτι του!',3.6);
    else if(player.island===3||player.island===4) toast('Στενά της Σκύλλας 🐍',3);
  }
  // turtle greet from shore is unlikely; handled via prompt below
}

function updateBoat(dt){
  const inp=moveInput();
  const fwd=-inp.y, turn=-inp.x;
  boat.v=damp(boat.v,fwd*11,1.7,dt);
  // rudder always answers — no more "can't turn until moving", no flip when reversing
  boat.heading+=turn*dt*(1.5+0.9*clamp(Math.abs(boat.v)/11,0,1));
  let nx=boat.x+Math.sin(boat.heading)*boat.v*dt, nz=boat.z+Math.cos(boat.heading)*boat.v*dt;
  // world bounds + dock + grounding
  if(Math.hypot(nx,nz)>420){ nx=boat.x;nz=boat.z; }
  const dockHit=nx>-2.9&&nx<2.9&&nz>40.2&&nz<58.8;
  if(dockHit||heightAt(nx,nz)>-0.75){ if(Math.abs(boat.v)>2.5) burstSplash(boat.x,0.4,boat.z,8,0.9); boat.v*=-0.25; }
  else { boat.x=nx; boat.z=nz; }
  // safety: if somehow beached (hazard knockback), drift toward deeper water
  if(heightAt(boat.x,boat.z)>-0.4){ let ba=0,bh=1e9;
    for(let k=0;k<8;k++){ const a=k*Math.PI/4, h=heightAt(boat.x+Math.sin(a)*3,boat.z+Math.cos(a)*3); if(h<bh){bh=h;ba=a;} }
    boat.x+=Math.sin(ba)*4*dt; boat.z+=Math.cos(ba)*4*dt; }
  boat.crashCd=(boat.crashCd||0)-dt;
  const wy=waveY(boat.x,boat.z,t);
  boat.y=wy+0.32;
  const e=2.2, sx=(waveY(boat.x+e,boat.z,t)-waveY(boat.x-e,boat.z,t))/(2*e), sz=(waveY(boat.x,boat.z+e,t)-waveY(boat.x,boat.z-e,t))/(2*e);
  boat.g.position.set(boat.x,boat.y,boat.z);
  boat.g.rotation.set(sz*0.5,boat.heading,-sx*0.5-turn*0.12,'YXZ');
  // player stands on deck
  player.x=boat.x; player.z=boat.z; player.y=boat.y+0.6;
  player.group.position.set(boat.x-Math.sin(boat.heading)*0.6,boat.y+0.62,boat.z-Math.cos(boat.heading)*0.6);
  player.group.rotation.y=boat.heading; walkAnim(player.group,0,0);
  // wake
  if(Math.abs(boat.v)>4&&Math.random()<dt*14) splashP.spawn(boat.x-Math.sin(boat.heading)*2.4,0.25,boat.z-Math.cos(boat.heading)*2.4,rand(-1,1),rand(0.5,1.5),rand(-1,1),rand(0.4,0.8));
  // dolphins
  dolT-=dt; if(dolT<0){ dolT=rand(16,30); spawnDolphins(boat.x,boat.z,boat.heading); }

  /* ---- hazards ---- */
  // Χάρυβδη pull
  const dc=Math.max(dist2(boat.x,boat.z,chary.x,chary.z),0.001);
  if(dc<26){ const f=1-dc/26; const px=(chary.x-boat.x)/dc, pz=(chary.z-boat.z)/dc;
    boat.x+=px*f*7*dt; boat.z+=pz*f*7*dt;
    if(dc<6.5&&catchCd<=0){ catchCd=3; let ea=rand(Math.PI*2), ex=chary.x, ez=chary.z;
      for(let k=0;k<8;k++){ ex=chary.x+Math.cos(ea)*24; ez=chary.z+Math.sin(ea)*24;
        if(heightAt(ex,ez)<-0.9) break; ea+=Math.PI/4; }
      boat.x=ex; boat.z=ez; boat.v=8; boat.heading=Math.atan2(ex-chary.x,ez-chary.z);
      burstSplash(chary.x,1,chary.z,22,1.6); shakeT=0.8; toast('Η Χάρυβδη σε ξέφτυσε! 🌀'); } }
  // Σειρήνες pull (or wave hello) — the song drags you onto their rocks
  const I2=ISLANDS[2], ds=Math.max(dist2(boat.x,boat.z,I2.x,I2.z),0.001);
  const inSiren=ds<I2.r+42;
  if(inSiren&&!flags.hasWax){ const f=1-ds/(I2.r+42);
    const sx2=boat.x+(I2.x-boat.x)/ds*f*5.5*dt, sz2=boat.z+(I2.z-boat.z)/ds*f*5.5*dt;
    if(heightAt(sx2,sz2)<-0.7){ boat.x=sx2; boat.z=sz2; }
    else if(boat.crashCd<=0){ boat.crashCd=2.5;
      const a=Math.atan2(boat.x-I2.x,boat.z-I2.z);
      boat.x+=Math.sin(a)*8; boat.z+=Math.cos(a)*8; boat.v=-3;
      burstSplash(boat.x,0.6,boat.z,16,1.3); shakeT=0.7;
      toast('Τα βράχια των Σειρήνων! Χωρίς κερί, το τραγούδι τραβά τη βάρκα. 🎶',3.4); } }
  Au.siren(inSiren);
  if(inSiren&&flags.hasWax&&!boat._sirenWaved){ boat._sirenWaved=true;
    toast('Το κερί κρατάει — οι Σειρήνες σε χαιρετούν! 🎶'); for(const s of sirenList) burstSparkle(s.x,3,s.z,6); }
  if(!inSiren) boat._sirenWaved=false;
  // Σκύλλα lane check
  const dStr=dist2(boat.x,boat.z,STRAIT.x,STRAIT.z);
  if(dStr<26){ if(!boat._inStrait){ boat._inStrait=true; toast('Η Σκύλλα στα στενά — πέρασε ανάμεσα στους ρυθμούς της! 🐍',3.6); } }
  else if(boat._inStrait){ boat._inStrait=false;
    if(!flags.scyllaPass){ flags.scyllaPass=true; Au.chime(); toast('Πέρασες τη Σκύλλα! Η Αθηνά θα χαμογελάσει.'); save(); } }
  // turtle greeting from boat
  if(!flags.greetedTurtle&&dist2(boat.x,boat.z,turtle.g.position.x,turtle.g.position.z)<7) greetTurtle();
}

function updateSheep(dt){
  for(const s of sheepList){
    if(s.penned){ // wander inside pen
      s.t-=dt; if(s.t<0){ s.t=rand(1.5,4); s.tx=PEN_C.x+rand(-4,4); s.tz=PEN_C.z+rand(-3.5,3.5); }
      moveSheep(s,dt,0.9); continue;
    }
    if(s.following){
      const d=dist2(s.x,s.z,player.x,player.z);
      if(d>2.2){ const a=Math.atan2(player.x-s.x,player.z-s.z); const sp=d>8?4.4:2.4;
        const nx=s.x+Math.sin(a)*sp*dt, nz=s.z+Math.cos(a)*sp*dt;
        if(heightAt(nx,nz)>0.35){ s.x=nx; s.z=nz; }
        [s.x,s.z]=resolveCollide(s.x,s.z,0.4,true); // sheep slip under fence rails
        s.heading=angLerp(s.heading,a,0.2); s.bob+=dt*8;
      } else s.bob+=dt*2;
      s.g.position.set(s.x,heightAt(s.x,s.z)+Math.abs(Math.sin(s.bob))*0.08,s.z);
      s.g.rotation.y=s.heading; continue;
    }
    // wander on Ithaca
    s.t-=dt; if(s.t<0){ s.t=rand(2,5); const a=rand(Math.PI*2),rr=rand(4,20);
      s.tx=clamp(s.x+Math.cos(a)*rr,-40,40); s.tz=clamp(s.z+Math.sin(a)*rr,-34,34);
      if(heightAt(s.tx,s.tz)<0.9){ s.tx=s.x; s.tz=s.z; } }
    moveSheep(s,dt,0.8);
  }
}
function moveSheep(s,dt,sp){
  const d=dist2(s.x,s.z,s.tx,s.tz);
  if(d>0.6){ const a=Math.atan2(s.tx-s.x,s.tz-s.z);
    s.x+=Math.sin(a)*sp*dt; s.z+=Math.cos(a)*sp*dt;
    if(!s.penned) [s.x,s.z]=resolveCollide(s.x,s.z,0.4,true);
    s.heading=angLerp(s.heading,a,0.1); s.bob+=dt*6;
    s.g.userData.head.rotation.x=0;
  } else { s.g.userData.head.rotation.x=0.6+Math.sin(t*2+s.bob)*0.15; } // graze
  s.g.position.set(s.x,heightAt(s.x,s.z)+Math.abs(Math.sin(s.bob))*0.06,s.z);
  s.g.rotation.y=s.heading;
}

function updateCyclops(dt){
  const c=cyclops, g=c.g, u=g.userData;
  if(c.mode==='sleep'){ g.rotation.z=damp(g.rotation.z,0.62,3,dt); u.head.rotation.x=damp(u.head.rotation.x,0.9,3,dt);
    c.cone.material.opacity=0; return; }
  g.rotation.z=damp(g.rotation.z,0,4,dt);
  let target=null,sp=1.5;
  if(c.mode==='patrol'){ target=c.wps[c.wp]; if(dist2(c.x,c.z,target[0],target[1])<1.5){ c.wp=(c.wp+1)%c.wps.length; }
    if(Math.random()<dt*0.08&&bubbleT<=0) bubble(c,Math.random()<0.5?'ΓΡΟΥΛΛ...':'ΠΟΥ ΕΙΣΑΙ, ΜΙΚΡΟΙ;',2); }
  else if(c.mode==='goto'){ target=[c.tx,c.tz]; sp=2.6; if(dist2(c.x,c.z,c.tx,c.tz)<1.2){ c.mode='idle'; target=null; } }
  else if(c.mode==='drink'){ u.head.rotation.x=-0.5+Math.sin(t*6)*0.15; }
  else if(c.mode==='chase'){ target=[player.x,player.z]; sp=5.5; }
  if(target){ const a=Math.atan2(target[0]-c.x,target[1]-c.z);
    c.x+=Math.sin(a)*sp*dt; c.z+=Math.cos(a)*sp*dt; c.heading=angLerp(c.heading,a,0.12);
    c.bob=(c.bob||0)+dt*sp*2.4; walkAnimCyc(c,1);
  } else walkAnimCyc(c,0);
  g.position.set(c.x,heightAt(c.x,c.z),c.z); g.rotation.y=c.heading;
  // detection: player on cyclops island, inside vision cone
  c.cone.material.opacity=damp(c.cone.material.opacity,0.10,4,dt);
  if(state==='play'&&!boat.onBoat&&!cutscene&&catchCd<=0&&player.island===1&&c.mode!=='drink'){
    const d=dist2(c.x,c.z,player.x,player.z);
    if(d<15){ const pa=Math.atan2(player.x-c.x,player.z-c.z);
      let da=pa-c.heading; while(da>Math.PI)da-=Math.PI*2; while(da<-Math.PI)da+=Math.PI*2;
      if(Math.abs(da)<0.62){ c.cone.material.opacity=0.32; c.cone.material.color.setHex(0xff5e4a); caught(); }
      else c.cone.material.color.setHex(0xffb45e);
    } else c.cone.material.color.setHex(0xffb45e);
  }
}
function walkAnimCyc(c,amt){ const u=c.g.userData, ph=c.bob||0;
  u.l1.rotation.x=Math.sin(ph)*0.55*amt; u.l2.rotation.x=-Math.sin(ph)*0.55*amt;
  u.a1.rotation.x=-Math.sin(ph)*0.4*amt; u.a2.rotation.x=Math.sin(ph)*0.4*amt;
  u.pupil.position.z=0.86+Math.sin(t*1.3)*0.02;
}

function updateNPCs(dt){
  for(const [id,n] of Object.entries(npcs)){
    const d=dist2(n.x,n.z,player.x,player.z);
    const ga=n.g;
    if(d<6&&!boat.onBoat){ const a=Math.atan2(player.x-n.x,player.z-n.z);
      ga.rotation.y=angLerp(ga.rotation.y,a,1-Math.exp(-6*dt)); }
    ga.position.y=groundAt(n.x,n.z)+Math.sin(t*1.6+n.bob)*0.04;
    if(id==='athena'&&n.owl){ n.owl.rotation.y=Math.sin(t*2.2)*0.6; n.owl.position.y=1.62+Math.sin(t*3)*0.03; }
  }
  for(const s of sailors){
    if(s.walkTo){ const a=Math.atan2(s.home.x-s.g.position.x,s.home.z-s.g.position.z);
      const d=dist2(s.g.position.x,s.g.position.z,s.home.x,s.home.z);
      if(d>0.8){ s.g.position.x+=Math.sin(a)*2.4*dt; s.g.position.z+=Math.cos(a)*2.4*dt; s.g.rotation.y=a; }
      else s.walkTo=false;
      s.g.position.y=heightAt(s.g.position.x,s.g.position.z); }
    else s.g.position.y=heightAt(s.g.position.x,s.g.position.z)+Math.sin(t*1.7+s.x)*0.04;
  }
}

function updateSirens(dt){
  for(const s of sirenList){ const u=s.g.userData;
    const flap=(flags.hasWax&&dist2(boat.x,boat.z,ISLANDS[2].x,ISLANDS[2].z)<ISLANDS[2].r+42)?3:1.2;
    u.w1.rotation.z=0.5+Math.sin(t*flap+s.ph)*0.5; u.w2.rotation.z=-0.5-Math.sin(t*flap+s.ph)*0.5;
    s.g.position.y=heightAt(s.x,s.z)+Math.sin(t*1.3+s.ph)*0.06;
  }
}

function updateScylla(dt){
  if(scylla.cd>0)scylla.cd-=dt;
  for(const h of scylla.heads){
    const cyc=(t+h.off)%4.2, lunge=cyc<0.7;
    const u=h.pivot.userData;
    if(lunge){ h.pivot.rotation.x=damp(h.pivot.rotation.x,u.baseRotX+1.15,10,dt); }
    else { h.pivot.rotation.x=damp(h.pivot.rotation.x,u.baseRotX+Math.sin(t*1.5+h.off)*0.12,4,dt); }
    u.head.rotation.z=Math.sin(t*2+h.off)*0.15;
    // hit check
    if(lunge&&boat.onBoat&&scylla.cd<=0){
      const d=dist2(boat.x,boat.z,h.pivot.position.x,h.pivot.position.z);
      if(d<10){ scylla.cd=2.5; const a=Math.atan2(boat.x-h.pivot.position.x,boat.z-h.pivot.position.z);
        let kx=boat.x+Math.sin(a)*9, kz=boat.z+Math.cos(a)*9;
        if(heightAt(kx,kz)>-0.75){ const a2=Math.atan2(STRAIT.x-boat.x,STRAIT.z-boat.z);
          kx=boat.x+Math.sin(a2)*7; kz=boat.z+Math.cos(a2)*7; }
        boat.x=kx; boat.z=kz; boat.v=6;
        burstSplash(boat.x,1,boat.z,18,1.4); shakeT=0.7; Au.roar();
        toast('Η Σκύλλα σε χτύπησε! Πέρασε ανάμεσα στα χτυπήματά της. 🐍'); }
    }
  }
}

function updateChary(dt){
  chary.a+=dt*0.055; chary.x=CHARY_C.x+Math.cos(chary.a)*CHARY_C.r; chary.z=CHARY_C.z+Math.sin(chary.a)*CHARY_C.r;
  chary.g.position.set(chary.x,waveY(chary.x,chary.z,t)*0.4,chary.z);
  let i=0; for(const ring of chary.g.children){ if(ring.geometry.type==='TorusGeometry') ring.rotation.z+=dt*(1.6-i*0.3)*(i%2?-1:1); i++; }
}

function updateTurtle(dt){
  turtle.a+=dt*0.22; const cx=100,cz=105;
  turtle.g.position.set(cx+Math.cos(turtle.a)*8, waveY(cx,cz,t)*0.5+0.1, cz+Math.sin(turtle.a)*8);
  turtle.g.rotation.y=-turtle.a;
}

function updateDolphins(dt){
  for(let i=dolphins.length-1;i>=0;i--){ const d=dolphins[i]; d.t+=dt; d.life-=dt;
    if(d.life<=0){ scene.remove(d.g); dolphins.splice(i,1); continue; }
    const travel=d.t*7;
    d.g.position.set(d.bx+Math.sin(d.heading)*travel+Math.cos(d.heading)*d.side*4,
      Math.max(Math.sin(d.t*2.6)*1.6-0.4,-0.6)+waveY(d.bx,d.bz,t),
      d.bz+Math.cos(d.heading)*travel-Math.sin(d.heading)*d.side*4);
    d.g.rotation.y=d.heading+Math.PI/2*0; d.g.rotation.x=-Math.cos(d.t*2.6)*0.7;
    if(Math.random()<dt*6) splashP.spawn(d.g.position.x,0.3,d.g.position.z,rand(-1,1),rand(1,2),rand(-1,1),0.4);
  }
}

/* ============================== UI wiring ============================== */
function toggleMute(){ Au.muted=!Au.muted; if(Au.master) Au.master.gain.value=Au.muted?0:0.9;
  $('muteBtn').textContent=Au.muted?'🔇':'🔊'; save(); }
$('muteBtn').addEventListener('click',toggleMute);
$('helpBtn').addEventListener('click',()=>$('help').classList.toggle('hidden'));
$('helpClose').addEventListener('click',()=>$('help').classList.add('hidden'));
$('resetBtn').addEventListener('click',()=>{ clearSave(); location.reload(); });

function start(){
  Au.init(); if(Au.ctx&&Au.ctx.state==='suspended')Au.ctx.resume();
  if(flags.cycSleep) Au.snore(true);
  $('title').classList.add('hidden'); state='play';
  toast(isTouch?'Αριστερό joystick για βήμα — κουμπί για επαφή':'WASD/βέλη για βήμα — E για επαφή',5);
  updateObjective(); updateInv();
}
$('startBtn').addEventListener('click',start);
$('newBtn').addEventListener('click',()=>{ clearSave(); location.reload(); });

/* restore save */
{
  const s=loadSave();
  if(s){ Object.assign(flags,s.flags); if(typeof s.px==='number'){ player.x=s.px; player.z=s.pz; }
    if(typeof s.tod==='number') tod=s.tod; if(s.muted){ Au.muted=true; $('muteBtn').textContent='🔇'; }
    if(flags.hasBoat){ boat.unlocked=true; boat.g.visible=true; }
    if(flags.cycSleep){ cyclops.mode='sleep'; cyclops.g.rotation.z=0.62; }
    for(const sh of sheepList.slice(0,flags.sheep)){ sh.penned=true; sh.mode='pen';
      sh.x=PEN_C.x+rand(-4,4); sh.z=PEN_C.z+rand(-3,3); }
    if(s.flags.sailorsFreed){ for(const sl of sailors){ sl.freed=true; sl.g.position.set(sl.home.x,heightAt(sl.home.x,sl.home.z),sl.home.z); } }
    $('newBtn').classList.remove('hidden');
  }
  player.y=groundAt(player.x,player.z);
  player.group.position.set(player.x,player.y,player.z);
  updateObjective(); updateInv();
}

/* ============================== main loop ============================== */
let emaMs=16, qualityTier=isTouch?1:0, qT=0;
function frame(ts){
  const now=ts/1000; let dt=Math.min(0.05,now-(lastT||now)); lastT=now;
  const ms=performance.now();
  update(dt);
  renderer.render(scene,camera);
  // adaptive quality
  emaMs=emaMs*0.95+(performance.now()-ms)*0.05; qT+=dt;
  if(qT>2.5){ qT=0;
    if(emaMs>26&&qualityTier<2){ qualityTier++;
      if(qualityTier===1){ DPR=Math.min(DPR,1.25); sun.shadow.mapSize.set(1024,1024); sun.shadow.map&&sun.shadow.map.dispose(); sun.shadow.map=null; }
      if(qualityTier===2){ DPR=1; renderer.shadowMap.enabled=false; }
      applySize(); }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

/* debug/verification handle */
window.__nostos={ THREE,scene,camera,renderer,player,boat,cyclops,sheepList,sailors,flags,turtle,scylla,chary,
  heightAt,islandAt,waveY,groundAt,PEN_C,WINE,CAMP,GROTTO,STRAIT,
  colCircles,colBoxes,resolveCollide,
  state:()=>state, start, petSheep:(i)=>petSheep(sheepList[i]), talkTo, takeWine, giveWine, freeSailor:(i)=>freeSailor(sailors[i]),
  boardBoat,disembark,greetTurtle,caught, update:(n=1,dt=1/60)=>{for(let i=0;i<n;i++)update(dt);},
  setTod:v=>{tod=v}, tod:()=>tod, penned:()=>sheepList.filter(s=>s.penned).length,
  input:()=>({joy:{...joy},keys}), camH:()=>camH };
