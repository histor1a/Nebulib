require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test'),assert=require('node:assert/strict');
const {layout,values,groupKeys}=require('../plugin/nebulib-graph');
const a='Domain A',b='Domain B';
const n=(id,topics,extra={})=>({id,title:id,collection:'00 Overview & Reviews',year:2024,classification:{schema_version:2,facets:{themes:topics.map(value=>({value})),uses:[{value:'review-citation'}]}},...extra});
test('a multi-theme paper remains one node in every theme and does not invent citations',()=>{
 const scene=layout([n('one',[a,b])]);assert.equal(scene.nodes.length,1);assert.equal(scene.centers.length,2);
 assert.deepEqual(scene.centers.map(g=>g.count),[1,1]);assert.equal(scene.edges.length,0);assert.equal(scene.nodes[0].pillar,false);
 assert.ok(scene.nodes[0].memberships.includes(a));assert.ok(scene.nodes[0].memberships.includes(b));
 assert.ok(!scene.centers.some(g=>/综述|总览|引用|Overview/.test(g.label)));
});
test('human rejection suppresses migrated labels and manual themes take priority',()=>{
 const note=n('one',[a,b],{state:{rejected:{themes:[a]}}});assert.deepEqual(groupKeys(note),[b]);
 note.state={human:{themes:[a]},rejected:{themes:[b]}};assert.deepEqual(groupKeys(note),[a]);
 note.state={rejected:{themes:[a,b]}};assert.deepEqual(groupKeys(note),['待确认主题']);
 assert.deepEqual(values(note,'uses'),['review-citation']);
});
test('one citing paper with two themes cannot create a shared-reference pillar',()=>{
 const scene=layout([n('one',[a,b],{references:['10.1/target']}),n('target',[a],{doi:'10.1/target'})]);
 const target=scene.nodes.find(n=>n.id==='target');assert.equal(target.incoming,1);assert.equal(target.pillar,false);
});
test('theme labels do not replace actual citations and unknown records remain visible',()=>{
 const scene=layout([n('one',[a],{references:['10.1/target']}),n('two',[b],{references:['10.1/target']}),n('target',[],{doi:'10.1/target'})]);
 assert.equal(scene.nodes.find(n=>n.id==='target').pillar,true);assert.ok(scene.centers.some(g=>g.key==='待确认主题'));
});

test('dense multi-theme intersections retain readable spacing and deterministic positions',()=>{
 const topics=['Domain A','Domain B','Domain C','Domain D','Domain E','Domain F'];
 const notes=Array.from({length:120},(_,i)=>n('paper-'+i,topics,{doi:'10.1/'+i,references:Array.from({length:20},(_,j)=>'10.1/'+j)}));
 const scene=layout(notes);
 assert.equal(scene.nodes.length,120);assert.equal(scene.edges.length,2380);
 for(let i=0;i<scene.nodes.length;i++)for(let j=i+1;j<scene.nodes.length;j++)assert.ok(Math.hypot(scene.nodes[i].x-scene.nodes[j].x,scene.nodes[i].y-scene.nodes[j].y)>19.5);
 assert.deepEqual(scene.nodes.map(p=>[p.id,p.g.key,p.x,p.y]),layout(notes.slice().reverse()).nodes.map(p=>[p.id,p.g.key,p.x,p.y]));
});

test('label filters keep facet semantics, combine selections and never modify positions',()=>{
 const {matchesTags,filterOptions}=require('../plugin/nebulib-graph'),one=n('one',[a,b],{source_tags:['recommended'],state:{human:{paper_type:['综述'],teams:['Team Alpha']}}}),two=n('two',[b],{state:{human:{paper_type:['原始研究'],teams:['Team Beta']}}}),notes=[one,two],scene=layout(notes),before=scene.nodes.map(p=>[p.id,p.x,p.y]);
 assert.equal(matchesTags(one,[{field:'paper_type',value:'综述'},{field:'teams',value:'Team Alpha'}]),true);
 assert.equal(matchesTags(two,[{field:'paper_type',value:'综述'},{field:'teams',value:'Team Alpha'}]),false);
 assert.equal(matchesTags(two,[{field:'paper_type',value:'综述'},{field:'paper_type',value:'原始研究'}]),true);
 assert.equal(matchesTags(one,[{field:'tags',value:'recommended'}]),true);
 assert.deepEqual(filterOptions(notes,'themes').map(o=>o.count).sort(),[1,2]);
 assert.deepEqual(scene.nodes.map(p=>[p.id,p.x,p.y]),before);
});

test('new regions preserve colour and slot identity while anchors reflow',()=>{
 const first=layout([n('one',[a,b])]),next=layout([n('one',[a,b]),n('two',[],{state:{human:{themes:['New Domain']}}})],first.registry);
 for(const g of first.centers){const match=next.centers.find(c=>c.key===g.key);assert.equal(g.color,match.color);assert.deepEqual(first.registry.slots[g.key],next.registry.slots[g.key]);assert.ok(Math.hypot(match.x,match.y)<Math.hypot(g.x,g.y)+.001);}
});

