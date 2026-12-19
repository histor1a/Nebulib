require('../plugin/nebulib-i18n').set('zh');
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const graph=require('../plugin/nebulib-graph');
function fixture(http){
 const files=new Map([['literature/source.md','original source bytes']]);
 const vault={getAbstractFileByPath:path=>files.has(path)?{path}:null,createFolder:async p=>files.set(p,''),create:async(p,s)=>{assert.ok(p.startsWith('nebulib-data/'));assert.ok(!files.has(p));files.set(p,s);},process:async(f,fn)=>{assert.ok(f.path.startsWith('nebulib-data/')||f.path.startsWith('literature/'));files.set(f.path,fn(files.get(f.path)));},append:async(f,s)=>files.set(f.path,files.get(f.path)+s)};
 const module={exports:{}};
 vm.runInNewContext(fs.readFileSync(require.resolve('../plugin/main.js'),'utf8'),{module,Buffer,require:name=>name==='obsidian'?{Plugin:class{},ItemView:class{},parseYaml:JSON.parse,stringifyYaml:v=>JSON.stringify(v)+'\n'}:name==='./nebulib-i18n'?require('../plugin/nebulib-i18n'):name==='./nebulib-ui'?{}:name==='./nebulib-graph'?graph:name==='http'&&http?http:require(name)});
 const p=new module.exports();p.settings={roots:['literature'],fulltextDir:'fulltext',reportsDir:'reports',nebulibDir:'nebulib-data',mappedManualTags:[]};vault.read=async f=>files.get(f.path);p.app={vault};p.queue=Promise.resolve();
 const a='a'.repeat(24),b='b'.repeat(24);p.library=async()=>({notes:[{id:a,path:'literature/source.md'},{id:b,path:'literature/other.md'}]});
 return {p,files,a,b};
}
test('native sidecar writes preserve source bytes, revisions and audit history',async()=>{
 const {p,files,a}=fixture();await p.mutate({id:a,revision:0,action:'memo',text:'remember this',tags:['todo']});
 await assert.rejects(p.mutate({id:a,revision:0,action:'tag',field:'topics',value:'topic-a'}),/记录有变化/);
 await p.mutate({id:a,revision:1,action:'tag',field:'topics',value:'topic-a'});
 const state=p.decode(files.get('nebulib-data/'+a+'.md'));assert.equal(state.revision,2);assert.equal(state.memos[0].text,'remember this');assert.equal(files.get('literature/source.md'),'original source bytes');
 assert.equal(files.get('nebulib-data/plugin-audit.jsonl').trim().split('\n').length,2);
});
test('native verified citations require provenance and remain usable by graph engine',async()=>{
 const {p,files,a,b}=fixture();await assert.rejects(p.mutate({id:a,revision:0,action:'relation',target:b,label:'citation',kind:'citation'}),/核验依据/);
 const state=await p.mutate({id:a,revision:0,action:'relation',target:b,label:'citation',kind:'citation',evidence:'Verified reference number 12'});
 assert.equal(state.relations[0].recorded_by,'human');assert.equal(graph.relations([{id:a,state},{id:b,state:{}}])[0].kind,'citation');
 await assert.rejects(p.mutate({id:a,revision:1,action:'relation',target:a,label:'self'}),/另一篇/);
 assert.equal(files.get('literature/source.md'),'original source bytes');
});
test('explicit human note editing preserves metadata and detects concurrent edits',async()=>{
 const {p,files}=fixture(),n={path:'literature/source.md'};
 files.set(n.path,'---\ntitle: original\n---\nOld body');
 const base=await p.readDocument(n,'note');assert.equal(base.text,'Old body');
 await p.writeDocument(n,base,'New body');assert.equal(files.get(n.path),'---\ntitle: original\n---\nNew body');
 await assert.rejects(p.writeDocument(n,base,'stale'),/已变化/);
 await assert.rejects(p.readDocument({...n,fulltext_path:'nebulib-data/private.md'},'fulltext'),/路径/);
});
test('galaxy counts unique papers and their source notes across configured folders only',async()=>{
 const {p}=fixture();
 const files=['literature/a.md','literature/copy.md','literature/b.md','literature/index.md','outside/c.md'];
 p.app.vault.getMarkdownFiles=()=>files.map(path=>({path,basename:path,parent:{name:'example'}}));
 p.app.metadataCache={getFileCache:f=>({frontmatter:[{zotero_key:'AAAA0001'},{zotero_key:'AAAA0001'},{doi:'10.1000/b'},{},{zotero_key:'CCCC0003'}][files.indexOf(f.path)]})};
 p.ensureLayout=async()=>null;
 const lib=await Object.getPrototypeOf(p).library.call(p);
 assert.equal(lib.notes.length,2);
 assert.equal(lib.note_count,3);
 assert.equal(typeof p.zoteroCount,'undefined');
});
test('internal note links resolve encoded paths and headings without accepting external protocols',()=>{
 const {p}=fixture();
 p.app.metadataCache={getFirstLinkpathDest:(link,source)=>{assert.equal(source,'literature/source.md');return link==='target note'?{path:'literature/target note.md'}:null;}};
 assert.equal(p.resolveNoteLink('target%20note#Methods','literature/source.md'),'literature/target note.md');
 assert.equal(p.resolveNoteLink('#Local section','literature/source.md'),'literature/source.md');
 assert.equal(p.resolveNoteLink('https://example.com','literature/source.md'),null);
 assert.equal(p.resolveNoteLink('missing','literature/source.md'),null);
});
test('library watcher covers metadata, enrichment, taxonomy and moves, then unsubscribes',()=>{
 const {p}=fixture(),listeners=[],removed=[];let changes=0;
 const emitter=()=>({on:(name,fn)=>{const ref={name,fn};listeners.push(ref);return ref;},offref:ref=>removed.push(ref)});
 Object.assign(p.app.vault,emitter());p.app.metadataCache=emitter();
 const stop=p.watchLibrary(()=>changes++),fire=(name,...args)=>listeners.find(r=>r.name===name).fn(...args);
 fire('modify',{path:'nebulib-data/enrichment/a.json'});fire('changed',{path:'literature/a.md'});fire('rename',{path:'elsewhere/a.md'},'literature/a.md');fire('resolved');
 fire('modify',{path:'nebulib-data/constellations/v1.json'});fire('modify',{path:'nebulib-data/taxonomy.v1.json'});assert.equal(changes,6);fire('modify',{path:'nebulib-data/audit.jsonl'});fire('modify',{path:'other/a.md'});assert.equal(changes,6);
 stop();assert.equal(removed.length,listeners.length);
});
test('native reader loads identity-matched facets and suppresses stale classification',async()=>{
 const {p,files}=fixture(),crypto=require('crypto'),id=crypto.createHash('sha256').update('ABCDEFGH').digest('hex').slice(0,24);
 p.app.vault.getMarkdownFiles=()=>[{path:'literature/source.md',basename:'source',parent:{name:'collection'}}];
 p.app.metadataCache={getFileCache:()=>({frontmatter:{zotero_key:'ABCDEFGH',title:'Paper'}})};
 const source=files.get('literature/source.md'),c={schema_version:2,id,source_sha256:crypto.createHash('sha256').update(source).digest('hex'),facets:{themes:[{value:'Domain A'}]}};
 files.set('nebulib-data/classification/'+id+'.json',JSON.stringify(c));
 let data=await Object.getPrototypeOf(p).library.call(p);assert.deepEqual(graph.groupKeys(data.notes[0]),['Domain A']);
 files.set('literature/source.md',source+' changed');data=await Object.getPrototypeOf(p).library.call(p);
 assert.equal(data.notes[0].classification.stale,true);assert.deepEqual(graph.groupKeys(data.notes[0]),['待确认主题']);
});
test('native events reload taxonomy and v4 sidecars, reject stale hashes and preserve manual notes',async()=>{
 const {p,files}=fixture(),crypto=require('crypto'),id=crypto.createHash('sha256').update('ABCDEFGH').digest('hex').slice(0,24),source=files.get('literature/source.md');
 const listeners=[];p.app.vault.on=(name,fn)=>{const ref={name,fn};listeners.push(ref);return ref;};p.app.vault.offref=()=>{};
 p.app.metadataCache={getFileCache:()=>({frontmatter:{zotero_key:'ABCDEFGH',title:'Paper'}}),on:(name,fn)=>({name,fn}),offref(){}};
 p.app.vault.getMarkdownFiles=()=>files.has('literature/source.md')?[{path:'literature/source.md',basename:'source',parent:{name:'collection'}}]:[];
 const tax={schema_version:1,taxonomy_id:'test-v1',research_topic:'Custom Topic',clusters:[{code:'THEORY',label:'Theory',color:'#65c9ff'},{code:'METHOD',label:'Method',color:'#79d7ad'}]};
 files.set('nebulib-data/taxonomy.v1.json',JSON.stringify(tax));
 const path='nebulib-data/classification-v4/'+id+'.json',record={schema_version:4,id,source_sha256:crypto.createHash('sha256').update(source).digest('hex'),clusters:['THEORY'],disposition:'assigned',reviewed:{}};
 files.set(path,JSON.stringify(record));let tail=Promise.resolve(),scene;
 const reload=()=>tail=tail.then(async()=>{const lib=await Object.getPrototypeOf(p).library.call(p);scene=graph.layout(lib.notes,null,lib.taxonomy);});
 const stop=p.watchLibrary(reload),fire=(name,file,old)=>listeners.find(r=>r.name===name).fn({path:file},old);
 fire('create',path);await tail;assert.deepEqual(scene.centers.map(c=>[c.key,c.label]),[['THEORY','Theory']]);
 files.set('literature/new.md','new Note');const originalFiles=p.app.vault.getMarkdownFiles,originalCache=p.app.metadataCache.getFileCache;p.app.vault.getMarkdownFiles=()=>[...originalFiles(),{path:'literature/new.md',basename:'new',parent:{name:'collection'}}];p.app.metadataCache.getFileCache=f=>f.path==='literature/new.md'?{frontmatter:{zotero_key:'NEW12345',title:'New'}}:originalCache(f);
 fire('create','literature/new.md');await tail;assert.equal(scene.nodes.length,2);assert.equal(scene.nodes.find(n=>n.title==='New').classification.disposition,'needs_source_check');assert.deepEqual(scene.centers.filter(c=>!c.visualOnly).map(c=>c.key),['THEORY']);assert.equal(scene.centers.filter(c=>c.visualOnly).length,1);
 p.app.vault.getMarkdownFiles=originalFiles;p.app.metadataCache.getFileCache=originalCache;files.delete('literature/new.md');
 record.clusters=['METHOD'];files.set(path,JSON.stringify(record));fire('modify',path);await tail;assert.deepEqual(scene.centers.map(c=>c.key),['METHOD']);assert.equal(scene.nodes.length,1);
 files.set('literature/source.md',source+' revised');fire('modify','literature/source.md');await tail;assert.equal(scene.nodes[0].classification.stale,true);assert.equal(scene.centers.filter(c=>!c.visualOnly).length,0);assert.equal(scene.centers.filter(c=>c.visualOnly).length,1);
 files.set('literature/source.md',source);files.delete(path);fire('delete',path);await tail;assert.equal(scene.nodes.length,1);
 files.set(path,'broken JSON');fire('create',path);await tail;assert.equal(scene.centers.filter(c=>!c.visualOnly).length,0);assert.equal(scene.centers.filter(c=>c.visualOnly).length,1);assert.equal(scene.nodes[0].classification.stale,true);
 assert.equal(files.get('literature/source.md'),source);stop();
});
test('native layout persistence uses compare-and-swap and refuses corrupt registries',async()=>{
 const {p,files}=fixture(),notes=[{id:'a',collection:'01 A'}],first=await p.ensureLayout(notes),path='nebulib-data/layout/cluster-slots.v1.json';
 assert.equal((await p.ensureLayout(notes)).revision,first.revision);
 const before=files.get(path);files.set(path,'broken');await assert.rejects(p.ensureLayout(notes),/not valid JSON/);assert.equal(files.get(path),'broken');
 files.set(path,before);const original=p.app.vault.process;p.app.vault.process=async(f,fn)=>{if(f.path===path)files.set(path,before+' ');return original(f,fn);};
 await assert.rejects(p.ensureLayout([...notes,{id:'b',collection:'02 B'}]),/注册表已变化/);assert.equal(files.get(path),before+' ');
});
test('native constellation reader verifies current note bytes and ignores a forged verified flag',async()=>{
 const {p,files,a}=fixture(),crypto=require('crypto'),raw=files.get('literature/source.md'),hash=crypto.createHash('sha256').update(raw).digest('hex');
 const entry={id:a,source_sha256:hash,evidence_verified:true,evidence:{source:'literature/source.md',quote:'source bytes'}};
 const path='nebulib-data/constellations/v1.json',catalog={schema_version:1,branches:[{members:[entry]}]},notes=[{id:a,path:'literature/source.md'}];
 files.set(path,JSON.stringify(catalog));assert.equal((await p.readConstellations(notes)).branches[0].members[0].evidence_verified,true);
 entry.evidence.quote='fabricated claim';files.set(path,JSON.stringify(catalog));assert.equal((await p.readConstellations(notes)).branches[0].members[0].evidence_verified,false);
 entry.evidence.quote='source bytes';files.set(path,JSON.stringify(catalog));files.set('literature/source.md',raw+' changed');assert.equal((await p.readConstellations(notes)).branches[0].members[0].evidence_verified,false);
 files.set(path,'broken JSON');assert.equal((await p.readConstellations(notes)).schema_version,0);
});
const {stellarProfile}=require('../plugin/nebulib-graph');
test('native publication format edits survive sidecar writes without replacing content type or source',async()=>{
 const {p,files,a}=fixture();const state=await p.mutate({id:a,revision:0,action:'tag',field:'publication_format',value:'Letter'});
 const n={id:a,state,classification:{schema_version:4,facets:{paper_type:[{value:'综述'}]}}};
 assert.deepEqual(stellarProfile(n),{shape:'pulsar',form:'letter',status:null});
 n.state=await p.mutate({id:a,revision:1,action:'untag',field:'publication_format',value:'Letter'});
 assert.equal(stellarProfile(n).form,null);assert.equal(stellarProfile(n).shape,'pulsar');assert.equal(files.get('literature/source.md'),'original source bytes');
});
test('pillar preference persists without writing literature and restores the old value on save failure',async()=>{
 const {p,files}=fixture(),before=[...files];const saves=[];p.saveData=async settings=>saves.push({...settings});
 await p.setPillarGlow(false);assert.equal(p.settings.pillarGlow,false);assert.equal(saves[0].pillarGlow,false);assert.deepEqual([...files],before);
 p.saveData=async()=>{throw Error('disk full')};await assert.rejects(p.setPillarGlow(true),/disk full/);assert.equal(p.settings.pillarGlow,false);
 await assert.rejects(p.setPillarGlow('false'),/开关值/);
});

