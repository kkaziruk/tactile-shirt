import * as T from './vendor/three.module.min.js';

export const THEMES={
  lab:{shirt:'#f4f4f2',thread:'#b9bdc1',pad:'#1d1f23',plate:'#232529',lo:'#ffb0bd',mid:'#e20a3a',hi:'#5e0022',env:1,floor:.26},
  film:{shirt:'#f3f4f5',thread:'#c9ced3',pad:'#22252a',plate:'#2b2e33',lo:'#ffb9c4',mid:'#e8103f',hi:'#6d0028',env:1,floor:.2},
  slate:{shirt:'#3a4048',thread:'#6b737d',pad:'#c9cdd1',plate:'#24272b',lo:'#ffb3a8',mid:'#f0303a',hi:'#7a0018',env:1,floor:.22},
  navy:{shirt:'#1f3c6e',thread:'#6f8fc4',pad:'#23262b',plate:'#2b2e33',lo:'#ffd0b8',mid:'#ff4a3d',hi:'#a30d1c',env:1,floor:.2},
  maple:{shirt:'#23252a',thread:'#5a5f66',pad:'#7d2630',plate:'#2a2c30',lo:'#ffc2c9',mid:'#ee1f47',hi:'#8a0a30',env:1,floor:.24},
};
export const ROWS=6,COLS=7,GY=4.4;
export const rowY=r=>GY+2.5-r, colX=c=>c-3;
const lerp=(a,b,t)=>a+(b-a)*t;