test('nebula footprints track display members while retaining all classification memberships',()=>{
 const first=layout([n('one',[a])]),next=layout(Array.from({length:30},(_,i)=>n('paper-'+i,[a])));
 assert.equal(first.centers[0].nebula.count,1);assert.equal(next.centers[0].nebula.count,30);
 assert.notDeepEqual(first.centers[0].nebula,next.centers[0].nebula);
 for(const g of next.centers)for(const k of ['x','y','width','height','rotation'])assert.ok(Number.isFinite(g.nebula[k]));
});

test('a dual-theme star sits in the intersection and contributes to both nebulae',()=>{
 const scene=layout([n('shared',[a,b]),n('only-a',[a]),n('only-b',[b])]),star=scene.nodes.find(p=>p.id==='shared'),[ga,gb]=scene.centers;
 const midpoint={x:(ga.x+gb.x)/2,y:(ga.y+gb.y)/2},gap=Math.hypot(ga.x-gb.x,ga.y-gb.y);
 assert.deepEqual(star.home,require('../plugin/nebulib-graph').bridgeJunction([ga,gb]));
 assert.ok(Math.hypot(star.x-midpoint.x,star.y-midpoint.y)<gap*.3);
 assert.deepEqual(scene.centers.map(g=>g.nebula.count),[2,2]);
 assert.equal(scene.edges.length,0);
});

test('shared papers keep registered regions stable without making citation edges',()=>{
 const base=Array.from({length:12},(_,i)=>n('a'+i,[a])).concat(Array.from({length:12},(_,i)=>n('b'+i,[b])));
 const unrelated=layout(base),overlap=layout(base.concat(Array.from({length:20},(_,i)=>n('shared'+i,[a,b]))),unrelated.registry);
 const gap=s=>Math.hypot(s.centers[0].x-s.centers[1].x,s.centers[0].y-s.centers[1].y);
 assert.equal(gap(overlap),gap(unrelated));assert.equal(overlap.edges.length,0);
});

test('overlap members cannot stretch every nebula into one merged envelope',()=>{
 const topics=['Domain A','Domain B','Domain C','Domain D','Domain E','Domain F'],scene=layout(Array.from({length:40},(_,i)=>n('multi-'+i,topics)).concat(topics.map((t,i)=>n('core-'+i,[t]))));
 for(const g of scene.centers){assert.ok(g.nebula.width<=470);assert.ok(g.nebula.height<=340);assert.ok(Math.hypot(g.nebula.x-g.x,g.nebula.y-g.y)<90);}
});

test('semantic neighbourhoods keep a range of gaps rather than a preferred uniform spacing',()=>{
 const scene=layout(Array.from({length:30},(_,i)=>n('paper-'+i,[a]))),ds=scene.nodes.map(p=>Math.min(...scene.nodes.filter(q=>q!==p).map(q=>Math.hypot(p.x-q.x,p.y-q.y)))).sort((a,b)=>a-b);
 assert.ok(ds[22]>ds[7]*1.15);
});

test('manual tags reclassify only configured mapped tags and respect human removal',()=>{
 const {tagValues,filterOptions,matchesTags}=require('../plugin/nebulib-graph');
 const mapped='priority-read', custom='deep-dive', tax={schema_version:1,clusters:[],mapped_manual_tags:[mapped]};
 const note={source_tags:[mapped,'literature-note'],state:{human:{manual_tags:[mapped,custom]},auto:{manual_tags:[{value:'auto-suggestion'}]}}};
 assert.deepEqual(tagValues(note,'manual_tags',tax),[mapped,custom]);
 assert.deepEqual(tagValues(note,'tags',tax),['literature-note']);
 assert.deepEqual(filterOptions([note],'manual_tags',tax).find(x=>x.value===mapped),{value:mapped,count:1});
 assert.equal(matchesTags(note,[{field:'manual_tags',value:mapped}],tax),true);
 note.state.rejected={manual_tags:[mapped]};
 assert.deepEqual(tagValues(note,'manual_tags',tax),[custom]);
 assert.equal(matchesTags(note,[{field:'manual_tags',value:mapped}],tax),false);
});

test('tag overlay connects each selected label without crossing into other labels',()=>{
 const {tagEdges}=require('../plugin/nebulib-graph');
 const make=(id,x,source_tags)=>({id,x,y:0,source_tags});
 const notes=[make('a',0,['blue']),make('b',1,['blue']),make('c',5,['blue']),make('d',6,['amber']),make('e',7,['amber']),make('f',8,['other'])];
 const filters=[{field:'tags',value:'blue'},{field:'tags',value:'amber'}];
 const expected=[{from:'a',to:'b'},{from:'b',to:'c'},{from:'d',to:'e'}];
 assert.deepEqual(tagEdges(notes,filters),expected);
 assert.deepEqual(tagEdges(notes.slice().reverse(),filters),expected);
 assert.deepEqual(tagEdges(notes,[]),[]);
});
