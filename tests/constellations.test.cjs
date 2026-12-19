require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../plugin/nebulib-graph');
const paper=(id,extra={})=>({id,year:2020,classification:{schema_version:4,clusters:['A'],disposition:'assigned',source_sha256:'hash',reviewed:{}},state:{},...extra});
const member=id=>({id,source_sha256:'hash',role:'contribution',evidence_verified:true,evidence:{source:'literature/'+id+'.md',quote:'explicit study'}});
const catalog=ids=>({schema_version:1,branches:[{id:'A.sub1',parent:'A',label:'Branch One',definition:'definition',include:'include',exclude:'exclude',members:ids.map(member)}]});
test('constellation tree is sparse, connected and deterministic; no positions or citations change',()=>{
 const notes=['a','b','c','d','e'].map(id=>paper(id)),scene=g.layout(notes),before=JSON.stringify(scene),c=catalog(notes.map(n=>n.id));
 const tree=g.constellationScene(scene,c).groups[0];assert.equal(tree.edges.length,4);assert.equal(scene.edges.length,0);assert.equal(JSON.stringify(scene),before);
 assert.deepEqual(g.constellationScene(g.layout([...notes].reverse()),catalog(['e','b','a','d','c'])).groups[0].edges,tree.edges);
 const seen=new Set(['a']);for(let i=0;i<5;i++)for(const e of tree.edges)if(seen.has(e.from)||seen.has(e.to)){seen.add(e.from);seen.add(e.to);}assert.equal(seen.size,5);
 assert.equal(g.constellationScene(g.layout([...notes,paper('f')]),catalog(['a','b','c','d','e','f'])).groups[0].edges.length,5);
});
test('stale, unverified, rejected and wrong-parent members are excluded without guessing',()=>{
 const notes=['a','b','c','d','e','f'].map(id=>paper(id));notes[1].classification.stale=true;notes[2].classification.clusters=['B'];notes[3].state={rejected:{constellations:['A.sub1']}};
 const c=catalog(notes.map(n=>n.id));c.branches[0].members[4].source_sha256='old';c.branches[0].members[5].evidence_verified=false;
 const result=g.constellationScene(g.layout(notes),c);assert.deepEqual(result.groups[0].members,['a']);assert.equal(result.groups[0].rejected.length,5);assert.equal(result.issues.length,1);
 assert.equal(g.constellationScene(g.layout(notes),{schema_version:99}).groups.length,0);
});
test('reviews record coverage separately from contribution skeletons and keep one node',()=>{
 const review=paper('review');review.classification.clusters=['A','B'];review.classification.facets={paper_type:[{value:'综述'}]};
 const notes=[paper('a'),paper('b'),review],scene=g.layout(notes),c=catalog(['a','b','review']);let result=g.constellationScene(scene,c);
 assert.deepEqual(result.groups[0].members,['a','b']);assert.equal(result.groups[0].edges.length,1);
 c.branches[0].members.at(-1).role='coverage';result=g.constellationScene(scene,c);assert.deepEqual(result.groups[0].coverage,['review']);
 const n=scene.nodes.find(n=>n.id==='review');assert.deepEqual(n.memberships,['A','B']);assert.deepEqual(n.visualMemberships,[]);assert.equal(n.pillar,false);assert.equal(scene.nodes.length,3);assert.equal(scene.edges.length,0);
});
test('unknown branches are never inferred from tags and malformed entries cannot crash',()=>{
 const n=paper('a',{source_tags:['Branch One']});assert.equal(g.constellationScene(g.layout([n]),null).groups.length,0);
 const c=catalog(['a']);c.branches[0].members.push(null);assert.equal(g.constellationScene(g.layout([n]),c).groups[0].rejected.length,1);
 c.branches.push({...c.branches[0]});assert.equal(g.constellationScene(g.layout([n]),c).groups.length,1);
});
