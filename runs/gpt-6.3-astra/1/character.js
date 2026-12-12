import * as THREE from 'three';

// Nagisa Furukawa, winter uniform. Joint locations and tailoring share
// the same drawing coordinates. All local bind rotations are identity.
export function buildCharacter() {
  const model = new THREE.Group();
  model.name = 'Nagisa';
  // Model in drawing coordinates. X is measured from the median plane,
  // Y runs down to the soles and Z points towards the viewer.
  const floor = 1506, unit = 1.6 / (floor - 34.42);
  model.scale.setScalar(unit);
  const { sin, cos, abs, sqrt, pow, PI, exp, max, min, atan2 } = Math, TAU = 2 * PI;
  const mix = (a,b,t) => a+(b-a)*t;
  const sat = x => max(0, min(1,x));
  const step = (a,b,x) => {const t=sat((x-a)/(b-a)); return t*t*(3-2*t);};
  const bell = (x,w=1) => exp(-x*x/(w*w));
  const rgb = hex => [hex>>16, (hex>>8)&255, hex&255].map(x=>x/255);
  const add = (p,q,t=1) => [p[0]+t*q[0],p[1]+t*q[1],p[2]+t*q[2]];
  const sub = (p,q) => add(p,q,-1);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm = p => {const l=Math.hypot(...p)||1; return p.map(x=>x/l);};
  const lerp = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
  const sides = [-1,1];

  const bones=[], joints={};
  function joint(name,parent,x,y,z) {
    const b=new THREE.Bone();
    b.name=name;
    b.position.set(x,floor-y,z);
    if(parent) b.position.sub(joints[parent].origin);
    (parent?joints[parent].node:model).add(b);
    const index=bones.push(b)-1;
    joints[name]={node:b,origin:new THREE.Vector3(x,floor-y,z),index};
    return index;
  }
  const hips=joint('hips',null,-2,755,-4);
  const spine=joint('spine','hips',-2,655,-5);
  const chest=joint('chest','spine',0,536,-1);
  const neck=joint('neck','chest',2,385,0);
  const head=joint('head','neck',-1,313,0);
  const limb={};
  for(const s of sides){
    const name=s>0?'left':'right';
    joint(name+'Shoulder','chest',s*52,415,0);
    const upper=joint(name+'UpperArm',name+'Shoulder',s*130-2,443,0);
    const lower=joint(name+'LowerArm',name+'UpperArm',s*142-2,635,13);
    const hand=joint(name+'Hand',name+'LowerArm',s*199-2,784,63+s*4);
    const thigh=joint(name+'UpperLeg','hips',s*54-2,758,-6+s);
    const shin=joint(name+'LowerLeg',name+'UpperLeg',s*58-2,1085,17+s*5);
    const foot=joint(name+'Foot',name+'LowerLeg',s*73-6.5,1381,-14+s*8);
    const flap=joint(name+'Collar','chest',s*38,439,0);
    // A second pivot under the shoulder seam distributes the stretch
    // of the cloth across the deltoid instead of pinching at one point.
    const cap=joint(name+'SleeveCap',name+'Shoulder',s*119-2,435,0);
    limb[s]={upper,lower,hand,thigh,shin,foot,flap,cap};
    bones[cap].updateMatrix=function(){
      this.quaternion.copy(bones[upper].quaternion);
      THREE.Bone.prototype.updateMatrix.call(this);
    };

    // The fold along the shoulder is driven by the arm's elevation.
    // The collar tips roll up out of the sleeve's path as it rises.
    const fold=bones[flap], arm=bones[upper], e=new THREE.Euler();
    fold.updateMatrix=function(){
      e.setFromQuaternion(arm.quaternion);
      this.rotation.z=s*.43*step(.87,2.65,s*e.z);
      THREE.Bone.prototype.updateMatrix.call(this);
    };
  }

  // Select a binding for each pattern piece. Trims and their contours
  // use the cloth's exact weights. No nearest-bone lookup across layers.
  const bind=(a,b=a,t=0)=>[a,b,0,0,1-t,t,0,0];
  const solid=a=>{ const w=bind(a); return ()=>w; };
  let weights=solid(head), fit=null;
  function torso([,y]) {
    if(y<575) return bind(chest,spine,step(501,575,y));
    return bind(spine,hips,step(575,706,y));
  }
  function pleatWeights([x,y,z]){
    const front=step(-36,83,z);
    const left=step(-67,52,x);
    const swing=.67*front*step(694,885,y);
    return [hips,limb[1].thigh,limb[-1].thigh,0,1-swing,swing*left,swing*(1-left),0];
  }
  function jacketWeights(p){
    const [x,y]=p;
    if(y<501) {
      // The seam on the jacket lifts with the edge of the collar.
      const lift=.75*step(54,118,abs(x))*step(501,434,y);
      return bind(chest,limb[x<0?-1:1].flap,lift);
    }
    return y<706 ? torso(p) : pleatWeights(p);
  }

  // Cubic sections with horizontal tangents at extrema. A section can
  // describe any number of radii, offsets, or other shape parameters.
  function spline(rows) {
    const n=rows.length-1;
    const deriv=rows.map((row,i)=>row.map((v,j)=>{
      const a=rows[max(0,i-1)], b=rows[min(n,i+1)];
      if(!i || i===n) return (b[j]-a[j])/(b[0]-a[0]);
      const l=(v-a[j])/(row[0]-a[0]), r=(b[j]-v)/(b[0]-row[0]);
      return l*r>0 ? 2*l*r/(l+r) : 0;
    }));
    return x=>{
      let i=0;
      while(i+1<n && rows[i+1][0]<x) i++;
      const a=rows[i], b=rows[i+1], h=b[0]-a[0], t=sat((x-a[0])/h), k=t*(1-t);
      return a.slice(1).map((v,j)=>mix(v,b[j+1],t*t*(3-2*t)) +
        h*k*((1-t)*deriv[i][j+1]-t*deriv[i+1][j+1]));
    };
  }
  function path(rows) {
    const end=rows.length-1;
    return f=>{
      const s=sat(f)*end, i=min(end-1,Math.floor(s)), t=s-i;
      const a=rows[max(0,i-1)], b=rows[i], c=rows[i+1], d=rows[min(end,i+2)];
      return b.map((v,j)=>mix(v,c[j],t*t*(3-2*t))+
        .5*t*(1-t)*((1-t)*(c[j]-a[j])-t*(d[j]-v)));
    };
  }

  // Authored light and shadow colours are in the same display space as
  // the canvas art. The soft gradient across each cel keeps round forms.
  function dye(lit,shade=lit,line=0x402337,width=0,gloss=0,map=null) {
    return {lit:rgb(lit), shade:rgb(shade), line:rgb(line), width, gloss, map};
  }
  const vertex = `
    #include <skinning_pars_vertex>
    attribute vec3 day, dusk;
    attribute float polish;
    varying vec3 vDay, vDusk, vN, vToEye;
    varying vec2 vUV;
    varying float vPolish;
    varying vec3 vLocal;
    #ifdef FRINGE
      varying vec3 vForward;
    #endif
    void main() {
      #include <beginnormal_vertex>
      #include <skinbase_vertex>
      #include <skinnormal_vertex>
      #include <begin_vertex>
      #include <skinning_vertex>
      vec4 mv = modelViewMatrix * vec4(transformed,1.);
      vDay = day;
      vDusk = dusk;
      vPolish = polish;
      vN = normalMatrix * objectNormal;
      vToEye = -mv.xyz;
      vUV = uv;
      vLocal = vec3(position.x,1506.-position.y,position.z);
      #ifdef FRINGE
        vForward = normalize(normalMatrix * mat3(skinMatrix) * vec3(0.,0.,1.));
      #endif
      gl_Position = projectionMatrix * mv;
    }`;
  const fragment = `
    uniform sampler2D paint;
    #ifdef FACE
      uniform sampler2D expression;
    #endif
    varying vec3 vDay, vDusk, vN, vToEye;
    varying vec2 vUV;
    varying float vPolish;
    varying vec3 vLocal;
    #ifdef FRINGE
      varying vec3 vForward;
    #endif
    void main() {
      vec3 n = normalize(vN);
      if(!gl_FrontFacing) n=-n;
      vec3 V = isOrthographic ? vec3(0.,0.,1.) : normalize(vToEye);
      vec3 L = normalize(vec3(-.44, .73, .67));
      float nl = dot(n,L);
      float edge = 1.-max(0.,dot(n,V));
      float f = max(.035, min(.12, fwidth(nl)));
      float cel = smoothstep(.18-f,.24+f,nl);
      float shade = .08 + .48*cel + .44*smoothstep(-.4,.84,nl);
      vec3 color=mix(vDusk,vDay,shade);
      #ifdef ART
        vec3 base=texture2D(paint,vUV).rgb;
        #ifdef FACE
          vec2 coords=(vUV*224.-vec2(20.,38.))/vec2(184.,108.);
          vec4 mark=texture2D(expression,coords);
          base=mark.rgb+base*(1.-mark.a);
        #endif
        color *= base;
      #endif
      float shine = max(0.,dot(n,normalize(L+V)));
      float rim = smoothstep(.48,.98,edge) * (.55+.45*nl);
      float hot = .45*smoothstep(.945,.965,shine) + .55*pow(shine,65.);
      if(vLocal.y>1395. && vPolish>.1) {
        // An elongated highlight follows the curved, polished toe.
        vec3 h = normalize(L+V), a = n-h;
        hot = exp(-175.*a.x*a.x-13.*a.y*a.y-27.*a.z*a.z);
        hot = .80*hot+.25*smoothstep(.69,.75,hot);
      }
      color += vPolish * (hot*vec3(1.,.88,.8)+rim*vec3(.8,.78,.96));
      // The rays at the crown run across the roots of several locks.
      if(vLocal.y < 142.) {
        vec2 q = vLocal.xz - vec2(-8.5,31.);
        float d = length(q);
        // Soften the joins at the roots while keeping the parted strands.
        float roots = smoothstep(97.,107.,vLocal.y)*(1.-smoothstep(113.,140.,vLocal.y));
        color = mix(color, vec3(.663,.368,.298),roots*.58);
        float angle = atan(q.y,q.x+.00001);
        float line = .5+.5*cos(angle*11.+1.48*sin(4.*angle)-d*.056);
        float reach = (1.-smoothstep(6.,48.,d))*smoothstep(99.,107.,vLocal.y);
        float occlusion = .45*(1.-smoothstep(0.,14.,d))+.61*pow(line,4.);
        color *= 1.-vec3(.69,.94,.75)*occlusion*reach;
        color += vec3(.145,.105,.065)*pow(1.-line,13.)*reach;
      }
      #ifdef FRINGE
        // Anime eyebrow ink is just visible through the fringe when
        // seen from the front. Fade it away towards the profile.
        float x = abs(vLocal.x + 1.6);
        float b = x-26.;
        float dy = vLocal.y - (213.5 + .073*b + .00485*b*b);
        float width = mix(.78,.24,smoothstep(29.,92.,x));
        float aa = max(.19,.62*fwidth(dy));
        float ink = (1.-smoothstep(width-aa,width+aa,abs(dy)))
             * smoothstep(22.,31.,x)*(1.-smoothstep(80.,101.,x))
             * smoothstep(38.,64.,vLocal.z)*smoothstep(.57,.96,dot(vForward,V));
        color = mix(color, vec3(.127,.023,.039), ink*.86);
      #endif
      gl_FragColor = vec4(color,1.);
    }`;

  // Batch the little pieces by texture. Adjacent grid samples also give
  // smooth normals at the wrap of a closed ring, without a UV seam.
  const batches=new Map(), outlines={p:[],c:[],i:[],bones:[],weights:[]};
  function putSkin(g,w) {
    g.bones.push(w[0],w[1],w[2],w[3]);
    g.weights.push(w[4],w[5],w[6],w[7]);
  }
  function grid(n,m,point,mat,opt={}) {
    if(!batches.has(mat.map))
      batches.set(mat.map,{p:[],n:[],a:[],b:[],s:[],uv:[],i:[],bones:[],weights:[]});
    const g=batches.get(mat.map), base=g.p.length/3, edge=outlines.p.length/3;
    const w=n+1, pts=[];
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      const p=point(i/n,j/m,i,j);
      pts.push(fit?fit(p):p);
    }
    for(let j=0;j<=m;j++) for(let i=0;i<=n;i++) {
      const k=j*w+i, u=i/n, v=j/m, p=pts[k];
      const l=i ? k-1 : opt.wrap?k+n-1:k, r=i<n?k+1:opt.wrap?k-n+1:k;
      let du=sub(pts[r],pts[l]);
      // At a pole the whole last ring can collapse to one point.
      // Take its transverse tangent from the next nonzero ring.
      if(abs(du[0])+abs(du[1])+abs(du[2])<1e-7){
        const off=j===0?w:-w;
        du=sub(pts[r+off],pts[l+off]);
      }
      const dv=sub(pts[j<m?k+w:k],pts[j?k-w:k]);
      const natural=norm(opt.flip ? cross(dv,du):cross(du,dv));
      const N=opt.normal ? opt.normal(i,j,natural) : natural;
      const mul=opt.tint ? opt.tint(u,v,p) : 1;
      const color=typeof mul==='number' ? [mul,mul,mul] : mul;
      const skinning=weights(p);
      putSkin(g,skinning);
      g.p.push(p[0],floor-p[1],p[2]);
      g.n.push(N[0],-N[1],N[2]);
      g.a.push(...color.map((x,h)=>x*mat.lit[h]));
      g.b.push(...color.map((x,h)=>x*mat.shade[h]));
      g.s.push(mat.gloss);
      if(mat.map) g.uv.push(...(opt.uv ? opt.uv(u,v,p):[u,1-v]));
      if(mat.width) {
        putSkin(outlines,skinning);
        const d=mat.width*(opt.ink ? opt.ink(u,v,p):1);
        outlines.p.push(p[0]+d*N[0],floor-p[1]-d*N[1],p[2]+d*N[2]);
        outlines.c.push(...mat.line);
      }
      if(i<n && j<m) {
        const indices=opt.flip?[k,k+1,k+w,k+1,k+1+w,k+w]:[k,k+w,k+1,k+1,k+w,k+1+w];
        for(let h=0;h<6;h+=3) {
          const j0=k+(h?w:0), A=pts[j0], B=pts[j0+1];
          if(abs(A[0]-B[0])+abs(A[1]-B[1])+abs(A[2]-B[2])<1e-7) continue;
          for(let offset=h;offset<h+3;offset++){
            const a=indices[offset];
            g.i.push(base+a);
            if(mat.width) outlines.i.push(edge+a);
          }
        }
      }
    }
  }
  function texture(w,h,draw,title) {
    const canvas=document.createElement('canvas');
    canvas.width=w; canvas.height=h;
    draw(canvas.getContext('2d'));
    const tex=new THREE.CanvasTexture(canvas);
    tex.name=title; tex.anisotropy=4;
    return tex;
  }
  function ellipsoid(p,r,mat,opt={},n=18,m=11) {
    grid(n,m,(u,v)=>{
      const a=u*TAU, b=(v-.5)*(PI-.0001);
      const q=[r[0]*sin(a)*cos(b),r[1]*sin(b),r[2]*cos(a)*cos(b)];
      return add(p,opt.rotate ? opt.rotate(q):q);
    },mat,{wrap:true,...opt});
  }
  // Sweep a closed section along a curve. Its fourth and fifth
  // coordinates are the two radii in the local normal plane.
  function sweep(nodes,mat,opt={}) {
    const fn=typeof nodes==='function'?nodes:path(nodes);
    const m=opt.m||max(10,(nodes.length-1)*5), n=opt.n||12;
    const rings=[];
    for(let j=0;j<=m;j++){
      const v=j/m,p=fn(v), tan=norm(sub(fn(sat(v+.0005)),fn(sat(v-.0005))));
      const axis=opt.axis || [0,0,1];
      const h=norm(cross(tan,axis)), d=norm(cross(h,tan));
      rings.push([p,h,d]);
    }
    grid(n,m,(u,v,i,j)=>{
      const [p,h,d]=rings[j];
      if((j===0||j===m)&&p[3]<=.12) return p.slice(0,3);
      return add(add(p,h,max(.008,p[3])*sin(TAU*u)),d,max(.008,p[4]??p[3])*cos(TAU*u));
    },mat,{wrap:true,...opt});
  }
  const stroke=(rows,color,opt={})=>sweep(rows,dye(color),{n:6,m:(rows.length-1)*4,...opt});

  function pens(ctx) {
    const shape=(d,fill,line=null,w=.7)=>{
      const p=new Path2D(d);
      if(fill){ctx.fillStyle=fill;ctx.fill(p);}
      if(line){ctx.strokeStyle=line;ctx.lineWidth=w;ctx.stroke(p);}
      return p;
    };
    const oval=(x,y,w,h,fill,tilt=0)=>{
      ctx.fillStyle=fill; ctx.beginPath();
      ctx.ellipse(x,y,w,h,tilt,0,TAU);ctx.fill();
    };
    const stops=(grad,cols)=>{
      cols.forEach((s,i)=>Array.isArray(s)?grad.addColorStop(s[0],s[1]):grad.addColorStop(i/(cols.length-1),s));
      return grad;
    };
    const linear=(a,b,c,d,cols)=>stops(ctx.createLinearGradient(a,b,c,d),cols);
    const glow=(x,y,rx,ry,cols,angle=0)=>{
      ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(rx,ry);
      oval(0,0,1,1,stops(ctx.createRadialGradient(0,0,0,0,0,1),cols));
      ctx.restore();
    };
    return {shape,oval,linear,glow};
  }

  // Paint onto the curved front of the head. All of the marks share
  // one coordinate system with the cheek, nose and eyelid relief.
  const portrait=texture(1536,1536,c=>{
    c.scale(1536/224,1536/224);
    c.translate(112,-148);
    c.lineJoin='round'; c.lineCap='round';
    const {shape,oval,linear,glow}=pens(c);
    c.fillStyle=linear(0,214,0,348,['#ffdbbd','#ffe3cc','#ffebd9','#ffe6d2']);
    c.fillRect(-112,148,224,224);
    for(const s of sides) {
      c.save();
      c.scale(s,1);
      glow(80,271,36,64,['#e9865a88','#ed9b6600']);
      glow(54,305,31,15,['#ff9b815b','#ffac9340','#ffb19b00'],-.12);
      glow(42,300,18,8,['#fffef49c','#fffdf600']);
      for(let i=0;i<8;i++){
        c.save(); c.translate(41+3.1*i,306+1.4*cos(i));
        c.rotate(s*.28);
        oval(0,0,.52,(i===1||i===4?4.7:3.2),i%2?'#f5876266':'#f2805d4c',.66);
        c.restore();
      }
      shape('M22 212.7 Q49 212.6 93 240.3 Q50 214.4 22 214.7 Z','#501e1b');
      c.restore();
    }
    glow(2,284,9,10,['#f1906370','#ea8c6500']);
    glow(-4,287,8,11,['#fffcefec','#fff6df00']);
    shape('M-1.6 284.1 Q-2.7 283.8 -4.7 288 Q-4.4 292.6 -1.6 292 Z',
      linear(-5,286,-1.6,288,['#883b27','#c37c55']));
  },'Eyes, blush and expression');

  // Paint each stationary iris just once, separately from the lids.
  // They keep the same gaze and window reflections during a blink.
  const irises={};
  for(const s of sides) {
    const page=document.createElement('canvas');
    page.width=384; page.height=456;
    const c=page.getContext('2d'), {shape,oval,linear,glow}=pens(c);
    c.scale(6,6); c.translate(-20,-230);
    c.fillStyle=linear(0,248,1,295,['#847488',[.38,'#f1eefa'],[.72,'#fffefe'],'#fffff8']);
    c.fillRect(20,230,64,76);
    c.save();
    // Tall, dark-rimmed amber irises.
    const iris='M34 245 C39 238 60 236 66 250 C78 270 65 295 57 298 C47 302 33.6 297 33.3 285 Q32.7 262 34 245 Z';
    shape(iris,'#1c0609','#28070a',1.8);
    c.clip(new Path2D(iris));
    c.fillStyle=linear(0,245,0,297,['#130508',[.28,'#300701'],[.60,'#4e1704'],[.80,'#8b3309'],'#280710']);
    c.fillRect(25,231,53,70);
    glow(47,255,14,15,['#a7450e','#772304a0','#55140200']);
    glow(49.5,281,18.3,14,['#fffabc','#ffda7a','#cd6112cf','#74210540','#6d210000']);
    glow(51,280,14,10,['#ffe7aa','#ffe89d','#eb8b2c88','#ed851200']);
    oval(50,268,8.35,15.4,linear(0,253,0,285,['#380c03','#310900','#4e1204']),-.02);
    glow(50,277,8,7,['#2d0502','#39090100']);
    shape('M38 278 Q49 297 63 277 Q50 301 38 278','#ffc35c88');
    for(let i=0;i<14;i++){
      const a=i/13*2.85+.17, t=1.6+.7*sin(i*8);
      oval(50+12*cos(a),272+16*sin(a),.33,t,'#ffd57b38',a-PI/2);
    }
    // The window reflections have the same handedness in both eyes.
    c.save();
    c.translate(51,0); c.scale(s,1);
    glow(7.7,266.4,12,8,['#fffcdd','#ffe49284','#ffb23b00'],.19);
    oval(8.9,266.5,5.8,3.55,'#fffefc',.21);
    oval(9.8,273.3,3.85,1.66,'#fffced',.24);
    glow(-6,252.5,6.8,6.8,['#ffefaaec','#f6923d66','#eb792400']);
    oval(-6,252.2,1.9,2.1,'#fffae9');
    glow(-10.2,284.3,6,6,['#fff5b4','#ffc57377','#ffdb8900']);
    shape('M-14.9 287.9 L-14 283 L-3.1 275.4 L-10.7 286.1 Z','#fffdf2');
    oval(6.8,283.9,1.55,3.75,'#fff7cd',-.73);
    oval(5.5,281.6,1.2,1.72,'#fff');
    oval(2,270,1.2,.64,'#ffd77680');
    c.restore(); c.restore();
    irises[s]=page;
  }

  // Transparent artwork spans x = -92..92, y = 226..334 on the cheeks.
  // Both lids meet on the same Bezier when the eye closes. Smiling
  // gently lifts the lower lid and changes the arc of the lashes.
  const expression=texture(1104,648,()=>{},'Lids and smile');
  expression.premultiplyAlpha=true;
  const brush=expression.image.getContext('2d');
  brush.scale(6,6); brush.translate(92,-226);
  brush.lineJoin='round'; brush.lineCap='round';
  function paintEye(c,s,b,m){
    const {shape,linear,glow}=pens(c);
    const blend=(a,d)=>lerp(a,d,b);
    const start=[29,280+2*m], first=[43,289-18*m];
    const second=[64,288-18*m], end=[77.6,274+6*m];
    const A=blend([30.4,259],start), B=blend([41.3,231.7],first);
    const C=blend([73.2,244-2*m],second), D=blend([75.4,274-1.6*m],end);
    const E=blend([73.5,304-4*m],second), F=blend([51,293-4*m],first);
    const G=blend([31.9,289-1.6*m],start);
    const top=`M${A} C${B} ${C} ${D}`;
    c.save();
    c.scale(s,1);
    c.globalAlpha=m*.58;
    glow(53,301,31,13,['#ff78687c','#fe8f7710','#fb998100'],-.1);
    c.globalAlpha=1;
    if(b<.999){
      c.save();
      c.clip(new Path2D(top+` C${E} ${F} ${G} Z`));
      c.drawImage(irises[s],20,230,64,76);
      // A sliver of shadow moves with the lash line.
      shape(top,null,'#35102042',7.4);
      c.restore();
      c.globalAlpha=1-b*b;
      shape(`M${G} C${F} ${E} ${D}`,null,
        linear(30,288,73,292,['#853629','#220508','#521619']),1.34);
      c.save();
      // The short lash must stay on the curved lower lid at half blink.
      const rim=t=>G.map((v,i)=>v*(1-t)**3+3*F[i]*t*(1-t)**2+
        3*E[i]*t*t*(1-t)+D[i]*t**3);
      c.translate(...rim(.43));
      const [tx,ty]=sub(rim(.46),rim(.40));
      c.rotate(atan2(ty,tx));
      shape('M-6 -.45 L.9 -.76 L4.7 3.9 L-.4 .88 L-9 .15 Z','#300a11');
      c.restore();
      c.globalAlpha=1;
    }
    const lash=linear(28,253,78,265,['#421818','#18080d','#18060b','#41151b']);
    const h=5.6+1.3*b;
    shape(top+` C${C[0]+5.2*(1-b)} ${C[1]-h} ${B[0]-4.6*(1-b)} ${B[1]-h} ${A[0]-1.9} ${A[1]+2.5*(1-b)} Z`,lash);
    // Fanned tips rotate around the outer rim as the eye shuts.
    c.save(); c.translate(...D);
    c.rotate(mix(0,1.04+.48*m,b));
    shape('M-3.1 -11.7 L6.1 -12.7 L1.6 -9.1 L5.3 -6.4 L1.2 -6.6 Q.7 1.8 -3 8.7 Q2 -2.6 -6.5 -15 Z',lash);
    c.restore();
    if(b<1){
      c.globalAlpha=1-step(.12,.49,b);
      c.save(); c.translate(0,b*28-m);
      shape('M31.8 255 L34 244 L36 249.5 L40 244 L39.8 249 Z M64 250 L73 250.5 L68 253 L76 256 L73 259 Z','#24070b');
      c.restore();
      c.globalAlpha=1-.93*b;
      c.translate(0,b*19-1.3*m);
      shape('M30.5 246 C46 226 66 242 74 255 C63 241 46 229 30.5 246','#84372c');
    }
    c.restore();
  }

  function paintMouth(c,m){
    const {shape,oval,linear,glow}=pens(c);
    const open=step(.16,1,m), w=4.4+10.2*m;
    const y=314-4.25*m, mid=312.95+.53*m;
    const low=mid+1+10.3*open;
    const upper=`M${-w} ${y} Q0 ${2*mid-y} ${w} ${y}`;
    const lip=upper+` C${.66*w} ${(4*low-y)/3} ${-.66*w} ${(4*low-y)/3} ${-w} ${y} Z`;
    c.save(); c.translate(-.6,0);
    glow(0,low+1,w+4,4,['#df79544a','#e4866500']);
    const mouth=shape(lip,linear(0,mid,0,low,['#661d26','#b4404a','#e9786b']),'#8f4637',.36+.56*m);
    if(open>0) {
      c.save(); c.clip(mouth);
      oval(.3,low+1.4,w*.78,open*6.8,linear(0,low-6,0,low,['#f99285','#ffb3a5']));
      shape(upper,null,'#fff6de',3.3*open);
      c.restore();
    }
    shape(upper,null,'#6c2a22',.52+.58*m);
    oval(0,low+1.4,2.7+.85*m,.67,'#fff7ef');
    oval(0,low+4.9,1.2,.61,'#ed9f8166');
    c.restore();
  }

  // Width, depth of the jaw hinge, brow/lip profile and back of skull.
  const skull=spline([
    [121,.3,  1,  1.4,   .6], [129,43, 0,38,-42],
    [151,73, -2, 73,-77], [190,94,-3,95,-94],
    [223,98, -4,101,-99], [255,94,-2,99,-94],
    [281,86,  3, 99,-80], [302,78,11,101,-62],
    [315,70, 18,100,-45], [326,57,27,96,-16],
    [335,40, 43, 91, 13], [345,21,59,86,44],
    [353, 6, 73, 82, 70], [354,.1,78,78.2,77.8]
  ]);
  function relief(x,y){
    return 8.7*bell(x+1.6,6)*bell(y-287,y<287?15:4.7)
      +2*bell(x,10)*bell(y-269,21)
      +1.25*bell(x,11)*bell(y-313,4)
      +2.6*bell(abs(x)-49,23)*bell(y-270,23)
      -2.6*bell(abs(x)-49,30)*bell(y-249,10)
      +1.4*bell(abs(x)-48,28)*bell(y-301,14);
  }
  function cheek(x,y){
    const [r,side,front]=skull(y);
    return side+(front-side)*sqrt(max(0,1-pow(abs(x/r),2.65)))+relief(x,y);
  }
  // Concentrate the otherwise hidden back-of-head samples at the
  // eye line and narrow bridge of the nose instead.
  const latitude=spline([[0,121],[.16,209],[.41,255],[.66,293],[.85,330],[.96,351],[1,354]]);
  function azimuth(u) {
    const a=TAU*(u-.5);
    return a-.47*sin(a)-.065*sin(2*a);
  }
  grid(96,56,(u,v)=>{
    const a=azimuth(u),y=latitude(v)[0], [r,side,,back]=skull(y);
    const x=r*sin(a), z=cos(a)>0?cheek(x,y):side+(side-back)*cos(a);
    return [x-1.6,y,z];
  },dye(0xffffff,0xffe6dc,0x793f36,.97,.014,portrait),{
    wrap:true,
    uv:(u,v,[x,y])=>abs(azimuth(u))<=PI/2?[(x+113.6)/224,(372-y)/224]:[0,.21]
  });

  const skin=dye(0xffe6cf,0xf2b295,0x96534b,.81,.032);
  const concha=dye(0xf7ba9b,0xc17a68);
  for(const s of sides) {
    const turn=([x,y,z])=>[.73*x+.48*s*z-.28*s*y,y,.88*z-.6*s*x+.16*y];
    const center=[s*81-1.6,291,36];
    ellipsoid(center,[17,23,9],skin,{rotate:turn});
    ellipsoid(add(center,turn([1.7*s,-.6,6])),[10,15,3.8],concha,{rotate:turn});
    sweep([[-2,-10,8,.35],[4,-9,10,1.5],[5,-3,10,1.8],[.5,4,10,2],[-1,11,8,.3]]
      .map(([x,y,z,r])=>[...add(center,turn([s*x,y,z])),r]),skin);
  }
  weights=([,y])=>y<351 ? bind(head,neck,step(301,351,y))
    : bind(neck,chest,step(351,412,y));
  sweep([[2,270,0,37,35],[2,309,0,35,34],[2,350,1,28,30],
         [2,375,0,29,30],[2,405,1,46,43],[2,425,0,62,47]],skin,{
    m:13,n:28,tint:(u,v)=>[1-.11*bell(v-.46,.14),1-.24*bell(v-.46,.14),1-.25*bell(v-.46,.14)]
  });

  weights=solid(head);
  // A small palette of brush strokes for the locks. The U coordinate
  // follows the width of a lock so the streaks taper along with it.
  const silk=texture(2048,1024,c=>{
    const {linear}=pens(c);
    c.scale(1,1024/320); c.translate(0,-90);
    for(let i=0;i<8;i++){
      c.save(); c.translate(256*i,0); c.beginPath(); c.rect(0,90,256,320); c.clip();
      const colors=['#4a1f22',[.047,'#813e33'],[.11,'#aa6151'],[.21,'#af6253'],
        [.34,'#73342d'],[.49,'#552323'],[.6,'#552122'],[.76,'#7a3d32'],
        [.89,'#ac5d4a'],'#713233'];
      c.fillStyle=linear(0,90,0,410,colors); c.fillRect(0,90,256,320);
      c.fillStyle=linear(0,0,256,0,['#220a14ce',[.13,'#270a1339'],[.3,'#ffb17a2c'],
        [.53,'#ff976320'],[.76,'#45132014'],'#270d19c4']);
      c.fillRect(0,90,256,320);
      let seed=3391+i*397;
      const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
      function streak(x,y,l,r,b,color){
        const p=new Path2D();
        p.moveTo(x,y-l);
        p.quadraticCurveTo(x+b-r*1.6,y-l*.06,x+b,y+l);
        p.quadraticCurveTo(x+b+r*1.6,y+l*.08,x,y-l);
        c.fillStyle=color;c.fill(p);
      }
      for(let j=0;j<21;j++){
        const x=rand()*256;
        streak(x,185+rand()*123,65+rand()*106,1+rand()*5,rand()*15-4,
          rand()>.5?'#ffbf9422':'#18050e29');
      }
      for(const y of [159+rand()*14,352+rand()*20]){
        const x=44+rand()*92;
        streak(x,y,28+rand()*21,25,-9,'#ffbf8b45');
        streak(x-16,y-3,18+rand()*20,9,-9,'#ffc49bc7');
        streak(x-33,y-1,24+6*sin(3*i),3.7,-8,'#ffb991d5');
        streak(x+7,y-7,14+rand()*14,4,-8,'#ffc399bd');
        streak(x+52,y+rand()*20,24+rand()*20,8,-6,'#ffb183bf');
        streak(x+37,y+cos(i*9)*6,19,3.8,-7,'#ffd7af92');
        streak(31,y+4,36,3,-7,'#ffd7a575');
        streak(x+81,y-6,19,3,-4,'#ffbe8e65');
      }
      c.restore();
    }
  },'Chestnut brushwork');
  const hair=dye(0xfffcff,0xb38997,0x331018,.94,.045,silk);
  const under=dye(0x71322c,0x39161f,0x280f19,1.05);
  const cap=spline([
    [105,.2,.3,-9,8],[110,39,37,-9,3],[120,62,60,-9,-1],
    [139,85,83,-8,-4],[159,99,98,-7,-5],[188,110,110,-6,-6],
    [216,114,115,-5,-6],[240,113,116,-4,-7],[264,109,112,-3,-9],
    [287,99,103,-2,-12],[310,92,98,1,-17]
  ]);
  grid(48,16,(u,v)=>{
    const a=TAU*(u-.5),y=mix(105,193+78*step(.41,1.6,abs(a))+38*step(1.6,2.4,abs(a)),v*v);
    const [rx,rz,x,z]=cap(y);
    return [x+sin(a)*rx,y,z+cos(a)*rz];
  },dye(0xad6251,0x642522,0x381119,1,.04),{wrap:true,tint:(u,v,p)=>{
    const t=TAU*u, tufts=sin(t*16+1.4*cos(t*5)+v*3);
    return 1.04-.19*bell(p[1]-105,4)-.4*step(141,226,p[1])+.05*tufts;
  }});

  // Sculpt each lock as a lens with a rotating cross-section, specified
  // by center, half width, depth and azimuth in degrees.
  let lockNo=0;
  const fringeShadow=new Path2D();
  function lock(rows,brightness=1,detail=12) {
    const id=lockNo++, slot=(id*5)%8, fn=path(rows), m=(rows.length-1)*4;
    const rings=[];
    for(let j=0;j<=m;j++){
      const v=j/m,p=fn(v), a=p[5]*PI/180, tan=norm(sub(fn(v+.0001),fn(v-.0001)));
      const d=norm(cross([cos(a),0,-sin(a)],tan)), h=norm(cross(tan,d));
      rings.push([p,h,d]);
    }
    const at=(u,v,i,j)=>{
      const [p,h,d]=rings[j], x=sin(TAU*u), z=cos(TAU*u);
      if(j===m) return p.slice(0,3);
      const depth=z*pow(abs(z),.46)*(1+.045*cos(x*8-1));
      const taper=1-.33*step(.765,1,v);
      return add(add(p,h,max(.045,p[3])*x*taper),d,max(.045,p[4])*depth*taper);
    };
    if(rows.at(-1)[1]<309){
      // Project each lock's outline onto the painted face once at build time.
      const contour=new Path2D();
      for(const s of sides) for(let j=0;j<=m;j++){
        const k=s===1?m-j:j;
        const [x,y,z]=at(s*.25,k/m,0,k);
        contour.lineTo(x+2*step(45,115,z),y+9);
      }
      contour.closePath();
      fringeShadow.addPath(contour);
    }
    grid(detail,m,at,hair,{
      wrap:true,
      uv:(u,v,p)=>[(slot+.5+.48*sin(TAU*u))/8,1-(p[1]-90)/320],
      tint:(u,v,p)=>brightness*(.89+.12*cos(TAU*u))*(1-.09*step(.83,1,v)),
      ink:(u,v)=>step(0,.18,v)*(1-step(.84,1,v))
    });
  }
  function bang(rows,brightness) {
    lock(rows.map(([x,y,w,d,bias=0,tilt])=>{
      const [rx,rz,xc,zc]=cap(y);
      const t=max(-.99,min(.99,(x-xc)/rx));
      return [x,y,zc+rz*sqrt(1-t*t)+bias,w,d,tilt??(Math.asin(t)*180/PI)];
    }),brightness,16);
  }

  // The fringe fans out from a slightly off-center part. The left
  // side of the silhouette has two long, wind-lifted points.
  bang([[-17,111,8,2,-11],[-33,125,21,6,-5],[-57,147,26,10],
    [-87,179,27,13,1],[-104,221,28,12,4],[-99,261,19,9,13],[-85,293,.1,.1,15,-58]],.93);
  bang([[7,111,9,3,-12],[28,126,21,7,-7],[48,149,25,11,-2],
    [77,182,23,11,1],[96,219,25,12,6],[97,253,15,9,11],[81,284,.1,.1,8]],1.03);
  bang([[-16,111,7,3,-11],[-29,127,18,6,-4],[-51,151,23,10,1],
    [-70,191,21,12,3],[-73,226,14,10,5],[-69,251,5,4,11],[-62,274,.1,.1,16]],.96);
  bang([[-22,114,14,4,-9],[-46,131,19,7,-2],[-72,160,20,11,3],
    [-91,199,22,12,10],[-94,244,20,11,15],[-84,277,10,7,14],[-63,303,.06,.05,27]],1);
  bang([[-7,111,8,3,-9],[11,127,20,8,-2],[37,149,22,10,1],
    [60,182,22,12,4],[75,215,19,10,6],[79,248,8,7,9],[75,267,.1,.1,14]],1.03);
  bang([[1,112,10,4,-12],[26,130,19,8,-2],[55,155,22,12,2],
    [78,192,22,14,8],[90,234,20,12,14],[85,271,8,7,16],[66,294,.1,.1,19]],1.08);

  bang([[-18,112,9,3,-8],[-34,136,18,7,1],[-49,166,19,10,2],
    [-56,201,12,11,3],[-55,230,4.7,5.5,8],[-46,253,.1,.1,8]],.94);
  bang([[-9,111,6,2,-11],[2,133,16,6,-1],[18,159,20,10,2],
    [37,195,17,11,4],[50,229,8.5,7,9],[56,256,.05,.05,10]],1.05);
  bang([[-13,110,6,2,-8],[-24,130,15,7,0],[-36,162,20,11,3],
    [-43,204,14,11,5],[-40,237,7.5,6,8],[-31,264,.05,.05,11]]);
  bang([[-9,110,6,2,-8],[-12,128,14,7,-1],[-10,157,21,11,1],
    [-4,191,20,12,5],[10,222,11,8,9],[31,259,.05,.05,12]],1.09);
  bang([[-10,109,5,2,-7],[-15,127,9,6,2],[-22,162,14,9,6],
    [-24,201,10,8,10],[-20,231,6,5,13],[-9,259,.06,.04,13]],1.01);

  lock([[-28,110,11,4,2,-65],[-63,123,24,19,7,-60],[-96,153,29,25,10,-55],
    [-119,192,34,32,12,-57],[-130,233,43,19,9,-63],
    [-123,270,49,10,7,-66],[-107,300,65,.1,.1,-57]],1.06);
  lock([[-35,114,16,6,2,-55],[-80,137,33,14,6,-55],[-114,165,41,20,9,-56],
    [-141,199,40,18,10,-65],[-151,239,52,9,6,-66],[-143,286,67,.1,.1,-48]],1.13);

  // Rounded underlayer at the nape, with darker inner locks. Keep
  // a hollow for the neck rather than filling the inside of the bob.
  grid(36,7,(u,v)=>{
    const a=TAU*u,t=PI+.9*PI*.58*sin(a), r=71+11*cos(a)+2*sin(v*PI*2);
    return [1+r*sin(t),227+v*132,-16+1.06*r*cos(t)-10*v];
  },under,{wrap:true});
  for(let i=-6;i<=6;i++){
    const a=PI+i*.261, bend=sin(i*4.1)*.056, drift=cos(i*8)*3;
    const ring=(y,rx,rz,x,z,w,d,b=0)=>[x+rx*sin(a+b),y,z+rz*cos(a+b),w,d,(a+b)*180/PI];
    lock([
      ring(109,16,10,-10,8,7,3),ring(121,59,57,-9,0,15,7),
      ring(155,94,92,-7,-5,23,10,.05),ring(196,109,108,-5,-6,25,11,.05),
      ring(231,111+drift,116,-4,-7,26,12),
      ring(276,102,108,-1,-11,24,14,bend-.04),
      ring(310,105,107,3,-22,24,17,bend),
      ring(345,109+drift,105,5,-30,25,18,bend+.05),
      ring(372+drift,97+drift,95,5,-38,22,14,bend+.13),
      ring(405+sin(i*7.5)*12,66,79,6,-45,.06,.05,bend+.16)
    ],.98+.06*cos(i*7));
  }
  for(const s of sides) {
    const piece=rows=>rows.map(([x,y,z,w,d,a])=>[s*x-2,y,z,w,d,s*a]);
    lock(piece([[87,240,15,16,8,48],[80,286,8,24,13,38],[69,323,-8,26,16,26],
      [68,358,-32,23,17,14],[42,389,-42,15,10,5],[29,399,-46,.1,.1,10]]),.72);
    lock(piece([[86,242,14,16,7,39],[90,286,20,19,13,47],[88,318,11,21,15,33],
      [88,354,0,19,13,17],[72,383,-4,12,8,12],[50,406,1,.1,.1,15]]),.95);
    lock(piece([[96,236,16,17,10,70],[99,288,18,24,13,71],[105,335,12,20,12,62],
      [96,369,13,14,9,47],[78,397,6,.1,.06,50]]),1.08);
    // Wisps on the outside of the bob curl free of the rest.
    lock(piece([[97,221,-12,10,4,91],[105,261,-9,17,8,84],[111,301,-13,15,6,76],
      [126+s*7,345,-1,7,3.8,62],[118+s*13,381-s*5,12,.06,.06,58]]),1.12);
  }

  // The two 'antennae' leave the same whorl and bend forward in space.
  const sprout=dye(0xc3765c,0x55221f,0x391116,.75,.16);
  for(const arc of [
    [[-9,115,31,2.1],[-29,83,47,1.9],[-52,53,61,1.9],[-68,39,69,2],[-73,37.5,73,2],
     [-80,42,80,2.1],[-99,75,97,2.25],[-109,120,117,2.45],[-106,160,132,2.22],
     [-88,201,146,1.55],[-56,241,141,.08]],
    [[-8,114,32,1.9],[-7,82,45,1.8],[-1,55,59,1.9],[6,40,69,2],[9,37.6,73,2],
     [15,43,82,2],[31,78,100,2.4],[44,128,121,2.45],[45,171,140,2],
     [34,210,150,1.35],[17,241,145,.08]]
  ]) sweep(arc,sprout,{n:10,m:72,ink:(u,v)=>1-step(.88,1,v),
    tint:(u,v,p)=>.42+.58*step(236,120,p[1])});

  // A pair of laid-back temple locks and a small lacquered barrette.
  for(const s of sides) {
    const setBack=s<0?10:0;
    lock([[s*6-10,110,15,4,2,74*s],[s*45-8,124,39,15,5,67*s],
          [s*(81-setBack)-7,146,52-setBack,22,10,57*s],
          [s*(101-setBack)-6,181,48-setBack,25,11,65*s],
          [s*(110-setBack)-5,218,40,26,11,71*s],[s*(105-setBack*.75)-3,250,42,24,10,69*s],
          [s*95-2,277,49,12,7,60*s],[s*82-1,291,56,.1,.1,48*s]],1);
  }
  lock([[-2,108,11,4,2,72],[35,116,21,14,6,71],[70,134,25,18,8,72],
    [95,164,23,19,10,75],[109,203,21,19,10,77],[111,239,14,15,9,83],
    [108,262,23,10,6,74],[100,280,35,.05,.05,60]],.945);
  {
    const c=portrait.image.getContext('2d');
    c.save();
    c.globalCompositeOperation='multiply';
    c.fillStyle='#b4603f3d'; c.filter='blur(19px)'; c.fill(fringeShadow);
    c.fillStyle='#cb714e35'; c.filter='blur(4px)'; c.fill(fringeShadow);
    c.restore();
  }

  // Composite a cached fringe shadow onto the moving expression layer.
  // The atlas is uploaded only when one of the two channels changes.
  const shadow=document.createElement('canvas');
  shadow.width=expression.image.width;
  shadow.height=expression.image.height;
  {
    const c=shadow.getContext('2d');
    c.scale(6,6); c.translate(92,-226);
    c.fillStyle='#62223248'; c.filter='blur(14px)'; c.fill(fringeShadow);
    c.fillStyle='#541d272e'; c.filter='blur(3px)'; c.fill(fringeShadow);
  }
  let lastBlink=-1, lastSmile=-1;
  model.userData.face=({blink=0,smile=0})=>{
    const b=step(0,.88,blink), m=sat(smile);
    if(b===lastBlink && m===lastSmile) return;
    brush.clearRect(-92,226,184,108);
    for(const s of sides) paintEye(brush,s,b,m);
    paintMouth(brush,m);
    brush.save();
    brush.globalCompositeOperation='source-atop';
    brush.drawImage(shadow,-92,226,184,108);
    brush.restore();
    lastBlink=b; lastSmile=m;
    expression.needsUpdate=true;
  };
  model.userData.face({});

  const enamel=dye(0xe83e63,0x971f3d,0x561423,.86,.20);
  sweep([[84,280,64,.1],[90,276,60,4.7],[101,267,49,6.8],[111,257,35,6.4],
    [115,251,22,4.1],[115,249,18,.1]],enamel,{n:12,m:27,axis:[1,0,.4]});
  stroke([[97,268.5,59,.05],[103,263,53.8,.72],[109,258,47.5,.1]],0xff939b);


  // Winter jacket. The hem rises at the hips and the front corners
  // separate below the last button. The pockets use this very same
  // surface to keep the embroidery and the turned edges on the cloth.
  weights=jacketWeights;
  const vanilla=dye(0xfff0c8,0xdbae85,0x855045,1.08,.026);
  const goldEdge=dye(0xe4b883,0xaa724c);
  const cut=spline([
    // y, half width, depth in front, depth at back, lateral offset
    [373,37,35,34,2], [393,64,43,44,2], [417,108,58,56,2],
    [436,122,64,60,2], [455,119,70,62,2], [486,107,79,64,1],
    [518,98,91,68,0], [543,96,95,67,-1], [573,91,88,64,-1],
    [611,82,70,60,-2], [626,81,65,60,-2],[640,87,64,62,-2],
    [651,88,64,67,-2],[686,104,72,81,-2],
    [744,128,91,105,-3], [787,143,113,121,-3], [827,153,124,134,-3]
  ]);
  const buttonY=[512,578,650,719];
  const seam=y=>4.8+.95*sin((y-450)*.052)-7.5*step(716,814,y);
  const hem=a=>786+35*cos(a)**2+4*cos(a);
  function drape(a,y){
    const t=sin(a), c=cos(a), q=abs(t);
    const [r,f,b,ox]=cut(y);
    let x=ox+t*r;
    let z=(c<0?-b:f)*sqrt(max(0,1-pow(q,2.52)));
    z*=1-(c>0?.30:.20)*step(452,391,y);
    // Two long darts and tension folds from the waist to the side seams.
    let lift=1.6*sin(9*a+.4)*bell(y-452,58);
    lift+=3.8*bell(q-.83-.00073*(630-y),.068)*bell(y-596,55);
    lift-=4.2*bell(q-.71+.0016*(y-656),.062)*bell(y-690,80);
    lift+=(2.3*sin(14*a+.2)+1.4*cos(11*a+.3))*step(653,746,y)*step(1,.79,q);
    lift-=5.5*bell(q-.41-.0005*(y-705),.048)*step(668,792,y);
    const pinch=bell(q-.77,.28);
    lift+=pinch*(3.7*bell(y-646-28*(q-.8),10)-3*bell(y-627+40*(q-.78),6));
    if(c>0) {
      lift+=(3.6*bell(y-660+.48*abs(x),10)-3.4*bell(y-651+.48*abs(x),6))*bell(q-.38,.35);
      lift+=2.6*bell(y-705+.52*abs(x),7)*bell(x,48);
      lift+=4.2*bell(q-.44,.3)*bell(y-540,43);
      for(const by of buttonY) {
        const d=x+7;
        lift-=2.2*bell(d,14)*bell(y-by,7);
        lift+=1.75*bell(d+10,12)*bell(abs(y-by)-4+min(0,d)*.5,2.8);
      }
    } else {
      lift+=bell(y-642,41)*(3*sin(a*12)+2*cos(y*.13+abs(x)*.1));
      lift-=2.2*bell(x,7)*bell(y-558,95);
    }
    return [x+t*lift,y,z+c*lift];
  }
  function coat(u,v) {
    const phi=TAU*u, y=mix(373,hem(phi)-2*bell(min(u,1-u),.005),v);
    const [r,,,ox]=cut(y), split=max(0,y-759)*.126, open=u<.5?1:-1;
    const a=phi+(seam(y)-ox+open*split)/r*pow(max(0,cos(phi)),2);
    return drape(a,y);
  }
  function front(x,y,extra=0) {
    let lo=-PI*.5, hi=PI*.5;
    for(let i=0;i<15;i++){
      const m=(lo+hi)*.5;
      if(drape(m,y)[0]<x) lo=m; else hi=m;
    }
    return [x,y,drape((lo+hi)*.5,y)[2]+extra];
  }
  const shadeCloth=(u,v,[x,y,z])=>{
    const d=y-(z>0?490-.26*abs(x):517);
    const q=abs(sin(TAU*u)), front=step(0,49,z);
    let t=.25*step(11,-12,d)+.045*bell(d,15)+.12*bell(abs(x)-91,14)*bell(y-526,51);
    // Warm occlusion at the darts and fabric pulled taut by each button.
    t+=.092*bell(q-.41-.0005*(y-705),.054)*step(660,772,y);
    t+=.098*bell(q-.71+.0016*(y-656),.052)*bell(y-680,67);
    t+=.13*bell(q-.77,.28)*bell(y-628+40*(q-.78),5);
    t-=.045*bell(q-.61,.08)*bell(y-702,148);
    if(front>0){
      const cross=y+.50*abs(x);
      t+=front*(.13*bell(cross-650,7)*bell(x,51)+.09*bell(cross-702,8)*bell(x,37));
      const shadeY=y+13*bell(x,18)-3*bell(abs(x)-54,14);
      t+=front*.12*step(535,555,shadeY)*step(650,575,y)*bell(q-.48,.41);
      for(const by of buttonY) {
        t+=.135*bell(x+7,10)*bell(y-by-2,9);
        t+=.11*bell(x+15,9)*bell(abs(y-by)-4+min(0,x+7)*.53,2.95);
      }
    }
    return [1-t*.54,1-t*.89,1-t];
  };
  grid(88,80,coat,vanilla,{tint:shadeCloth,ink:()=>.81});
  const hemInside=dye(0xe7be96,0xad7550,0x794435,.5);
  grid(88,2,(u,v)=>{
    const [x,y,z]=coat(u,1);
    return [x*(1-.09*v), y-4*v*v, z*(1-.09*v)];
  },hemInside);
  // Binding on an edge, including curves whose tangent may face the camera.
  function piping(fn,color,radius,count=60,axis=[0,0,1],n=4) {
    sweep(t=>[...fn(t),typeof radius==='function'?radius(t):radius],dye(color),
      {m:count,n,axis});
  }
  piping(t=>coat(t,1),0x926047,.64,88,[0,1,0]);
  for(const u of [0,1]){
    const get=t=>coat(u,mix(.21,1,t));
    if(u===1) {
      piping(t=>add(get(t),[0,0,.38]),0x975e46,1.04,72);
      piping(t=>add(get(t),[-1.37,0,.29]),0xffebb2,.58,72);
    } else piping(get,0x895438,t=>.84*step(.79,.86,t),70);
  }
  piping(t=>add(coat(.5,mix(.26,1,t)),[0,0,-.17]),0xb68466,.62,70);

  const pearl=dye(0xfffbff,0xb4abc3,0x88503d,.88,.14);
  for(const y of buttonY){
    const p=front(-6-.011*(y-512),y,2.95);
    ellipsoid(add(p,[.4,1,-1.7]),[7.1,8.5,2.6],goldEdge,{},14,8);
    ellipsoid(p,[5.94,7.6,3.8],pearl,{},18,10);
    ellipsoid(add(p,[-1.65,-2.4,3.36]),[1.44,2.1,.4],dye(0xffffff),{},9,6);
  }

  // Draw the school arms at large scale, then wrap the pocket over
  // the jacket. The heraldic details are paths, including the monogram.
  const shield=texture(432,560,c=>{
    c.scale(8,8);
    const {shape,linear,oval}=pens(c);
    c.fillStyle='#ffefc9'; c.fillRect(0,0,54,70);
    c.lineJoin='round';
    const gold=linear(5,12,44,57,['#f6b325','#ffdb62','#d68a1b','#ffdd67','#bf6b1c']);
    const blue=linear(5,14,43,57,['#18316e','#284e99','#0b2261','#163577']);
    const outline='M27 6.7 Q34 10.1 44.6 7.5 L48.4 12.6 C43 20 50 32 47 43 Q45 50 27 60 Q9 51 7 44 C3.8 33 11 20 5.9 12.7 L10 7.1 Q17 11 27 6.7 Z';
    shape(outline,blue,'#90532c',2.45); shape(outline,null,gold,2.12);
    shape('M27 7 L27 58 M7.5 31.7 H46.4',null,gold,.78);
    shape('M11 40 Q27 15 43 40 Q27 1 11 40','#d39949');
    shape('M20.5 16 L27 17 L33.5 15.9 L32 21 L29 23 L28.5 37 L33.5 41.5 L26.6 40.3 L19 42 L23.9 37.5 L25 22.4 L22.2 21 Z',
      '#fffbe9',gold,1.05);
    shape('M13 25 L23 26 L21.5 29 L19 29 L22 32 L20 34.7 L13.2 37.6 L14.5 31 Z M40.8 25 L39.6 31 L40.7 37.7 L33 34 L34 31 L31.7 28 L35 26 Z',
      '#fffce9',gold,1);
    shape('M23 20.5 L27 18.7 L31.1 20.2 L26.7 21.3 L26.2 36.2 L25.1 36.6 L25.2 21.3 Z','#d8b576');
    shape('M15.9 45.4 Q27 52.3 38 45 L40.4 49 Q26.8 57.8 13.7 49.4 Z','#d14950','#8d4246',.68);
    shape('M17 46.5 L19 48 L17.1 51 M37.1 46 L35.7 48 L37.2 50.8',null,'#fe9266',.59);
    for(let i=0;i<5;i++) oval(22+2.55*i,43.9+sin(i*.79),1.1,1.55,gold,.22);
  },'School crest');
  const pocket=(u,v)=>{
    const t=u*2-1;
    const x=62.6+26*t-1.6*v-1.4*t*step(.91,1,v);
    const y=505.3+v*(69-16*abs(t))+1.2*step(.86,1,abs(t));
    return front(x,y,1.75+1.6*sin(PI*u)*sin(PI*v));
  };
  function sewnPanel(point,cloth,n,m,color=0xa16a45){
    grid(n,m,point,cloth,{uv:(u,v,[x,y])=>[(x-35.6)/54,1-(y-504.5)/70]});
    for(const i of [0,1]){
      for(const [edge,count] of [[t=>point(t,i),n],[t=>point(i,t),m]]){
        piping(edge,color,.58,count);
        grid(count,1,(t,h)=>{
          const [x,y,z]=edge(t);
          return [x*(1-.025*h),y+.48*h,z-2.8*h];
        },goldEdge);
      }
    }
  }
  sewnPanel(pocket,dye(0xffffff,0xdfb393,0,0,0,shield),24,19);
  for(const s of sides) {
    sewnPanel((u,v)=>{
      const a=s*(.57+.644*u+.006*v), y=707-6*u**1.5+14*v;
      return add(drape(a,y),[sin(a),0,cos(a)],1.35+.95*sin(PI*v));
    },vanilla,22,7);
  }

  // A folded high-neck jersey inside the V.
  weights=([,y])=>bind(chest,neck,.63*step(420,354,y));
  const indigo=dye(0x505e93,0x1b2246,0x141634,1.05,.052);
  const jersey=spline([
    [347,34,35,33,0],[365,37,39,35,1],[374,41,43,38,7],
    [383,45,49,39,18],[392,44,55,40,33],[405,41,63,41,48],
    [417,36,70,42,61],[432,29.4,79,35,71],[451,18,85,0,81],
    [469,8,90,-42,87],[481,2.3,87,-74,84],[485,.07,84,-78,82]
  ]);
  const neckTop=a=>352+5.1*cos(a)+2.5*pow(max(0,cos(a)),8);
  function polo(a,y){
    const t=sin(a), c=cos(a), [r,f,b,e]=jersey(y);
    let x=r*t, z=e+(c<0?b+e:f-e)*c;
    if(c>0){
      const valley=sqrt((x-1)**2+15);
      const h=y+valley*.72;
      z+=c*(2.8*bell(h-402,6)-3.4*bell(h-407,4)+4*bell(h-414,5)-3.6*bell(h-421,4)
        +2.6*bell(y+abs(x+9)*.84-443,7)-1.9*bell(y-399-.38*x,4));
    }
    return [x+2+step(410,450,y),y,z];
  }
  grid(48,46,(u,v)=>{
    // Follow the V ridges with the rings on the front of the knit.
    const a=TAU*u,top=neckTop(a),g=mix(top,485,v);
    const follow=sat((g-top)/(402-top))*step(463,421,g)*step(-.2,.3,cos(a));
    let y=g;
    for(let i=0;i<6;i++) {
      const x=jersey(y)[0]*sin(a);
      y=g-follow*.72*sqrt((x-1)**2+15);
    }
    return polo(a,y);
  },indigo,{wrap:true,ink:(u,v)=>1-.63*step(.26,.46,v),tint:(u,v,[x,y])=>{
    const f=y+.72*sqrt((x-3)**2+15);
    return 1-.22*bell(y-357,21)-.17*bell(f-407,4)-.29*bell(f-421,4)
      -.16*step(.69,1,abs(sin(TAU*u)))+.044*bell(x+10,14);
  }});
  grid(48,2,(u,v)=>{
    const a=u*TAU, [x,y,z]=polo(a,neckTop(a));
    return [mix(x,2,.28*v),y+5*v*v,z*(1-.28*v)];
  },dye(0x252955,0x0f1631),{wrap:true});
  piping(t=>polo(t*TAU,neckTop(t*TAU)),0x25274f,1.13,48,[0,1,0]);

  // Three rails around each shoulder: inside of the V, the first
  // stripe, then the edge. The two halves meet on the square back flap.
  const rails=path([
    [  3,455, 80,     3,467,  85,     3,492,  83],
    [ 13,450, 78,    19,464,  84,    20,486,  83],
    [ 25,432, 71,    47,457,  79,    51,479,  81],
    [ 36,411, 61,    70,451,  71,    79,471,  73],
    [ 43,391, 48,    91,442,  61,    97,463,  65],
    [ 45,377, 32,   107,431,  51,   117,450,  54],
    [ 43,371, 21,   122,420,  33,   139,434,  36],
    [ 42,368,  4,   126,415,   5,   143,429,   5],
    [ 41,369,-16,   122,420, -25,   139,434, -28],
    [ 37,373,-25,   111,435, -45,   131,445, -43],
    [ 32,375,-32,   101,458, -57,   124,467, -51],
    [ 27,377,-37,    94,482, -62,   118,500, -56],
    [ 23,378,-39,    90,492, -66,   113,513, -58],
    [ 16,378,-40,    69,494, -71,    81,517, -70],
    [  8,378,-42,    35,496, -75,    39,519, -76],
    [  2,378,-43,     2,497, -76,     2,520, -78]
  ]);
  const linen=dye(0xfaf9ff,0xb6b4cb,0x58526d,0,.018);
  const braid=dye(0xd43859,0x771837,0x631832,0,.045);
  const lining=dye(0xaaa5b7,0x736582);
  const trim=[[0,.29,braid],[.29,.43,linen],[.43,.78,braid],[.78,1,linen]];
  for(const s of sides) {
    weights=([x,y])=>bind(chest,limb[s].flap,step(39,126,abs(x))*step(514,437,y));
    const collar=(u,v)=>{
      const row=rails(u), p=row.slice(0,3), q=row.slice(3,6), r=row.slice(6,9);
      let [x,y,z]=v<1?lerp(p,q,v):lerp(q,r,v-1);
      const lift=sin(PI*min(v,1));
      const a=PI*step(.23,.71,u);
      const ripple=lift*step(.01,.17,u)*(6+1.6*sin(29*u+.23)+4*step(.57,.74,u));
      z+=cos(a)*ripple;
      y-=sin(a)*ripple;
      return [s===1?x:2*(3-step(.42,.58,u))-x,y,z];
    };
    const bias=(u,v)=>{
      const cast=.18*bell(v,.28)+.09*bell(u,.055)+.14*bell(v-.27,.24)*step(.32,.68,u);
      const folds=.096*bell(u-.25-.068*v,.033)*step(0,.62,v)
        +.08*bell(u-.21-.014*v,.029)+.062*bell(u-.79+.09*v,.045);
      return [1-cast-folds,1-cast-folds,1-.42*cast-.64*folds];
    };
    grid(60,8,collar,linen,{flip:s<0,tint:bias});
    // Turn the collar in towards the knit, all the way around the neck.
    // The inside facing is visible between the two layers in profile.
    grid(60,2,(u,v)=>{
      const [x,y,z]=collar(u,0);
      return [mix(x,3-step(.42,.58,u),.48*v),y+13*v,z*(1-.37*v)];
    },dye(0x83829c,0x443f60),{flip:s>0,tint:(u,v)=>1-.42*v});
    for(const [a,b,cloth] of trim)
      grid(60,1,(u,v)=>collar(u,1+mix(a,b,v)),cloth,{flip:s<0});
    for(const v of [0,1,1.29,1.43,1.78,2]){
      piping(t=>collar(t,v),v===0?0x50455e:v===2?0x805863:0x73223b,
        v===0||v===2?.71:.55,60,[0,1,0]);
    }
    grid(60,1,(u,v)=>{
      const [x,y,z]=collar(u,2);
      return [x-s*2*v*sin(PI*u),y+2.35*v,z-2.25*v*cos(PI*u)];
    },lining);
  }

  // Sleeves are cut on planes normal to the arm at the shoulder,
  // elbow and wrist. Their creases wrap around those planes.
  const arm=spline([
    // y, x, z, width, depth, outward angle, forward angle
    [422,115, 0,.3,.3,.06,0],[429,116, 0,21,24,.065,0],
    [445,117, 0,32,34,.07,0],[472,119, 1,35,38,.08,.01],
    [510,123, 2,35,38,.09,.02],[548,127,4,34,36,.11,.04],
    [589,132, 6,33,35,.12,.08],[618,137,10,35,37,.22,.19],
    [645,146,17,38,38,.33,.25],[687,162,32,37,37,.39,.31],
    [710,172,40,38,38,.41,.31],[730,181,47,41,40,.39,.26],
    [748,189,53,42,41,.35,.23],[768,195,59,40,39,.33,.22]
  ]);
  for(const s of sides) {
    const {upper,lower,flap,cap}=limb[s];
    weights=([x,y])=>{
      // The armhole is cut on the bias. Keep the armpit tucked into
      // the bodice while the outside of the sleeve follows the arm.
      if(y<535) {
        const rise=step(408,474,y+.43*(s*(x+2)-117));
        const sleeve=step(450,535,y);
        return [flap,upper,cap,0,1-rise,rise*sleeve,rise*(1-sleeve),0];
      }
      return bind(upper,lower,step(589,681,y));
    };
    function armPoint(x,y,z,a,b,w,h) {
      return [s*(x+w*cos(a)-h*sin(a)*sin(b))-2,
        y-w*sin(a)-h*cos(a)*sin(b), z+h*cos(b)+s*step(512,755,y)*4];
    }
    // Bias the rows along the creases to keep narrow cel boundaries
    // continuous as they wind from the back to the front of a sleeve.
    const biasCut=spline([[422,0],[462,15],[497,36],[548,63],[580,62],
      [632,54],[662,50],[688,43],[733,22],[768,0]]);
    const sleeve=(u,v)=>{
      const g=mix(422,768,v), a=TAU*u, t=sin(a), c=cos(a);
      const y=g+t*biasCut(g)[0], [x,z,r,d,tilt,bend]=arm(y);
      let fold=bell(y-531,72)*2.65*cos(5*a+.003*y);
      const crease=(h,b,w,amp)=>amp*bell(t-b,.76)*(
        bell(g-h,w)-.64*bell(g-h+w*1.28,w*.78));
      fold+=crease(551,.34,14,4.6)+crease(632,.13,16,5.1);
      fold+=crease(607,-.31,9,1.95)+crease(688,.67,14,4.2);
      fold+=crease(729,.44,12,3.35)+1.95*sin(5*a+.016*y)*bell(y-706,45);
      fold*=step(435,476,y)*step(766,743,y);
      return armPoint(x,y,z,tilt,bend,(r+fold)*t,(d+fold)*c);
    };
    grid(36,64,sleeve,vanilla,{
      wrap:true,flip:s<0,tint:(u,v,p)=>{
        const t=sin(TAU*u),g=mix(422,768,v);
        let shadow=.18*step(486,432,p[1])+.13*bell(p[1]-542,69)*step(-.2,-.94,t);
        shadow+=.12*bell(t-.28,.82)*bell(g-535,9)+.16*bell(t-.13,.77)*bell(g-614,12);
        shadow+=.16*bell(t-.6,.60)*bell(g-671,9)+.14*bell(t-.32,.58)*bell(g-715,7);
        shadow-=.045*bell(t+.3,.31);
        return [1-shadow*.6,1-shadow*.9,1-shadow];
      }
    });
    piping(u=>{
      const t=sin(u*TAU), y=496-25*t;
      let l=422,r=620;
      for(let j=0;j<14;j++){
        const g=.5*(l+r);
        if(g+t*biasCut(g)[0]<y) l=g; else r=g;
      }
      return sleeve(u,((l+r)*.5-422)/346);
    },0x9f724d,.56,46,[0,1,0]);
    piping(v=>sleeve(.75,.25+.75*v),0xb28361,.45,45);

    const cuff=(u,t,r=46.5)=>{
      const a=TAU*u;
      return armPoint(189+t*17,752+t*52,54.2+12.6*t,.32,.22,r*sin(a),(r-.4)*cos(a));
    };
    for(const [a,b,cloth] of [[0,.39,linen],[.39,.65,braid],[.65,.76,linen],[.76,1,braid]]) {
      grid(36,1,(u,v)=>cuff(u,mix(a,b,v),46.3+v*.12),cloth,{wrap:true,flip:s<0});
      piping(u=>cuff(u,a),a===0?0x665469:0x731b38,a===0?.8:.57,36,[0,1,0]);
    }
    piping(u=>cuff(u,1),0x57132c,.93,36,[0,1,0]);
    grid(36,1,(u,v)=>cuff(u,0,46.6-9*v),lining,{wrap:true,flip:s>0});
    grid(36,1,(u,v)=>cuff(u,1,46.6-4*v),dye(0x9e2544,0x621027),{wrap:true,flip:s<0});
    grid(36,4,(u,v)=>cuff(u,1-.58*v,42.7-30*v**2),dye(0x7d243a,0x3e1a31),
      {wrap:true,flip:s<0,tint:(u,v)=>1-.4*v});
  }

  // Four scallops along the end of the palm are the four finger
  // roots. Each root reuses the palm's boundary vertices exactly.
  const handSkin=dye(0xffe6ce,0xefaf90,0x964f46,.64,.018);
  const metacarpals=spline([
    // Y, center X and Z, width, thickness, slope of the knuckle line
    [756,205,27,19,17,.47],[781,217,31,17.4,15,.47],
    [803,228,34,16,12.4,.43],[817,233,36,19.7,11,.40],
    [832,239,38,21.6,9.3,.32],[842,242,39,21,7.7,.24],
    [849,243.2,40,20.8,6,.2]
  ]);
  for(const s of sides) {
    const {lower,hand}=limb[s];
    weights=([,y])=>bind(lower,hand,step(764,804,y));
    // Rotate the whole hand pattern to follow the hanging sleeve.
    // Its spread fingers, nail beds and palm lines retain their joins.
    fit=([x,y,z])=>{
      const a=.135, dx=s*(x+2)-218, dy=y-784;
      return [s*(199+dx*cos(a)-dy*sin(a))-2,784+dx*sin(a)+dy*cos(a),z+32];
    };
    const local=([x,y,z])=>[s*x-2,y,z+s*4];
    // t measures width from the little finger, f distinguishes palm and back.
    function palm(t,y,f) {
      const [x,z,r,h,slope]=metacarpals(y), q=2*t-1;
      const digit=t*4, i=min(3,Math.floor(digit)), b=2*(digit-i)-1;
      const seam=step(839,849,y);
      const arch=pow(max(0,1-q*q),.43);
      let depth=h*arch;
      if(f>0) depth+=(2*bell(q-.48,.41)+1.2*bell(q+.63,.31)-1)*bell(y-826,15)*arch;
      depth=mix(depth,4.9*sqrt(max(0,1-b*b)),seam);
      return local([x+r*q,y-r*q*slope-2.8*q*q*step(814,849,y),
        z+q*2+f*depth-.7*q*q]);
    }
    const handTint=(u,v,[x,y])=>{
      const occlusion=.18*step(827,792,y+.38*(abs(x)-229));
      return [1-.32*occlusion,1-occlusion,1-1.11*occlusion];
    };
    const knuckles=[];
    grid(64,16,(u,v)=>{
      const h=u<.5?u*8:(1-u)*8, d=Math.floor(h);
      const t=(d+.5-.5*cos(PI*(h-d)))/4;
      return palm(t,756+93*v,u<.5?1:-1);
    },handSkin,{wrap:true,flip:s<0,tint:handTint,
      normal:(i,j,N)=>{
        if(j===16) knuckles[i]=N;
        return N;
      },
      ink:(u,v)=>1-step(.9,1,v)*step(.97,.87,abs(cos(TAU*u)))
    });
    const fingers=[
      [231.3,885,9.4,.82],[250,894.5,8,.93],
      [263.8,895.3,6,1],[282,882,4,.97]
    ];
    fingers.forEach(([endX,endY,curl,w],i)=>{
      const [x,y,z]=palm((i+.5)/4,849,0), dx=s*endX-2-x, dy=endY-y;
      const girth=spline([[0,1],[.12,.96*w],[.42,.91*w],[.58,.85*w],
        [.76,.83*w],[.89,.71*w],[.96,.5*w],[.986,.32*w],[1,0]]);
      const digit=(u,v)=>{
        const cv=1-(1-v)**1.4;
        const a=TAU*u,t=-cos(a),f=sin(a);
        const rad=girth(cv)[0], rot=atan2(abs(dx),dy);
        const [x0,y0,z0]=palm((i+.5+.5*t)/4,849,f>0?1:-1);
        const center=[x+dx*cv+s*(i-1.6)*sin(PI*cv)*.74,y+cv*dy,
          z+curl*cv*cv-1.1*sin(PI*cv)];
        const tip=[s*5.2*t*cos(rot),-5.2*t*sin(rot)-f*cv*1.52,4.68*f];
        return add(center,lerp([x0-x,y0-y,z0-z],tip,step(0,.27,cv)),rad);
      };
      grid(16,16,digit,handSkin,{
        wrap:true,flip:s<0,
        // Walk the palm's last ring forward on the inside of a finger,
        // then backwards along the other side. Keep the web creases.
        normal:(a,b,N)=>{
          if(b) return N;
          const k=8*i+min(a,16-a);
          if(k%8===0 && k>0 && k<32) return N;
          return knuckles[a<8?k:64-k];
        },
        ink:(u,v)=>{
          const t=(i+.5-.5*cos(TAU*u))/4;
          const rim=step(.16,.02,min(t,1-t));
          return mix(rim,1,step(0,.15,v))*(1-step(.92,1,v));
        },
        tint:(u,v)=>[1,1-.063*step(.58,.93,v),1-.071*step(.58,.93,v)]
      });
      // Small, flush nail beds on the backs of the fingers.
      grid(7,6,(u,v)=>{
        const width=.071*pow(.08+.92*sin(PI*v),.38);
        const q=digit(.75+(2*u-1)*width,.605+.192*v);
        const raised=.5*pow(sin(PI*u)*sin(PI*v),.42);
        return add(q,[0,.12,.135-raised]);
      },dye(0xffddd0,0xe89b87));
    });
    const thumb=[[231,811,36,6],[241,815,40,11.3],[252,819,42,8.7],
      [263,823,44,6],[273,828,47,5.1],[281,830,49,4.3],
      [286,830,50,2.4],[288,829.6,50,.06]];
    sweep(thumb.map(([x,y,z,r])=>[...local([x,y,z]),r]),handSkin,{
      n:12,m:21,ink:(u,v)=>step(.19,.42,v)*(1-step(.86,1,v)),
      tint:handTint
    });
    piping(t=>add(palm(.46+.33*t,810+19*t,1),[0,0,.12]),0xd69677,
      t=>.46*sin(PI*t),15);
    piping(t=>add(palm(.13+.47*t,834-1.9*t,1),[0,0,.12]),0xecaf94,
      t=>.37*sin(PI*t),12);
  }

  // Box pleats. The outer plane folds back underneath itself at
  // both edges, then a recessed panel links it to the next pleat.
  fit=null;
  weights=pleatWeights;
  const twill=dye(0x566299,0x26305a,0x151632,.69,.031);
  const darkTwill=dye(0x283059,0x191b39,0x171733,.8);
  const angles=[
    [.006,.171],[.25,.530],[.607,.884],[.918,1.148],[1.18,1.462],
    [1.525,1.799],[1.855,2.139],[2.198,2.475],[2.53,2.805],[2.866,3.124]
  ];
  const pleats=angles.concat(angles.slice().reverse().map(([a,b])=>[TAU-b,TAU-a]));
  const skirtProfile=spline([
    [710,89,73],[758,112,90],[797,132,103],
    [840,148,114],[883,164,124],[932,181,137]
  ]);
  const skirtEdge=a=>884+43*cos(a)**2+1.6*sin(a*7);
  function pleat(i,x,y){
    const l=pleats[i], r=pleats[(i+1)%20];
    const start=l[0], end=l[1], next=r[0]+(i===19?TAU:0);
    // Cloth coordinates run across the face and return through the fold.
    const corners=[
      [start,.06],[start+.008,.018],[mix(start,end,.18),-.036],
      [mix(start,end,.39),-.055],[mix(start,end,.62),-.038],
      [mix(start,end,.84),-.014],[end-.007,.018],[end,.067],
      [end-.001,.17],[end-.046,.86],[end-.043,.965],[end-.028,1],
      [mix(end,next,.5),1],[next+.028,1],[next+.043,.965],[next+.046,.86],
      [next+.001,.17],[next,.06]
    ];
    const [a,d]=corners[x];
    const center=x<=8?(start+end)*.5:x>=16?(r[0]+r[1])*.5:x<=12?end:next;
    const drop=mix(skirtEdge(a),skirtEdge(center),.42)-d*6;
    const h=mix(710,drop,y),[w,radius]=skirtProfile(h);
    const depth=mix(9,17,y)*d, twist=.008*sin(3*a+1.3*y)+.017*(1-y);
    let angle=a+twist;
    if(min(a,TAU-a)<.08) angle+=Math.sign(sin(a))*.054*step(1,.26,y);
    const t=sin(angle), c=cos(angle);
    const wave=sin(a*5+y*3)*1.8;
    return [-3+(w-depth+wave)*t,h,-4+(radius-depth+wave)*c, d];
  }
  for(let i=0;i<20;i++) {
    grid(17,9,(u,v,x)=>pleat(i,x,v),twill,{
      tint:(u,v,[x,y,z,depth])=>{
        const angle=atan2(x/1.26,z);
        const fall=step(hem(angle)+19,hem(angle)+8,y);
        const shadow=.32*fall+.076*bell(y-hem(angle)-10,24);
        const ridge=.13*bell(u-.34,.074)+.08*bell(u-.04,.055);
        const sheen=.044*bell(u-.17,.078)+.045*sin(i*7.7+u*4+v*.85);
        return (1-shadow)*(.987-.24*depth-ridge+sheen);
      },
      ink:(u,v)=>.37+.52*step(.23,.71,v)
    });
    for(const k of [0,7]) piping(t=>pleat(i,k,t).slice(0,3),0x1b1b38,
      t=>.45+.22*t,9);
    // Bias-cut edge, with a thin strip of the dark reverse showing.
    grid(17,1,(u,v,k)=>{
      const [x,y,z]=pleat(i,k,1);
      return [x*(1-.013*v),y+.49*v,z*(1-.013*v)];
    },darkTwill);
  }
  // Inside the jacket a turned-in facing meets the skirt waistband.
  const liningPoint=(u,v)=>{
    const a=TAU*u;
    return [-3+sin(a)*(81+45*v),700+v*153,-5+cos(a)*(62+35*v)];
  };
  grid(88,2,(u,v)=>{
    const [x,y,z]=coat(u,51/80);
    return v===0?[x,y,z]:v===1?liningPoint(u,0):[.8*x,y+4,.8*z];
  },dye(0xfff0c8,0xfee8c0),{wrap:true});
  grid(88,3,liningPoint,darkTwill,{wrap:true});
  grid(88,2,(u,v)=>{
    const a=TAU*u;
    return [-3+sin(a)*126*(1-v),853-4*v,-5+cos(a)*97*(1-v)];
  },darkTwill,{wrap:true});

  // Legs: the knees turn in a little, the calves sweep back, and one
  // foot is half a step forward. The socks share the leg profiles.
  const leg=spline([
    // y, lateral and sagittal center, lateral radius, front and rear radii
    [805,53,-7,51,59,61],[851,56,-5,54,58,60],[902,60,0,50,54,56],
    [938,61,4,46,51,49],[992,59,10,40,44,43],[1042,57,15,35,37,35],
    [1064,56.6,17,34,35,33],[1085,58,17,34,34,32],[1106,63,14,32.9,33,32],
    [1126,67,10,33,32,36],[1160,71,3,35,33,39],[1196,74,-4,36,32,42],
    [1221,74,-9,35,32,42],[1262,73,-12,30,29,35],[1313,73,-14,22,25,26],
    [1354,73,-14,18.3,23,21],[1370,73,-14,18,23,21],
    [1382,73,-14,20,25,22],[1389,73,-13,23,26,23],
    [1402,73,-10,21,30,25],[1418,73,-5,25,42,29],
    [1442,73,3,26,53,33],[1468,73,7,26,55,34]
  ]);
  const socks=dye(0xfaf9fc,0xc0bdcf,0x64576e,.88,.033);
  function offset(y){
    return -2-2*step(1100,1150,y)-2.5*step(1220,1400,y);
  }
  for(const s of sides) {
    const {thigh,shin,foot}=limb[s];
    weights=([,y])=>{
      if(y<901) return bind(hips,thigh,step(788,870,y));
      if(y<1220) return bind(thigh,shin,step(1038,1132,y));
      return bind(shin,foot,step(1340,1416,y));
    };
    const sockHem=a=>1163+8*cos(a)+3*cos(2*a)+1.2*s;
    const legPoint=(u,y,extra=0)=>{
      const a=TAU*u,t=sin(a),c=cos(a);
      const [x,z,r,f,b]=leg(y);
      let h=extra;
      if(y>1350){
        h+=1.85*bell(y-1387+6*sin(3*a+1),6);
        h-=2.2*bell(y-1397-6*sin(2*a-.9),4);
        h+=1.6*bell(y-1403-6*sin(2*a-.7),4);
      }
      const rx=r+h;
      let p=z+(c>0?f+h:b+h)*c;
      if(c>0) {
        const d=abs(t+.1*s);
        p+=5.5*bell(t+.11*s,.54)*bell(y-1080,22)
          -2.35*bell(d-.55-.007*(1082-y),.12)*bell(y-1094,17);
        p+=1.6*bell(t+.16*s,.41)*bell(y-1185,77);
      } else p+=2.4*bell(y-1095+8*s*t,7)*c*c;
      return [offset(y)+x*s+t*rx,y,p+s*(1+7*step(810,1355,y))];
    };
    const skinLeg=dye(0xffe6ce,0xf2bc9e,0x915348,.82,.02);
    const thighRows=spline([[0,805],[.18,927],[.30,969],[.50,1055],[.80,1116],[1,1186]]);
    grid(36,36,(u,v)=>legPoint(u,thighRows(v)[0]),skinLeg,{
      wrap:true,tint:(u,v,[x,y])=>{
        const a=TAU*u,c=max(0,cos(a)), t=sin(a)*s;
        const skirtShade=step(955-.0021*x*x,950-.0021*x*x,y);
        const underKnee=.15*bell(y-1107-6*t,12)*bell(t+.21,.35)*c;
        const patella=.075*bell(t+.4,.075)*bell(y-1073,8);
        const warm=.184*skirtShade+.04*bell(y-910,57)+underKnee;
        return [1-.32*warm+patella,1-warm+patella,1-1.08*warm+patella];
      }
    });
    // Sink both ends of each tapered crease into the knee.
    for(const dir of sides) {
      piping(t=>add(legPoint(dir*(.094-.018*t),1082+24*t),[0,0,.23-1.08*(2*t-1)**2]),
        0xd89073,t=>.52*sin(t*PI),14);
    }
    const sockRows=spline([[0,1164],[.31,1301],[.51,1368],[.8,1412],[1,1468]]);
    const stocking=(u,v)=>{
      const y=sockRows(v)[0]+(sockHem(TAU*u)-1164)*step(.3,0,v);
      return legPoint(u,y,2.1+.65*bell(y-sockHem(TAU*u)-2,3));
    };
    grid(32,34,stocking,socks,{wrap:true,tint:(u,v,p)=>{
      const y=p[1],t=sin(TAU*u);
      return 1-.105*bell(y-1378+6*cos(TAU*u*3),5)-.10*step(1399,1422,y)+.022*cos(t*5);
    }});
    grid(32,1,(u,v)=>legPoint(u,sockHem(TAU*u),2.7-4*v),socks,{wrap:true,flip:true});
    piping(u=>stocking(u,0),0x89758a,.55,32,[0,1,0]);
  }

  // Leather loafers, lofted from the opening down to the welt.
  // The toe box is broader than the heel and sits slightly off-axis.
  const hide=dye(0x704442,0x382022,0x29121a,1.05,.21);
  const saddle=dye(0x80504a,0x422321,0x31181b,.73,.21);
  const outsole=dye(0x49282a,0x24171d,0x20111a,.79,.06);
  const rubber=dye(0x301b20,0x180f17);
  const last=spline([
    // v, rear, toe, side height, height at front, radius, roundness
    [0,-47,30,1422,1411,29,2],[.07,-51,38,1429,1410,30,2.1],
    [.18,-54,60,1439,1421,31.2,2.5],[.32,-55,90,1450,1437,32.2,3.3],
    [.53,-56,126,1462,1450,33.6,4.4],[.64,-56,141,1469,1458,34.4,5.1],
    [.74,-55.7,149,1476,1469,34.6,5.5],[.85,-55,151,1483,1482,34.5,5.6],
    [.95,-54,150,1490,1489,34,5.5],[1,-54,149.5,1494,1493,33.8,5.5]
  ]);
  for(const s of sides) {
    weights=solid(limb[s].foot);
    const rot=s*.047;
    const foot=([x,y,z])=>[-6.5+73*s+x*cos(rot)+z*sin(rot),y,-1+s*8+z*cos(rot)-x*sin(rot)];
    function upper(a,v,lift=0){
      const [rear,toe,y,h,w,k]=last(v);
      const q=cos(a), t=sin(a),z=mix(rear,toe,.5+.5*q);
      const profile=1+step(.1,.65,v)*(.071*bell(z-103,37)-.044*bell(z+4,32));
      const x=Math.sign(t)*w*sqrt(max(0,1-pow(abs(q),k)))*profile;
      const shape=pow(max(0,q),1.6);
      return foot([x+lift*t,mix(y,h,shape)-lift*(1-.65*abs(t)),z+lift*.36*q]);
    }
    const sheen=(u,v)=>{
      const t=sin(TAU*u),q=cos(TAU*u);
      const h=.42*bell(t+.44,.061)*max(0,q)+.17*bell(q+.54,.11);
      return [1+h,1+h*.84,1+h*.75];
    };
    grid(48,21,(u,v)=>upper(TAU*u,v),hide,{wrap:true,tint:sheen});
    grid(48,2,(u,v)=>{
      const a=TAU*u,[x,y,z]=upper(a,0);
      return [x-v*9*sin(a),y+10*v,z-v*15*cos(a)];
    },dye(0x462428,0x1e1118),{wrap:true,flip:true});
    piping(u=>upper(TAU*u,0),0x321822,1.45,48,[0,1,0]);
    piping(u=>upper(TAU*u,.036,.25),0xa66c54,.53,48,[0,1,0]);

    // Raised apron and its rolled edge.
    const apron=(u,v,lift=1.3)=>{
      const t=2*u-1;
      const a=t*(1.15-.53*step(.14,.57,v));
      const f=mix(.004,.66-.078*t*t,v);
      const p=upper(a,f,lift);
      p[1]-=5.8*bell(f,.086)*(1-.32*t*t);
      return p;
    };
    grid(20,10,(u,v)=>apron(u,v),hide,{flip:false,
      tint:(u,v)=>1.02+.26*bell(u-.26,.043)-.19*bell(v-.48,.16)});
    for(const i of [0,1]){
      piping(t=>apron(i,t),0x391a20,1.44,18,[1,0,0]);
      piping(t=>apron(t,i),0x381a20,1.42,22,[0,0,1]);
      piping(t=>apron(.025+.95*i,t,2.5),0xab7761,.58,18,[1,0,0]);
      piping(t=>apron(t,.02+.96*i,2.6),0xbc8670,.57,22,[0,0,1]);
    }
    // A broad saddle strap follows the changing instep section.
    function band(u,v,lift=3.6) {
      const t=2*u-1, h=.203+.12*v;
      const f=mix(h,.995,t*t);
      const [rear,toe]=last(f);
      const z=last(h)[1]-t*t*(30-12*v);
      const a=Math.sign(t)*Math.acos(2*sat((z-rear)/(toe-rear))-1);
      return upper(a,f,lift*(1-.38*t*t)*step(1.02,.87,abs(t)));
    }
    grid(36,4,(u,v)=>band(u,v),saddle,{flip:false,tint:(u,v)=>1+.26*bell(u-.314,.038)});
    for(const i of [0,1]){
      piping(t=>band(t,i),0x30131a,1.18,36,[0,0,1]);
      piping(t=>band(t,.065+.87*i,4),0xb97e63,.4,36,[0,0,1]);
      grid(36,1,(u,v)=>band(u,i,mix(3.6,.25,v)),hide);
    }

    // Stacked sole, arch and a separate low heel; the actual floor
    // faces are at Y = 0 after the drawing coordinate conversion.
    const border=(a,w,d)=>{
      const q=cos(a), t=sin(a),z=47.8+q*(103.6+d);
      const x=Math.sign(t)*(34.8+w)*sqrt(max(0,1-pow(abs(q),5.5)))*
        (1+.071*bell(z-103,37)-.044*bell(z+4,32));
      return [x,z];
    };
    function sole(u,v) {
      const a=TAU*u,[x,z]=border(a,.72*sin(PI*v),.55*sin(PI*v));
      const arch=step(86,12,z);
      return foot([x,1492+14*v-arch*(7+3*v)-3*step(125,155,z),z]);
    }
    grid(48,4,sole,outsole,{wrap:true,ink:(u,v)=>1-step(.72,1,v)});
    piping(t=>sole(t,0),0x241117,1.56,48,[0,1,0]);
    piping(t=>sole(t,.23),0x865448,.55,48,[0,1,0]);
    grid(48,3,(u,v)=>{
      const [x,z]=border(TAU*u,.1,0), p=z+(48-z)*v;
      return foot([x*(1-v),1506-10*step(86,12,p)-3*step(125,155,p),p]);
    },rubber,{wrap:true});
    const heel=(u,v)=>{
      const a=TAU*u,q=cos(a),w=sqrt(max(0,1-pow(abs(q),3.7)));
      return foot([Math.sign(sin(a))*w*(32.6-v),1493+13*v,-20+q*(35-v)]);
    };
    grid(36,2,heel,outsole,{wrap:true,ink:(u,v)=>1-v});
    grid(36,1,(u,v)=>lerp(heel(u,1),foot([0,1506,-20]),v),rubber,{wrap:true});
  }

  // Slope bias keeps nearly edge-on triangles from leaking through
  // the cloth at subpixel scale on multisampled render targets.
  const bias = {polygonOffset:true, polygonOffsetFactor:.40, polygonOffsetUnits:1};
  const attr=(data,size=3)=>new THREE.Float32BufferAttribute(data,size);
  model.updateMatrixWorld(true);
  const skeleton=new THREE.Skeleton(bones);
  function attach(g,geo,mat,name) {
    geo.setAttribute('skinIndex',new THREE.Uint8BufferAttribute(g.bones,4));
    geo.setAttribute('skinWeight',attr(g.weights,4));
    const mesh=new THREE.SkinnedMesh(geo,mat);
    mesh.name=name;
    mesh.frustumCulled=false;
    model.add(mesh);
    mesh.bind(skeleton,model.matrixWorld);
  }
  for(const [map,g] of batches) {
    const geo=new THREE.BufferGeometry();
    geo.setIndex(g.i);
    geo.setAttribute('position',attr(g.p));
    geo.setAttribute('normal',new THREE.Int16BufferAttribute(g.n.map(x=>Math.round(x*32767)),3,true));
    geo.setAttribute('day',new THREE.Float16BufferAttribute(g.a.map(THREE.DataUtils.toHalfFloat),3));
    geo.setAttribute('dusk',new THREE.Float16BufferAttribute(g.b.map(THREE.DataUtils.toHalfFloat),3));
    geo.setAttribute('polish',new THREE.Float16BufferAttribute(g.s.map(THREE.DataUtils.toHalfFloat),1));
    if(map) geo.setAttribute('uv',attr(g.uv,2));
    const mat=new THREE.ShaderMaterial({
      vertexShader:vertex, fragmentShader:fragment,
      uniforms:{paint:{value:map},expression:{value:expression}},
      defines:map===silk?{ART:1,FRINGE:1}:map===portrait?{ART:1,FACE:1}:map?{ART:1}:{},
      ...bias, side:THREE.DoubleSide
    });
    attach(g,geo,mat,map?map.name:'Sculpt');
  }
  if(outlines.i.length) {
    const geo=new THREE.BufferGeometry();
    geo.setIndex(outlines.i);
    geo.setAttribute('position',attr(outlines.p));
    geo.setAttribute('ink',new THREE.Uint8BufferAttribute(outlines.c.map(x=>Math.round(x*255)),3,true));
    attach(outlines,geo,new THREE.ShaderMaterial({
      vertexShader:`attribute vec3 ink; varying vec3 line;
        #include <skinning_pars_vertex>
        void main(){
          #include <skinbase_vertex>
          #include <begin_vertex>
          #include <skinning_vertex>
          line=ink;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(transformed,1.);
        }`,
      fragmentShader:`varying vec3 line; void main(){gl_FragColor=vec4(line,1.);}`,
      ...bias, side:THREE.BackSide
    }),'Contour ink');
  }
  return model;
}