test('journal metadata stays local and uses independent dates, not the publication year',async()=>{
 const {p}=fixture();
 p.app.vault.getMarkdownFiles=()=>[{path:'literature/source.md',basename:'source',parent:{name:'collection'}}];
 p.app.metadataCache={getFileCache:()=>({frontmatter:{author:'A',year:2018,journal:'A & <B>',impact_factor:0,jcr_quartile:'q1',jcr_year:2024,cas_zone:2,cas_year:2025}})};
 const {journalInfo}=require('../plugin/nebulib-ui');
 const {notes}=await Object.getPrototypeOf(p).library.call(p);
 const html=journalInfo(notes[0].journal);
 assert.match(html,/A &amp; &lt;B&gt;/);
 assert.match(html,/影响因子.*>0</);
 assert.doesNotMatch(journalInfo({...notes[0].journal,fromStyle:true}),/年份未标|Zotero Style|<small><\/small>/);
 assert.match(html,/JCR.*Q1.*2024.*中科院.*2区.*2025/);
 assert.doesNotMatch(html,/2018/);
 assert.equal(journalInfo({impact:-1,jcr:'Q5',cas:'9区'}),'');
 assert.equal(journalInfo(),'');
});

test('undo removes only the rejection, without pinning inferred clusters or losing later notes',async()=>{
 const {p,a}=fixture();
 let s=await p.mutate({id:a,revision:0,action:'untag',field:'clusters',value:'S'});
 assert.equal(s.rejected.clusters[0],'S');
 await p.mutate({id:a,revision:1,action:'memo',text:'later',tags:[]});
 await assert.rejects(p.mutate({id:a,revision:1,action:'restore',field:'clusters',value:'S'}),/记录有变化/);
 s=await p.mutate({id:a,revision:2,action:'restore',field:'clusters',value:'S'});
 assert.equal(s.rejected.clusters.length,0);assert.equal(s.human.clusters.length,0);
 assert.equal(s.memos[0].text,'later');assert.equal(s.removedTags.length,0);
 await p.mutate({id:a,revision:3,action:'tag',field:'topics',value:'T'});
 await p.mutate({id:a,revision:4,action:'untag',field:'topics',value:'T'});
 s=await p.mutate({id:a,revision:5,action:'restore',field:'topics',value:'T'});
 assert.equal(s.human.topics[0],'T');
});
test('local journal cache matches unique titles, honors explicit values and never assigns a guessed year',async()=>{
 const {p}=fixture(),cache={Demo:{rank:{sciif:'3.7',sci:'Q1',sciUp:'医学2区'}}};
 const j=p.mergeRank({name:'demo',impactYear:2014,jcr:'Q2',jcrYear:2021},cache);
 assert.equal(j.impact,'3.7');assert.equal(j.impactYear,null);assert.equal(j.jcr,'Q2');assert.equal(j.jcrYear,2021);assert.equal(j.cas,'2区');
 assert.equal(p.mergeRank({name:'dem'},cache).impact,undefined);
 assert.equal((await p.lookupJournal({journal:{name:'demo'}})).impact,undefined);
});

