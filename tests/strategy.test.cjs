require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../plugin/nebulib-graph');
const tax={
 schema_version:1,
 clusters:[
  {code:'C1',label:'Cluster One',color:'#62e2b5'},
  {code:'C2',label:'Cluster Two',color:'#67b5ff'},
  {code:'C3',label:'Cluster Three',color:'#f27379'},
  {code:'C4',label:'Cluster Four',color:'#c58bff'}
 ],
 custom_facets:[
  {key:'protocol_link',label:'Protocol Link',kind:'paired',subfields:[{key:'type',label:'Type',multi:false},{key:'roles',label:'Roles',multi:true}],pair_label:'Type—Role',context_field:'context'}
 ]
};
const note=(id,codes,disposition='assigned',extra={})=>({id,title:id,classification:{schema_version:4,clusters:codes,disposition,reviewed:{},...extra},state:{memos:[]}});
test('cross-domain members stay in a shared corridor and single members do not invade another domain',()=>{
 const notes=[...Array.from({length:28},(_,i)=>note('s'+i,['C2'])),...Array.from({length:28},(_,i)=>note('f'+i,['C3'])),...Array.from({length:10},(_,i)=>note('bridge'+i,['C2','C3']))],scene=g.layout(notes,null,tax),a=scene.centers.find(c=>c.key==='C3'),b=scene.centers.find(c=>c.key==='C2'),d=Math.hypot(b.x-a.x,b.y-a.y),ux=(b.x-a.x)/d,uy=(b.y-a.y)/d;
 for(const n of scene.nodes){if(n.memberships.length===2){const junction=g.bridgeJunction([a,b]),x=n.x-junction.x,y=n.y-junction.y;assert.ok(Math.abs(x*ux+y*uy)<=Math.min(50,d*.1)+.001);assert.ok(Math.abs(-x*uy+y*ux)<=110.001);}else{const own=n.memberships[0]==='C3'?a:b,other=own===a?b:a;assert.ok(Math.hypot(n.x-own.x,n.y-own.y)<Math.hypot(n.x-other.x,n.y-other.y));}}
});
test('peripheral cloudlets follow actual membership independently of star age colour',()=>{
 const scene=g.layout([...Array.from({length:30},(_,i)=>note('a'+i,['C2'])),note('cross',['C2','C3']),note('foreign',['C3'])],null,tax);
 for(const domain of scene.centers){const expected=scene.nodes.filter(n=>n.visualMemberships.includes(domain.key)&&Math.hypot(n.x-domain.x,n.y-domain.y)>=135).length;assert.equal(domain.satellites.reduce((c,s)=>c+s.count,0),expected);assert.deepEqual(domain.satellites,g.nebulaSatellites(domain,scene.nodes));assert.ok(domain.satellites.every(s=>s.opacity<.25));}
 assert.equal(scene.edges.length,0);
});
test('provisional routes stay assigned but remain separately filterable and stale confidence is suppressed',()=>{
 const n=note('provisional',['C1'],'assigned',{reviewed:{confidence:'provisional',unknowns:['evidence remains uncertain']}});
 assert.equal(g.disposition(n),'assigned');assert.deepEqual(g.groupKeys(n,tax),['C1']);assert.ok(g.matchesTags(n,[{field:'confidence',value:'provisional'}],tax));assert.match(g.classificationReason(n),/evidence remains uncertain/);
 n.classification.stale=true;assert.equal(g.matchesTags(n,[{field:'confidence',value:'provisional'}],tax),false);assert.deepEqual(g.tagValues(n,'confidence',tax),['stale']);
});
test('cluster nodes retain memberships; unresolved has a display-only peripheral cluster',()=>{
 const scene=g.layout([note('a',['C1','C2']),note('b',[],'common'),note('c',[],'needs_source_check')],null,tax);
 assert.equal(scene.nodes.length,3);assert.deepEqual(scene.centers.map(c=>c.key),['C1','C2',g.UNCLASSIFIED]);assert.equal(scene.nodes.find(n=>n.id==='b').g,null);
 const pending=scene.nodes.find(n=>n.id==='c'),area=scene.centers.find(c=>c.visualOnly);
 assert.deepEqual(pending.memberships,[]);assert.deepEqual(pending.visualMemberships,[g.UNCLASSIFIED]);assert.ok(Math.hypot(area.x,area.y)>Math.max(...scene.centers.filter(c=>!c.visualOnly).map(c=>Math.hypot(c.x,c.y))));
 assert.equal(scene.registry.slots[g.UNCLASSIFIED],undefined);assert.equal(area.nebula.count,1);
 assert.equal(scene.edges.length,0);for(const n of scene.nodes)assert.ok(Number.isFinite(n.x)&&Number.isFinite(n.y));
 assert.ok(g.matchesTags(scene.nodes.find(n=>n.id==='b'),[{field:'disposition',value:'common'}],tax));
});
test('stale evidence cannot keep cluster or paired facet filters active; manual overrides survive',()=>{
 const n=note('a',['C3'],'assigned',{stale:true,reviewed:{paired_facets:{protocol_link:[{type:'MethodB',roles:['Recovery']}]}}});
 assert.deepEqual(g.groupKeys(n,tax),[]);assert.deepEqual(g.pairedItems(n,'protocol_link'),[]);assert.equal(g.disposition(n),'needs_source_check');
 n.state={human:{clusters:['C4']},rejected:{clusters:['C3']}};assert.deepEqual(g.groupKeys(n,tax),['C4']);
});
test('paired facet dimensions match the same reviewed association, never a cross product',()=>{
 const n=note('a',['C3'],'assigned',{reviewed:{paired_facets:{protocol_link:[{type:'ProtocolA',roles:['Setup'],quote:'setup',context:'study_report'},{type:'ProtocolB',roles:['Validation'],quote:'validation',context:'study_report'}]}}});
 assert.ok(g.matchesTags(n,[{field:'protocol_link_type',value:'ProtocolB'},{field:'protocol_link_roles',value:'Validation'}],tax));
 assert.equal(g.matchesTags(n,[{field:'protocol_link_type',value:'ProtocolB'},{field:'protocol_link_roles',value:'Setup'}],tax),false);
 assert.equal(g.filterOptions([n],'protocol_link_pair',tax).length,2);assert.deepEqual(g.groupKeys(n,tax),['C3']);
});
test('legacy themes and uses stay available as filters without overriding cluster grouping',()=>{
 const n=note('a',['C4']);n.classification.facets={themes:[{value:'Theme X'}],uses:[{value:'Proposal'}]};n.state={human:{themes:['Theme Y']},rejected:{uses:['Review']}};
 assert.deepEqual(g.groupKeys(n,tax),['C4']);assert.ok(g.values(n,'themes',tax).includes('Theme Y'));assert.deepEqual(g.values(n,'uses',tax),['Proposal']);
});
test('domain colours stay distinct and stable when adding regions; age remains independent',()=>{
 const keys=['C1','C2','C3','C4',g.UNCLASSIFIED],before=keys.map(k=>g.groupColor(k,tax));
 assert.equal(new Set(before).size,keys.length);assert.ok(before.every(c=>/^#[0-9a-f]{6}$/i.test(c)));
 const a=note('a',['C1','C3']),b={...a,year:1980},c={...a,year:2025};
 assert.deepEqual(g.visualKeys(a,tax),['C1','C3']);assert.notDeepEqual(g.stellarColor(b,2026),g.stellarColor(c,2026));
 g.layout([a,note('new',['C4'])],null,tax);assert.deepEqual(keys.map(k=>g.groupColor(k,tax)),before);
});
test('pending grouping does not persist scientific slots or move scientific centres',()=>{
 const base=g.layout([...['C1','C2','C3','C4'].map(k=>note(k,[k])),...Array.from({length:25},(_,i)=>note('common'+i,[],'common'))],null,tax),registry=JSON.stringify(base.registry);
 const notes=[...base.nodes,...Array.from({length:30},(_,i)=>note('pending'+i,[]))];
 const next=g.layout(notes,base.registry,tax),again=g.layout([...notes].reverse(),base.registry,tax);
 assert.equal(JSON.stringify(next.registry),registry);assert.equal(next.nodes.length,59);
 assert.deepEqual(next.nodes.map(n=>[n.id,n.x,n.y]),again.nodes.map(n=>[n.id,n.x,n.y]));
 for(const center of base.centers){const after=next.centers.find(c=>c.key===center.key);assert.deepEqual([after.x,after.y,after.color],[center.x,center.y,center.color]);}
 assert.equal(next.centers.find(c=>c.visualOnly).count,30);assert.equal(next.edges.length,0);
});
test('review shape follows explicit labels and human override; colour remains publication age',()=>{
 const n=note('review',['C1']);n.classification.facets={paper_type:[{value:'综述'}]};
 assert.equal(g.stellarType(n),'pulsar');n.state={human:{paper_type:['原始研究']}};assert.equal(g.stellarType(n),'star');
 n.state={rejected:{paper_type:['综述']}};assert.equal(g.stellarType(n),'star');
 n.classification.facets={};n.source_tags=['综述'];n.state={};assert.equal(g.stellarType(n),'pulsar');
 n.source_tags=['综述引用'];n.title='Review of methods';assert.equal(g.stellarType(n),'star');
 const old={...n,year:1980},young={...n,year:2025};assert.notDeepEqual(g.stellarColor(old,2026),g.stellarColor(young,2026));
 assert.deepEqual(g.stellarColor({...old,classification:{schema_version:4,clusters:['C4']}},2026),g.stellarColor(old,2026));
});
test('common papers stay near the nucleus without occupying its core',()=>{
 const notes=[...['C1','C2','C3','C4'].map(k=>note(k,[k])),...Array.from({length:18},(_,i)=>note('common'+i,[],'common')),note('cross',['C3','C2'])];
 const scene=g.layout(notes,null,tax);
 for(const n of scene.nodes.filter(n=>!n.visualMemberships.length)){const r=Math.hypot(n.x,n.y);assert.ok(r>=94.999&&r<=150.001);assert.ok(g.insideCommonNebula(scene.commonCloud,n.x,n.y));}
 const a=scene.centers.find(c=>c.key==='C3'),b=scene.centers.find(c=>c.key==='C2'),j=g.bridgeJunction([a,b]);
 assert.ok(Math.hypot(j.x,j.y)<Math.hypot((a.x+b.x)/2,(a.y+b.y)/2));
 for(const c of scene.centers)assert.ok(Math.hypot(c.x,c.y)<300&&!g.insideCommonNebula(scene.commonCloud,c.x,c.y));
 const again=g.layout([...notes].reverse(),scene.registry,tax);assert.deepEqual(again.nodes.map(n=>[n.id,n.x,n.y]),scene.nodes.map(n=>[n.id,n.x,n.y]));
});
test('missing reviewed type falls back to existing explicit type; overrides and denials stay authoritative',()=>{
 const n=note('legacy-review',['C1','C2']);n.state.auto={paper_type:[{value:'综述',evidence:'existing reviewed note'}]};
 assert.equal(g.stellarType(n),'pulsar');assert.deepEqual(g.values(n,'paper_type',tax),['综述']);assert.deepEqual(g.visualKeys(n,tax),[]);
 n.classification.facets={paper_type:[{value:'原始研究'}]};n.source_tags=['综述'];assert.equal(g.stellarType(n),'star');n.source_tags=[];
 n.classification.facets={};n.source_fields={paper_type:['方法论文']};assert.equal(g.stellarType(n),'ring-star');
 n.state.human={paper_type:['综述']};assert.equal(g.stellarType(n),'pulsar');
 n.state.rejected={paper_type:['综述']};assert.equal(g.stellarType(n),'star');
 n.state.human={paper_type:['原始研究']};n.source_tags=['综述'];assert.equal(g.stellarType(n),'star');
});
test('radial domains share a radius and evenly spaced angles in the initial core',()=>{
 for(const count of [1,2,4]){
  const notes=Array.from({length:count},(_,i)=>({id:'n'+i,state:{human:{themes:['domain-'+i]}},classification:{schema_version:2,facets:{}}})),scene=g.layout(notes),radii=scene.centers.map(c=>Math.hypot(c.x,c.y));
  assert.ok(Math.max(...radii)-Math.min(...radii)<.001);
  if(count>1){const angles=scene.centers.map(c=>Math.atan2(c.y,c.x)).sort((a,b)=>a-b);for(let i=0;i<count;i++){const gap=(angles[(i+1)%count]-angles[i]+Math.PI*2)%(Math.PI*2);assert.ok(Math.abs(gap-Math.PI*2/count)<.001);}}
  assert.deepEqual(scene.nodes.map(n=>[n.id,n.x,n.y]),g.layout([...notes].reverse(),scene.registry).nodes.map(n=>[n.id,n.x,n.y]));
 }
});
test('curated scattered papers occupy three extended arms rather than an equal-radius ring',()=>{
 const points=Array.from({length:31},(_,i)=>g.peripheralArm(i,31,670)),radii=points.map(p=>Math.hypot(p.x,p.y));
 assert.ok(Math.max(...radii)-Math.min(...radii)>180);assert.ok(Math.min(...radii)>670);
 assert.deepEqual(points,Array.from({length:31},(_,i)=>g.peripheralArm(i,31,670)));
 const scene=g.layout([...['C1','C2','C3','C4'].map(k=>note(k,[k])),...Array.from({length:20},(_,i)=>note('cross'+i,['C1','C2','C3','C4']))],null,tax);
 assert.ok(scene.nodes.every(n=>Math.hypot(n.x,n.y)>59.9));
});
test('stellar forms preserve content shape, explicit format, rejection and age channels',()=>{
 const make=(types,form=[])=>{const n=note('typed',['C2']);n.classification.facets={paper_type:types.map(value=>({value})),publication_format:form.map(value=>({value}))};return n;};
 for(const [label,shape] of [['Letter','comet'],['会议摘要','protostar-abstract'],['会议论文','protostar-paper'],['会议纪要','protostar-paper'],['方法论文','ring-star'],['学位论文','corona'],['述评','eccentric-star']])assert.equal(g.stellarType(make([label])),shape);
 const review=make(['综述'],['Letter']);assert.deepEqual(g.stellarProfile(review),{shape:'pulsar',form:'letter',status:null});
 const research=make(['原始研究'],['conference paper']);assert.equal(g.stellarProfile(research).form,'conference-paper');
 const corrected=make(['勘误']);assert.equal(g.stellarProfile(corrected).status,'correction');assert.equal(g.stellarType(corrected),'star');
 review.state={human:{publication_format:['Thesis']},rejected:{publication_format:['Letter']}};assert.equal(g.stellarProfile(review).form,'thesis');assert.equal(g.stellarType(review),'pulsar');
 assert.deepEqual(g.stellarColor({...research,year:2019},2026),g.stellarColor({...review,year:2019},2026));
 const unknown=make([]);unknown.title='Letter about a review';assert.equal(g.stellarType(unknown),'star');
});
test('common papers follow distinct citation neighbourhoods without gaining membership',()=>{
 const classified=['C1','C2','C3','C4'].map(k=>({...note(k,[k]),doi:k}));
 classified.push({...note('C1b',['C1']),doi:'C1b'},{...note('C2b',['C2']),doi:'C2b'});
 const linked={...note('linked',[],'common'),references:['C1','C1b']};
 const shared={...note('shared',[],'common'),references:['C1','C1b','C2','C2b']};
 const neutral={...note('neutral',[],'common'),references:['C3']};neutral.state.relations=[{target:'C3',kind:'manual'}];
 const notes=[...classified,linked,shared,neutral],scene=g.layout(notes,null,tax),byId=id=>scene.nodes.find(n=>n.id===id),home=scene.centers.find(c=>c.key==='C1');
 assert.deepEqual(byId('linked').memberships,[]);
 assert.equal(byId('linked').commonRegion,'C1');
 assert.ok(byId('linked').x*home.x+byId('linked').y*home.y>0);
 assert.equal(byId('shared').commonRegion,'C1|C2');
 assert.equal(byId('neutral').commonRegion,g.COMMON);
 assert.equal(scene.centers.length,4);
 assert.ok(g.insideCommonNebula(scene.commonCloud,0,-160));
 assert.ok(!g.insideCommonNebula(scene.commonCloud,0,300));
 assert.equal(g.layout(classified,null,tax).commonCloud,null);
 assert.deepEqual(g.layout([...notes].reverse(),null,tax).commonCloud,scene.commonCloud);
});
test('common-cloud junction requires distinct citation evidence and gains depth with more support',()=>{
 const common=Array.from({length:8},(_,i)=>({...note('common-'+i,[],'common'),doi:'10.42/common-'+i}));
 const background=['C3','C1','C2','C4'].flatMap(k=>Array.from({length:21},(_,i)=>note(k+i,[k])));
 const run=references=>{
  const probe={...note('probe',['C1']),references};
  probe.state.relations=[{target:common[1].id,kind:'manual'}];
  const scene=g.layout([probe,...common,...background],null,tax),star=scene.nodes.find(p=>p.id==='probe'),cloud=scene.commonCloud;
  assert.deepEqual(star.memberships,['C1']);
  for(const p of scene.nodes.filter(p=>p.id!=='probe'&&p.visualMemberships.length===1))assert.ok(Math.hypot(p.x/cloud.rx,p.y/cloud.ry)>=.81-1e-8);
  return {r:Math.hypot(star.x,star.y),depth:Math.hypot(star.x/cloud.rx,star.y/cloud.ry)};
 };
 const weak=run(Array(4).fill(common[0].doi)),moderate=run(common.slice(0,2).map(p=>p.doi)),strong=run(common.slice(0,6).map(p=>p.doi));
 assert.ok(weak.depth>=.81);
 assert.ok(weak.r>moderate.r&&moderate.r>strong.r);
 assert.ok(strong.depth<.81);
});
test('broad papers can sit in the foundation without becoming common or pulling route clouds',()=>{
 const review=(id,keys)=>note(id,keys,'assigned',{facets:{paper_type:[{value:'综述'}]}});
 const notes=[...['C1','C2','C3','C4'].map(k=>note(k,[k])),review('broad',['C3','C2','C4']),review('two',['C3','C2']),note('experiment',['C3','C1','C2','C4'])];
 const scene=g.layout(notes,null,tax),byId=id=>scene.nodes.find(n=>n.id===id);
 for(const id of ['broad','experiment']){
  const paper=byId(id);assert.ok(paper.foundationBridge&&g.insideCommonNebula(scene.commonCloud,paper.x,paper.y));
  assert.ok(!paper.commonRegion&&g.disposition(paper)==='assigned');
  assert.deepEqual(paper.memberships,g.groupKeys(notes.find(n=>n.id===id),tax));
 }
 assert.equal(g.stellarType(byId('broad')),'pulsar');
 const pair=byId('two'),junction=g.bridgeJunction(scene.centers.filter(c=>pair.memberships.includes(c.key)));
 assert.ok(!pair.foundationBridge&&Math.hypot(pair.x-junction.x,pair.y-junction.y)<123);
 for(const c of scene.centers)assert.ok(!c.satellites.length);
});
test('occupied domains gain space while sparse domains stay closer and slot angles stay fixed',()=>{
 const sample=(counts,base=28)=>['C3','C1','C2','C4'].flatMap((k,i)=>Array.from({length:counts[i]},(_,j)=>note(k+j,[k]))).concat(Array.from({length:base},(_,i)=>note('common'+i,[],'common')));
 const thin=g.layout(sample([57,54,55,13]),null,tax),heavy=g.layout(sample([57,125,55,13]),thin.registry,tax),r=c=>Math.hypot(c.x,c.y);
 const get=(scene,key)=>scene.centers.find(c=>c.key===key),green=get(thin,'C1'),greenHeavy=get(heavy,'C1');
 assert.ok(r(green)>350&&r(green)<390);
 assert.ok(r(get(thin,'C4'))+15<r(green));
 assert.ok(r(greenHeavy)>r(green)+30);
 assert.ok(r(get(heavy,'C4'))<=r(get(thin,'C4'))+10);
 assert.ok(Math.abs(Math.atan2(green.y,green.x)-Math.atan2(greenHeavy.y,greenHeavy.x))<.0001);
 const p={x:green.nebula.x,y:green.nebula.y};assert.ok(r(p)<r(green));
 const denseBase=g.layout(sample([57,54,55,13],75),thin.registry,tax);
 assert.ok(r(get(denseBase,'C1'))>r(green));
 assert.deepEqual(heavy.registry,thin.registry);
});
test('spaced domains keep an inner fringe, uneven gaps and clouds centered on their own stars',()=>{
 const notes=['C3','C1','C2','C4'].flatMap((key,i)=>Array.from({length:[57,54,55,13][i]},(_,j)=>note('paper-'+key+j,[key]))).concat(Array.from({length:28},(_,i)=>note('common'+i,[],'common')));
 const scene=g.layout(notes,null,tax),{rx,ry}=scene.commonCloud;
 for(const key of ['C3','C1','C4']){
  const c=scene.centers.find(c=>c.key===key),r=Math.hypot(c.x,c.y),stars=scene.nodes.filter(n=>n.g===c);
  const gaps=stars.map(n=>Math.hypot(n.x/rx,n.y/ry)).sort((a,b)=>a-b);
  assert.ok(gaps[0]>=.81-1e-8,'unsupported stars must stay outside the foundation core');
  assert.ok(gaps[2]<1.08,'the inner fringe still meets the diffuse base');
  assert.ok(gaps[Math.floor(gaps.length/2)]>1.03,'the bulk of the domain has space of its own');
  assert.ok(Math.hypot(c.nebula.x,c.nebula.y)<r);
  assert.deepEqual(c.nebula,g.nebulaFootprint(c,scene.nodes));
 }
 const green=scene.nodes.filter(n=>n.g?.key==='C1'),ds=green.map(p=>Math.min(...green.filter(q=>q!==p).map(q=>Math.hypot(p.x-q.x,p.y-q.y)))).sort((a,b)=>a-b);
 assert.ok(ds[43]>ds[10]*1.3,'cluster should have tight pockets and loose gaps');
 assert.deepEqual(g.layout([...notes].reverse(),scene.registry,tax).nodes.map(n=>[n.id,n.x,n.y]),scene.nodes.map(n=>[n.id,n.x,n.y]));
});

test('review pocket is distinct, close to the occupied domains and never a formal slot',()=>{
 const keys=['C1','C2','C3','C4'];
 const notes=keys.flatMap((k,i)=>Array.from({length:[32,47,37,16][i]},(_,j)=>note(k+'-'+j,[k])));
 const base=g.layout(notes,null,tax);
 const pending=Array.from({length:14},(_,i)=>note('unresolved-'+i,[],'needs_source_check'));
 const scene=g.layout([...notes,...pending],base.registry,tax);
 const pocket=scene.centers.find(c=>c.visualOnly);
 const domains=scene.centers.filter(c=>!c.visualOnly);
 const rim=Math.max(...domains.map(c=>Math.hypot(c.x,c.y)));
 const separation=Math.hypot(pocket.x,pocket.y)-rim;
 assert.ok(separation>=130&&separation<205);
 assert.ok(domains.every(c=>Math.hypot(c.x-pocket.x,c.y-pocket.y)>300));
 assert.deepEqual(scene.registry,base.registry);
 assert.equal(scene.nodes.filter(n=>n.g===pocket&&!n.memberships.length).length,14);
 assert.equal(scene.edges.length,0);
 const reversed=g.layout([...pending,...notes].reverse(),base.registry,tax);
 assert.deepEqual(scene.nodes.map(n=>[n.id,n.x,n.y]),reversed.nodes.map(n=>[n.id,n.x,n.y]));
});

test('growth preserves circular order and serialized slots from four through thirty-two',()=>{
 const notes=[],previous=new Map();let registry=null;
 for(let i=1;i<=32;i++){
  notes.push({id:'n'+i,state:{human:{themes:['domain-'+i]}},classification:{schema_version:2,facets:{}}});
  if(i<4)continue;
  const scene=g.layout(notes,registry);
  registry=JSON.parse(JSON.stringify(scene.registry));
  assert.equal(scene.centers.length,i);
  const ordered=[...scene.centers].sort((a,b)=>Math.atan2(a.y,a.x)-Math.atan2(b.y,b.x));
  const old=ordered.map(c=>c.key).filter(k=>previous.has(k));
  const start=old.indexOf(previous.keys().next().value);
  assert.deepEqual([...old.slice(start),...old.slice(0,start)],[...previous.keys()]);
  previous.clear();
  for(const c of ordered){
   for(const [x,y] of previous.values())assert.ok(Math.hypot(x-c.x,y-c.y)>250);
   previous.set(c.key,[c.x,c.y]);
  }
  assert.deepEqual(JSON.stringify(g.registryFor([...notes].reverse(),registry)),JSON.stringify(registry));
 }
 const invalid=structuredClone(registry);invalid.slots['domain-1'].anchor.x=null;
 assert.throws(()=>g.slots.validate(invalid),/坐标/);
});

test('the new cloud follows its shared papers and reclaims its location after retirement',()=>{
 const core=['A','B','C','D'].map(k=>note(k,[k])),initial=g.layout(core);
 for(const parent of core){
  const all=[...core,note('extra',['E']),note('shared',[parent.id,'E'])];
  const next=g.layout(all,initial.registry),extra=next.centers.find(c=>c.key==='E');
  const d=c=>Math.hypot(extra.x-c.x,extra.y-c.y);
  assert.equal([...initial.centers].sort((a,b)=>d(a)-d(b))[0].key,parent.id);
  const retired=g.layout(core,next.registry);
  assert.deepEqual(g.layout(all,retired.registry).registry.slots.E.anchor,next.registry.slots.E.anchor);
 }
});
test('the shared cloud expands with the ring while citation evidence pulls papers inward',()=>{
 const base=Array.from({length:36},(_,i)=>({...note('base'+i,[],'common'),doi:'10.1000/base'+i}));
 const notes=[...base];let previous=null,rx=0;
 for(let i=1;i<=12;i++){
  for(let j=0;j<14;j++)notes.push({...note(i+'-'+j,['K'+i]),references:j%3===0?base.slice(0,6).map(p=>p.doi):[]});
  if(i<4)continue;
  const scene=g.layout(notes,previous);previous=scene.registry;
  assert.ok(scene.commonCloud.rx>rx);rx=scene.commonCloud.rx;
  const radius=p=>Math.hypot(p.x,p.y),radii=scene.centers.map(radius);
  assert.ok(Math.max(...radii)<710);
  assert.ok(Math.max(...radii)/Math.min(...radii)<1.15);
  assert.ok(scene.centers.every(c=>radius(c)>rx));
  const mean=linked=>{
   const set=scene.nodes.filter(n=>n.memberships.length&&Boolean(n.references.length)===linked);
   return set.reduce((s,n)=>s+radius(n),0)/set.length;
  };
  assert.ok(mean(true)<mean(false));
  assert.ok(scene.nodes.filter(n=>n.commonRegion).every(n=>g.insideCommonNebula(scene.commonCloud,n.x,n.y)));
 }
});
test('old distant anchors supply bearings without forcing remote clusters or rewriting slots',()=>{
 const notes=Array.from({length:8},(_,i)=>note('old'+i,['K'+i]));
 const reg=JSON.parse(JSON.stringify(g.layout(notes).registry));
 const slot=reg.slots.K0;slot.anchor={x:980,y:0};
 const scene=g.layout(notes,reg);
 assert.ok(Math.max(...scene.centers.map(c=>Math.hypot(c.x,c.y)))<500);
 assert.equal(JSON.stringify(scene.registry),JSON.stringify(reg));
});
test('small clouds grow gradually with membership, independently of the cluster name',()=>{
 for(const key of ['C1','C4']){
  let area=0,opacity=0;
  for(const count of [1,3,9,20,42,80]){
   const papers=Array.from({length:count},(_,i)=>note('cloud'+i,[key]));
   const c=g.layout(papers,null,tax).centers[0].nebula;
   assert.equal(c.count,count);
   assert.ok(c.width*c.height>area&&c.opacity>opacity&&c.opacity<=1);
   assert.ok(c.width<=470&&c.height<=340);
   area=c.width*c.height;opacity=c.opacity;
  }
 }
});
test('moving arcs thin out for small collections and low zoom',()=>{
 const sky=require('../plugin/nebulib-sky').makeSky({});
 function arcs(n,w){
  let trails=0;
  const ctx=new Proxy({stroke(){assert.ok(this.globalAlpha>=0&&this.globalAlpha<=1);trails++;}},
   {get:(o,k)=>o[k]??(()=>{})});
  sky.stream(ctx,'cluster','#ca8cfa',{x:0,y:0},w,w*.65,0,3456,false,.94,n);
  return trails;
 }
 assert.equal(arcs(3,360),0);
 assert.equal(arcs(60,40),0);
 assert.ok(arcs(9,240)>0&&arcs(9,240)<arcs(60,240));
 assert.ok(arcs(60,105)<arcs(60,240));
 assert.ok(arcs(200,360)<=72);
});
