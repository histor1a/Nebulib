/* Deterministic graph geometry. Publication time is a lens, never a citation. */
(function(scope){
'use strict';
const locale=typeof module!=='undefined'?require('./nebulib-i18n'):scope.NebulibLocale;
const slots=typeof module!=='undefined'?require('./nebulib-slots'):scope.NebulibSlots;
const defaultDispositions={get assigned(){return locale.text("Assigned","已归属星团")},get common(){return locale.text("Shared foundations","基础与共性")},get needs_source_check(){return locale.text("Needs review","待核归属")}};
const defaultConfidenceLabels={get confirmed(){return locale.text("Evidence verified","证据已核实")},get provisional(){return locale.text("Provisional","暂定归属")},get route_inferred(){return locale.text("Evidence pending","依据待补证")},get stale(){return locale.text("Source note changed","源笔记已变化")}};
function normalizeTaxonomy(taxonomy){
 if(!taxonomy||typeof taxonomy!=='object')return null;
 return {
  schema_version:Number(taxonomy.schema_version||1),
  taxonomy_id:String(taxonomy.taxonomy_id||''),
  research_topic:String(taxonomy.research_topic||''),
  clusters:Array.isArray(taxonomy.clusters)?taxonomy.clusters.filter(c=>c&&typeof c.code==='string'&&c.code.trim()):[],
  dispositions:{...defaultDispositions,...(taxonomy.dispositions||{})},
  confidence_labels:{...defaultConfidenceLabels,...(taxonomy.confidence_labels||{})},
  custom_facets:Array.isArray(taxonomy.custom_facets)?taxonomy.custom_facets.filter(f=>f&&typeof f.key==='string'&&f.key.trim()):[],
  mapped_manual_tags:Array.isArray(taxonomy.mapped_manual_tags)?taxonomy.mapped_manual_tags.map(String).filter(Boolean):[]
 };
}
function localizedLabel(c){
 const pair=c.localized_label;
 return pair&&pair.en===c.label&&typeof pair.zh==='string'?locale.text(pair.en,pair.zh):c.label;
}
function clusterLabels(taxonomy){const t=normalizeTaxonomy(taxonomy);return Object.fromEntries((t?.clusters||[]).map(c=>[c.code,localizedLabel(c)||c.code]));}
function clusterColors(taxonomy){const t=normalizeTaxonomy(taxonomy);return Object.fromEntries((t?.clusters||[]).filter(c=>/^#[0-9a-f]{6}$/i.test(c.color||'')).map(c=>[c.code,c.color]));}
function pairedFacetDefs(taxonomy){return (normalizeTaxonomy(taxonomy)?.custom_facets||[]).filter(f=>f.kind==='paired'&&Array.isArray(f.subfields)&&f.subfields.length);}
function displayValue(field,value,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy);
 if(field==='confidence'||field==='route_confidence')return (t?.confidence_labels||defaultConfidenceLabels)[value]||value;
 if(field==='clusters'||field==='strategies')return clusterLabels(t)[value]||value;
 if(field==='disposition')return (t?.dispositions||defaultDispositions)[value]||value;
 return value;
}
const COMMON='@nebulib/common';
const commonNebula={rx:275,ry:250};
function insideCommonNebula(shape,x,y){return Boolean(shape)&&Math.hypot(x/shape.rx,y/shape.ry)<=.84;}
const UNCLASSIFIED='@nebulib/unclassified';
function visualKeys(n,taxonomy=null){const keys=groupKeys(n,taxonomy);if(stellarType(n)==='pulsar'&&keys.length>1)return [];return keys.length?keys:disposition(n)==='common'?[]:[UNCLASSIFIED];}
// Shape follows explicit type labels; colour always follows publication age.
function stellarProfile(n){
 const denied=new Set([...(n.state?.rejected?.paper_type||[]),...(n.state?.rejected?.tags||[])]),explicit=values(n,'paper_type'),types=explicit.length||n.state?.human?.paper_type?.length?explicit:(n.source_tags||[]).filter(t=>!denied.has(t)),norm=t=>String(t).trim().toLowerCase(),has=re=>types.some(t=>re.test(norm(t)));
 const manual=n.state?.human?.publication_format,formDenied=new Set(n.state?.rejected?.publication_format||[]),forms=(manual?.length?manual:[...values(n,'publication_format'),...types]).filter(t=>!formDenied.has(t));
 const form=forms.some(t=>/^(letter|research letter|correspondence|来信|研究简报|读者来信|致编辑信)$/i.test(norm(t)))?'letter':forms.some(t=>/^(会议摘要|poster|conference abstract|meeting abstract|会议海报)$/i.test(norm(t)))?'conference-abstract':forms.some(t=>/^(会议论文|会议纪要|conference paper|proceedings|conference proceedings)$/i.test(norm(t)))?'conference-paper':forms.some(t=>/^(学位论文|博士论文|硕士论文|thesis|dissertation)$/i.test(norm(t)))?'thesis':null;
 const shape=has(/^(综述|系统综述|系统性综述|范围综述|荟萃分析|meta[ -]?分析|review|review article|systematic review|scoping review|meta[ -]?analysis)$/)?'pulsar':has(/^(方法论文|方法学论文|实验方案|protocol|methods paper|method article|study protocol)$/)?'ring-star':has(/^(述评|社论|观点|editorial|perspective|commentary|comment)$/)?'eccentric-star':form==='letter'?'comet':form==='conference-abstract'?'protostar-abstract':form==='conference-paper'?'protostar-paper':form==='thesis'?'corona':'star';
 const status=has(/^(勘误|erratum|correction|corrigendum)$/)?'correction':has(/^(撤稿|retracted|retraction)$/)?'retracted':has(/^(预印本|preprint)$/)?'preprint':null;
 return {shape,form,status};
}
function stellarType(n){return stellarProfile(n).shape;}
const stellarLabels={get star(){return locale.text("Star","恒星")},get pulsar(){return locale.text("Pulsar","脉冲星")},get comet(){return locale.text("Comet","彗星")}, get 'protostar-paper'(){return locale.text("Protostar · Paper","原恒星 · 会议论文")},get 'protostar-abstract'(){return locale.text("Protostar · Abstract","原恒星 · 会议摘要")},get 'ring-star'(){return locale.text("Ring star","环星")},get corona(){return locale.text("Corona","日冕星")},get 'eccentric-star'(){return locale.text("Eccentric ring","偏心环星")}};
function hash(s){let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}h^=h>>>16;h=Math.imul(h,0x7feb352d);h^=h>>>15;h=Math.imul(h,0x846ca68b);h^=h>>>16;return (h>>>0)/4294967296;}
const facetLabels={get manual_tags(){return locale.text("Manual tags","人工标签")},get clusters(){return locale.text("Clusters","所属星团")},get themes(){return locale.text("Topics","主题")},get routes(){return locale.text("Methods","技术路线")},get objects(){return locale.text("Study subjects","研究对象")},get endpoints(){return locale.text("Outcomes","指标与结果")},get paper_type(){return locale.text("Paper type","文献类型")},get publication_format(){return locale.text("Publication format","发表形式")},get uses(){return locale.text("Uses","用途")},get teams(){return locale.text("Teams","团队")},get sources(){return locale.text("Sources","来源")},get topics(){return locale.text("Other tags","其他标签")},get status(){return locale.text("Status","工作状态")},get scope(){return locale.text("Scope","纳入范围")}};

function buildFacetLabels(taxonomy=null){
 const t=normalizeTaxonomy(taxonomy),labels={...facetLabels};
 for(const f of t?.custom_facets||[])if(f.kind==='scalar')labels[f.key]=localizedLabel(f)||f.key;
 return labels;
}
function buildFilterLabels(taxonomy=null){
 const t=normalizeTaxonomy(taxonomy),labels={...buildFacetLabels(t),disposition:locale.text("Assignment","分类工作入口"),confidence:locale.text("Confidence","分类可信度"),tags:locale.text("Original tags","原有标签")};
 for(const f of pairedFacetDefs(t)){
  labels[f.key+'_pair']=f.pair_label||(f.label||f.key)+locale.text(" pair","组合");
  for(const sub of f.subfields)labels[f.key+'_'+sub.key]=sub.label||sub.key;
  if(f.context_field)labels[f.key+'_'+f.context_field]=(f.label||f.key)+locale.text(" context","情境");
 }
 return labels;
}
function pairedItems(n,facetKey){
 if(n.classification?.stale||![3,4].includes(n.classification?.schema_version))return [];
 const fromMap=n.classification.reviewed?.paired_facets?.[facetKey];
 if(Array.isArray(fromMap))return fromMap;
 const legacy=n.classification.reviewed?.[facetKey];
 return Array.isArray(legacy)?legacy:[];
}
function pairedValues(item,def,field){
 if(!item||typeof item!=='object')return [];
 if(field===def.key+'_pair'){
  const first=def.subfields[0],second=def.subfields[1];
  const a=first?(Array.isArray(item[first.key])?item[first.key][0]:item[first.key])||locale.text("Unknown","未知"):locale.text("Unknown","未知");
  const rawB=second?item[second.key]:null;
  const listB=Array.isArray(rawB)?(rawB.length?rawB:[locale.text("Unknown","未知")]):[rawB||locale.text("Unknown","未知")];
  return listB.map(v=>a+' — '+v);
 }
 if(def.context_field&&field===def.key+'_'+def.context_field)return [item[def.context_field]||'unknown'];
 for(const sub of def.subfields){
  if(field===def.key+'_'+sub.key){
   const raw=item[sub.key];
   if(Array.isArray(raw))return raw.length?raw.map(String):[locale.text("Unknown","未知")];
   return [raw?String(raw):locale.text("Unknown","未知")];
  }
 }
 return [];
}
function findPairedField(field,taxonomy){
 for(const def of pairedFacetDefs(taxonomy)){
  if(field===def.key+'_pair'||(def.context_field&&field===def.key+'_'+def.context_field)||def.subfields.some(s=>field===def.key+'_'+s.key))return def;
 }
 return null;
}
function disposition(n){return n.classification?.stale?'needs_source_check':n.classification?.disposition||'needs_source_check';}
function tagValues(n,field,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy);
 if(field==='confidence'||field==='route_confidence')return n.classification?.stale?['stale']:(n.classification?.reviewed?.confidence||n.classification?.reviewed?.route_confidence)?[n.classification.reviewed.confidence||n.classification.reviewed.route_confidence]:[];
 if(field==='tags'){const mapped=new Set(t?.mapped_manual_tags||[]);return [...new Set((n.source_tags||[]).filter(v=>!mapped.has(v)))];}
 if(field==='disposition')return [disposition(n)];
 const pairedDef=findPairedField(field,t);
 if(pairedDef)return [...new Set(pairedItems(n,pairedDef.key).flatMap(item=>pairedValues(item,pairedDef,field)))];
 return values(n,field,t);
}
function filterOptions(notes,field,taxonomy=null){const counts=new Map();for(const n of notes)for(const value of tagValues(n,field,taxonomy))counts.set(value,(counts.get(value)||0)+1);return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([value,count])=>({value,count}));}
function matchesTags(n,filters,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy),fields=[...new Set(filters.map(f=>f.field))],pairedGroups=new Map();
 for(const field of fields){
  const def=findPairedField(field,t);
  if(def){if(!pairedGroups.has(def.key))pairedGroups.set(def.key,{def,fields:[]});pairedGroups.get(def.key).fields.push(field);}
  else if(!filters.filter(f=>f.field===field).some(f=>tagValues(n,field,t).includes(f.value)))return false;
 }
 for(const {def,fields:groupFields} of pairedGroups.values()){
  const items=pairedItems(n,def.key);
  if(!items.some(item=>groupFields.every(field=>filters.filter(f=>f.field===field).some(f=>pairedValues(item,def,field).includes(f.value)))))return false;
 }
 return true;
}
function values(n,k,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy),denied=new Set(n.state?.rejected?.[k]||[]);
 if(k==='manual_tags'){const mapped=new Set(t?.mapped_manual_tags||[]);return [...new Set([...(n.state?.human?.manual_tags||[]),...(n.source_tags||[]).filter(v=>mapped.has(v))].filter(v=>v&&!denied.has(v)))];}
 if(k==='clusters'||k==='strategies'){
  const deniedAll=new Set([...(n.state?.rejected?.clusters||[]),...(n.state?.rejected?.strategies||[])]);
  const manual=n.state?.human?.clusters?.length?n.state.human.clusters:n.state?.human?.strategies;
  const automatic=[3,4].includes(n.classification?.schema_version)&&!n.classification.stale?(n.classification.clusters||n.classification.strategies||[]):[];
  return [...new Set((manual?.length?manual:automatic).filter(v=>v&&!deniedAll.has(v)))];
 }
 if(['paper_type','publication_format'].includes(k)&&[2,3,4].includes(n.classification?.schema_version)){const manual=n.state?.human?.[k],reviewed=(n.classification.facets?.[k]||[]).map(x=>x.value),source=n.source_fields?.[k]||[],automatic=(n.state?.auto?.[k]||[]).map(x=>typeof x==='string'?x:x.value),chosen=manual?.length?manual:reviewed.length?reviewed:source.length?source:automatic;return [...new Set(chosen.filter(x=>x&&!denied.has(x)))];}
 return [...new Set([...(n.source_fields?.[k]||[]),...(n.state?.human?.[k]||[]),...(n.classification?.facets?.[k]||[]).map(x=>x.value),...(n.state?.auto?.[k]||[]).map(x=>typeof x==='string'?x:x.value)].filter(x=>!denied.has(x)))];
}
function groupKeys(n,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy);
 if([3,4].includes(n.classification?.schema_version)){
  const codes=values(n,'clusters',t);
  if(t?.clusters?.length){const allowed=new Set(t.clusters.map(c=>c.code));return codes.filter(k=>allowed.has(k)).sort();}
  return codes.sort();
 }
 if(n.classification?.schema_version===2||values(n,'themes',t).length){const human=n.state?.human?.themes;const keys=(human?.length?human:values(n,'themes',t)).filter(x=>typeof x==='string'&&x.trim());return keys.length?[...new Set(keys)].sort():['待确认主题'];}
 if(/[\u3400-\u9fff]/.test(n.collection||''))return ['待确认主题'];const m=String(n.collection||'').match(/^(\d{2})(?:\.\d+)?\s*/);return [m?m[1]:'其他'];
}
// Legacy representative for callers requiring one group object. It does not
// constrain the node's position or remove any classification membership.
function major(n,taxonomy=null){return groupKeys(n,taxonomy).reduce((best,key)=>best===null||hash(n.id+'|'+key)>hash(n.id+'|'+best)?key:best,null);}
function groupColor(key,taxonomy=null){const fixed={[COMMON]:'#eac65a',[UNCLASSIFIED]:'#9dacc4',...clusterColors(taxonomy)};if(fixed[key])return fixed[key];const h=hash('colour|'+key)*6,c=.57,x=c*(1-Math.abs(h%2-1)),rgb=h<1?[c,x,0]:h<2?[x,c,0]:h<3?[0,c,x]:h<4?[0,x,c]:h<5?[x,0,c]:[c,0,x];return '#'+rgb.map(v=>Math.round((v+.35)*255).toString(16).padStart(2,'0')).join('');}
// Saturating growth keeps small collections distinct without letting a
// very large collection fill the view. Count papers, not citation edges.
function cloudGrowth(count){return 1-Math.exp(-Math.max(0,count)/34);}
function nebulaFootprint(g,nodes){
 const all=nodes.filter(n=>!n.foundationBridge&&n.visualMemberships.includes(g.key)),count=all.length,own=all.filter(n=>n.visualMemberships.length===1),sample=own.length?own:all,local=sample.filter(n=>Math.hypot(n.x-g.x,n.y-g.y)<210),members=local.length?local:sample.slice().sort((a,b)=>Math.hypot(a.x-g.x,a.y-g.y)-Math.hypot(b.x-g.x,b.y-g.y)).slice(0,3);
 if(!count)return {x:g.x,y:g.y,width:0,height:0,rotation:0,count:0,opacity:0};
 const size=members.length,x=members.reduce((s,n)=>s+n.x,0)/size,y=members.reduce((s,n)=>s+n.y,0)/size;
 const xx=members.reduce((s,n)=>s+(n.x-x)**2,0)/size,yy=members.reduce((s,n)=>s+(n.y-y)**2,0)/size,xy=members.reduce((s,n)=>s+(n.x-x)*(n.y-y),0)/size;
 const rotation=.5*Math.atan2(2*xy,xx-yy),cos=Math.cos(rotation),sin=Math.sin(rotation);
 const extent=axis=>{const sorted=members.map(n=>Math.abs(axis===0?(n.x-x)*cos+(n.y-y)*sin:-(n.x-x)*sin+(n.y-y)*cos)).sort((a,b)=>a-b);return sorted[Math.floor((size-1)*.9)];};
 const growth=cloudGrowth(count);
 // Local dispersion shapes the outline, but a distant bridge cannot inflate it.
 const width=96+growth*320,height=68+growth*212;
 const fit=(span,actual)=>span*(.90+.20*Math.min(1,actual/span));
 return {x,y,width:fit(width,extent(0)*2),height:fit(height,extent(1)*2),
  opacity:.23+.77*Math.sqrt(growth),rotation,count,coreCount:size};
}
// Faint satellite cloudlets cover peripheral members without stretching the main cloud.
function nebulaSatellites(g,nodes){const bins=new Map();for(const n of nodes){if(n.foundationBridge||!n.visualMemberships.includes(g.key))continue;const d=Math.hypot(n.x-g.x,n.y-g.y);if(d<135)continue;const key=Math.floor(n.x/90)+','+Math.floor(n.y/90);if(!bins.has(key))bins.set(key,[]);bins.get(key).push(n);}return [...bins].sort(([a],[b])=>a.localeCompare(b)).map(([key,members])=>({key:g.key+':'+key,x:members.reduce((s,n)=>s+n.x,0)/members.length,y:members.reduce((s,n)=>s+n.y,0)/members.length,width:120+Math.min(45,members.length*7),height:85+Math.min(35,members.length*5),rotation:hash(key+'cloud')*Math.PI,opacity:.16+Math.min(.07,members.length*.012),count:members.length}));}
function doi(s){return String(s).trim().toLowerCase().replace(/^https?:\/\/(?:dx\.)?doi.org\//,'').replace(/^doi:\s*/, '');}
function relations(notes){const edges=[],seen=new Set(),ids=new Set(notes.map(n=>n.id)),byDoi=new Map(notes.filter(n=>n.doi).map(n=>[doi(n.doi),n.id]));
 const add=e=>{const key=[e.from,e.to,e.kind,e.label].join('|');if(e.from!==e.to&&ids.has(e.to)&&!seen.has(key)){seen.add(key);edges.push(e);}};
 for(const n of notes){for(const ref of [...(n.references||[]),...(n.state?.enrichment?.references||[]).filter(r=>r.evidence&&r.source&&r.source_sha256&&['exact_doi_in_bibliography','exact_title_in_bibliography'].includes(r.method)).map(r=>r.doi)]){const target=byDoi.get(doi(ref));if(target)add({from:n.id,to:target,kind:'citation',label:locale.text("Citations","引用")});}for(const r of n.state?.relations||[])add({from:n.id,to:r.target,kind:r.kind==='citation'&&r.evidence?'citation':'manual',label:r.label});}return edges;
}
// Preserve clockwise order. A stored anchor is a preferred bearing, never
// a fixed distance from the shared foundation. This also reads v0.7.35 slots.
const tau=2*Math.PI;
function bearing(s){return Math.atan2(s.anchor.y,s.anchor.x);}
function angularOrder(keys,slots){
 return [...keys].sort((a,b)=>bearing(slots[a])-bearing(slots[b])||a.localeCompare(b));
}
function growAnchors(groups,previous,next,options,counts){
 const map=next.slots;
 if(groups.length<=4&&!groups.some(k=>map[k].anchor))return;
 const active=groups.filter(k=>map[k].anchor);
 const fresh=groups.filter(k=>!map[k].anchor);
 if(!fresh.length)return;
 if(!active.length){
  // Recover the former four directions from their axial slots on first growth.
  const old=groups.filter(k=>previous?.slots[k]?.status==='active');
  const core=old.length>=4?old:[...new Set([...old,...groups])].slice(0,4);
  for(const [key,p] of radialAnchors(core,next)){map[key].anchor=p;active.push(key);}
 }
 for(const key of fresh.sort((a,b)=>counts.get(b)-counts.get(a)||a.localeCompare(b))){
  if(map[key].anchor)continue;
  const order=angularOrder(active,map);
  const weights=order.map(k=>(options.parents?.[key]===k?4:0)+(options.affinities[[key,k].sort().join('|')]||0));
  const total=weights.reduce((a,b)=>a+b,0);
  let best=-Infinity,angle=0;
  for(let i=0;i<order.length;i++){
   const j=(i+1)%order.length,a=bearing(map[order[i]]);
   const gap=bearing(map[order[j]])-a+(j===0?tau:0);
   const adjacent=total?(weights[i]+weights[j])/total:0;
   const score=gap/tau+adjacent;
   if(score>best){
    best=score;
    angle=a+gap*(.5+.06*Math.sign(weights[j]-weights[i]));
   }
  }
  map[key].anchor={x:400*Math.cos(angle),y:400*Math.sin(angle)};
  active.push(key);
 }
 if(next.revision===(previous?.revision||0))next.revision++;
}

// Relax only the crowded arcs. Corrections are equal and opposite so adding
// a group does not rotate the entire galaxy. Recompute from saved bearings.
function elasticRing(groups,registry,loads,baseLoad,junctionLoad){
 const n=groups.length,slots=registry.slots;
 if(!n||!groups.every(k=>slots[k].anchor))return radialAnchors(groups,registry,loads,baseLoad,junctionLoad);
 const order=angularOrder(groups,slots),angles=order.map(k=>bearing(slots[k]));
 const room=order.map(k=>116+64*Math.sqrt(cloudGrowth(loads.get(k)||1)));
 const perimeter=room.reduce((s,r)=>s+2*r,0);
 const radius=Math.max(370+Math.max(0,n-4)*19,perimeter/(2*n*Math.sin(Math.PI/Math.max(2,n)))*1.06)
   +8*Math.max(0,Math.sqrt(baseLoad)-6)+Math.min(75,Math.max(0,junctionLoad-48));
 const gaps=room.map((r,i)=>2*Math.asin((r+room[(i+1)%n])/(2*radius)));
 const scale=Math.min(1,tau*.97/gaps.reduce((a,b)=>a+b,0));
 for(let step=0;step<Math.min(1000,n*n*3);step++){
  let largest=0;
  for(let i=0;i<n;i++){
   const j=(i+1)%n,move=(gaps[i]*scale-(angles[j]-angles[i]+(j===0?tau:0)))/2;
   if(move>0){angles[i]-=move;angles[j]+=move;largest=Math.max(largest,move);}
  }
  if(largest<1e-7)break;
 }
 return new Map(order.map((k,i)=>{
  const a=angles[i],r=radius+Math.min(23,2.6*Math.sqrt(loads.get(k)||1));
  return [k,{x:r*Math.cos(a),y:r*Math.sin(a)}];
 }));
}

function registryFor(notes,previous=null,changes=null,taxonomy=null){
 const groups=[...new Set(notes.flatMap(n=>groupKeys(n,taxonomy)))],counts=new Map(groups.map(k=>[k,notes.filter(n=>groupKeys(n,taxonomy).includes(k)).length])),affinities={},byId=new Map(notes.map(n=>[n.id,n]));
 const add=(a,b,weight)=>{if(a===b)return;const key=[a,b].sort().join('|');affinities[key]=(affinities[key]||0)+weight/Math.sqrt(counts.get(a)*counts.get(b));};
 for(const n of notes){const keys=groupKeys(n,taxonomy);for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++)add(keys[i],keys[j],1);}
 for(const e of relations(notes))if(e.kind==='citation'){const a=groupKeys(byId.get(e.from),taxonomy),b=groupKeys(byId.get(e.to),taxonomy);for(const x of a)for(const y of b)add(x,y,.1/Math.max(1,a.length*b.length));}
 let options={affinities};if(changes&&!(previous?.applied_changes||[]).includes(changes.id)){
  if(changes.schema_version!==1||!changes.id||changes.base_revision!==(previous?.revision||0))throw Error(locale.text("Split plan does not match the current layout.","拆分计划与布局修订不匹配"));const parents=changes.parents||{},inherit={...(changes.inherit||{})};
  for(const parent of new Set(Object.values(parents)))if(!inherit[parent]&&previous?.slots[parent]&&!groups.includes(parent)){const children=Object.keys(parents).filter(k=>parents[k]===parent&&groups.includes(k)).sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0)||a.localeCompare(b));if(children.length)inherit[parent]=children[0];}
  options={...options,parents,inherit};
 }
 const next=slots.reconcile(groups,previous,options);
 growAnchors([...groups].sort(),previous,next,options,counts);
 if(changes&&!next.applied_changes?.includes(changes.id)){next.applied_changes=[...(next.applied_changes||[]),changes.id];if(next.revision===(previous?.revision||0))next.revision++;}return next;
}
// Spatial buckets bound collision work to nearby star cores.
function nearPairs(nodes,range,visit){const grid=new Map();for(let i=0;i<nodes.length;i++){const n=nodes[i],key=Math.floor(n.x/range)+','+Math.floor(n.y/range);if(!grid.has(key))grid.set(key,[]);grid.get(key).push({n,i});}for(let i=0;i<nodes.length;i++){const a=nodes[i],x=Math.floor(a.x/range),y=Math.floor(a.y/range);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(const entry of grid.get((x+dx)+','+(y+dy))||[])if(entry.i>i)visit(a,entry.n);}}
// Keep the registered cyclic order; only the distance from the centre changes.
function radialAnchors(groups,registry,loads=new Map(),baseLoad=0,junctionLoad=0){
 const order=[...groups].sort((a,b)=>{const x=slots.point(registry.slots[a]),y=slots.point(registry.slots[b]);return Math.atan2(x.y,x.x)-Math.atan2(y.y,y.x)||a.localeCompare(b);}),count=order.length;
 if(!count)return new Map();
 const centralRoom=baseLoad?Math.max(0,Math.sqrt(baseLoad)-6)*8:0;
 const bridgeRoom=180*Math.min(1,Math.max(0,(junctionLoad-48)/72));
 const placed=order.map((key,i)=>{
  const angle=-3*Math.PI/4+i*Math.PI*2/count,load=loads.get(key)||0;
  const coreGuard=baseLoad?1/Math.hypot(Math.cos(angle)/commonNebula.rx,Math.sin(angle)/commonNebula.ry)+6:0;
  const radius=Math.max(coreGuard,(baseLoad?237:262)+4.5*Math.sqrt(load)+Math.max(0,load-66)*.55)+centralRoom;
  // Move the occupied domains apart. A handful of papers needs only a
  // small margin; shared papers remain in their evidence-based corridors.
  const margin=count>1?108*load/(load+6):0;
  return {key,angle,load,radius,margin};
 });
 // Give adjacent clouds room in crowded catalogues or when more slots are added.
 // A common offset preserves differences in the radii needed by each group.
 const halfSine=Math.sin(Math.PI/count);let extra=0;
 if(count>1)for(const [i,a] of placed.entries()){
  const b=placed[(i+1)%count],room=280+bridgeRoom+4.8*(Math.sqrt(a.load)+Math.sqrt(b.load));
  extra=Math.max(extra,room/(2*halfSine)-Math.min(a.radius,b.radius));
 }
 return new Map(placed.map(({key,angle,radius,margin})=>[key,{x:(radius+extra+margin)*Math.cos(angle),y:(radius+extra+margin)*Math.sin(angle)}]));
}
function peripheralArm(index,total,radius){const arm=index%3,rank=Math.floor(index/3),count=Math.max(1,Math.ceil((total-arm)/3)),t=(rank+.5)/count,a=-.7+arm*Math.PI*2/3+t*1.45,r=radius+50+Math.pow(t,.85)*220,spread=Math.sin((rank+1)*2.3999632297)*32;return {x:Math.cos(a)*r-Math.sin(a)*spread,y:Math.sin(a)*r+Math.cos(a)*spread};}
function bridgeJunction(anchors){const x=anchors.reduce((s,a)=>s+a.x,0)/anchors.length,y=anchors.reduce((s,a)=>s+a.y,0)/anchors.length,d=Math.hypot(x,y),inset=Math.min(85,d*.24);return {x:x*(1-inset/Math.max(1,d)),y:y*(1-inset/Math.max(1,d))};}
function layout(input,registry=null,taxonomy=null){
 const t=normalizeTaxonomy(taxonomy),labels=clusterLabels(t);
 const notes=[...input].sort((a,b)=>a.id.localeCompare(b.id)),groups=[...new Set(notes.flatMap(n=>groupKeys(n,t)))].sort(),edges=relations(notes);
 const years=notes.map(n=>Number(n.year)).filter(y=>y>1500&&y<2200),min=years.length?Math.min(...years):null,max=years.length?Math.max(...years):null;
 const slotRegistry=registryFor(notes,registry,null,t);
 const counts=new Map(),loads=new Map();let baseLoad=0,junctionLoad=0;
 for(const n of notes){
  const keys=groupKeys(n,t),central=[3,4].includes(n.classification?.schema_version)&&keys.length>=3;
  if(central||!keys.length&&disposition(n)==='common')baseLoad++;
  if(!central&&keys.length>1)junctionLoad++;
  for(const key of keys){counts.set(key,(counts.get(key)||0)+1);if(keys.length===1)loads.set(key,(loads.get(key)||0)+1);}
 }
 const radial=elasticRing(groups,slotRegistry,loads,baseLoad,junctionLoad);
 const cloudScale=1+Math.max(0,(groups.length-4)*.091);
 const centers=groups.map(key=>({key,label:labels[key]||key,...radial.get(key),color:groupColor(key,t),count:counts.get(key)}));
 // The unclassified pocket has no permanent slot. Fit it in the gap nearest
 // the right edge, with room for nearby domains.
 const pending=notes.filter(n=>visualKeys(n,t).includes(UNCLASSIFIED));
 if(pending.length){
  const edge=Math.max(0,...centers.map(c=>Math.hypot(c.x,c.y)));
  const step=Math.PI*2/Math.max(1,centers.length);
  const gap=-.75*Math.PI+step*(.5+Math.round(.75*Math.PI/step-.5));
  const angle=centers.length<3 ? .06 : gap+.05;
  const ux=Math.cos(angle),uy=Math.sin(angle);
  const room=135+Math.min(80,6*Math.sqrt(pending.length));
  let radius=Math.max(350,edge+room);
  for(const c of centers){
   // Retain clearance if the gap is too narrow for a small independent cloud.
   const across=c.x*uy-c.y*ux,disc=(room+154)**2-across**2;
   if(disc>0)radius=Math.max(radius,c.x*ux+c.y*uy+Math.sqrt(disc));
  }
  centers.push({key:UNCLASSIFIED,label:locale.text("Unassigned","待核 · 未定归属"),x:radius*ux,y:radius*uy,color:groupColor(UNCLASSIFIED,t),count:pending.length,visualOnly:true});
 }
 const byGroup=new Map(centers.map(g=>[g.key,g])),peripheralRadius=Math.max(0,...centers.filter(g=>!g.visualOnly).map(g=>Math.hypot(g.x,g.y)))+310;
 const bucketKey=n=>JSON.stringify([visualKeys(n,t),[3,4].includes(n.classification?.schema_version)?[]:values(n,'routes',t).slice().sort()]);
 const isFoundationBridge=n=>[3,4].includes(n.classification?.schema_version)&&groupKeys(n,t).length>=3;
 const foundationRanks=new Map(notes.filter(isFoundationBridge).map((n,i)=>[n.id,i+1]));
 const buckets=new Map();for(const n of notes){const key=bucketKey(n);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(n.id);}
 const radical=(i,base)=>{let result=0,f=1/base;for(;i>0;i=Math.floor(i/base)){result+=(i%base)*f;f/=base;}return result;};
 const nodes=notes.map(n=>{const memberships=groupKeys(n,t),visualMemberships=visualKeys(n,t),g=byGroup.get(major(n,t))||byGroup.get(visualMemberships[0])||null,anchors=(visualMemberships.length?visualMemberships:memberships.length>1?memberships:[]).map(k=>byGroup.get(k)),home={x:anchors.reduce((s,c)=>s+c.x,0)/Math.max(1,anchors.length),y:anchors.reduce((s,c)=>s+c.y,0)/Math.max(1,anchors.length)},routes=[3,4].includes(n.classification?.schema_version)?[]:values(n,'routes',t).slice().sort(),key=bucketKey(n),bucket=buckets.get(key),index=bucket.indexOf(n.id)+1,angle=hash(key)*Math.PI*2,offset=routes.length?42:0,spread=bucket.length===1?0:64+165*Math.sqrt(cloudGrowth(bucket.length));
  let bridgeAnchors=anchors;
  // Low-discrepancy placement within semantic neighbourhoods; no random seed
  // per star and no uniform lattice. Dense and sparse neighbourhoods coexist.
  if(anchors.length>2){const pairs=[];for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++)pairs.push([anchors[i],anchors[j]]);pairs.sort((a,b)=>Math.hypot(a[0].x+a[1].x,a[0].y+a[1].y)-Math.hypot(b[0].x+b[1].x,b[0].y+b[1].y)||a[0].key.localeCompare(b[0].key)||a[1].key.localeCompare(b[1].key));bridgeAnchors=pairs[(index-1)%pairs.length];}
  if(anchors.length>1){const junction=bridgeJunction(bridgeAnchors);home.x=junction.x;home.y=junction.y;}
  const rawU=(radical(index,2)-.5)*2,rawV=(radical(index,3)-.5)*2,u=Math.sign(rawU)*Math.pow(Math.abs(rawU),1.35),v=rawV*(.8+.35*rawU);
  let dx=u*spread,dy=v*spread*.68;
  if(g?.visualOnly){dx*=.8;dy*=1.05;}
  if(anchors.length===1&&g&&!g.visualOnly){
   if(baseLoad){
    // Stable pockets of different densities, with a few stars scattered outside them.
    const k=Math.floor(hash(n.id+'pocket')*3),theta=hash(key+'tilt')*Math.PI*2+k*2.3999632297;
    const a=hash(n.id+'scatter-angle')*Math.PI*2,j=Math.sqrt(hash(n.id+'scatter-radius'));
    const halo=hash(n.id+'scatter-halo')>.81;
    dx=spread*(Math.cos(theta)*(.29+k*.075)+Math.cos(a)*j*(halo?.78:.36));
    dy=spread*(Math.sin(theta)*(.29+k*.075)+Math.sin(a)*j*(halo?.78:.36));
    const r=Math.hypot(g.x,g.y),ux=g.x/r,uy=g.y/r,draw=Math.max(0,87-.56*(loads.get(g.key)||0))*Math.min(1,bucket.length/12);
    // Tilt long axes consistently so the shared halo flows into the arms.
    const sweep=groups.length>4 ? .45+.12*Math.sin(3*Math.atan2(uy,ux)):0;
    const radial=dx*.55+dy*sweep-draw,tangent=dy*(1.17-.42*sweep);
    dx=ux*radial-uy*tangent;dy=uy*radial+ux*tangent;
   }else{
    const a=(hash(key+'tilt')-.5)*1.1,x=dx,y=dy;
    dx=x*Math.cos(a)-y*Math.sin(a)+(hash(n.id+'scatter-x')-.5)*66;
    dy=x*Math.sin(a)+y*Math.cos(a)+(hash(n.id+'scatter-y')-.5)*58;
   }
  }
  if(!anchors.length){const arm=peripheralArm(index-1,bucket.length,peripheralRadius);dx=arm.x;dy=arm.y;}
  if(anchors.length===2){const vx=anchors[1].x-anchors[0].x,vy=anchors[1].y-anchors[0].y,d=Math.max(1,Math.hypot(vx,vy));dx=u*Math.min(50,d*.10)*vx/d-v*95*vy/d;dy=u*Math.min(50,d*.10)*vy/d+v*95*vx/d;}
  if(foundationRanks.has(n.id)){
   const i=foundationRanks.get(n.id),centre=bridgeJunction(anchors);
   const a=i*2.3999632297,r=88+94*Math.sqrt(radical(i,2));
   const x=Math.cos(a)*r+centre.x*.24,y=Math.sin(a)*r+centre.y*.24;
   return {...n,g,memberships,visualMemberships,bridgeAnchors:[],foundationBridge:true,x,y,ax:x,ay:y,home:centre,pillar:false,incoming:0,bridgeGroups:[],radius:0};
  }
  const x=home.x+Math.cos(angle)*offset+dx,y=home.y+Math.sin(angle)*offset+dy;
  return {...n,g,memberships,visualMemberships,bridgeAnchors:bridgeAnchors.map(a=>a.key),x,y,ax:x,ay:y,home,pillar:false,incoming:0,bridgeGroups:[],radius:0};});
 const byId=new Map(nodes.map(n=>[n.id,n])),incoming=new Map();
 for(const e of edges)if(e.kind==='citation'){if(!incoming.has(e.to))incoming.set(e.to,new Set());incoming.get(e.to).add(e.from);}
 for(const n of nodes){const sources=[...(incoming.get(n.id)||[])].map(id=>byId.get(id)),keys=[...new Set(sources.flatMap(s=>groupKeys(s,t)))];n.incoming=sources.length;n.bridgeGroups=keys;
  n.pillar=stellarType(n)!=='pulsar'&&n.visualMemberships.length>0&&!n.visualMemberships.includes(UNCLASSIFIED)&&sources.length>=2&&keys.length>=2;
 }
 // Citation proximity is visual evidence, not strategy membership.
 const neighbours=new Map();
 for(const {kind,from,to} of edges)if(kind==='citation')for(const [a,b] of [[from,to],[to,from]]){
  if(!neighbours.has(a))neighbours.set(a,new Set());neighbours.get(a).add(b);
 }
 const commonCloud=baseLoad?{rx:commonNebula.rx*cloudScale,ry:commonNebula.ry*cloudScale}:null;
 const singleZones=new Map();
 const affinity=w=>Math.min(1,Math.max(0,(w-1)/5));
 for(const n of nodes){
  const votes=new Map();
  for(const id of neighbours.get(n.id)||[]){
   const peer=byId.get(id),keys=peer.memberships.length?peer.memberships:disposition(peer)==='common'?[COMMON]:[];
   for(const k of keys)votes.set(k,(votes.get(k)||0)+1/keys.length);
  }
  if(n.visualMemberships.length===1&&n.g&&!n.g.visualOnly){
   const home=n.g;
   const commonWeight=votes.get(COMMON)||0,commonStrength=commonWeight>=2?affinity(commonWeight):0;
   const routes=[...votes].filter(([key,w])=>key!==home.key&&byGroup.has(key)&&!byGroup.get(key).visualOnly&&w>=2).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
   const limits=centers.filter(other=>other.key!==home.key&&!other.visualOnly).map(other=>{
    const dx=other.x-home.x,dy=other.y-home.y,d=Math.hypot(dx,dy),w=votes.get(other.key)||0;
    return {ux:dx/d,uy:dy/d,limit:d/2-(12+30*hash(n.id+'route-edge:'+other.key))*(1-(w>=2?affinity(w):0))};
   });
   // The base cloud can share its diffuse fringe. Only evidence opens a path into its core.
   const inner=commonCloud?.81+.17*hash(n.id+'common-edge')-.22*commonStrength:0;
   singleZones.set(n.id,{home,inner,limits,spacing:11+7*(1-cloudGrowth(home.count))+14*hash(n.id+'core-space')});
   // Move toward the junction with the best-supported neighbour. Keep a share of
   // the original position so similarly connected papers still spread naturally.
   if(commonStrength||(routes.length&&commonWeight<routes[0][1])){
    const route=routes.length&&routes[0][1]>commonWeight?routes[0]:null;
    const strength=route?affinity(route[1]):commonStrength,to=route?byGroup.get(route[0]):{x:0,y:0};
    const w=(route ? .57 : .57+.09*Math.min(1,cloudScale-1))*strength;
    n.x=n.ax=n.ax*(1-w)+to.x*w;n.y=n.ay=n.ay*(1-w)+to.y*w;
   }else if(n.pillar){
    const supported=n.bridgeGroups.map(key=>byGroup.get(key)).filter(g=>g&&!g.visualOnly);
    if(supported.some(g=>g.key!==home.key)&&supported.length>=2){
     const junction=bridgeJunction(supported),w=.48;
     n.x=n.ax=n.ax*(1-w)+junction.x*w;n.y=n.ay=n.ay*(1-w)+junction.y*w;
    }
   }
  }
  if(disposition(n)!=='common'||n.memberships.length)continue;
  votes.delete(COMMON);
  const ranked=[...votes].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const top=ranked.filter(([,weight])=>weight>=2&&weight>=ranked[0][1]*.75).map(([k])=>k);
  const direction=bridgeJunction(top.map(k=>byGroup.get(k)));
  const angle=Math.hypot(direction.x,direction.y)>1
   ?Math.atan2(direction.y,direction.x)+(hash(n.id+'common-angle')-.5)*1.4
   :hash(n.id+'common-angle')*Math.PI*2;
  const strength=top.length?affinity(ranked[0][1]):0;
  const outer=145+55*strength,inner=105+36*strength;
  const radius=cloudScale*Math.sqrt(inner**2+hash(n.id+'common-radius')*(outer**2-inner**2));
  n.x=n.ax=Math.cos(angle)*radius;n.y=n.ay=Math.sin(angle)*radius;
  n.commonRegion=top.slice().sort().join('|')||COMMON;
 }
 // Keep multi-membership stars in a shared corridor and single members on
 // their own side of domain bisectors. No category-specific coordinates.
 function constrainMembership(n){
  if((n.visualMemberships.length||n.commonRegion)&&Math.hypot(n.x,n.y)<60){const a=Math.hypot(n.x,n.y)>.001?Math.atan2(n.y,n.x):hash(n.id+'nucleus')*Math.PI*2;n.x=Math.cos(a)*60;n.y=Math.sin(a)*60;}
  if(n.commonRegion){const r=Math.hypot(n.x,n.y),limit=Math.max(95,Math.min((n.commonRegion===COMMON?150:215)*cloudScale,r));n.x*=limit/r;n.y*=limit/r;return;}
  if(n.foundationBridge){
   const r=Math.hypot(n.x,n.y),a=r>.001?Math.atan2(n.y,n.x):hash(n.id)*2*Math.PI;
   const edge=1/Math.hypot(Math.cos(a)/commonCloud.rx,Math.sin(a)/commonCloud.ry),limit=Math.max(78,Math.min(edge*.78,r));
   n.x=Math.cos(a)*limit;n.y=Math.sin(a)*limit;return;
  }
  if(!n.bridgeAnchors.length){const r=Math.hypot(n.x,n.y);if(r<peripheralRadius){const a=r>.001?Math.atan2(n.y,n.x):hash(n.id)*Math.PI*2;n.x=Math.cos(a)*peripheralRadius;n.y=Math.sin(a)*peripheralRadius;}return;}
  const anchors=n.bridgeAnchors.map(k=>byGroup.get(k));
  if(anchors.length===2){
   const [a,b]=anchors,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),ux=dx/d,uy=dy/d,junction=bridgeJunction(anchors),x=n.x-junction.x,y=n.y-junction.y;
   const width=Math.min(50,d*.1),depth=110;
   const along=Math.max(-width,Math.min(width,x*ux+y*uy)),side=Math.max(-depth,Math.min(depth,-x*uy+y*ux));
   n.x=junction.x+along*ux-side*uy;n.y=junction.y+along*uy+side*ux;
  }else if(singleZones.has(n.id)){
   const {home,inner,limits}=singleZones.get(n.id);
   // Pull back along the ray to the home centre. One scale satisfies every
   // boundary together, so the common-cloud guard cannot undo a route guard.
   const x=n.x-home.x,y=n.y-home.y;let scale=1;
   for(const b of limits){const d=x*b.ux+y*b.uy;if(d>b.limit)scale=Math.min(scale,b.limit/d);}
   if(commonCloud){
    const hx=home.x/commonCloud.rx,hy=home.y/commonCloud.ry,dx=x/commonCloud.rx,dy=y/commonCloud.ry;
    // Stop at the first intersection of the home ray with this paper's ellipse.
    const a=dx*dx+dy*dy,b=hx*dx+hy*dy,c=Math.max(0,hx*hx+hy*hy-inner*inner),disc=b*b-a*c;
    if(a>0&&b<0&&disc>0)scale=Math.min(scale,c/(-b+Math.sqrt(disc)));
   }
   n.x=home.x+x*scale;n.y=home.y+y*scale;
  }
 }
 const pairSpacing=(a,b,final)=>{
  const sa=singleZones.get(a.id),sb=singleZones.get(b.id),prominence=Math.sqrt(a.incoming+b.incoming);
  if(commonCloud&&sa&&sb&&sa.home===sb.home)return (sa.spacing+sb.spacing)/2+Math.min(6,prominence)-(final?0:1);
  return final?20+Math.min(12,prominence*1.5):18+Math.min(10,prominence*2);
 };
 // A bounded relaxation keeps positions reproducible when input enumeration changes.
 for(let step=0;step<220;step++){
  const force=new Map(nodes.map(n=>[n.id,{x:(n.ax-n.x)*.025,y:(n.ay-n.y)*.025}]));
  nearPairs(nodes,35,(a,b)=>{const dx=a.x-b.x,dy=a.y-b.y,d=Math.max(.01,Math.hypot(dx,dy));if(d>35)return;const clearance=pairSpacing(a,b,false),f=Math.max(0,clearance-d)*.3;force.get(a.id).x+=dx/d*f;force.get(a.id).y+=dy/d*f;force.get(b.id).x-=dx/d*f;force.get(b.id).y-=dy/d*f;});
  for(const e of edges){const a=byId.get(e.from),b=byId.get(e.to);if(!a||!b)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.max(1,Math.hypot(dx,dy)),f=Math.min(.12,Math.max(0,d-85)*.001);force.get(a.id).x+=dx/d*f;force.get(a.id).y+=dy/d*f;force.get(b.id).x-=dx/d*f;force.get(b.id).y-=dy/d*f;}
  for(const n of nodes){const f=force.get(n.id);n.x+=Math.max(-8,Math.min(8,f.x));n.y+=Math.max(-8,Math.min(8,f.y));constrainMembership(n);}
 }
 // Resolve core overlaps only. Pair clearance follows citation prominence;
 // it is not a preferred distance for the rest of the neighbourhood.
 for(let step=0;step<600;step++){let overlap=0;nearPairs(nodes,32,(a,b)=>{const spacing=pairSpacing(a,b,true);let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=spacing)return;overlap=Math.max(overlap,spacing-d);if(d<.001){dx=.001;dy=.0007;d=Math.hypot(dx,dy);}const f=(spacing-d)*.5;a.x-=dx/d*f;a.y-=dy/d*f;b.x+=dx/d*f;b.y+=dy/d*f;});for(const n of nodes)constrainMembership(n);if(overlap<.001)break;}
 for(const n of nodes)n.radius=Math.hypot(n.x-(n.g?.x||0),n.y-(n.g?.y||0));
 for(const g of centers){
  g.nebula=nebulaFootprint(g,nodes);g.satellites=nebulaSatellites(g,nodes);
 }
 const points=[...nodes,...centers],halfX=Math.max(1400,...points.map(p=>Math.abs(p.x)+620)),halfY=Math.max(1150,...points.map(p=>Math.abs(p.y)+560));
 return {nodes,centers,commonCloud,min,max,edges,registry:slotRegistry,bounds:{left:-halfX,right:halfX,top:-halfY,bottom:halfY},years:[...new Set(years)].sort((a,b)=>a-b)};
}
function nearestTree(ids,byId){const edges=[];if(ids.length){const remaining=new Set(ids.slice(1)),best=new Map();let from=ids[0];while(remaining.size){const p=byId.get(from);for(const to of remaining){const q=byId.get(to),distance=(p.x-q.x)**2+(p.y-q.y)**2,key=from+'|'+to,old=best.get(to);if(!old||distance<old.distance||distance===old.distance&&key<old.key)best.set(to,{from,to,distance,key});}let next=null;for(const to of remaining){const e=best.get(to);if(!next||e.distance<next.distance||e.distance===next.distance&&e.key<next.key)next=e;}edges.push({from:next.from,to:next.to});remaining.delete(next.to);from=next.to;}}return edges;}
function tagEdges(nodes,filters){const byId=new Map(nodes.map(n=>[n.id,n])),seen=new Set(),edges=[];for(const {field,value} of filters){const ids=nodes.filter(n=>tagValues(n,field).includes(value)).map(n=>n.id).sort();for(const edge of nearestTree(ids,byId)){const key=JSON.stringify([edge.from,edge.to].sort());if(!seen.has(key)){seen.add(key);edges.push(edge);}}}return edges;}
// Classification organisation edges are independent of bibliography relations.
function constellationScene(scene,catalog,taxonomy=null){
 const result={groups:[],issues:[]};if(!catalog)return result;
 if(catalog.schema_version!==1||!Array.isArray(catalog.branches)){result.issues.push(locale.text("Invalid constellation catalog","星座目录格式无效"));return result;}
 const t=normalizeTaxonomy(taxonomy),allowedParents=t?.clusters?.length?new Set(t.clusters.map(c=>c.code)):null;
 const byId=new Map(scene.nodes.map(n=>[n.id,n])),seen=new Set();
 for(const branch of catalog.branches){
  const m=typeof branch?.id==='string'?branch.id.match(/^([A-Za-z0-9_-]+)\.[a-z0-9-]+$/):null;
  if(!branch||!m||seen.has(branch.id)||branch.parent!==m[1]||(allowedParents&&!allowedParents.has(branch.parent))||!branch.label||!branch.definition||!branch.include||!branch.exclude||!Array.isArray(branch.members)){result.issues.push(locale.text("Invalid constellation or duplicate ID: ","星座定义无效或ID重复：")+String(branch?.id));continue;}seen.add(branch.id);
  const members=[],coverage=[],rejected=[];
  for(const entry of branch.members){if(!entry||typeof entry!=='object'){rejected.push('(invalid)');continue;}const n=byId.get(entry.id),c=n?.classification;
   if(!n||c?.stale||entry.evidence_verified!==true||!entry.evidence?.quote||!entry.evidence?.source||!entry.source_sha256||entry.source_sha256!==c?.source_sha256||n.state?.rejected?.constellations?.includes(branch.id)){rejected.push(entry.id);continue;}
   if(entry.role==='coverage'){if(stellarType(n)==='pulsar')coverage.push(n.id);else rejected.push(n.id);}
   else if(entry.role==='contribution'&&stellarType(n)!=='pulsar'&&n.memberships.includes(branch.parent))members.push(n.id);else rejected.push(n.id);
  }
  const ids=[...new Set(members)].sort(),covered=[...new Set(coverage)].sort(),edges=[];
  edges.push(...nearestTree(ids,byId).map(e=>({...e,kind:'constellation',branch:branch.id})));

  result.groups.push({...branch,members:ids,coverage:covered,edges,rejected});if(rejected.length)result.issues.push(branch.label+'：'+rejected.length+locale.text("records need new evidence or a membership check","条依据失效或归属不匹配"));
 }
 return result;
}
function classificationReason(n){if(n.classification?.stale)return locale.text("Note, full text or evidence changed. Review the previous decision.","笔记、全文或分类依据已变化，旧判定已停用，需复核");if(disposition(n)==='common')return locale.text("Shared across fields, with no single cluster assigned.","基础与共性：已整理，未归入单一星团");return n.classification?.reviewed?.unknowns?.join('；')||n.classification?.reviewed?.primary_reason||locale.text("Classification pending review","新增笔记尚未完成分类核验");}
function brightness(n,min,max){const y=Number(n.year);return y>1500&&y<2200&&min!==null?.48+.52*((y-min)/Math.max(1,max-min)):.6;}
// An age metaphor, independent of the library's oldest/newest paper or partition.
function stellarColor(n,currentYear=new Date().getUTCFullYear()){
 const year=Number(n.year);if(!(year>1500&&year<=currentYear))return {halo:'#b9c7d8',core:'#dce3ed'};
 const age=currentYear-year,stops=[[0,[161,202,255]],[5,[222,231,247]],[12,[245,196,129]],[22,[237,117,77]],[35,[219,65,51]],[60,[200,50,53]],[100,[170,36,57]]];
 let color=stops.at(-1)[1];for(let i=1;i<stops.length;i++){if(age<=stops[i][0]){const [lo,a]=stops[i-1],[hi,b]=stops[i],t=(age-lo)/(hi-lo);color=a.map((c,j)=>Math.round(c+(b[j]-c)*t));break;}}
 const hex=c=>'#'+c.map(v=>v.toString(16).padStart(2,'0')).join('');return {halo:hex(color),core:hex(color.map(c=>Math.round(c+(255-c)*(.48-.30*Math.min(1,age/35)))))};
}
function yearTargets(scene,selectedYears){const targets=new Map(),years=[...selectedYears].map(Number).filter(y=>scene.years.includes(y)).sort((a,b)=>a-b);for(const y of years){const index=scene.years.indexOf(y),r=150+index/Math.max(1,scene.years.length-1)*440;const members=scene.nodes.filter(n=>Number(n.year)===y).sort((a,b)=>Math.atan2(a.y,a.x)-Math.atan2(b.y,b.x)||a.id.localeCompare(b.id));members.forEach((n,i)=>{const a=i/Math.max(1,members.length)*Math.PI*2+hash('year'+y)*Math.PI*2;targets.set(n.id,{x:Math.cos(a)*r,y:Math.sin(a)*r,radius:r,year:y});});}return targets;}
// Keep every viewport corner inside the finite world, including while zooming.
function constrainCamera(camera,width,height,bounds={left:-1400,right:1400,top:-1150,bottom:1150}){const left=bounds.left+4,right=bounds.right-4,top=bounds.top+4,bottom=bounds.bottom-4,z=Math.max(.03,width/(right-left),height/(bottom-top),Math.min(4,camera.z)),hx=width/(2*z),hy=height/(2*z);return {x:Math.max(hx-right,Math.min(-left-hx,camera.x)),y:Math.max(hy-bottom,Math.min(-top-hy,camera.y)),z};}
const api={tagEdges,radialAnchors,peripheralArm,stellarProfile,stellarLabels,bridgeJunction,constellationScene,classificationReason,slots,registryFor,normalizeTaxonomy,clusterLabels,clusterColors,pairedFacetDefs,pairedItems,pairedValues,defaultDispositions,defaultConfidenceLabels,disposition,displayValue,hash,major,groupKeys,visualKeys,stellarType,insideCommonNebula,COMMON,UNCLASSIFIED,groupColor,nebulaFootprint,nebulaSatellites,facetLabels,get filterLabels(){return buildFilterLabels()},buildFacetLabels,buildFilterLabels,tagValues,filterOptions,matchesTags,values,relations,layout,brightness,stellarColor,yearTargets,constrainCamera};if(typeof module!=='undefined')module.exports=api;else scope.NebulibGraph=api;
})(typeof window!=='undefined'?window:globalThis);