test('one full-text button opens Zotero PDF first, then local PDF or Markdown',()=>{
 const {readerLinks}=require('../plugin/nebulib-ui');
 const {p}=fixture(),n={zotero_key:'ABCD1234',pdf_key:'EFGH1234',fulltext_path:'fulltext/a.md',fulltext_available:true,doi:'https://doi.org/10.1234/p(1)#x'};
 const html=readerLinks(n,'note');
 assert.match(html,/Zotero 条目.*data-act="pdf".*>全文<.*DOI/);
 assert.doesNotMatch(html,/disabled/);
 assert.equal(p.resourceUrl(n,'zotero'),'zotero://select/library/items/ABCD1234');
 assert.equal(p.resourceUrl(n,'pdf'),'zotero://open-pdf/library/items/EFGH1234');
 assert.equal(p.resourceUrl(n,'doi'),'https://doi.org/10.1234/p(1)%23x');
 assert.equal(p.resourceUrl({doi:'javascript:void(0)'},'doi'),null);
 assert.equal((readerLinks({fulltext_path:'missing.md',fulltext_available:false},'note').match(/disabled/g)||[]).length,3);
 const opened=[];
 const win={open:url=>opened.push(url)};
 p.openResource({...n,local_pdf:'copy.pdf'},'pdf',win);
 assert.deepEqual(opened,['zotero://open-pdf/library/items/EFGH1234']);
 assert.doesNotMatch(html,/data-reader="fulltext"/);
 assert.match(readerLinks({pdf_key:n.pdf_key},'note'),/data-act="pdf"  title="在 Zotero 中打开 PDF">全文/);
 assert.match(readerLinks({...n,pdf_key:'invalid'},'note'),/data-reader="fulltext"[^>]+>全文/);
 assert.match(readerLinks({local_pdf:'copy.pdf'},'note'),/data-act="pdf"[^>]+打开库内 PDF/);
 p.app.vault.getAbstractFileByPath=path=>({extension:'pdf',path});
 p.app.workspace={getLeaf:()=>({openFile:f=>opened.push(f.path)})};
 p.openResource({local_pdf:'copy.pdf'},'pdf',win);
 assert.equal(opened[1],'copy.pdf');
});

