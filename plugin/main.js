const locale=require('./nebulib-i18n');
const {Plugin,ItemView,Notice,PluginSettingTab,Setting,parseYaml,stringifyYaml,MarkdownRenderer}=require('obsidian');
const {createHash}=require('crypto');
const {mountNebulib}=require('./nebulib-ui');
const {slots,registryFor}=require('./nebulib-graph');
const TYPE='nebulib';
const skies={get flow(){return locale.text("Tide","星潮")},get cinema(){return locale.text("Deep Sky","深空")},get classic(){return locale.text("Classic","经典")}};
const list=v=>Array.isArray(v)?v.map(String):v?[String(v)]:[];
const cleanRel=v=>String(v||'').trim().replace(/\/$/,'');
const validRel=s=>s&&!s.includes('..')&&!s.includes(':')&&!s.startsWith('/')&&!s.includes('\\');
// Mirror rules.basis in the optional skill. Only decision criteria affect validity.
function classificationBasis(tax,catalog,c){
 const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?
  Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
 const select=(rows,keys,fields)=>[...keys].sort().map(id=>{
  const row=rows.find(r=>r[fields[0]]===id);
  if(!row)throw Error(locale.text("Missing classification rules","分类规则缺失"));
  return Object.fromEntries(fields.map(k=>[k,row[k]??null]));
 });
 const data={id:tax.taxonomy_id,checklist:tax.review_checklist||[],
  clusters:select(tax.clusters,c.clusters,['code','description','include_criteria','exclude_criteria','match']),
  branches:select(catalog?.branches||[],c.branch_ids||[],['id','parent','definition','include','exclude','match'])};
 return createHash('sha256').update(JSON.stringify(canonical(data))).digest('hex');
}
class NebulibView extends ItemView{
 getViewType(){return TYPE;} getDisplayText(){return locale.text("Nebulib · Literature map","Nebulib · 文献星图");} getIcon(){return 'orbit';}
 async onOpen(){this.contentEl.empty();this.contentEl.addClass('nebulib-host');this.clean=mountNebulib(this.contentEl,{onSkyStyle:fn=>{this.applySky=fn;},onTopic:fn=>{this.applyTopic=fn;fn(this.plugin.settings.researchTopic);},journal:n=>this.plugin.lookupJournal(n),load:()=>this.plugin.library(),setResearchTopic:value=>this.plugin.setResearchTopic(value),setPillarGlow:value=>this.plugin.setPillarGlow(value),subscribe:notify=>this.plugin.watchLibrary(notify),mutate:p=>this.plugin.mutate(p),open:n=>this.app.workspace.openLinkText(n.path,'',true),report:p=>this.app.workspace.openLinkText(p,'',true),resolveLink:(h,p)=>this.plugin.resolveNoteLink(h,p),openLink:(h,p)=>this.app.workspace.openLinkText(h,p,true),read:(n,k)=>this.plugin.readDocument(n,k),write:(n,b,t)=>this.plugin.writeDocument(n,b,t),render:(t,e,p)=>MarkdownRenderer.render(this.app,t,e,p,this),resource:(n,kind)=>this.plugin.openResource(n,kind,this.contentEl.ownerDocument.defaultView),fullscreen:active=>{const w=require('@electron/remote').getCurrentWindow();w.setFullScreen(active);}});}
 async onClose(){this.applySky=null;this.applyTopic=null;await this.clean?.();}
}
module.exports=class NebulibPlugin extends Plugin{
 nebulibDir(){return cleanRel(this.settings?.nebulibDir)||'nebulib-data';}
 fulltextDir(){return cleanRel(this.settings?.fulltextDir)||'fulltext';}
 reportsDir(){return cleanRel(this.settings?.reportsDir)||'reports';}
 mappedManualTags(){return Array.isArray(this.settings?.mappedManualTags)?this.settings.mappedManualTags.map(String).filter(Boolean):[];}
 async readTaxonomy(){
  const file=this.app.vault.getAbstractFileByPath(this.nebulibDir()+'/taxonomy.v1.json');
  if(!file)return null;
  try{
   const parsed=JSON.parse(await this.app.vault.read(file));
   if(parsed?.schema_version!==1||!Array.isArray(parsed.clusters))return null;
   return parsed;
  }catch{return null;}
 }
 async importPdf(file){
  const {vault,metadataCache}=this.app,root=this.settings.roots[0];
  if(!validRel(root)||!validRel(file?.path)||file.extension?.toLowerCase()!=='pdf'||vault.getAbstractFileByPath(file.path)!==file)throw Error(locale.text("Choose a PDF in the vault and check the literature folder.","请选择库内 PDF 并检查文献目录"));
  const bytes=new Uint8Array(await vault.readBinary(file));
  if(!Buffer.from(bytes.buffer,bytes.byteOffset,Math.min(bytes.length,1024)).includes('%PDF-'))throw Error(locale.text("Missing PDF header.","未识别到 PDF 文件头"));
  const digest=createHash('sha256').update(bytes).digest('hex');
  for(const note of vault.getMarkdownFiles()){
   if(!this.settings.roots.some(r=>note.path.startsWith(r+'/')))continue;
   const fm=metadataCache.getFileCache(note)?.frontmatter;
   if(fm?.pdf_sha256===digest||fm?.pdf_path===file.path)throw Error(`${locale.text("PDF already indexed. Check","该 PDF 已有记录，请核对")} `+note.path);
  }
  const path=root+'/pdf-'+digest.slice(0,24)+'.md';
  if(vault.getAbstractFileByPath(path))throw Error(locale.text("The target note already exists. Nothing was overwritten.","目标笔记已存在，未覆盖"));
  const now=new Date().toISOString();
  const meta={title:file.basename,author:'',year:'',doi:'',pdf_path:file.path,pdf_sha256:digest,ingested_at:now,created:now};
  if(!vault.getAbstractFileByPath(root))await vault.createFolder(root);
  return vault.create(path,'---\n'+stringifyYaml(meta).trimEnd()+`\n---\n\n${locale.text("## Reading notes","## 阅读笔记")}\n`);
 }
 async onload(){
  this.registerEvent(this.app.workspace.on('file-menu',(menu,file)=>{
   if(file?.extension?.toLowerCase()!=='pdf')return;
   menu.addItem(item=>item.setTitle(locale.text("Add to Nebulib","纳入 Nebulib 星系")).setIcon('orbit').onClick(async()=>{
    try{await this.importPdf(file);new Notice(`${locale.text("Added for review ·","已纳入星系，待核归属 ·")} `+file.basename);}
    catch(e){new Notice('Nebulib · '+e.message);}
   }));
  }));
  this.settings={language:'en',roots:['literature'],fulltextDir:'fulltext',reportsDir:'reports',nebulibDir:'nebulib-data',researchTopic:'',pillarGlow:true,skyStyle:'flow',mappedManualTags:[],...(await this.loadData()||{})};
  locale.set(this.settings.language);
  if(!Object.hasOwn(skies,this.settings.skyStyle))this.settings.skyStyle='flow';
  this.queue=Promise.resolve();
  this.registerView(TYPE,leaf=>{const v=new NebulibView(leaf);v.plugin=this;return v;});
  this.addRibbonIcon('orbit',locale.text("Open literature map","打开 Nebulib 文献星图"),()=>this.open());
  this.addCommand({id:'open-nebulib',name:locale.text("Open literature map","打开 Nebulib 文献星图"),callback:()=>this.open()});
  this.addCommand({id:'cycle-sky',name:locale.text("Cycle sky style","切换星空风格"),callback:async()=>{
   const styles=Object.keys(skies),next=styles[(styles.indexOf(this.settings.skyStyle)+1)%styles.length];
   try{await this.setSkyStyle(next);new Notice(`${locale.text("Sky style ·","星空风格 ·")} `+skies[next]);}
   catch(e){new Notice(locale.text("Could not save sky style: ","星空风格保存失败，")+e.message);}
  }});
  const plugin=this;
  this.addSettingTab(new(class extends PluginSettingTab{display(){const {containerEl}=this;containerEl.empty();containerEl.createEl('h2',{text:'Nebulib'});let roots=plugin.settings.roots.join('\n'),researchTopic=plugin.settings.researchTopic,nebulibDir=plugin.nebulibDir(),fulltextDir=plugin.fulltextDir(),reportsDir=plugin.reportsDir(),mappedTags=plugin.mappedManualTags().join(', ');
  new Setting(containerEl).setName('Language / 语言')
   .setDesc(locale.text('Save changes first. The map will reopen in the selected language.','请先保存编辑，切换后星图将重新打开。'))
   .addDropdown(menu=>menu.addOptions({en:'English',zh:'简体中文'}).setValue(locale.language).onChange(async value=>{
    try{await plugin.setLanguage(value);this.display();}
    catch(e){menu.setValue(locale.language);new Notice(e.message);}
   }));
  new Setting(containerEl).setName(locale.text("Sky style","星空风格")).setDesc(locale.text("Tide adds trails and dust. Deep Sky keeps the clouds. Classic uses the original sky.","星潮有流光与星尘，深空保留星云，经典沿用原版。切换后立即生效。")).addDropdown(menu=>menu.addOptions(skies).setValue(plugin.settings.skyStyle).onChange(async value=>{
   try{await plugin.setSkyStyle(value);}
   catch(e){menu.setValue(plugin.settings.skyStyle);new Notice(locale.text("Could not save sky style: ","星空风格保存失败，")+e.message);}
  }));
  new Setting(containerEl).setName(locale.text("Read local journal metrics","读取本机期刊指标")).setDesc(locale.text("Read the Zotero Style cache at ~/Zotero/zoterostyle.json. If the journal name is missing, ask Zotero on localhost port 23119. No online metrics lookup.","选中文献时通过本机 Zotero 23119 端口读取个人库刊名，按刊名匹配用户主目录 Zotero/zoterostyle.json 中的缓存。只读，无联网补查。")).addToggle(t=>t.setValue(!!plugin.settings.localJournal).onChange(async value=>{plugin.settings.localJournal=value;await plugin.saveData(plugin.settings);}));
  new Setting(containerEl).setName(locale.text("Research topic","研究主题")).setDesc(locale.text("Click the black hole to rename your galaxy, or edit the name here and save.","可在星图中点击中央黑洞编辑，也可在此随索引设置一起保存。")).addText(text=>text.setValue(researchTopic||'').onChange(value=>researchTopic=value.trim()));
  new Setting(containerEl).setName(locale.text("Literature folders","文献笔记目录")).setDesc(locale.text("One vault-relative folder per line. Refresh the map after saving. Duplicate records share a star.","每行一个库内相对目录；保存后返回 Nebulib点击刷新。文献以身份键去重，索引页不计为文献星。")).addTextArea(text=>text.setValue(roots).onChange(value=>roots=value));
  new Setting(containerEl).setName(locale.text("Full text folder","全文目录")).setDesc(locale.text("Fallback Markdown folder when no PDF is available. Default: fulltext","无 PDF 时使用的 Markdown 全文目录，默认 fulltext。")).addText(text=>text.setValue(fulltextDir).onChange(value=>fulltextDir=value));
  new Setting(containerEl).setName(locale.text("Reports folder","简报目录")).setDesc(locale.text("Folder for Markdown reports. Default: reports","周报/简报 Markdown 所在的库内相对目录，默认 reports。")).addText(text=>text.setValue(reportsDir).onChange(value=>reportsDir=value));
  new Setting(containerEl).setName(locale.text("Data folder","侧录数据目录")).setDesc(locale.text("Stores the taxonomy, classifications, tags and layout. Default: nebulib-data","存放 taxonomy.v1.json、分类侧录、人工标签与布局注册表的库内相对目录，默认 nebulib-data。")).addText(text=>text.setValue(nebulibDir).onChange(value=>nebulibDir=value));
  new Setting(containerEl).setName(locale.text("Note tags to include as manual tags","映射为人工标签的原笔记标签")).setDesc(locale.text("Separate by commas or new lines. Source tags remain read-only.","用逗号或换行分隔，将源笔记 YAML tags 中指定标签只读映射到 Nebulib 人工标签。")).addTextArea(text=>text.setValue(mappedTags).onChange(value=>mappedTags=value));
  new Setting(containerEl).setName(locale.text("Save indexing settings","保存索引设置")).addButton(button=>button.setButtonText(locale.text("Save","保存")).onClick(async()=>{
   const paths=[...new Set(roots.split(/\r?\n/).map(cleanRel).filter(Boolean))];
   const nextNebulib=cleanRel(nebulibDir),nextFull=cleanRel(fulltextDir),nextReports=cleanRel(reportsDir);
   if(!paths.length||paths.some(s=>!validRel(s))||!validRel(nextNebulib)||!validRel(nextFull)||!validRel(nextReports)){new Notice(locale.text("Use a nonempty relative folder inside the vault, such as literature.","请使用非空的库内相对目录，例如 literature、fulltext、nebulib-data"));return;}
   plugin.settings.roots=paths;plugin.settings.nebulibDir=nextNebulib;plugin.settings.fulltextDir=nextFull;plugin.settings.reportsDir=nextReports;
   plugin.settings.researchTopic=researchTopic||'';
   plugin.settings.mappedManualTags=[...new Set(mappedTags.split(/[\r\n,，]/).map(s=>s.trim()).filter(Boolean))];
   await plugin.saveData(plugin.settings);plugin.notifyTopic();new Notice(locale.text("Saved. Refresh the Nebulib map.","已保存，返回 Nebulib点击刷新"));
  }));
  new Setting(containerEl).setName(locale.text("Layout and classification","布局与分类")).setDesc(`${locale.text("Taxonomy file:","分类配置位于")} <${locale.text("data folder","侧录目录")}>${locale.text("/taxonomy.v1.json. Layout:","/taxonomy.v1.json，稳定槽位位于")} <${locale.text("data folder","侧录目录")}>${locale.text("/layout. Classifications:","/layout；分类侧录位于")} <${locale.text("data folder","侧录目录")}>${locale.text("/classification-v4. An invalid layout stops automatic placement. Manual tags are preserved.","/classification-v4。布局文件损坏时停止自动重排，不覆盖人工标签。")}`);}})(this.app,this));
 }
 async setLanguage(value){
  if(!['en','zh'].includes(value)||value===locale.language)return;
  const views=(this.app.workspace.getLeavesOfType(TYPE)||[]).map(l=>l.view).filter(v=>v instanceof NebulibView);
  if(views.some(v=>v.contentEl.querySelector('.at-editor:not([hidden]),.at-topic-editor:not([hidden])')||
   [...v.contentEl.querySelectorAll('.at-side textarea,.at-side input:not([type=hidden])')].some(el=>el.value!==el.defaultValue))){
   throw Error(locale.text('Save or close the active editor first.','请先保存或关闭当前编辑器。'));
  }
  const next={...this.settings,language:value};
  await this.saveData(next);
  this.settings=next;
  locale.set(value);
  for(const v of views){
   await v.onClose();
   await v.onOpen();
   v.leaf?.updateHeader?.();
   const title=v.containerEl?.querySelector('.view-header-title');
   if(title)title.textContent=v.getDisplayText();
  }
 }
 async setSkyStyle(value){
  if(typeof value!=='string'||!Object.hasOwn(skies,value))throw Error(locale.text("Unknown sky style","未知星空风格"));
  const before=this.settings.skyStyle;
  if(before===value)return value;
  this.settings.skyStyle=value;
  try{await this.saveData(this.settings);}
  catch(e){this.settings.skyStyle=before;throw e;}
  for(const leaf of this.app.workspace?.getLeavesOfType(TYPE)||[])leaf.view?.applySky?.(value);
  return value;
 }
 notifyTopic(){
  for(const leaf of this.app.workspace?.getLeavesOfType?.(TYPE)||[])leaf.view?.applyTopic?.(this.settings.researchTopic);
 }
 async setResearchTopic(value){const topic=typeof value==='string'?value.trim():'';if(!topic||topic.length>80)throw Error(locale.text("Enter a research topic of 1 to 80 characters.","请输入 1–80 个字符的研究主题"));const before=this.settings.researchTopic;this.settings.researchTopic=topic;try{await this.saveData(this.settings);}catch(e){this.settings.researchTopic=before;throw e;}this.notifyTopic();return topic;}
 async setPillarGlow(value){if(typeof value!=='boolean')throw Error(locale.text("Highlighting must be on or off.","柱石常亮设置必须为开关值"));const before=this.settings.pillarGlow;this.settings.pillarGlow=value;try{await this.saveData(this.settings);}catch(e){this.settings.pillarGlow=before;throw e;}return value;}
 async open(){let leaf=this.app.workspace.getLeavesOfType(TYPE)[0]||this.app.workspace.getLeaf('tab');await leaf.setViewState({type:TYPE,active:true});this.app.workspace.revealLeaf(leaf);}
 watchLibrary(notify){
  const refs=[],store=this.nebulibDir(),reports=this.reportsDir();
  const relevant=path=>typeof path==='string'&&([...this.settings.roots,reports,store,this.fulltextDir()].some(r=>path.startsWith(r+'/')))&&(path.endsWith('.md')||(path===store+'/taxonomy.v1.json'||path.startsWith(store+'/enrichment/')||path.startsWith(store+'/classification/')||path.startsWith(store+'/classification-v3/')||path.startsWith(store+'/classification-v4/')||path.startsWith(store+'/constellations/')||path===store+'/layout/changes.v1.json')&&path.endsWith('.json'));
  const changed=(file,oldPath)=>{if(file)this.fullDigests?.delete(file);if(relevant(file?.path)||relevant(oldPath))notify();};
  for(const name of ['create','modify','delete','rename'])refs.push([this.app.vault,this.app.vault.on(name,changed)]);
  refs.push([this.app.metadataCache,this.app.metadataCache.on('changed',changed)],[this.app.metadataCache,this.app.metadataCache.on('resolved',notify)]);
  return ()=>{for(const [emitter,ref] of refs)emitter.offref(ref);};
 }
 openResource(n,kind,win){
  const url=this.resourceUrl(n,kind);
  if(url)return win.open(url);
  if(kind==='pdf'&&n?.local_pdf){
   const file=this.app.vault.getAbstractFileByPath(n.local_pdf);
   if(file?.extension?.toLowerCase()==='pdf')return this.app.workspace.getLeaf('tab').openFile(file);
   new Notice(locale.text("The PDF was moved or is missing.","库内 PDF 已移动或不存在"));
  }
 }
 resourceUrl(n,kind){
  if(!n)return null;
  if(kind==='doi'){
   const doi=String(n.doi||'').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'');
   return /^10\.\d{4,9}\/\S+$/i.test(doi)?'https://doi.org/'+doi.split('/').map(encodeURIComponent).join('/'):null;
  }
  const key=kind==='pdf'?n.pdf_key:n.zotero_key;
  return /^[A-Z0-9]{8}$/.test(key||'')?'zotero://'+(kind==='pdf'?'open-pdf':'select')+'/library/items/'+key:null;
 }
 async lookupJournal(n){
  const j=n.journal||{},key=n.zotero_key;
  if(!this.settings.localJournal)return j;
  let name=String(j.name||'').trim();
  if(!name&&/^[A-Z0-9]{8}$/.test(key)){
   try{
    const item=await new Promise((resolve,reject)=>{
     const request=require('http').get('http://127.0.0.1:23119/api/users/0/items/'+key,res=>{
      if(res.statusCode!==200){res.resume();reject(Error('missing'));return;}
      let raw='';res.setEncoding('utf8');res.on('error',reject);
      res.on('data',chunk=>{raw+=chunk;if(raw.length>2000000)request.destroy(Error('size'));});
      res.on('end',()=>{try{resolve(JSON.parse(raw));}catch(e){reject(e);}});
     });
     request.on('error',reject);request.setTimeout(2000,()=>request.destroy(Error('timeout')));
    });
    const doi=x=>String(x||'').toLowerCase().trim().replace(/^https?:\/\/(dx\.)?doi\.org\//,'');
    if(item.key!==key||!item.data||(n.doi&&item.data.DOI&&doi(n.doi)!==doi(item.data.DOI)))return j;
    name=String(item.data.publicationTitle||'').trim();
   }catch{return j;}
  }
  if(!name)return j;
  try{
   const file=require('path').join(require('os').homedir(),'Zotero','zoterostyle.json');
   const cache=JSON.parse(await require('fs').promises.readFile(file,'utf8'));
   return this.mergeRank({...j,name},cache);
  }catch{return {...j,name};}
 }
 mergeRank(j,cache){
  const norm=s=>s.trim().replace(/\s+/g,' ').toLowerCase();
  const matches=Object.keys(cache).filter(k=>norm(k)===norm(j.name));
  const rank=cache[Object.hasOwn(cache,j.name)?j.name:matches.length===1?matches[0]:'']?.rank;
  if(!rank||typeof rank!=='object')return j;
  const out={...j};
  const fill=(field,v)=>{if((j[field]==null||j[field]==='')&&v){out[field]=v;out[field+'Year']=null;out.fromStyle=true;}};
  if(/^\d+(?:\.\d+)?$/.test(String(rank.sciif)))fill('impact',String(rank.sciif));
  if(/^Q[1-4]$/i.test(rank.sci))fill('jcr',rank.sci);
  fill('cas',String(rank.sciUp||'').match(/([1-4]区)(?:TOP)?$/i)?.[1]);
  return out;
 }
 async checkSkillEvidence(n,taxonomy,catalog){
  const c=n.classification,enrichment=n.state?.enrichment;
  const checks=c?.rules_sha256?c.reviewed?.fulltext_checks:null;
  let fullDigest='';
  if((Array.isArray(checks)&&checks.length)||enrichment?.source_sha256){
   const file=n.fulltext_available&&this.app.vault.getAbstractFileByPath(n.fulltext_path);
   if(file)try{
    this.fullDigests??=new WeakMap();
    const old=this.fullDigests.get(file);
    if(file.stat&&old&&old.mtime===file.stat.mtime&&old.size===file.stat.size)fullDigest=old.digest;
    else{
     fullDigest=createHash('sha256').update(await this.app.vault.read(file)).digest('hex');
     if(file.stat)this.fullDigests.set(file,{mtime:file.stat.mtime,size:file.stat.size,digest:fullDigest});
    }
   }catch{}
   if(enrichment?.source_sha256&&enrichment.source_sha256!==fullDigest)n.state.enrichment={...enrichment,references:[],status:'source_changed'};
  }
  if(!c?.rules_sha256||c.stale)return;
  let stale=false;
  try{
   stale=!Array.isArray(checks)||checks.some(q=>!fullDigest||q.path!==n.fulltext_path||q.source_sha256!==fullDigest)||
    !!(c.basis_sha256&&classificationBasis(taxonomy,catalog,c)!==c.basis_sha256);
  }catch{stale=true;}
  if(stale)n.classification={...c,facets:{},clusters:[],strategies:[],stale:true};
 }
 async library(){
  let noteFiles=0;
  const items=new Map(),store=this.nebulibDir(),taxonomy=await this.readTaxonomy();
  const mergedMapped=[...new Set([...(taxonomy?.mapped_manual_tags||[]),...this.mappedManualTags()])];
  const effectiveTaxonomy=taxonomy?{...taxonomy,mapped_manual_tags:mergedMapped}:(mergedMapped.length?{schema_version:1,clusters:[],mapped_manual_tags:mergedMapped}:null);
  for(const f of this.app.vault.getMarkdownFiles()){
   if(!this.settings.roots.some(r=>f.path.startsWith(r+'/')))continue;
   const fm=this.app.metadataCache.getFileCache(f)?.frontmatter||{};
   const digest=/^[a-f0-9]{64}$/.test(fm.pdf_sha256)?fm.pdf_sha256:'';
   if(!(fm.zotero_key||fm.doi||fm.author||digest))continue;
   const pdf=String(fm.pdf_path||'');
   const localPdf=validRel(pdf)&&/\.pdf$/i.test(pdf)&&this.app.vault.getAbstractFileByPath(pdf)?.extension?.toLowerCase()==='pdf'?pdf:'';
   const fileCreated=f.stat?.ctime||0;
   const addedAt=[fm.ingested_at,fm.created].map(v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d(?:[T ]|$)/.test(v)?Date.parse(v):0).find(t=>t>0)||fileCreated;
   const identity=String(digest||fm.zotero_key||String(fm.doi||'').toLowerCase()||f.path),id=createHash('sha256').update(identity).digest('hex').slice(0,24);
   noteFiles++;
   if(items.has(id)){
    const first=items.get(id);
    if(addedAt>0&&(!first.addedAt||addedAt<first.addedAt||(addedAt===first.addedAt&&fileCreated<first.fileCreated)))Object.assign(first,{addedAt,fileCreated});
    continue;
   }
   const state=await this.readState(id);const ef=this.app.vault.getAbstractFileByPath(store+'/enrichment/'+id+'.json');if(ef){try{state.enrichment=JSON.parse(await this.app.vault.read(ef));}catch{}}
   let classification=null;
   const v4=this.app.vault.getAbstractFileByPath(store+'/classification-v4/'+id+'.json'),v3=this.app.vault.getAbstractFileByPath(store+'/classification-v3/'+id+'.json'),v2=this.app.vault.getAbstractFileByPath(store+'/classification/'+id+'.json'),modern=v4||v3,cf=modern||v2;
   if(cf){try{const c=JSON.parse(await this.app.vault.read(cf));const codes=c.clusters||c.strategies;if(![2,3,4].includes(c.schema_version)||c.id!==id||([3,4].includes(c.schema_version)&&(!Array.isArray(codes)||!['assigned','common','needs_source_check'].includes(c.disposition))))throw Error(locale.text("Classification ID or version mismatch","分类身份或版本不匹配"));const current=createHash('sha256').update(await this.app.vault.read(f)).digest('hex');classification=c.source_sha256&&c.source_sha256!==current?{...c,facets:{},clusters:[],strategies:[],stale:true}:c;}catch(e){if(modern)classification={schema_version:v4?4:3,id,clusters:[],disposition:'needs_source_check',stale:true,error:e.message};}}
   const journal={
    name:fm.journal||fm.publication_title||fm.publicationTitle||'',
    impact:fm.impact_factor??fm.jif, impactYear:fm.impact_factor_year??fm.jif_year,
    jcr:fm.jcr_quartile, jcrYear:fm.jcr_year,
    cas:fm.cas_zone??fm.cas_partition, casYear:fm.cas_year
   };
   const fullPath=String(fm.fulltext_path||'').trim().replace(/\\/g,'/');
   const fullAvailable=validRel(fullPath)&&fullPath.startsWith(this.fulltextDir()+'/')&&/\.md$/i.test(fullPath)&&!!this.app.vault.getAbstractFileByPath(fullPath);
   items.set(id,{id,managedIngest:fm.nebulib_ingest===1,hasClassification:!!cf,addedAt,fileCreated,local_pdf:localPdf,pdf_sha256:digest,journal,classification,fulltext_available:Boolean(fullAvailable),zotero_key:String(fm.zotero_key||''),pdf_key:String(fm.pdf_key||'').trim(),fulltext_path:fullPath,path:f.path,title:String(fm.title||f.basename),year:String(fm.year||''),collection:String(fm.collection||f.parent.name),authors:String(fm.author||''),author_list:state.enrichment?.authors||[],abstract:String(fm.key_finding||fm.theme||''),doi:String(fm.doi||''),created:String(fm.created||''),source_tags:list(fm.tags),source_fields:Object.fromEntries(['topics','teams','paper_type','publication_format','sources','collections','domains','themes','routes','objects','endpoints','uses','status','scope'].map(k=>[k,list(fm[k])])),references:list(fm.references_dois),state});
  }
  const reports=this.app.vault.getMarkdownFiles().filter(f=>f.path.startsWith(this.reportsDir()+'/')&&/^\d{4}-W\d{2}$/.test(f.basename)).sort((a,b)=>b.stat.mtime-a.stat.mtime).slice(0,4).map(f=>({path:f.path,title:f.basename}));
  const notes=[...items.values()];
  if(notes.some(n=>[3,4].includes(n.classification?.schema_version)))for(const n of notes)if(!n.classification)n.classification={schema_version:4,id:n.id,clusters:[],disposition:'needs_source_check',reviewed:{primary_reason:locale.text("Classification pending review","新增笔记尚未完成分类核验")}};
  for(const n of notes)if((n.pdf_sha256||n.managedIngest)&&!n.hasClassification){
   const codes=(n.state?.human?.clusters||[]).filter(k=>!n.state?.rejected?.clusters?.includes(k)&&(!effectiveTaxonomy?.clusters?.length||effectiveTaxonomy.clusters.some(c=>c.code===k)));
   n.classification={schema_version:4,id:n.id,clusters:codes,disposition:codes.length?'assigned':'needs_source_check',reviewed:{primary_reason:codes.length?locale.text("Manually assigned cluster","人工指定星团"):locale.text("Paper added. No cluster assigned yet.","文献已纳入，尚未指定星团")}};
  }
  const constellations=await this.readConstellations(notes,effectiveTaxonomy);
  for(const n of notes)if(n.classification?.rules_sha256||n.state?.enrichment?.source_sha256)await this.checkSkillEvidence(n,taxonomy,constellations);
  return {skyStyle:this.settings.skyStyle,pillar_glow:this.settings.pillarGlow!==false,research_topic:this.settings.researchTopic||effectiveTaxonomy?.research_topic||'Nebulib',taxonomy:effectiveTaxonomy,roots:this.settings.roots,notes,constellations,layout_registry:await this.ensureLayout(notes,effectiveTaxonomy),note_count:noteFiles,reports,store};
 }
 async readConstellations(notes,taxonomy=null){
  const vault=this.app.vault,store=this.nebulibDir(),relPath=taxonomy?.constellations?.catalog_path||'constellations/v1.json',file=vault.getAbstractFileByPath(store+'/'+relPath);
  if(taxonomy?.constellations?.enabled===false||!file)return null;
  try{const catalog=JSON.parse(await vault.read(file));if(catalog.schema_version!==1||!Array.isArray(catalog.branches))return {schema_version:0};const byId=new Map(notes.map(n=>[n.id,n]));for(const branch of catalog.branches)for(const entry of branch.members||[]){entry.evidence_verified=false;const n=byId.get(entry.id);if(!n||entry.evidence?.source!==n.path||!entry.evidence?.quote)continue;const f=vault.getAbstractFileByPath(n.path);if(!f)continue;const raw=await vault.read(f);entry.evidence_verified=createHash('sha256').update(raw).digest('hex')===entry.source_sha256&&raw.includes(entry.evidence.quote);}return catalog;}catch{return {schema_version:0};}
 }
 async ensureLayout(notes,taxonomy=null){
  const work=async()=>{
   const vault=this.app.vault,store=this.nebulibDir(),path=store+'/layout/cluster-slots.v1.json',file=vault.getAbstractFileByPath(path),raw=file?await vault.read(file):null,previous=raw?JSON.parse(raw):null;
   if(!notes.length)return previous;
   const planFile=vault.getAbstractFileByPath(store+'/layout/changes.v1.json'),changes=planFile?JSON.parse(await vault.read(planFile)):null;
   const next=registryFor(notes,previous,changes,taxonomy);if(previous&&next.revision===previous.revision)return previous;
   for(const folder of [store,store+'/layout',store+'/layout/backups'])if(!vault.getAbstractFileByPath(folder))await vault.createFolder(folder);
   if(file){await vault.create(store+'/layout/backups/slots-'+previous.revision+'-'+Date.now()+'.json',raw);await vault.process(file,current=>{if(current!==raw)throw Error(locale.text("Layout changed. Refresh and try again.","布局注册表已变化，请刷新重试"));return JSON.stringify(next,null,2);});}else await vault.create(path,JSON.stringify(next,null,2));
   return next;
  };
  const task=(this.layoutQueue||Promise.resolve()).then(work);this.layoutQueue=task.catch(()=>{});return task;
 }
 resolveNoteLink(href,sourcePath){let link=String(href||'').split('#')[0];try{link=decodeURIComponent(link);}catch{}if(/^[a-z][a-z0-9+.-]*:/i.test(link))return null;const f=link?this.app.metadataCache.getFirstLinkpathDest(link,sourcePath):this.app.vault.getAbstractFileByPath(sourcePath);return f?.path?.endsWith('.md')?f.path:null;}
 async readDocument(n,kind){const path=kind==='fulltext'?n.fulltext_path:n.path;if(!path||!(kind==='fulltext'?path.startsWith(this.fulltextDir()+'/'):this.settings.roots.some(r=>path.startsWith(r+'/'))))throw Error(locale.text("No linked document path","未找到对应文档路径"));const f=this.app.vault.getAbstractFileByPath(path);if(!f)throw Error(locale.text("Document not indexed","文档尚未收录"));const raw=await this.app.vault.read(f),head=raw.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0]||'';return {path,raw,text:raw.slice(head.length)};}
 async writeDocument(n,base,text){if(base.path!==n.path||!this.settings.roots.some(r=>n.path.startsWith(r+'/')))throw Error(locale.text("Only the note body can be edited.","只能编辑精读正文"));const f=this.app.vault.getAbstractFileByPath(n.path);if(!f)throw Error(locale.text("Note not found","笔记不存在"));await this.app.vault.process(f,raw=>{if(raw!==base.raw)throw Error(locale.text("The note changed in Obsidian. Keep your draft and reopen the note.","Obsidian笔记已变化，请保留草稿后重新打开"));const head=raw.match(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/)?.[0]||'';return head+text;});return this.readDocument(n,'note');}
 decode(s){const m=s.match(/^---\r?\n([\s\S]*?)\r?\n---/);return m?parseYaml(m[1]):null;}
 async readState(id){const f=this.app.vault.getAbstractFileByPath(this.nebulibDir()+'/'+id+'.md');return f?this.decode(await this.app.vault.read(f)):{revision:0,human:{},auto:{},rejected:{},memos:[]};}
 mutate(p){const work=()=>this.writeHuman(p);const promise=this.queue.then(work,work);this.queue=promise.catch(()=>{});return promise;}
 async writeHuman(p){
  if(!/^[a-f0-9]{24}$/.test(p.id))throw Error(locale.text("Invalid paper ID","无效文献ID"));
  const lib=await this.library(),notes=lib.notes,taxonomy=lib.taxonomy;
  if(!notes.some(n=>n.id===p.id))throw Error(locale.text("Paper not found","文献不存在"));
  const vault=this.app.vault,store=this.nebulibDir();if(!vault.getAbstractFileByPath(store))await vault.createFolder(store);
  const path=store+'/'+p.id+'.md',file=vault.getAbstractFileByPath(path);let result;
  const apply=raw=>{
   const before=raw?this.decode(raw):{revision:0,human:{},auto:{},rejected:{},memos:[]};
   if(!before||p.revision!==before.revision)throw Error(locale.text("Record changed. Refresh and try again.","记录有变化，请刷新重试"));
   const s=JSON.parse(JSON.stringify(before));
   const fields=['manual_tags','clusters','strategies','topics','teams','paper_type','publication_format','sources','collections','domains','themes','routes','objects','endpoints','uses','status','scope'];
   if(p.action==='tag'){
    if(!fields.includes(p.field)||!p.value?.trim()||p.value.length>100)throw Error(locale.text("Invalid tag","无效标签"));
    const val=p.value.trim();if(s.removedTags)s.removedTags=s.removedTags.filter(x=>x.field!==p.field||x.value!==val);
    if((p.field==='clusters'||p.field==='strategies')&&taxonomy?.clusters?.length&&!taxonomy.clusters.some(c=>c.code===val))throw Error(locale.text("Cluster code is missing from the current taxonomy.","星团代码不在当前分类体系中"));
    const a=s.human[p.field]||=[];s.rejected[p.field]=(s.rejected[p.field]||[]).filter(v=>v!==val);if(!a.includes(val))a.push(val);
   }
   else if(p.action==='memo'){if(!p.text?.trim()||p.text.length>10000)throw Error(locale.text("Invalid memo length","简记长度无效"));s.memos.push({id:require('crypto').randomBytes(8).toString('hex'),text:p.text.trim(),tags:list(p.tags),locator:String(p.locator||''),done:false,time:new Date().toISOString()});}
   else if(p.action==='done'){const m=s.memos.find(m=>m.id===p.memo_id);if(!m)throw Error(locale.text("Memo not found","简记不存在"));m.done=!m.done;}
   else if(p.action==='relation'){if(p.target===p.id||!notes.some(n=>n.id===p.target)||!p.label?.trim())throw Error(locale.text("Select another paper and describe the connection.","请选择另一篇文献并填写关系说明"));const kind=p.kind||'manual';if(!['manual','citation'].includes(kind)||(kind==='citation'&&(!p.evidence?.trim()||p.evidence.length<8)))throw Error(locale.text("Provide at least eight characters of evidence for a citation.","引用连线需要至少8字符的核验依据"));(s.relations||=[]).push({target:p.target,label:p.label.slice(0,300),kind,evidence:String(p.evidence||'').slice(0,1000),recorded_by:'human',time:new Date().toISOString()});}
   else if(p.action==='restore'){
    const list=s.removedTags||[],i=list.findIndex(x=>x.field===p.field&&x.value===p.value);
    if(i<0||!fields.includes(p.field))throw Error(locale.text("No removal to undo","无可撤回的移除记录"));
    const [old]=list.splice(i,1),k=old.field;
    s.rejected[k]=(s.rejected[k]||[]).filter(x=>x!==old.value);
    if(old.manual&&!(s.human[k]||=[]).includes(old.value))s.human[k].push(old.value);
    if(old.auto.length&&!(s.auto[k]||=[]).some(x=>x.value===old.value))s.auto[k].push(...old.auto);
   }
   else if(p.action==='untag'){if(!fields.includes(p.field))throw Error(locale.text("Invalid field","无效字段"));
    if((s.rejected[p.field]||[]).includes(p.value))throw Error(locale.text("Removed","已移除"));
    (s.removedTags||=[]).push({field:p.field,value:p.value,manual:(s.human[p.field]||[]).includes(p.value),auto:(s.auto[p.field]||[]).filter(x=>x.value===p.value)});
    s.human[p.field]=(s.human[p.field]||[]).filter(v=>v!==p.value);s.rejected[p.field]=[...new Set([...(s.rejected[p.field]||[]),p.value])];s.auto[p.field]=(s.auto[p.field]||[]).filter(v=>v.value!==p.value);}
   else throw Error(locale.text("Unsupported manual action","不支持的人工操作"));
   s.revision++;s.paper_id=p.id;s.note_path=notes.find(n=>n.id===p.id).path;result={before,after:s};
   return '---\n'+stringifyYaml(s)+`---\n\n${locale.text("# Nebulib tags and memos","# Nebulib 标签与简记")}\n\n`+s.memos.map(m=>m.text).join('\n\n');
  };
  if(file)await vault.process(file,apply);else await vault.create(path,apply(''));
  const audit=store+'/plugin-audit.jsonl',row=JSON.stringify({time:new Date().toISOString(),actor:'human',paper_id:p.id,...result})+'\n';
  const af=vault.getAbstractFileByPath(audit);if(af)await vault.append(af,row);else await vault.create(audit,row);
  return result.after;
 }
};
