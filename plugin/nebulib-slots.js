(function(scope){
'use strict';
const locale=typeof module!=='undefined'?require('./nebulib-i18n'):scope.NebulibLocale;
/* Versioned axial slots. Names and paper enumeration never identify a slot. */
const PARAMETERS={spacing:540,rotation:-25,affinity:.8,parent:3,extent:.08,balance:.6};
const ring=(q,r)=>Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));
function point(slot,p=PARAMETERS){const a=p.rotation*Math.PI/180,x=p.spacing*(slot.q+slot.r/2),y=p.spacing*Math.sqrt(3)/2*slot.r;return {x:x*Math.cos(a)-y*Math.sin(a),y:x*Math.sin(a)+y*Math.cos(a)};}
function candidates(radius){const out=[];for(let q=-radius;q<=radius;q++)for(let r=-radius;r<=radius;r++)if(ring(q,r)>0&&ring(q,r)<=radius)out.push({q,r});return out.sort((a,b)=>ring(a.q,a.r)-ring(b.q,b.r)||Math.atan2(a.r,a.q)-Math.atan2(b.r,b.q)||a.q-b.q);}
function validate(registry){
 if(!registry||registry.schema_version!==1||registry.layout_version!=='axial-v1'||!Number.isInteger(registry.revision)||registry.revision<0||!registry.slots||Array.isArray(registry.slots))throw Error(locale.text("Invalid layout registry. Automatic placement stopped.","布局注册表版本或结构无效，已停止自动重排"));
 if(!registry.parameters||Object.keys(registry.parameters).length!==Object.keys(PARAMETERS).length||!Object.keys(PARAMETERS).every(k=>registry.parameters[k]===PARAMETERS[k]))throw Error(locale.text("Layout parameters require migration.","布局参数版本不匹配，需要显式迁移"));
 const occupied=new Set();for(const s of Object.values(registry.slots)){if(!Number.isInteger(s.q)||!Number.isInteger(s.r)||!ring(s.q,s.r)||!['active','retired'].includes(s.status))throw Error(locale.text("Invalid layout slot","布局槽位无效"));if(s.anchor!==undefined&&(!Number.isFinite(s.anchor?.x)||!Number.isFinite(s.anchor?.y)||Math.hypot(s.anchor.x,s.anchor.y)<100||Math.hypot(s.anchor.x,s.anchor.y)>1e6))throw Error(locale.text("Invalid cluster center","星团中心坐标无效"));const k=s.q+','+s.r;if(occupied.has(k))throw Error(locale.text("Layout slot conflict","布局槽位冲突"));occupied.add(k);}return registry;
}
function reconcile(ids,previous=null,{affinities={},parents={},inherit={}}={}){
 const base=previous?validate(previous):{schema_version:1,layout_version:'axial-v1',revision:0,parameters:{...PARAMETERS},slots:{}};
 const next=JSON.parse(JSON.stringify(base)),keys=[...new Set(ids)].sort(),active=new Set(keys),used=new Set(Object.values(next.slots).map(s=>s.q+','+s.r));next.slots=Object.assign(Object.create(null),next.slots);
 // Splits explicitly supply parent IDs and the chosen inheritor; never guess from names.
 for(const [parent,child] of Object.entries(inherit).sort())if(next.slots[parent]&&!next.slots[child]&&active.has(child)&&!active.has(parent)){
  const slot=next.slots[parent];next.slots[child]={...slot,parent_id:parent,status:'active'};delete next.slots[parent];
  (next.lineage||=[]).push({parent,child,q:slot.q,r:slot.r});
 }
 for(const [id,s] of Object.entries(next.slots))s.status=active.has(id)?'active':'retired';
 for(const id of keys){if(next.slots[id])continue;const occupied=Object.values(next.slots),radius=Math.max(1,...occupied.map(s=>ring(s.q,s.r)))+1,parent=parents[id],ps=next.slots[parent]||base.slots[parent];
  const options=candidates(radius).filter(s=>!used.has(s.q+','+s.r));
  const score=s=>{const p=point(s),distance=t=>((p.x-point(t).x)**2+(p.y-point(t).y)**2)/PARAMETERS.spacing**2;
   let cost=ring(s.q,s.r);for(const other of keys)if(next.slots[other])cost+=(affinities[[id,other].sort().join('|')]||0)*PARAMETERS.affinity*distance(next.slots[other]);
   if(ps)cost+=PARAMETERS.parent*distance(ps);
   const xs=[p.x,...occupied.map(t=>point(t).x)],ys=[p.y,...occupied.map(t=>point(t).y)];cost+=PARAMETERS.extent*(Math.max(...xs)-Math.min(...xs)+PARAMETERS.spacing)*(Math.max(...ys)-Math.min(...ys)+PARAMETERS.spacing)/PARAMETERS.spacing**2;
   cost+=PARAMETERS.balance*((xs.reduce((a,b)=>a+b,0)/xs.length)**2+(ys.reduce((a,b)=>a+b,0)/ys.length)**2)/PARAMETERS.spacing**2;
   return cost;
  };
  const s=options.reduce((best,s)=>score(s)<score(best)-1e-9?s:best,options[0]);next.slots[id]={...s,status:'active',...(parent?{parent_id:parent}:{})};used.add(s.q+','+s.r);
 }
 const changed=JSON.stringify(next)!==JSON.stringify(base);if(changed)next.revision=base.revision+1;validate(next);return next;
}
const api={PARAMETERS,point,reconcile,validate};if(typeof module!=='undefined')module.exports=api;else scope.NebulibSlots=api;
})(typeof window!=='undefined'?window:globalThis);