test('sky changes refresh all open maps and only persist the visual preference',async()=>{
 const {p,files}=fixture(),old=[...files],calls=[];
 let saves=0;
 p.app.workspace={getLeavesOfType:t=>{assert.equal(t,'nebulib');return [1,2].map(i=>({view:{applySky:value=>calls.push([i,value])}}));}};
 p.saveData=async data=>{saves++;assert.equal(data.skyStyle,'cinema');};
 await p.setSkyStyle('cinema');
 await p.setSkyStyle('cinema');
 assert.equal(saves,1);assert.deepEqual(calls,[[1,'cinema'],[2,'cinema']]);
 assert.deepEqual([...files],old);
});
test('invalid styles and failed preference writes leave the previous sky visible',async()=>{
 const {p}=fixture();p.settings.skyStyle='flow';
 p.app.workspace={getLeavesOfType:()=>{throw Error('unexpected refresh');}};
 p.saveData=async()=>{throw Error('read only');};
 for(const value of ['__proto__','constructor','unsupported',null])await assert.rejects(p.setSkyStyle(value),/未知星空/);
 await assert.rejects(p.setSkyStyle('classic'),/read only/);
 assert.equal(p.settings.skyStyle,'flow');
});

test('a successful rename updates all open maps and failed edits keep the saved name',async()=>{
 const {p,files}=fixture(),events=[],before=[...files];
 p.settings.researchTopic='Old name';
 p.app.workspace={getLeavesOfType:t=>{assert.equal(t,'nebulib');return [1,2].map(i=>({view:{applyTopic:v=>events.push([i,v])}}));}};
 p.saveData=async()=>{assert.deepEqual(events,[]);};
 assert.equal(await p.setResearchTopic('  Star clusters  '),'Star clusters');
 assert.deepEqual(events,[[1,'Star clusters'],[2,'Star clusters']]);
 p.saveData=async()=>{throw Error('read only');};
 await assert.rejects(p.setResearchTopic('No change'),/read only/);
 await assert.rejects(p.setResearchTopic(' '),/1–80/);
 assert.equal(p.settings.researchTopic,'Star clusters');
 assert.equal(events.length,2);
 assert.deepEqual([...files],before);
});

