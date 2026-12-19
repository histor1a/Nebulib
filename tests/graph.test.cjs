const test = require('node:test');
const assert = require('node:assert/strict');
const {layout,relations,brightness,yearTargets,values}=require('../plugin/nebulib-graph');
const note=(id,collection,year,extra={})=>({id,collection,year,title:id,doi:'10.1/'+id,references:[],state:{human:{},auto:{},rejected:{},memos:[]},...extra});
test('a reference shared across partitions moves toward their actual intersection',()=>{
 const scene=layout([note('old','00 Overview',1982),note('a','01.1 A',2024,{references:['10.1/old','10.1/old']}),note('b','02.1 B',2025,{references:['https://doi.org/10.1/old']})]);
 const old=scene.nodes.find(n=>n.id==='old'),sources=scene.centers.filter(g=>['01','02'].includes(g.key));
 assert.equal(old.pillar,true);assert.equal(old.incoming,2);assert.deepEqual(old.bridgeGroups,['01','02']);
 const center={x:(sources[0].x+sources[1].x)/2,y:(sources[0].y+sources[1].y)/2};
 assert.ok(Math.hypot(old.x-center.x,old.y-center.y)<Math.max(1,Math.hypot(old.home.x-center.x,old.home.y-center.y)));
});
test('age, a manual relation, and repeated references do not invent a pillar',()=>{
 const notes=[note('old','00 Overview',1982),note('a','01.1 A',2024,{references:['10.1/old','10.1/old']}),note('b','02.1 B',2025)];
 notes[2].state.relations=[{target:'old',label:'similar method'}];
 const scene=layout(notes),old=scene.nodes.find(n=>n.id==='old');assert.equal(old.pillar,false);assert.equal(old.incoming,1);assert.equal(scene.edges.length,2);
 assert.equal(relations([note('a','00 Overview',1982),note('b','01.1 A',2025)]).length,0);
});
test('layout is stable and publication age never collapses regions inward',()=>{
 const notes=[note('a','01.1 A',1982),note('b','02.1 B',2025)],a=layout(notes),b=layout([...notes].reverse());
 assert.deepEqual(a.nodes.map(n=>[n.id,n.x,n.y]),b.nodes.map(n=>[n.id,n.x,n.y]));
 const old=layout([note('same','01.1 A',1982),note('max','02.1 B',2025)]).nodes.find(n=>n.id==='same');
 const young=layout([note('same','01.1 A',2025),note('min','02.1 B',1982)]).nodes.find(n=>n.id==='same');
 assert.deepEqual([old.x,old.y],[young.x,young.y]);
});
test('year lens forms concentric rings, clears without changing base geometry',()=>{
 const scene=layout([note('a','01.1 A',1982),note('b','01.2 B',2025),note('c','02.1 C',2025)]),before=scene.nodes.map(n=>[n.x,n.y]);
 const projected=yearTargets(scene,new Set([1982,2025]));
 assert.equal(projected.get('b').radius,projected.get('c').radius);assert.ok(projected.get('a').radius<projected.get('b').radius);
 for(const p of projected.values())assert.ok(Math.abs(Math.hypot(p.x,p.y)-p.radius)<.001);
 assert.equal(yearTargets(scene,new Set()).size,0);assert.deepEqual(scene.nodes.map(n=>[n.x,n.y]),before);
 assert.ok(brightness(scene.nodes[0],1982,2025)<brightness(scene.nodes[1],1982,2025));
});
test('missing dates remain finite and human rejections suppress automatic labels',()=>{
 const n=note('x','Other',''),scene=layout([n]);assert.equal(scene.min,null);assert.ok(Number.isFinite(scene.nodes[0].x));assert.ok(Number.isFinite(brightness(n,null,null)));
 n.state.auto.topics=[{value:'ice'}];n.state.rejected.topics=['ice'];assert.deepEqual(values(n,'topics'),[]);
});

test('derived citations require extraction evidence and enter the real graph',()=>{
 const a=note('a','00 Review',2022),b=note('b','01 Physics',2005);
 a.state.enrichment={references:[{doi:b.doi}]};assert.equal(relations([a,b]).length,0);
 Object.assign(a.state.enrichment.references[0],{evidence:'[24] Target title',source:'fulltext/a.md',source_sha256:'abc',method:'exact_doi_in_bibliography'});
 assert.equal(relations([a,b]).length,1);assert.equal(relations([a,b])[0].kind,'citation');
});


test('publication age reaches orange-red within decades, retains neutral unknowns and ignores domain',()=>{
 const {stellarColor}=require('../plugin/nebulib-graph');
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const fresh=rgb(stellarColor({year:2026},2026).halo);
 const old=stellarColor({year:1991},2026),rgbOld=rgb(old.halo),core=rgb(old.core);
 assert.ok(fresh[2]>fresh[0]);
 assert.ok(rgbOld[0]>rgbOld[1]*2 && rgbOld[0]>rgbOld[2]*2);
 assert.ok(core[0]>core[2]*1.8);
 assert.deepEqual(stellarColor({year:1991,memberships:['V']},2026),old);
 assert.deepEqual(stellarColor({year:2027},2026),stellarColor({year:null},2026));
 assert.deepEqual(stellarColor({year:1800},2026),stellarColor({year:1900},2026));
});
