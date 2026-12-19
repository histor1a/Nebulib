require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test');
const assert=require('node:assert/strict');
const {sourceCaretOffset}=require('../plugin/nebulib-ui');
test('click inside formatted text maps to the exact Markdown character',()=>{
 const source='## 方法\n\n采用 **示例方法** 后检测。';
 assert.equal(sourceCaretOffset(source,'示例方法',2,'方法采用 ',' 后检测。'),source.indexOf('示例方法')+2);
});
test('repeated text resolves through its surrounding paragraph',()=>{
 const source='第一组 **相同结果** 后继续观察。\n\n第二组 **相同结果** 后停止实验。';
 assert.equal(sourceCaretOffset(source,'相同结果',3,'第一组相同结果后继续观察。第二组 ',' 后停止实验。'),source.lastIndexOf('相同结果')+3);
});
test('rendered whitespace maps through CRLF without moving the caret',()=>{
 const source='## 标题\r\n\r\nfirst\r\nsecond word';
 assert.equal(sourceCaretOffset(source,'first second word',9,'标题',''),source.indexOf('second')+3);
});
const {constellationDirectory}=require('../plugin/nebulib-ui');
test('branch directory preserves unmapped papers and multi-branch membership without guessing',()=>{
 const scene={nodes:[{id:'a',visualMemberships:['S']},{id:'b',visualMemberships:['S']},{id:'c',visualMemberships:['F']}]};
 const catalog={groups:[{id:'S.iso',parent:'S',members:['a']},{id:'S.organ',parent:'S',members:['a']},{id:'F.ice',parent:'F',members:['c']}]};
 const before=JSON.stringify([scene,catalog]),directory=constellationDirectory(scene,catalog,'S');
 assert.deepEqual(directory.map(g=>[g.id,g.members]),[['S.iso',['a']],['S.organ',['a']],['S.unmapped',['b']]]);
 assert.equal(JSON.stringify([scene,catalog]),before);
 assert.deepEqual(constellationDirectory(scene,catalog,'V'),[]);
});
const {stellarEmphasis}=require('../plugin/nebulib-ui');
test('pillar toggle removes passive cross-domain emphasis while retaining genuine membership and active selection',()=>{
 const n={id:'pillar',pillar:true,visualMemberships:['S'],memberships:['S'],bridgeGroups:['N','S','F','V'],classification:{schema_version:3,facets:{paper_type:[{value:'原始研究'}]}}},before=JSON.stringify(n);
 const on=stellarEmphasis(n,{group:'N',lum:.85}),off=stellarEmphasis(n,{pillarGlow:false,group:'N',lum:.85});
 assert.equal(on.member,true);assert.equal(off.member,false);assert.ok(off.core<on.core);assert.ok(off.halo<on.halo);
 assert.equal(stellarEmphasis(n,{pillarGlow:false,group:'S'}).member,true);
 assert.deepEqual(stellarEmphasis(n,{pillarGlow:false,active:true}),stellarEmphasis(n,{pillarGlow:true,active:true}));
 assert.equal(JSON.stringify(n),before);
});

test('the nucleus uses the configured galaxy name as plain text, with a taxonomy or product fallback',()=>{
 const {galaxyName}=require('../plugin/nebulib-ui');
 const taxonomy={research_topic:'Astronomy'};
 assert.equal(galaxyName({research_topic:'  Stars & "Dust" <1>  ',taxonomy}),'Stars & "Dust" <1>');
 assert.equal(galaxyName({research_topic:'  ',taxonomy}),'Astronomy');
 assert.equal(galaxyName({}),'Nebulib');
 assert.equal(galaxyName({research_topic:42,taxonomy:{research_topic:null}}),'Nebulib');
});

test('recent crosses track ten distinct admissions regardless of year or brightness',()=>{
 const {recentIds}=require('../plugin/nebulib-ui');
 const notes=Array.from({length:12},(_,i)=>({id:String(i),addedAt:i+1,year:2026-i}));
 notes.push({id:'unknown',year:2099},{id:'0',addedAt:500});
 assert.deepEqual([...recentIds(notes)],['11','10','9','8','7','6','5','4','3','2']);
 assert.deepEqual([...recentIds([{id:'B',addedAt:5},{id:'A',addedAt:5},{id:'C',addedAt:5,fileCreated:1}])],['C','A','B']);
});

test('classification evidence shows each verified excerpt once and escapes embedded markup',()=>{
 const {classificationEvidence}=require('../plugin/nebulib-ui');
 const quote='A <study> & its data';
 const c={reviewed:{fulltext_checks:[{line:19,quote}],literal_excerpt_support:[quote,'Other evidence']},
          facets:{paper_type:[{value:'Test',evidence:quote}]}};
 const result=classificationEvidence(c);
 assert.match(result,/全文第 19 行/);
 assert.equal(result.split('A &lt;study&gt; &amp; its data').length,2);
 assert.match(result,/Other evidence/);
 assert.equal(classificationEvidence({...c,stale:true}),'');
 assert.equal(classificationEvidence({reviewed:{}}),'');
});