test('local PDF creates one note, keeps original, rejects duplicates and invalid files',async()=>{
 const {p,files}=fixture(),v=p.app.vault;
 const pdf={path:'inbox/Paper.pdf',extension:'pdf',basename:'Paper'};
 const old=v.getAbstractFileByPath;
 v.getAbstractFileByPath=path=>path===pdf.path?pdf:old(path);
 v.getMarkdownFiles=()=>[];
 v.readBinary=async()=>Buffer.from('%PDF-1.7 synthetic');
 v.create=async(path,body)=>{assert.match(path,/^literature\/pdf-[a-f0-9]{24}\.md$/);files.set(path,body);return {path};};
 const result=await p.importPdf(pdf);
 const meta=JSON.parse(files.get(result.path).split('---')[1]);
 assert.equal(meta.pdf_path,pdf.path);assert.ok(Date.parse(meta.ingested_at));assert.equal(meta.title,'Paper');
 await assert.rejects(p.importPdf(pdf),/已存在/);
 v.getMarkdownFiles=()=>[result];p.app.metadataCache={getFileCache:()=>({frontmatter:meta})};
 await assert.rejects(p.importPdf(pdf),/已有记录/);
 v.readBinary=async()=>Buffer.from('invalid');
 await assert.rejects(p.importPdf(pdf),/文件头/);
 await assert.rejects(p.importPdf({...pdf,path:'../p.pdf'}),/库内 PDF/);
});