export async function loadShirt(base='data/'){
  const [b,j]=await Promise.all([fetch(base+'shirt.bin').then(r=>r.arrayBuffer()),fetch(base+'shirt.json').then(r=>r.json())]);
  const [nv,nf]=new Uint32Array(b,0,2);let o=8;
  const q=new Uint16Array(b,o,nv*3);o+=nv*6;const n=new Int8Array(b,o,nv*3);o+=nv*3;const ao=new Uint8Array(b,o,nv);o+=nv;o+=(4-((nv*10)%4))%4;
  const idx=new Uint32Array(b,o,nf*3);
  const p=new Float32Array(nv*3),N=new Float32Array(nv*3),A=new Float32Array(nv);
  for(let i=0;i<nv*3;i++){p[i]=q[i]/65535*32-16;N[i]=n[i]/127}
  for(let i=0;i<nv;i++)A[i]=ao[i]/255;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('ao',new T.BufferAttribute(A,1));g.setIndex(new T.BufferAttribute(idx,1));
  return {geo:g,meta:j};
}
function heights(h){
  const f=(a,x,y)=>{const u=Math.min(h.nx-1.001,Math.max(0,(x-h.x0)/(h.x1-h.x0)*(h.nx-1))),v=Math.min(h.ny-1.001,Math.max(0,(y-h.y0)/(h.y1-h.y0)*(h.ny-1)));
    const i=u|0,j=v|0,s=u-i,t=v-j;return lerp(lerp(a[j][i],a[j][i+1],s),lerp(a[j+1][i],a[j+1][i+1],s),t)};
  return {f:(x,y)=>f(h.f,x,y),b:(x,y)=>f(h.b,x,y)};
}
/* a sheet that lies on the body and can morph to flat */
function sheet(H,side,x0,x1,y0,y1,off,crease=0){
  const nx=Math.max(2,Math.round((x1-x0)*6)),ny=Math.max(2,Math.round((y1-y0)*6)),P=[],F=[],U=[],I=[];
  const z=(x,y)=>side>0?H.f(x,y):H.b(x,y);
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const x=lerp(x0,x1,i/nx),y=lerp(y0,y1,j/ny);
    const c=crease*(Math.sin(x*5.1+y*2.3)*.5+Math.sin(x*2.2-y*6.1+1.3)*.5+Math.sin(x*11+y*7)*.25);
    P.push(x,y,z(x,y)+side*(off+c));F.push(x,y,side*(5.2+c));U.push(i/nx,j/ny)}
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;side>0?I.push(a,b,d,a,d,c):I.push(a,d,b,a,c,d)}
  const mk=arr=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setIndex(I);g.computeVertexNormals();return g};
  const g=mk(P),f=mk(F);g.setAttribute('uv',new T.Float32BufferAttribute(U,2));
  g.morphAttributes.position=[f.attributes.position];g.morphAttributes.normal=[f.attributes.normal];return g;
}
function softboxes(){
  const s=new T.Scene();s.background=new T.Color(.62,.64,.67);
  const box=(w,h,p,i)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(i,i,i),side:T.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);s.add(m)};
  box(9,5,[-6,3,8],7);box(3,11,[10,0,3],4.5);box(12,2.4,[0,-10,5],3);box(8,2,[0,10,2],3.5);
  const d=new T.Mesh(new T.PlaneGeometry(40,40),new T.MeshBasicMaterial({color:new T.Color(.12,.12,.13)}));d.position.z=-7;s.add(d);
  return s;
}
const KNIT=`
 vec3 kp=vObj; vec3 an=abs(vObjN);
 vec2 kuv=an.z>max(an.x,an.y)?kp.xy:(an.x>an.y?vec2(kp.z,kp.y):vec2(kp.x,kp.z));
 float fw=max(fwidth(kuv.x),fwidth(kuv.y))*26.; float kfade=1.-smoothstep(.2,.55,fw);
 vec2 k=kuv*vec2(26.,19.)*3.14159; float kx=cos(k.x)*1.; float ky=cos(k.y+abs(sin(k.x*.5))*2.2);
 vec3 tv=normalize(cross(vec3(0.,1.,0.),vObjN)+1e-4);
 normal=normalize(normal+kfade*.16*(normalize((viewMatrix*vec4(tv,0.)).xyz)*kx+normalize((viewMatrix*vec4(cross(vObjN,tv),0.)).xyz)*ky*.6));
`;
export class Rig{
  constructor(canvas,shirt,themeName='film'){
    this.th=THEMES[themeName];this.meta=shirt.meta;
    const R=this.R=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance'});
    R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.toneMapping=T.NeutralToneMapping;R.toneMappingExposure=1.0;
    const S=this.S=new T.Scene();this.cam=new T.PerspectiveCamera(28,1,1,400);
    const pm=new T.PMREMGenerator(R);S.environment=pm.fromScene(softboxes(),.03).texture;S.environmentIntensity=.62;
    const L=this.key=new T.DirectionalLight('#fffaf4',2.3);L.position.set(-22,16,44);L.castShadow=true;L.shadow.mapSize.set(2048,2048);L.shadow.radius=5;L.shadow.bias=-.0006;L.shadow.normalBias=.06;
    Object.assign(L.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:5,far:110});S.add(L);
    const L2=new T.DirectionalLight('#dfe9ff',.5);L2.position.set(30,-20,18);S.add(L2);
    this.body=new T.Group();S.add(this.body);
    this.H=heights(shirt.meta.h);
    this._shirt(shirt.geo);this.front=this._sensor(1);this.back=this._sensor(-1);this._bench();this._bar();
    this.heat(this.front,null);this.heat(this.back,null);
  }
  _shirt(g){
    const u=this.th;const m=new T.MeshPhysicalMaterial({color:u.shirt,roughness:.82,sheen:.5,sheenRoughness:.5,sheenColor:new T.Color('#ffffff'),transparent:true});
    m.onBeforeCompile=s=>{
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float ao;varying float vAo;varying vec3 vObj;varying vec3 vObjN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvAo=ao;vObj=position;vObjN=normal;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAo;varying vec3 vObj;varying vec3 vObjN;')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+KNIT)
        .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=mix(.45,1.,smoothstep(.1,1.,vAo));');
    };
    const M=this.shirt=new T.Mesh(g,m);M.castShadow=M.receiveShadow=true;this.body.add(M);
    const inn=new T.Mesh(g,new T.MeshStandardMaterial({color:new T.Color(u.shirt).multiplyScalar(.42),roughness:1,side:T.BackSide,transparent:true}));inn.receiveShadow=true;this.body.add(inn);this.inner=inn;
    const line=(pts,r,mat,closed)=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)),closed);const t=new T.Mesh(new T.TubeGeometry(c,pts.length*2,r,8,closed),mat);t.castShadow=true;this.trim.add(t)};
    this.trim=new T.Group();this.body.add(this.trim);
    const hemM=this.hemM=new T.MeshPhysicalMaterial({color:new T.Color(u.shirt).multiplyScalar(.93),roughness:.85,transparent:true}),stM=this.stM=new T.MeshStandardMaterial({color:u.thread,roughness:.7,transparent:true});
    const L=this.meta.loops;for(const k in L)line(L[k].slice(0,-1),k==='neck'?.3:.17,hemM,true);
    for(const s of this.meta.seams){const c=s.map(p=>new T.Vector3(...p)).map(v=>v.multiplyScalar(1.0008));line(c.map(v=>[v.x,v.y,v.z]),.045,stM,false)}
  }
  _sensor(side){
    const H=this.H,G=new T.Group();this.body.add(G);G.layers5=[];
    const silver=()=>new T.MeshPhysicalMaterial({color:'#b9bcbd',metalness:.72,roughness:.42,side:T.DoubleSide,transparent:true});
    const velo=new T.MeshPhysicalMaterial({color:'#17181b',roughness:.34,clearcoat:.5,clearcoatRoughness:.3,side:T.DoubleSide,transparent:true});
    const film=()=>new T.MeshPhysicalMaterial({color:'#ffffff',roughness:.12,metalness:0,transparent:true,opacity:.10,side:T.DoubleSide,depthWrite:false,clearcoat:1});
    const y0=GY-3.2,y1=GY+3.2;
    const add=(i,geo,mat,sh=true)=>{const m=new T.Mesh(geo,mat);m.castShadow=sh;m.receiveShadow=true;m.morphTargetInfluences=[0];(G.layers5[i]??=(()=>{const g=new T.Group();G.add(g);return g})()).add(m);return m};
    add(0,sheet(H,side,-3.9,3.9,y0-.2,y1+.2,.03,.012),film(),false);
    const s1=silver();for(let c=0;c<COLS;c++)add(1,sheet(H,side,colX(c)-.25,colX(c)+.25,y0-1,y1-.1,.06,.008),s1);
    add(2,sheet(H,side,-3.7,3.7,y0,y1,.10,.012),velo);
    const s2=silver();for(let r=0;r<ROWS;r++)add(3,sheet(H,side,-4.7,3.6,rowY(r)-.25,rowY(r)+.25,.14,.010),s2);
    add(4,sheet(H,side,-3.9,3.9,y0-.2,y1+.2,.20,.014),film(),false);
    const tex=new T.DataTexture(new Uint8Array(ROWS*COLS*4),COLS,ROWS);tex.needsUpdate=true;
    const u={map:{value:tex},lo:{value:new T.Color(this.th.lo)},mid:{value:new T.Color(this.th.mid)},hi:{value:new T.Color(this.th.hi)},scan:{value:-1},op:{value:1}};
    const hm=new T.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`
      #include <common>
      #include <morphtarget_pars_vertex>
      varying vec2 v;void main(){v=uv;
      #include <begin_vertex>
      #include <morphtarget_vertex>
      gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);}`,fragmentShader:`
      varying vec2 v;uniform sampler2D map;uniform vec3 lo,mid,hi;uniform float scan,op;
      float at(vec2 c){c=clamp(c,vec2(0.),vec2(6.,5.));return texelFetch(map,ivec2(c),0).r;}
      vec4 w(float t){float a=t*t,b=a*t;return vec4(-b+3.*a-3.*t+1.,3.*b-6.*a+4.,-3.*b+3.*a+3.*t+1.,b)/6.;}
      float field(vec2 p){vec2 i=floor(p),f=p-i;vec4 a=w(f.x),b=w(f.y);float s=0.;for(int y=0;y<4;y++)for(int x=0;x<4;x++)s+=a[x]*b[y]*at(i+vec2(float(x)-1.,float(y)-1.));return s;}
      vec3 ramp(float t){return t<.5?mix(lo,mid,smoothstep(0.,.5,t)):mix(mid,hi,smoothstep(.5,1.,t));}
      void main(){vec2 p=vec2(v.x*7.,(1.-v.y)*6.);vec2 c=floor(p),f=abs(fract(p)-.5);float val=at(c),fl=field(p-.5);
        float aa=fwidth(p.x);float sq=1.-smoothstep(.25-aa,.25+aa,max(f.x,f.y));
        float ed=smoothstep(.0,.3,min(min(p.x,7.-p.x),min(p.y,6.-p.y)));
        float a1=sq*smoothstep(.04,.16,val);float a0=.62*smoothstep(.10,.5,fl)*ed;
        vec3 col=mix(ramp(fl),ramp(val),a1);float a=max(a0,a1);
        float id=c.y*7.+c.x;float sc=scan<0.?0.:sq*step(abs(id-scan),.5);
        col=mix(col,mid,sc);a=max(a,sc);gl_FragColor=vec4(col,a*op);
        #include <colorspace_fragment>
      }`});
    const hs=new T.Mesh(sheet(H,side,-3.5,3.5,GY-3,GY+3,.23,0),hm);hs.morphTargetInfluences=[0];hs.renderOrder=5;G.add(hs);G.heat=hs;G.u=u;G.tex=tex;G.side=side;return G;
  }
  /* vals: 42 numbers 0..1, or null */
  heat(G,vals){const d=G.tex.image.data;for(let i=0;i<42;i++){d[i*4]=vals?Math.max(0,Math.min(255,vals[i]*255)):0;d[i*4+3]=255}G.tex.needsUpdate=true}
  explode(G,e){const gap=1.75;G.layers5.forEach((g,i)=>{g.position.z=G.side*(i-1)*gap*e;g.children.forEach(m=>m.morphTargetInfluences[0]=Math.min(1,e*1.4))});G.heat.position.z=G.side*3*gap*e;G.heat.morphTargetInfluences[0]=Math.min(1,e*1.4);G.position.z=G.side*2.2*e}
  _bench(){
    const g=this.bench=new T.Group();this.S.add(g);
    const w=11.6,l=47,h=2.7,r=.75;const sh=new T.Shape();const x=w/2-r,y=l/2-r;
    sh.absarc(x,y,r,0,Math.PI/2);sh.absarc(-x,y,r,Math.PI/2,Math.PI);sh.absarc(-x,-y,r,Math.PI,Math.PI*1.5);sh.absarc(x,-y,r,Math.PI*1.5,Math.PI*2);
    const ge=new T.ExtrudeGeometry(sh,{depth:h-1,bevelEnabled:true,bevelSize:.5,bevelThickness:.5,bevelSegments:6,curveSegments:10});
    const p=new T.Mesh(ge,new T.MeshPhysicalMaterial({color:this.th.pad,roughness:.46,clearcoat:.25,clearcoatRoughness:.5,transparent:true}));p.position.set(0,-6,-5.15-h+.5);p.castShadow=p.receiveShadow=true;g.add(p);
    const st=new T.MeshStandardMaterial({color:'#8d9298',metalness:.85,roughness:.35,transparent:true});
    const tube=(a,b,rr=1)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b);const m=new T.Mesh(new T.CylinderGeometry(rr,rr,A.distanceTo(B),20),st);m.position.copy(A).add(B).multiplyScalar(.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.clone().sub(A).normalize());m.castShadow=true;g.add(m)};
    tube([0,14,-8.7],[0,-26,-8.7],1.1);for(const yy of [11,-23]){tube([0,yy,-8.7],[0,yy,-21],1.1);tube([-9,yy,-21],[9,yy,-21],1.1)}
    const fl=this.floor=new T.Mesh(new T.PlaneGeometry(260,260),new T.ShadowMaterial({opacity:this.th.floor}));fl.position.z=-22.1;fl.receiveShadow=true;this.S.add(fl);
  }
  _bar(){
    const g=this.bar=new T.Group();this.S.add(g);const st=new T.MeshStandardMaterial({color:'#c3c7ca',metalness:1,roughness:.27,transparent:true});
    const kn=new T.MeshStandardMaterial({color:'#9fa4a8',metalness:1,roughness:.55,transparent:true});
    const cyl=(r,l,x,m)=>{const c=new T.Mesh(new T.CylinderGeometry(r,r,l,40),m);c.rotation.z=Math.PI/2;c.position.x=x;c.castShadow=true;c.receiveShadow=true;g.add(c);return c};
    cyl(.55,52,0,st);cyl(.565,14,-14,kn);cyl(.565,14,14,kn);cyl(.565,5,0,kn);
    const rub=new T.MeshPhysicalMaterial({color:this.th.plate,roughness:.6,clearcoat:.15,transparent:true});
    const prof=[[1.0,-.9],[2.4,-.9],[2.6,-.55],[6.2,-.45],[6.6,-.95],[8.6,-.95],[8.86,-.7],[8.86,.7],[8.6,.95],[6.6,.95],[6.2,.45],[2.6,.55],[2.4,.9],[1.0,.9]].map(p=>new T.Vector2(...p));
    for(const s of [-1,1]){cyl(1.0,16.5,s*34.4,st);cyl(1.45,.9,s*26.2,st);const p=new T.Mesh(new T.LatheGeometry(prof,96),rub);p.rotation.z=Math.PI/2;p.position.x=s*27.8;p.castShadow=true;p.receiveShadow=true;g.add(p);cyl(1.7,1.0,s*29.6,kn)}
  }
  /* y on chest, lift above chest in inches, tilt radians */
  placeBar(y,lift,tilt=0){this.bar.position.set(0,y,this.H.f(0,y)+.35+.55+lift);this.bar.rotation.set(0,tilt,0)}
  size(w,h,dpr){this.w=w;this.h=h;this.R.setPixelRatio(dpr);this.R.setSize(w,h,false);this.cam.aspect=w/h}
  /* view: pos,tgt,up,fov,sx,sy (screen shift as a fraction) */
  look(v){const c=this.cam;c.position.set(...v.pos);c.up.set(...v.up);c.fov=v.fov;c.lookAt(...v.tgt);c.setViewOffset(this.w,this.h,-v.sx*this.w,v.sy*this.h,this.w,this.h);c.updateProjectionMatrix()}
  fade(g,a){g.visible=a>.02;g.traverse(o=>{if(o.isMesh){o.material.opacity=a;o.material.transparent=a<.995;o.castShadow=a>.6}})}
  project(p){const v=new T.Vector3(...p).project(this.cam);return [(v.x+1)/2,(1-v.y)/2]}
  render(){this.R.render(this.S,this.cam)}
}
