const test=require('node:test');
const assert=require('node:assert/strict');
const {constrainCamera}=require('../plugin/nebulib-graph');
function inside(c,w,h){assert.ok(-w/(2*c.z)-c.x>=-1396-1e-8);assert.ok(w/(2*c.z)-c.x<=1396+1e-8);assert.ok(-h/(2*c.z)-c.y>=-1146-1e-8);assert.ok(h/(2*c.z)-c.y<=1146+1e-8);}
test('pan and zoom extremes cannot reveal a world edge',()=>{for(const [w,h] of [[1600,900],[400,1100],[3200,700]])for(const z of [.001,.18,.6,4,12])for(const x of [-1e6,0,1e6])for(const y of [-1e6,0,1e6])inside(constrainCamera({x,y,z},w,h),w,h);});
test('camera constraints preserve an interior view and clamp after resizing',()=>{assert.deepEqual(constrainCamera({x:80,y:-60,z:1.2},900,700),{x:80,y:-60,z:1.2});const small=constrainCamera({x:900,y:700,z:.4},400,300);inside(constrainCamera(small,2000,1300),2000,1300);});
test('constrained interpolated camera frames stay within the painted world',()=>{const a=constrainCamera({x:-1000,y:900,z:.2},1200,900),b=constrainCamera({x:1000,y:-900,z:4},1200,900);for(let t=0;t<=1;t+=.025)inside(constrainCamera({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t},1200,900),1200,900);});

const {overviewFrame}=require('../plugin/nebulib-sky');
test('overview includes asymmetric outliers at both ends of the slow rotation',()=>{
 const sample=Object.freeze([[-271,-251],[80,312],[761,220],[903,71],[-382,41]].map(([x,y])=>Object.freeze({x,y})));
 for(const [w,h,inset] of [[860,930,245],[1260,800,218],[1630,940,265],[1540,960,0]]){
  const frame=overviewFrame(sample,w,h,inset);
  for(const a of [-.05,0,.05])for(const {x,y} of sample){
   const px=w/2+frame.z*(frame.x+x*Math.cos(a)-y*Math.sin(a));
   const py=h/2+frame.z*(frame.y+x*Math.sin(a)+y*Math.cos(a));
   assert.ok(px>=inset&&px<w&&py>58&&py<h-88,JSON.stringify({frame,px,py}));
  }
 }
});
test('empty, singleton and coincident catalogues have a finite deterministic frame',()=>{
 for(const points of [[],[{x:0,y:0}],[{x:50,y:80},{x:50,y:80}]]){
  const a=overviewFrame(points,1050,850,230);
  assert.ok(a.z>0&&Object.values(a).every(Number.isFinite));
  assert.deepEqual(overviewFrame(points,1050,850,230),a);
 }
});

test('space for the actual type key and bottom controls survives a complete turn',()=>{
 const sample=[[-320,-233],[293,361],[634,38],[-301,265],[-45,-328]].map(([x,y])=>({x,y}));
 for(const [w,h,left,top,bottom] of [[1013,989,188,86,196],[1610,985,205,86,190],[758,690,143,86,196]]){
  const frame=overviewFrame(sample,w,h,left,top,bottom);
  for(let i=-10;i<=10;i++)for(const {x,y} of sample){
   const a=i*.005;
   const px=w/2+(x*Math.cos(a)-y*Math.sin(a)+frame.x)*frame.z;
   const py=h/2+(x*Math.sin(a)+y*Math.cos(a)+frame.y)*frame.z;
   assert.ok(px>=left+18&&px<=w-18&&py>=top&&py<=h-bottom);
  }
 }
});
test('the new gas texture follows the classic travelling wave at twice the sampling resolution',()=>{
 const {cloudWave}=require('../plugin/nebulib-sky');
 for(const time of [0,1250,6000,16000])for(const phase of [0,.3,2.5,5.1]){
  const t=time*.00042;
  for(let i=0;i<32;i++){
   const classic=4.2*Math.sin(i*.31+t+phase)+1.4*Math.sin(i*.57-t*.61+phase);
   assert.ok(Math.abs(cloudWave(2*i/64,time,phase)-classic)<1e-8);
   assert.ok(Math.abs(cloudWave((2*i+1)/64,time,phase))<=5.6);
  }
 }
});