test('managed imports start pending and use the taxonomy topic only when unset',async()=>{
 const {p,files}=fixture();
 const vault=p.app.vault;
 vault.getMarkdownFiles=()=>[{path:'literature/source.md',basename:'source',parent:{name:'collection'}}];
 p.app.metadataCache={getFileCache:()=>({frontmatter:{zotero_key:'NEW00001',nebulib_ingest:1}})};
 const lib=()=>Object.getPrototypeOf(p).library.call(p);
 const blank=await lib();
 assert.equal(blank.research_topic,'Nebulib');
 assert.equal(blank.notes[0].classification.disposition,'needs_source_check');
 files.set('nebulib-data/taxonomy.v1.json',JSON.stringify({schema_version:1,clusters:[],research_topic:'Music'}));
 assert.equal((await lib()).research_topic,'Music');
 p.settings.researchTopic='My project';
 assert.equal((await lib()).research_topic,'My project');
});
test('changed full text suppresses stale managed classifications and derived citations',async()=>{
 const {p,files}=fixture(),path='fulltext/verified.md',raw='Evidence\n';
 files.set(path,raw);
 const digest=require('crypto').createHash('sha256').update(raw).digest('hex');
 const n={fulltext_available:true,fulltext_path:path,classification:{rules_sha256:'active',clusters:['M'],
  reviewed:{fulltext_checks:[{path,source_sha256:digest}]}},state:{enrichment:{source_sha256:digest,references:[{}]}}};
 await p.checkSkillEvidence(n,null,null);
 assert.equal(n.classification.stale,undefined);
 files.set(path,raw+'changed');
 await p.checkSkillEvidence(n,null,null);
 assert.equal(n.classification.stale,true);
 assert.equal(n.state.enrichment.references.length,0);
});
