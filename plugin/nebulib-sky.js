/* Procedural light layers. Input is projected geometry only. No files, network or paper state. */
(function(scope){
'use strict';
const tau=Math.PI*2;
const limit=x=>Math.max(0,Math.min(1,x));
function generator(seed){
 let x=seed|0;
 return ()=>{x=(Math.imul(1664525,x)+1013904223)|0;return (x>>>0)/4294967296;};
}
function seedOf(s){
 let h=2166136261;
 for(const ch of String(s))h=Math.imul(h^ch.charCodeAt(0),16777619);
 return h>>>0;
}
function noiseField(seed){
 const r=generator(seed),a=Float32Array.from({length:65536},()=>r()-.5);
 function sample(x,y){
  const i=Math.floor(x),j=Math.floor(y),fx=x-i,fy=y-j,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const p=(j&255)<<8,q=((j+1)&255)<<8,s=i&255,t=(i+1)&255;
  return (a[p+s]*(1-u)+a[p+t]*u)*(1-v)+(a[q+s]*(1-u)+a[q+t]*u)*v;
 }
 return function fractal(x,y,n=5){
  let z=0,f=1;
  for(let i=0;i<n;i++){
   z+=f*sample(x,y);
   const next=1.69*x-1.17*y+9.7;
   y=1.17*x+1.69*y+28.3;x=next;f*=.54;
  }
  return z;
 };
}
function rgb(hex){
 const m=/^#([0-9a-f]{6})$/i.exec(hex);
 const v=m?parseInt(m[1],16):0x8aaaca;
 return [v>>16,(v>>8)&255,v&255];
}
// The original cloud motion, sampled at any horizontal resolution.
// Only gas is displaced. The projected star positions never enter this wave.
function cloudWave(u,time,phase){
 const t=time*.00042;
 return 4.2*Math.sin(u*9.92+t+phase)+1.4*Math.sin(u*18.24-t*.61+phase);
}
// Keep a margin for the sidebar, the type key and the footer. The same camera
// transform is used for rendering, picking, and cursor-centred zoom.
function overviewFrame(nodes,w,h,inset=0,top=70,bottom=100){
 if(!nodes.length)return {x:0,y:0,z:Math.min(w/1500,h/1280)};
 let l=0,r=0,t=0,b=0;
 // The overview turns by at most .05 radians. Bound the two components separately.
 for(const {x,y} of nodes){
  const sx=Math.abs(y)*.05+Math.abs(x)*.00125;
  const sy=Math.abs(x)*.05+Math.abs(y)*.00125;
  l=Math.min(l,x-sx);r=Math.max(r,x+sx);
  t=Math.min(t,y-sy);b=Math.max(b,y+sy);
 }
 const pad=Math.min(w*.45,inset),edge=Math.min(32,w*.035);
 const up=Math.min(top,h*.21),down=Math.min(bottom,h*.33);
 const z=Math.max(.03,Math.min(1.48,(w-pad-2*edge)/Math.max(1,r-l),(h-up-down)/Math.max(1,b-t)));
 const clamp=(a,x,y)=>Math.max(x,Math.min(y,a));
 return {x:clamp(0,(pad+edge-w/2)/z-l,(w/2-edge)/z-r),
  y:clamp((up-down)/(2*z),(up-h/2)/z-t,(h/2-down)/z-b),z};
}

function makeSky(doc){
 const create=(w,h)=>{const c=doc.createElement('canvas');c.width=w;c.height=h;return c;};
 const maps=new Map(),stars=new Map();
 let sky=null,drift=null;
 function image(w,h,paint){
  const c=create(w,h),b=c.getContext('2d'),im=b.createImageData(w,h),d=im.data;
  for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4)paint(d,k,x/w,y/h);
  b.putImageData(im,0,0);return c;
 }
 function mist(b,x,y,r,color,alpha){
  const g=b.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);g.addColorStop(.2,color+'70');g.addColorStop(1,color+'00');
  b.globalAlpha=alpha;b.fillStyle=g;b.fillRect(x-r,y-r,r*2,r*2);
 }
 // Distant unresolved light, split by irregular foreground dust. Farther layers
 // move a fraction of the local camera displacement.
 function firmament(stardust){
  const f=noiseField(481),rand=generator(80057);
  const plate=image(830,540,(d,i,u,v)=>{
   const x=(u-.5)*1.6,y=v-.5;
   const a=f(x*5,y*6,5),b=f(4*x+9,7*y-5,5);
   const lane=y+.46*x-.035*Math.sin(9*x)+.076*a;
   const u1=3.4*x+.5*b,v1=lane*18+.72*a;
   const g=f(u1+6,v1,6),fil=f(9*x+2*g,31*lane+b,5);
   const edge=1-Math.exp(-9*(x*x+y*y));
   const threads=f(23*x+2*a,47*lane+1.7*b,4);
   const dustGrain=.78+.26*threads+.2*rand();
   const body=Math.exp(-lane*lane*31)*(.26+edge)*dustGrain;
   const dust=limit(.64+.84*g+.55*fil)*limit(.8+1.1*b+fil*.5);
   const back=.38+.20*a+.16*b,night=body*(.18+1.14*dust*dust);
   const veil=limit(night-.35)*limit(threads+.2)*28;
   const gold=limit(1.3*(fil-.03)+b);
   d[i]=1+4*back+veil+night*(21+35*gold);d[i+1]=2+7*back+veil+night*(34+7*gold);
   d[i+2]=5+15*back+veil+night*(62-21*gold);d[i+3]=255;
  });
  const c=create(2400,1560),b=c.getContext('2d');
  b.drawImage(plate,0,0,c.width,c.height);
  b.globalCompositeOperation='lighter';
  const starsRand=generator(152);
  const spectral=['#88bcf5','#d7ebff','#b5dbff','#758fee','#ffdda5','#e79d71'];
  for(let i=0;i<(stardust?132000:0);i++){
   const x=starsRand(),y=starsRand(),wx=(x-.5)*1.6,lane=y-.5+.46*wx-.035*Math.sin(9*wx);
   const dust=Math.exp(-lane*lane*33)*limit(.6+f(wx*8,27*lane,3));
   if(starsRand()>.29+.69*dust)continue;
   const p=x*c.width,q=y*c.height,h=starsRand()**9,r=.56+1.03*h,col=spectral[Math.floor(starsRand()**1.35*6)];
   b.fillStyle=col;b.globalAlpha=limit((.15+.52*h)*(.69+dust));b.fillRect(p,q,r,r);
   if(h>.966)mist(b,p+.5,q+.5,2.8+starsRand()*4,col,.12);
  }
  // A few very distant, inclined star systems made from a logarithmic spiral.
  for(let i=0;i<(stardust?6:0);i++){
   const a=i*2.399+.43,x=c.width*(.5+(.24+starsRand()*.22)*Math.cos(a)),y=c.height*(.5+(.3+starsRand()*.16)*Math.sin(a));
   const radius=19+starsRand()**2*75;
   b.save();b.translate(x,y);b.rotate(.3+starsRand()*2.4);b.scale(1,.22+starsRand()*.52);
   mist(b,0,0,radius,'#909dd4',.105);
   mist(b,0,0,radius*.28,'#ffdfaf',.25);
   for(let k=0;k<1600;k++){
    const u=starsRand()**1.35,dist=u*radius,phi=Math.log(.16+u)*3.9+(k%2)*Math.PI+(starsRand()+starsRand()-1)*1.5;
    b.globalAlpha=(1-u)*.078;b.fillStyle=starsRand()>.76?'#ffdbad':'#9dcaff';b.fillRect(Math.cos(phi)*dist,Math.sin(phi)*dist,1.25,1.25);
   }
   b.restore();
  }
  return c;
 }
 function background(ctx,w,h,camera,time,atmosphere,reduced){
  if(!sky||sky.withDust!==atmosphere){sky=firmament(atmosphere);sky.withDust=atmosphere;}
  const z=.96+.085*Math.log2(Math.max(.3,camera.z)+1);
  const size=Math.max(w/sky.width,h/sky.height)*z*1.27,W=sky.width*size,H=sky.height*size;
  const x=(w-W)/2+Math.tanh(camera.x/900)*(W-w)*.3,y=(h-H)/2+Math.tanh(camera.y/900)*(H-h)*.3;
  ctx.drawImage(sky,x,y,W,H);
  if(!atmosphere)return;
  if(!drift){
   const r=generator(1363);
   drift=Array.from({length:630},()=>[r(),r(),r(),r()*tau]);
  }
  const t=reduced?0:time*.00022;
  ctx.save();
  for(const [u,v,depth,a] of drift){
   const px=x+u*W+depth*(Math.sin(a+t)*8+Math.tanh(camera.x/500)*66),
    py=y+v*H+depth*(Math.cos(a+t*.65)*6+Math.tanh(camera.y/500)*47);
   if(px<0||py<0||px>w||py>h)continue;
   const light=.5+.5*Math.sin(a+t*3.1),r=.4+depth*.68;
   ctx.globalAlpha=(.22+light*.54)*depth;ctx.fillStyle=depth>.8?'#a1b9ff':'#badfff';
   ctx.fillRect(px,py,r,r);
   if(depth>.9)mist(ctx,px+.4,py+.4,4.4,'#87bfff',.06+light*.077);
  }
  ctx.restore();
 }
 // Each region gets a seeded emission map. Narrow ionization fronts are
 // brighter than the surrounding volume and sit behind a second dust field.
 function cloud(key,color,common){
  const seed=seedOf(key),f=noiseField(seed),r=generator(seed+23),base=rgb(color),tint=base.map(x=>255*(x/255)**1.6);
  const phase=r()*tau,sign=r()>.5?1:-1;
  const tex=image(448,320,(d,i,u,v)=>{
   const x=2*u-1,y=2*v-1;
   const radius=x*x+y*y;
   if(radius>=1)return;
   const a=f(2.3*x,2.2*y,4),b=f(2.5*x+7,2.9*y+18,4);
   const X=x+.21*a,Y=y+.21*b+.08*Math.sin(4*x+phase)+.36*sign*x*x;
   const stream=Y+.14*sign*Math.sin(4.2*X+phase);
   const m=f(X*3.7+17,stream*5.5+5,6);
   const n=f(8*X+2.1*m,11*Y+1.5*a,5);
   const k=f(12*X+4,20*stream+13,4);
   const dist=common?Math.hypot(X,Y):Math.hypot(.73*X,stream*1.28);
   const edge=limit((1-radius)*2.1);
   const body=edge*edge*Math.exp(-dist*dist*3.9)*(common?(.25+.75*limit(radius*8)):1);
   const fold=stream+.44*m+.09*n;
   const ridge=Math.exp(-14*Math.abs(fold-.05))+.55*Math.exp(-20*Math.abs(fold+.23));
   const haze=limit(.52+.67*a+.5*m+.4*k);
   const extinction=limit(.73+.77*n-.29*k+.39*b);
   const ion=body*extinction*(.115+.65*haze*haze+.59*ridge);
   const rim=body*limit(.55+m+k)*Math.exp(-22*Math.abs(n-.23))*limit(.75+2*b);
   const hot=body*(ridge*.98+.33*haze)*limit(.6+k*.67)*extinction;
   const grain=.89+r()*.22;
   for(let j=0;j<3;j++)d[i+j]=grain*187*(1-Math.exp(-(tint[j]*(ion*.97+rim*.4)+(tint[j]*.28+84)*hot*.58)/177));
   d[i+3]=255;
  });
  const ctx=tex.getContext('2d');
  ctx.globalCompositeOperation='lighter';
  for(let i=0;i<8500;i++){
   const x=r()+r()+r()-1.5,y=(r()+r()+r()-1.5)*.77-.09*Math.sin(4*x+phase);
   const a=limit(1-(x*x+y*y)*1.3);
   if(!a)continue;
   ctx.fillStyle=i%7?color:'#f2f6ff';ctx.globalAlpha=a*a*(.12+r()**5*.34);
   const w=.42+r()*.73;ctx.fillRect(224+x*224,160+y*160,w,w);
  }
  return tex;
 }
 // Shear the cached gas along two travelling waves. The optical dust,
 // hit areas and the literature coordinates are independent of this buffer.
 let waveLayer;
 function driftCloud(texture,time,phase){
  if(!waveLayer)waveLayer=create(texture.width,texture.height);
  const {width,height}=waveLayer,b=waveLayer.getContext('2d');
  b.clearRect(0,0,width,height);
  const sw=width/64;
  for(let i=0;i<64;i++){
   const x=sw*i;
   const offset=cloudWave(i/64,time,phase)*1.4;
   b.drawImage(texture,x,0,sw,height,x,offset,sw,height);
  }
  return waveLayer;
 }

 function region(ctx,key,color,p,w,h,rotation,time,reduced,common=false,alpha=1,flow=false){
  if(w<1||h<1||alpha<=0)return;
  const id=key+'|'+color;
  if(!maps.has(id)){
   // Cap detailed textures per view. Further regions still get their own
   // colour and footprint without allocating a bitmap for every category.
   if(maps.size<10)maps.set(id,cloud(key,color,common));
  }
  const t=reduced?0:time*.00049,phase=seedOf(key)%700/113,breath=Math.sin(t+phase);
  const c=maps.get(id);
  const moving=c&&flow&&!reduced&&!common;
  const wave=time*.00042+phase;
  const layer=moving?driftCloud(c,time,phase):c;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(rotation);
  ctx.globalCompositeOperation='lighter';
  const k=common?1.22:1.8;
  ctx.scale(w*k,h*k);
  if(!c){
   mist(ctx,0,0,.5,color,alpha*.3);
   mist(ctx,.15,-.045,.27,color,alpha*.17);
   ctx.restore();return;
  }
  ctx.globalAlpha=alpha*(common ? .48 : .85)*(.91+.085*breath);
  if(moving){
   ctx.translate(.014*Math.sin(.65*wave),.012*Math.cos(.55*wave));
   ctx.scale(1+.018*breath,1+.014*breath);
  }
  ctx.drawImage(layer,-.5,-.5,1,1);
  ctx.globalAlpha=alpha*(.17+.055*Math.sin(t*1.5+phase));
  ctx.rotate(Math.PI+.08*Math.sin(t*.52+phase));
  ctx.drawImage(c,-.54+.025*breath,-.48+.014*Math.sin(phase+t*.82),1.07,1);
  ctx.restore();
 }
 function optic(ctx,p,star,core,halo,active,flare){
  const tint=star.halo;
  if(!stars.has(tint)){
   const c=create(96,96),b=c.getContext('2d'),g=b.createRadialGradient(48,48,0,48,48,48);
   for(const [k,v] of [[0,'ff'],[.075,'a0'],[.17,'52'],[.32,'1d'],[.6,'08'],[1,'00']])g.addColorStop(k,tint+v);
   b.fillStyle=g;b.fillRect(0,0,96,96);stars.set(tint,c);
  }
  const r=halo*(active?1.95:1.07);
  ctx.save();
  ctx.fillStyle='#01030f9a';ctx.beginPath();ctx.arc(p.x,p.y,core+1.2,0,tau);ctx.fill();
  ctx.restore();
  ctx.save();ctx.globalCompositeOperation='lighter';
  ctx.drawImage(stars.get(tint),p.x-r,p.y-r,r*2,r*2);
  if(flare){
   ctx.translate(p.x,p.y);ctx.rotate(-.18);
   for(let i=0;i<2;i++){
    const reach=(active?40:13)*(i ? .67 : 1),g=ctx.createLinearGradient(-reach,0,reach,0);
    g.addColorStop(0,tint+'00');g.addColorStop(.5,star.core);g.addColorStop(1,tint+'00');
    ctx.fillStyle=g;ctx.fillRect(-reach,-.45,2*reach,.9);ctx.rotate(Math.PI/2);
   }
  }
  ctx.restore();
 }
 // Non-interactive field lines are discontinuous trails within a cloud.
 // Coordinates refer to a local, curved gas stream, never to paper anchors.
 const trails=new Map();
 function makeTrails(key){
  const rnd=generator(seedOf(key+'-wind')),out=[];
  const handed=rnd()>.48?1:-1;
  for(let k=0;k<3;k++){
   const direction=k===1?-1:1,phase=rnd()*tau;
   const start=-.86-rnd()*.54,end=.55+rnd()*.81;
   const spread=.65+rnd()*.55,offset=(rnd()-.5)*.21;
   for(let lane=0;lane<12;lane++){
    const bias=(rnd()+rnd()-1)*.21,angle=phase+rnd()*.53;
    const lean=(rnd()-.5)*.24,points=[];
    const strength=.20+rnd()*.71;
    for(let j=0;j<=80;j++){
     const t=j/80,x=start+(end-start)*t;
     const fold=Math.sin(3.34*x+phase)*.06;
     const y=direction*spread*(.08+.38*x*x)+.06*Math.cos(5*x+angle)+
       bias*(.26+.75*Math.abs(x))+.10*Math.sin(5*x+angle)*lean+lean*x+fold+offset;
     points.push({x:handed*x*.54,y:y*.66});
    }
    out.push({points,strength,phase:rnd(),speed:(.076+.086*rnd())*(k%2?-1:1),size:.32+.55*rnd()});
   }
  }
  return out;
 }
 function stream(ctx,key,color,p,w,h,angle,time,reduced,bright,count=60){
  if(w<48||h<28||count<4)return;
  const variant=trails.has(key)||trails.size<10?key:[...trails.keys()][seedOf(key)%10];
  if(!trails.has(variant))trails.set(variant,makeTrails(variant));
  const tracks=trails.get(variant),t=reduced?0:time*.001;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(angle);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  const tint=rgb(color).map(c=>Math.round(c*.7+74));
  ctx.strokeStyle='rgb('+tint.join(',')+')';
  // Fade the same trails in as the view grows. No abrupt jump at 150px.
  const budget=tracks.length*(1-Math.exp(-(count-3)/32))*limit((Math.max(w,h)-38)/178);
  for(let i=0;i<Math.ceil(budget);i++){
   const line=tracks[(i*13)%tracks.length],fade=limit(budget-i);
   const u=(line.phase+t*line.speed)%1;
   const step=(u<0?u+1:u)*80,j=Math.min(79,Math.floor(step));
   const f=step-j;
   const L=line.points;
   const mix=(a,b)=>a+(b-a)*f;
   const v=Math.sin((j+f)/80*Math.PI);
   ctx.lineWidth=line.size;ctx.globalAlpha=v*v*bright*fade*line.strength*.48;
   ctx.beginPath();
   const a=L[j],b=L[j+1];ctx.moveTo(mix(a.x,b.x)*w,mix(a.y,b.y)*h);
   const length=line.size>.63?3:9;
   const dir=line.speed>0?-1:1;
   for(let i=1;i<=length;i++){
    const q=j+i*dir;if(q<0||q>=80)break;
    const c=L[q],d=L[q+1];ctx.lineTo(mix(c.x,d.x)*w,mix(c.y,d.y)*h);
   }
   ctx.stroke();
   if(line.size>.56){
    ctx.globalAlpha=v*v*bright*fade*.69;ctx.lineWidth=.85;
    ctx.beginPath();const px=mix(a.x,b.x)*w,py=mix(a.y,b.y)*h;ctx.moveTo(px,py);
    ctx.lineTo(px+(b.x-a.x)*w*.48,py+(b.y-a.y)*h*.48);ctx.stroke();
   }
  }
  ctx.restore();
 }
 // A compact lensed disk. The far side appears as two arcs, the near side
 // passes in front of the silhouette. Bake the broad emission, animate thin paths.
 let lensPlate;
 function makeLens(){
  const faint=noiseField(2475);
  return image(560,320,(d,i,u,v)=>{
   const x=11.2*(u-.5),y=6.4*(v-.5),rad=Math.hypot(x,y),ax=Math.abs(x);
   const side=limit(.47-.22*x),hot=.39+side*.92;

   const horizon=limit((rad-.985)*125);
   const shadow=Math.exp(-Math.max(0,rad-1)*1.6);
   const top=1.32*Math.exp(-.32*x*x),bot=1.11*Math.exp(-.39*x*x);
   const dust=faint(x*4,y*32,4);
   const ripple=(t)=>.65+.2*Math.sin(t*57+.6*dust)+.16*Math.sin(t*109+dust);
   const curve=(distance,width)=>Math.exp(-Math.abs(distance)/width);
   const f1=y+top+.023*x,f2=y-bot+.018*x;
   const wide=curve(f1,.22)*ripple(f1)*.72+curve(f2,.095)*ripple(f2)*.43;
   const fine=curve(f1,.035)*1.28+curve(f2,.022)*.65;
   const fade=Math.exp(-((ax/3.17)**4));
   const rim=(curve(rad-1.017,.018)*1.3+curve(rad-1.035,.08)*.33)*horizon;
   const front=y-.131-.013*x-.018*Math.sin(x*1.4),damp=1/(1+Math.pow(ax/2.6,4));
   const disc=(curve(front,.028)*1.25+curve(front,.11)*.52*ripple(front)+
     curve(front+.105,.022)*.36)*damp;
   const energy=hot*(rim+fade*horizon*(fine+wide)+disc+shadow*horizon*.095)+
      .28*curve(front,.34)*damp*hot;
   const edge=limit(5.5-ax)*limit(3.16-Math.abs(y));
   const k=energy*edge;
   d[i]=255*limit(k*1.43);
   d[i+1]=255*limit(k*(.71+.38*limit(k)));
   d[i+2]=255*limit(k*(.27+.64*limit(k*.83)+.55*(1-side)));
   d[i+3]=255;
  });
 }
 function nucleus(ctx,p,scale,time,reduced){
  const r=Math.max(10,Math.min(26,17*scale)),t=reduced?1.1:time*.001;
  if(!lensPlate)lensPlate=makeLens();
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.285);
  mist(ctx,0,0,r*5.1,'#ed945a',.136);
  ctx.globalAlpha=1;ctx.fillStyle='#010207';ctx.beginPath();ctx.arc(0,0,r*1.025,0,tau);ctx.fill();
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=.86;ctx.drawImage(lensPlate,-5.6*r,-3.2*r,11.2*r,6.4*r);
  ctx.lineCap='round';
  for(let k=0;k<32;k++){
   const a=t*(.54+(k%7)*.18)+k*2.3999;
   const radius=(1.8+(k%11)*.21),q=k%3===0?-.02:.09;
   ctx.globalAlpha=.16+.22*(.5+.5*Math.cos(a));
   ctx.strokeStyle=k%4?'#ffc274':'#fff9de';ctx.lineWidth=.38+(k%4)*.10;
   ctx.beginPath();
   let started=false;
   for(let j=0;j<=14;j++){
    const phase=a+j*.046,x=Math.sin(phase)*radius;
    const y=Math.cos(phase)*(.12+.048*radius)+q;
    if(Math.cos(phase)<0&&Math.abs(x)<1.1){started=false;continue;}
    if(started)ctx.lineTo(x*r,y*r);else ctx.moveTo(x*r,y*r);started=true;
   }
   ctx.stroke();
  }
  ctx.restore();
 }


 // An optically thin dust spiral. Only the empty space around the central
 // landmark is sampled. Trails have no endpoints at papers and no hit area.
 const tide=(()=>{
  const rand=generator(241123);
  return Array.from({length:860},(_,i)=>{
   const u=rand(),side=i%2?Math.PI:0;
   return {u,side,t:rand(),c:i%5,life:.07+.13*rand(),band:(rand()+rand()+rand()-1.5),length:rand()**4};
  });
 })();
 function currents(ctx,p,z,angle,time,reduced,power){
  const t=reduced?1.5:time*.001;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.34+angle);
  ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
  const colors=['#f0e2d3','#be8a58','#ffb25a','#f7dbb3','#e9aa67'];
  for(const f of tide){
   const phase=(f.t+t*f.life*.61)%1;
   const a=f.side+phase*4.72+f.band*.12+.07*Math.sin(t*.23);
   const k=1-phase;
   const d=24+228*k*k+f.band*(13+43*k);
   const h=.55+.32*k;
   const r=4+d*z;
   const x=r*Math.cos(a),y=r*h*Math.sin(a);
   const fade=4*phase*k;
   ctx.globalAlpha=power*fade*fade*(.13+.47*f.u);
   const color=colors[f.c];
   if(f.length<.1){
    ctx.fillStyle=color;ctx.fillRect(x,y,.6+f.u*.63,.57+f.u*.42);continue;
   }
   ctx.strokeStyle=color;ctx.lineWidth=(.32+.45*f.u);
   ctx.beginPath();ctx.moveTo(x,y);
   for(let i=1;i<=4;i++){
    const u=i*.009*f.length,theta=a-4.72*u,l=r+z*u*(470*k+f.band*39);
    ctx.lineTo(l*Math.cos(theta),l*(h+u*.32)*Math.sin(theta));
   }
   ctx.stroke();
  }
  ctx.restore();
 }
 // Lighting along an existing citation, never a new edge. Static while reading.
 function pathLight(ctx,p,q,strength,seed,time,still,picked){
  const dx=q.x-p.x,dy=q.y-p.y,len=Math.hypot(dx,dy);
  if(len<12)return;
  ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));
  ctx.globalCompositeOperation='lighter';
  const color=picked?'#ffd494':'#9fdcff';
  const theta=still ? .47 : (time*.00022+seed)%1;
  if(picked){
   ctx.fillStyle=color;ctx.globalAlpha=strength*.065;ctx.fillRect(0,-1.8,len,3.6);
  }
  const x=theta*len,tail=Math.min(51,len*.38);
  const g=ctx.createLinearGradient(x-tail,0,x,0);
  g.addColorStop(0,color+'00');g.addColorStop(.84,color+'90');g.addColorStop(1,color+'ee');
  ctx.fillStyle=g;ctx.globalAlpha=strength*(still ? .36 : Math.sin(theta*Math.PI));
  ctx.fillRect(Math.max(0,x-tail),-.69,Math.min(x,tail),1.38);
  if(!still){
   ctx.fillStyle='#edfaff';ctx.fillRect(x-1,-.91,2.2,1.82);
   mist(ctx,x,0,6,color,strength*.41*Math.sin(theta*Math.PI));
  }
  ctx.restore();
 }


 function resetRegions(){
  maps.clear();trails.clear();
 }
 return {background,region,optic,stream,nucleus,currents,pathLight,resetRegions};
}
const api={makeSky,overviewFrame,cloudWave};
if(typeof module!=='undefined')module.exports=api;else scope.NebulibSky=api;
})(typeof window!=='undefined'?window:globalThis);
