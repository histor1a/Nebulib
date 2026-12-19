require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test'),assert=require('node:assert/strict');
const {reconcile,validate,point}=require('../plugin/nebulib-slots');
const graph=require('../plugin/nebulib-graph');
test('4 to 5 to 12 classes preserve occupied slots, retirement and restart',()=>{
 const first=reconcile(['A','B','C','D']),five=reconcile(['E','D','C','B','A'],first),twelve=reconcile('ABCDEFGHIJKL'.split(''),five);
 for(const id of Object.keys(first.slots))assert.deepEqual(first.slots[id],twelve.slots[id]);
 const retired=reconcile(['A','B'],twelve);assert.equal(retired.slots.C.status,'retired');
 const restored=reconcile('ABCDEFGHIJKL'.split('').reverse(),JSON.parse(JSON.stringify(retired)));
 assert.deepEqual(restored.slots,twelve.slots);assert.equal(new Set(Object.values(restored.slots).map(s=>s.q+','+s.r)).size,12);
 assert.deepEqual(reconcile(['A','B','C','D']),first);
});
test('split inheritance is explicit and leaves unrelated regions fixed',()=>{
 const before=reconcile(['parent','other']);
 const after=reconcile(['child1','child2','child3','other'],before,{parents:{child1:'parent',child2:'parent',child3:'parent'},inherit:{parent:'child1'}});
 assert.deepEqual(point(after.slots.child1),point(before.slots.parent));assert.deepEqual(after.slots.other,before.slots.other);
 for(const id of ['child2','child3'])assert.ok(Math.hypot(point(after.slots[id]).x-point(before.slots.parent).x,point(after.slots[id]).y-point(before.slots.parent).y)<=540*2+.001);
 assert.equal(after.lineage[0].parent,'parent');validate(after);
});
test('corrupt, overlapping and incompatible registries fail without rewriting',()=>{
 const good=reconcile(['a','b']),raw=JSON.stringify(good),bad=JSON.parse(raw);bad.slots.b={...bad.slots.a};
 assert.throws(()=>reconcile(['a'],bad),/冲突/);assert.equal(JSON.stringify(good),raw);
 assert.throws(()=>reconcile(['a'],{...good,layout_version:'future'}),/版本/);
 assert.throws(()=>reconcile(['a'],{...good,parameters:{spacing:100}}),/参数/);
});
test('new slots use real affinity but do not move existing centers',()=>{
 const before=reconcile(['a','b','c']),after=reconcile(['a','b','c','d'],before,{affinities:{'a|d':3}});
 const p=point(after.slots.d),a=point(after.slots.a);assert.ok(Math.hypot(p.x-a.x,p.y-a.y)<=540*1.01);
 for(const id of ['a','b','c'])assert.deepEqual(before.slots[id],after.slots[id]);
});
test('large registries expand world bounds and constrain every viewport corner',()=>{
 const notes=Array.from({length:32},(_,i)=>({id:'n'+i,state:{human:{themes:['group'+i]}},classification:{schema_version:2,facets:{}}})),scene=graph.layout(notes);
 assert.equal(scene.centers.length,32);assert.ok(scene.bounds.right>1400||scene.bounds.bottom>1150);
 for(const [w,h] of [[3200,700],[500,1500]])for(const x of [-1e6,1e6]){const c=graph.constrainCamera({x,y:-x,z:.01},w,h,scene.bounds);assert.ok(-w/(2*c.z)-c.x>=scene.bounds.left);assert.ok(w/(2*c.z)-c.x<=scene.bounds.right);assert.ok(-h/(2*c.z)-c.y>=scene.bounds.top);assert.ok(h/(2*c.z)-c.y<=scene.bounds.bottom);}
});

test('split plan chooses the largest child to inherit and is idempotent after restart',()=>{
 const n=(id,key)=>({id,classification:{schema_version:2,facets:{}},state:{human:{themes:[key]}}});
 const initial=graph.registryFor([n('old','parent'),n('other','other')]),notes=[n('1','childA'),n('2','childB'),n('3','childB'),n('other','other')];
 const plan={schema_version:1,id:'split-1',base_revision:initial.revision,parents:{childA:'parent',childB:'parent'}},next=graph.registryFor(notes,initial,plan);
 assert.deepEqual(point(next.slots.childB),point(initial.slots.parent));assert.deepEqual(next.slots.other,initial.slots.other);
 assert.deepEqual(graph.registryFor(notes,JSON.parse(JSON.stringify(next)),plan),next);
 assert.throws(()=>graph.registryFor(notes,initial,{...plan,base_revision:0}),/修订/);
});
