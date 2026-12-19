(function(scope){
'use strict';
const locale=typeof module!=='undefined'?require('./nebulib-i18n'):scope.NebulibLocale;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function classificationEvidence(c,labels={}){
 if(!c||c.stale)return '';
 const evidence=new Map(),facets=[];
 const add=(quote,where)=>{if(typeof quote==='string'&&quote.trim()&&!evidence.has(quote))evidence.set(quote,where);};
 const review=c.reviewed||{};
 if(Array.isArray(review.fulltext_checks))for(const item of review.fulltext_checks){
  if(item&&Number.isInteger(item.line)&&item.line>0)add(item.quote,`${locale.text("Full text, line","全文第")} `+item.line+` ${locale.text("","行")}`);
 }
 if(Array.isArray(review.literal_excerpt_support))for(const quote of review.literal_excerpt_support)add(quote,locale.text("Reading note","精读笔记"));
 for(const [k,tags] of Object.entries(c.facets||{})){
  if(!Array.isArray(tags))continue;
  for(const tag of tags){
   if(!tag||!tag.evidence||evidence.has(tag.evidence))continue;
   const label=[labels[k]||k,tag.value,tag.verification,tag.source].filter(Boolean).join(' · ');
   facets.push('<p class="at-muted">'+esc(label)+'<br>'+esc(tag.evidence)+'</p>');
  }
 }
 if(!evidence.size&&!facets.length)return '';
 const quotes=[...evidence].map(([q,label])=>'<p class="at-proof"><small>'+esc(label)+'</small><br>'+esc(q)+'</p>');
 return `<details class="at-evidence"><summary>${locale.text("Show evidence","查看分类证据")}</summary>`+[...quotes,...facets].join('')+'</details>';
}
function readerLinks(n,kind){
 const key=v=>/^[A-Z0-9]{8}$/.test(v||'');
 const doi=String(n.doi||'').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'');
 const button=(attr,label,available,reason,title)=>`<button type="button" ${attr} ${available?'':'disabled'} title="${esc(available?title:reason)}">${label}</button>`;
 const full=Boolean(n.fulltext_path&&n.fulltext_available!==false);
 return `<div class="at-resources" role="group" aria-label="${locale.text("Paper links","文献链接")}">`+
  button('data-act="zotero"',locale.text("Zotero item","Zotero 条目"),key(n.zotero_key),locale.text("Missing or invalid Zotero item key","未记录有效的 Zotero 条目键"),locale.text("Show in Zotero","在 Zotero 中定位条目"))+
  (key(n.pdf_key)||n.local_pdf
   ?button('data-act="pdf"',locale.text("Full text","全文"),true,'',key(n.pdf_key)?locale.text("Open PDF in Zotero","在 Zotero 中打开 PDF"):locale.text("Open vault PDF","打开库内 PDF"))
   :button('data-reader="fulltext" aria-pressed="'+(kind==='fulltext')+'"',locale.text("Full text","全文"),full,locale.text("No linked PDF or text. Check Zotero or the DOI.","未关联 PDF 或全文，请查看 Zotero 条目或 DOI"),locale.text("Read Markdown in the left pane","在左栏阅读 Markdown 全文")))+
  button('data-act="doi"','DOI',/^10\.\d{4,9}\/\S+$/i.test(doi),locale.text("No valid DOI","未记录有效 DOI"),doi)+'</div>';
}
function hideLegacyLinks(rendered){
 for(const row of rendered.querySelectorAll('tr')){
  const cells=row.querySelectorAll('td');
  if(cells.length===2&&cells[0].textContent.trim()==='链接'&&/Zotero|全文|PDF|DOI/i.test(cells[1].textContent)&&!cells[1].querySelector('a:not([href^="zotero:"]):not([href*="doi.org/"]):not(.internal-link):not([data-href])'))row.remove();
 }
 for(const el of rendered.querySelectorAll('p,li')){
  if(el.querySelector('ul,ol,img,table,pre')||!el.querySelector('a[href^="zotero:"]'))continue;
  const copy=el.cloneNode(true);
  for(const a of copy.querySelectorAll('a'))if(/^(?:Zotero\s*(?:条目|PDF)?|(?:原文\s*)?PDF|全文(?:\s*Markdown)?|DOI)$/i.test(a.textContent.trim()))a.remove();
  if(!copy.textContent.replace(/[\s·；;|，,：:]/g,'').replace(/^链接$/,''))el.remove();
 }
}
function journalInfo(j={}){
 const text=v=>['string','number'].includes(typeof v)?String(v).trim():'';
 const name=text(j.name), fields=[];
 function add(label,value,year){
  if(!value)return;
  const date=/^\d{4}$/.test(text(year))?text(year):'';
  fields.push(`<span><small>${label}</small> <strong>${esc(value)}</strong>${date?`<small>${date}</small>`:''}</span>`);
 }
 const impact=text(j.impact);
 if(/^\d+(?:\.\d+)?$/.test(impact))add(locale.text("Impact factor","影响因子"),impact,j.impactYear);
 const q=text(j.jcr).toUpperCase();
 if(/^Q?[1-4]$/.test(q))add('JCR','Q'+q.slice(-1),j.jcrYear);
 const z=text(j.cas);
 if(/^[1-4一二三四]区?$/.test(z))add(locale.text("CAS tier","中科院"),locale.text(String("一二三四".indexOf(z[0])+1||z[0]),z.replace(/区?$/,"区")),j.casYear);
 if(!name&&!fields.length)return '';
 return `<div class="at-journal">${name?`<div>${esc(name)}</div>`:''}${fields.join('')}</div>`;
}
const light=typeof module!=='undefined'?require('./nebulib-sky'):scope.NebulibSky;
const graph=typeof module!=='undefined'?require('./nebulib-graph'):scope.NebulibGraph;
const {displayValue,disposition,pairedFacetDefs,pairedItems,hash,major,groupKeys,visualKeys,buildFacetLabels,buildFilterLabels,filterOptions,matchesTags,values,layout,relations,brightness,stellarColor,constrainCamera}=graph;
const {createDraftSession}=typeof module!=='undefined'?require('./nebulib-draft'):scope.NebulibDraft;
// Native window fullscreen leaves Escape available for Nebulib navigation.
// A CSS overlay alone is never considered a successful fullscreen entry.
// Every branch is a navigation choice; unmapped papers remain reachable without inventing classification.
function constellationDirectory(scene,catalog,key){
 const members=scene.nodes.filter(n=>n.visualMemberships.includes(key)),branches=catalog.groups.filter(g=>g.parent===key),mapped=new Set(branches.flatMap(g=>g.members));
 const remaining=members.filter(n=>!mapped.has(n.id));
 return [...branches,...(remaining.length?[{id:key+'.unmapped',parent:key,label:locale.text("Unmapped","尚未细分"),definition:locale.text("This paper belongs to the field but has no verified subfield yet.","已归属当前分区，但尚未完成有依据的二级映射。"),members:remaining.map(n=>n.id),coverage:[],rejected:[]}]:[])];
}
function createFullscreenController(root,{native,onChange=()=>{},onError=()=>{}}={}){
 const doc=root.ownerDocument;let home=null,mode=null,pending=null;
 function place(active){if(active&&!home){home=doc.createComment('nebulib fullscreen home');root.before(home);doc.body.append(root);root.classList.add('nebulib-fullscreen-host');}else if(!active&&home){home.replaceWith(root);home=null;root.classList.remove('nebulib-fullscreen-host');}}
 function restore(){mode=null;place(false);onChange(false);}
 function set(active){if(pending)return pending.then(()=>set(active));if(active===!!home)return Promise.resolve(true);
  const work=(async()=>{try{if(active){place(true);if(native){await native(true);mode='native';}else{if(!root.requestFullscreen)throw Error(locale.text("Full screen is unavailable","系统全屏接口不可用"));await root.requestFullscreen({navigationUI:'hide'});if(doc.fullscreenElement!==root)throw Error(locale.text("Could not enter full screen","系统未进入全屏"));mode='dom';}onChange(true);}else{if(mode==='dom'&&doc.fullscreenElement===root)await doc.exitFullscreen();else if(mode==='native')await native(false);restore();}return true;}catch(e){if(active)restore();onError(e);return false;}})();
  pending=work.finally(()=>{pending=null;});return pending;
 }
 return {set,active:()=>!!home,changed(){if(mode==='dom'&&doc.fullscreenElement!==root)restore();}};
}
// Locate a clicked rendered text node in Markdown, using neighbouring visible
// text to distinguish repeated words. Keep source offsets (including CRLF).
function sourceCaretOffset(source,text,offset,before='',after=''){
 const normal=s=>s.replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/[#*_`~>|\[\]\\]/g,'').replace(/\s+/g,'');
 const quote=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const parts=[...text.matchAll(/\S+|\s+/g)];if(!parts.some(p=>/\S/.test(p[0])))return 0;
 const pattern=parts.map(p=>/\s/.test(p[0][0])?'\\s+':quote(p[0])).join('');
 let best=null;for(const match of source.matchAll(new RegExp(pattern,'g'))){
  const left=normal(source.slice(Math.max(0,match.index-220),match.index)),right=normal(source.slice(match.index+match[0].length,match.index+match[0].length+220));
  const a=normal(before).slice(-100),b=normal(after).slice(0,100);let score=0;
  for(let i=1;i<=Math.min(a.length,left.length)&&a.at(-i)===left.at(-i);i++)score++;
  for(let i=0;i<Math.min(b.length,right.length)&&b[i]===right[i];i++)score++;
  // Translate whitespace runs that render as one space back to source lengths.
  let local=0;const actual=[...match[0].matchAll(/\S+|\s+/g)];for(let i=0;i<parts.length;i++){const p=parts[i];if(offset<=p.index+p[0].length){local=actual[i].index+Math.min(offset-p.index,actual[i][0].length);break;}local=match[0].length;}
  if(!best||score>best.score)best={score,offset:match.index+Math.max(0,local)};
 }
 return best?.offset??0;
}
function clickedSourceOffset(rendered,event,source){
 const doc=rendered.ownerDocument;const point=doc.caretPositionFromPoint?.(event.clientX,event.clientY),range=!point&&doc.caretRangeFromPoint?.(event.clientX,event.clientY);
 const node=point?.offsetNode||range?.startContainer,offset=point?.offset??range?.startOffset;
 if(!node||node.nodeType!==3||!rendered.contains(node))return null;
 const context=doc.createRange();context.selectNodeContents(rendered);context.setEnd(node,0);const before=context.toString();context.selectNodeContents(rendered);context.setStart(node,node.textContent.length);const after=context.toString();
 return sourceCaretOffset(source,node.textContent,offset,before,after);
}
// Pillar emphasis is a display preference, independent of placement and bibliography.
function stellarEmphasis(n,{pillarGlow=true,active=false,group=null,lum=1,tagPinned=false}={}){const boosted=pillarGlow&&n.pillar;return {member:tagPinned||!group||(group===graph.COMMON?Boolean(n.commonRegion):n.visualMemberships.includes(group)||graph.stellarType(n)==='pulsar'&&n.memberships.includes(group)||pillarGlow&&n.bridgeGroups.includes(group)),core:active?3.8:boosted?3.2:2+hash(n.id+'size')*.65,halo:active?25:boosted?20:9+lum*7};}
// One renderer serves both the paper nodes and the equal-age legend samples.
function drawStellarAdornment(ctx,p,profile,stellar,core,time,reduced,active=false){
 const tint=stellar.halo,pulse=reduced?.5:.5+.5*Math.sin(time*.0014),turn=reduced?0:time*.00005;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.4);ctx.strokeStyle=tint+'aa';ctx.lineWidth=.8;
 if(profile.shape==='ring-star'){ctx.beginPath();ctx.ellipse(0,0,core+9,core+3,-.25,0,Math.PI*2);ctx.stroke();ctx.fillStyle=stellar.core;ctx.beginPath();ctx.arc(Math.cos(turn)*(core+9),Math.sin(turn)*(core+3),.9,0,Math.PI*2);ctx.fill();}
 if(profile.shape==='eccentric-star'){ctx.beginPath();ctx.ellipse(3,0,core+8,core+4,.2,-.4,Math.PI*1.65);ctx.stroke();}
 if(profile.shape==='corona'||profile.form==='thesis')for(let i=0;i<2;i++){ctx.strokeStyle=tint+(i?'55':'88');ctx.beginPath();ctx.ellipse(0,0,core+5+i*4+pulse,core+5+i*4+pulse,0,0,Math.PI*2);ctx.stroke();}
 if(profile.shape==='comet'||profile.form==='letter'){const reach=active?29:23,tail=ctx.createLinearGradient(0,0,reach,7);tail.addColorStop(0,tint+'a0');tail.addColorStop(1,tint+'00');ctx.fillStyle=tail;ctx.beginPath();ctx.moveTo(0,-1);ctx.quadraticCurveTo(reach*.45,1,reach,4+pulse*3);ctx.lineTo(reach,10);ctx.quadraticCurveTo(reach*.45,6,0,2);ctx.fill();}
 if(profile.form==='conference-paper'||profile.form==='conference-abstract'){const full=profile.form==='conference-paper';ctx.rotate(full?turn:0);ctx.beginPath();ctx.ellipse(0,0,core+7,core+5,0,.2,Math.PI*1.15);ctx.stroke();if(full){ctx.strokeStyle=tint+'65';ctx.beginPath();ctx.ellipse(0,0,core+11,core+8,0,Math.PI*1.1,Math.PI*1.95);ctx.stroke();}}
 if(profile.status){ctx.strokeStyle=stellar.core+'b0';ctx.lineWidth=.8;ctx.beginPath();if(profile.status==='retracted'){ctx.moveTo(7,5);ctx.lineTo(12,10);ctx.moveTo(12,5);ctx.lineTo(7,10);}else{ctx.rect(7,5,4,4);}ctx.stroke();}
 ctx.restore();
}
function drawNucleus(ctx,p,scale,time,reduced){
 const r=Math.max(9,Math.min(26,17*scale)),disk=r*3.1,t=reduced?0:time*.0002;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.25);
 const haze=ctx.createRadialGradient(0,0,r*.8,0,0,disk*1.2);haze.addColorStop(0,'#edc9a621');haze.addColorStop(.5,'#8da7c30a');haze.addColorStop(1,'#8da7c300');ctx.fillStyle=haze;ctx.fillRect(-disk*1.2,-disk*1.2,disk*2.4,disk*2.4);
 for(let i=0;i<16;i++){ctx.strokeStyle=i%3?'#ecd4ab20':'#c8dded3d';ctx.lineWidth=.45;ctx.beginPath();ctx.ellipse(0,0,disk*(.56+i*.027),r*(.3+i*.01),0,0,Math.PI*2);ctx.stroke();}
 ctx.fillStyle='#010309';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
 const lens=ctx.createLinearGradient(-r*1.4,0,r*1.4,0);lens.addColorStop(0,'#a3bdce20');lens.addColorStop(.5,'#ffe2bccc');lens.addColorStop(1,'#a3bdce30');ctx.strokeStyle=lens;ctx.lineWidth=1.2;ctx.shadowColor='#eac698';ctx.shadowBlur=5;ctx.beginPath();ctx.arc(0,0,r*1.13,Math.PI*.95,Math.PI*2.04);ctx.stroke();ctx.shadowBlur=0;
 ctx.strokeStyle='#f1d5ab80';ctx.lineWidth=.8;ctx.beginPath();ctx.ellipse(0,0,disk,r*.37,0,0,Math.PI);ctx.stroke();
 for(let i=0;i<10;i++){const a=t+i*Math.PI*2/10;ctx.fillStyle='#e3d7c078';ctx.beginPath();ctx.arc(Math.cos(a)*disk*.8,Math.sin(a)*r*.35,.55,0,Math.PI*2);ctx.fill();}
 ctx.restore();
}
function recentIds(notes){
 const byId=new Map();
 for(const n of notes){
  if(!(n.addedAt>0))continue;
  const prev=byId.get(n.id);
  if(!prev||n.addedAt<prev.addedAt||(n.addedAt===prev.addedAt&&n.fileCreated<prev.fileCreated))byId.set(n.id,n);
 }
 return new Set([...byId.values()].sort((a,b)=>b.addedAt-a.addedAt||(b.fileCreated||0)-(a.fileCreated||0)||a.id.localeCompare(b.id)).slice(0,10).map(n=>n.id));
}
function galaxyName(library){
 for(const value of [library.research_topic,library.taxonomy?.research_topic]){
  if(typeof value==='string'&&value.trim())return value.trim();
 }
 return 'Nebulib';
}
function mountNebulib(root,adapter){
root.innerHTML=`<div class="at-app"><header><div class="at-controls"><details class="at-year-picker"><summary>${locale.text("Year","出版年份")}</summary><div class="at-years"></div></details><details class="at-year-picker"><summary>${locale.text("Fields","文献分区")}</summary><div class="at-clusters at-years"></div></details><details class="at-tag-picker at-year-picker"><summary>${locale.text("Tags","标签筛选")}<span class="at-filter-count"></span></summary><div class="at-tag-panel"><details class="at-tag-field"><summary aria-label="${locale.text("Filter by paper type","标签维度：文献类型")}">${locale.text("Paper type","文献类型")}</summary><div class="at-tag-field-list" role="group" aria-label="${locale.text("Filter by","标签维度")}"></div></details><div class="at-tag-selected"></div><div class="at-tag-options"></div><p class="at-tag-help"></p><button data-act="clear-tags">${locale.text("Clear tags","清空标签筛选")}</button></div></details><details class="at-constellation-picker at-year-picker"><summary>${locale.text("Constellations","二级星座")}</summary><div class="at-constellation-panel"></div></details><button data-act="overview">${locale.text("Overview","总览")}</button><select class="at-lines" aria-label="${locale.text("Show links","关系显示")}"><option value="selected">${locale.text("On hover or selection","悬浮或选中显示关系")}</option><option value="off">${locale.text("Hide all links","隐藏全部关系")}</option><option value="all">${locale.text("Show all links","显示全部关系")}</option></select><label title="${locale.text("Decorative dust is excluded from paper counts.","装饰星尘不计入文献")}"><input type="checkbox" class="at-atmosphere" checked>${locale.text("Dust","星尘")}</label><label title="${locale.text("Highlight papers cited across fields without changing their positions or citations.","控制柱石额外星核、光晕及跨分区保亮，不改变位置或引用")}"><input type="checkbox" class="at-pillar-glow" checked>${locale.text("Pillars","柱石常亮")}</label><label><input type="checkbox" class="at-constellation-lines" checked>${locale.text("Outlines","星座虚线")}</label><label><input type="checkbox" class="at-manual" checked>${locale.text("Manual links","人工关系")}</label><button data-act="fit">${locale.text("Fit","全局")}</button><button data-act="fullscreen">${locale.text("Full screen","全屏")}</button><button data-act="reload">${locale.text("Refresh","刷新")}</button></div></header><div class="at-body"><aside class="at-reader" hidden></aside><section class="at-universe"><canvas aria-label="${locale.text("Drag to pan the literature map. Scroll to zoom.","文献时间星团，可拖动平移、滚轮缩放")}"></canvas><button class="at-nucleus" data-act="topic"></button><form class="at-topic-editor" hidden><label>${locale.text("Research topic","研究主题")}<input class="at-topic-input" maxlength="80" required></label><div><button type="button" data-act="cancel-topic">${locale.text("Cancel","取消")}</button><button type="submit">${locale.text("Save","保存")}</button></div></form><section class="at-stellar-key" aria-label="${locale.text("Paper types and star shapes","文献类型与星体示例")}"><h3>${locale.text("Paper type","文献类型")}</h3><div class="at-stellar-panel"></div><small>${locale.text("Shape = type · Color = year","形态表示类型 · 星色表示发表年份")}<br>${locale.text("Flares · 10 latest additions","十字星芒 · 最近纳入 10 篇")}</small></section><div class="at-tooltip" hidden></div><div class="at-cluster-info" hidden></div><div class="at-legend"></div><div class="at-hint"><span class="at-age-key" title="${locale.text("Missing or future dates appear gray.","按发表年限连续过渡；缺失或未来年份为灰白色")}">${locale.text("Blue: recent → Red: older","星色：蓝白 新 → 橙红 旧")}</span></div><div class="at-status" role="status"></div></section><aside class="at-side"></aside></div><footer><div class="at-stats" aria-live="polite">${locale.text("Loading papers…","正在读取文献…")}</div><div class="at-searchbar"><span>⌕</span><input class="at-search" placeholder="${locale.text("Search papers, authors, tags, memos or links…","搜索文献、作者、标签、简记或关系说明…")}" aria-label="${locale.text("Search papers","搜索文献")}"><button data-act="clear">${locale.text("Clear","清除")}</button></div><div class="at-results"></div></footer></div>`;
const view=root.ownerDocument.defaultView;const $=s=>root.querySelector(s),canvas=$('canvas'),ctx=canvas.getContext('2d'),controller=new view.AbortController(),signal=controller.signal;let library={notes:[],reports:[]},scene={nodes:[],centers:[]},edges=[],constellations={groups:[],issues:[]},constellationFilter=null,selected=null,query='',groupFilter=null,tagFilters=[],camera={x:0,y:0,z:1},width=0,height=0,raf,hover=null,drag=null,disposed=false,last=0,hoverGroup=null,focusedGroup=null,yearSelection=new Set(),targets=new Map(),sky=null,skyTiles=new Map(),field=[],autoFit=true,cameraGoal=null,lastPanel=null,clouds=new Map();const reduced=view.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Obsidian supplies the tooltip from aria-label. A title or canvas label here
// would give the same button a second tooltip.
const topicButton=$('.at-nucleus');
function updateTopic(name){
 if(typeof name==='string')library.research_topic=name;
 const label=galaxyName(library);
 if(topicButton.getAttribute('aria-label')!==label)topicButton.setAttribute('aria-label',label);
}
updateTopic();
adapter.onTopic?.(updateTopic);
const optics=light.makeSky(root.ownerDocument);
let skyStyle='flow',byPaper=new Map(),recent=new Set();
let busyUntil=0;
function requestPaint(){
 busyUntil=view.performance.now()+1700;
}
function changeSky(value){
 if(!['classic','cinema','flow'].includes(value)||value===skyStyle)return;
 skyStyle=value;
 requestPaint();
}
adapter.onSkyStyle?.(changeSky);
const samples=[['star',null,locale.text("Research paper","研究文章 / 默认")],['pulsar',null,locale.text("Review / Meta-analysis","综述 / Meta分析")],['comet','letter',locale.text("Letter","Letter / 通讯")],['protostar-paper','conference-paper',locale.text("Proceedings","会议论文 / 纪要")],['protostar-abstract','conference-abstract',locale.text("Meeting abstract","会议摘要")],['ring-star',null,locale.text("Methods / Protocol","方法 / 实验方案")],['corona','thesis',locale.text("Thesis","学位论文")],['eccentric-star',null,locale.text("Commentary","观点 / 社论 / 述评")]];
$('.at-stellar-panel').innerHTML=samples.map(([shape,form,label])=>`<div><canvas width="58" height="42" data-shape="${shape}" data-form="${form||''}"></canvas><span>${esc(label)}<small>${esc(graph.stellarLabels[shape])}</small></span></div>`).join('');
for(const sample of root.querySelectorAll('.at-stellar-panel canvas')){const c=sample.getContext('2d'),p={x:24,y:21},stellar=stellarColor({year:2019}),profile={shape:sample.dataset.shape,form:sample.dataset.form};drawStellarAdornment(c,p,profile,stellar,2.6,0,true);if(profile.shape==='pulsar'){c.strokeStyle=stellar.halo;c.beginPath();c.moveTo(5,21);c.lineTo(43,21);c.stroke();c.beginPath();c.arc(24,21,5.5,0,Math.PI*2);c.stroke();}c.fillStyle=stellar.halo;c.beginPath();c.arc(p.x,p.y,2.6,0,Math.PI*2);c.fill();c.fillStyle=stellar.core;c.beginPath();c.arc(p.x,p.y,1.3,0,Math.PI*2);c.fill();}

function on(el,event,fn,opts={}){el.addEventListener(event,fn,{...opts,signal});}
function activeBranch(){return constellations.groups.find(g=>g.id===constellationFilter)||constellationDirectory(scene,constellations,focusedGroup).find(g=>g.id===constellationFilter);}
function matches(n){return (!constellationFilter||activeBranch()?.members.includes(n.id))&&matchesTags(n,tagFilters,library.taxonomy)&&(!groupFilter||(groupFilter===graph.COMMON?disposition(n)==='common':visualKeys(n,library.taxonomy).includes(groupFilter)||groupKeys(n,library.taxonomy).includes(groupFilter)))&&(!query||JSON.stringify([n.title,n.authors,n.author_list,n.source_tags,n.source_fields,n.classification,n.state,constellations.groups.filter(g=>g.members.includes(n.id)||g.coverage.includes(n.id)).map(g=>[g.label,g.id])]).toLowerCase().includes(query));}
function renderConstellations(){const panel=$('.at-constellation-panel');panel.innerHTML=`<p>${locale.text("Dotted outlines mark subfields. Select one to highlight its papers without moving them.","二级分支按稀疏点划线组成星座，属于分类组织线，不计入引用；点击只原位筛选。")}</p><button data-act="clear-constellation">${locale.text("Clear constellation","清除星座筛选")}</button>`+constellations.groups.map(g=>`<section><button data-constellation="${esc(g.id)}" aria-pressed="${constellationFilter===g.id}">${esc(displayValue('clusters',g.parent,library.taxonomy))} / ${esc(g.label)} · ${g.members.length}</button><small>${esc(g.definition)}</small><small>${locale.text("Review coverage","综述讨论覆盖")} ${g.coverage.length} ${locale.text("· Needs review","· 依据待复核")} ${g.rejected.length}</small></section>`).join('')+(!constellations.groups.length?`<p>${locale.text("No verified subfields yet.","尚未收录有依据的二级分支，不按技术标签猜星座。")}</p>`:'')+constellations.issues.map(issue=>`<p>${esc(issue)}</p>`).join('');}
let tagDimension='paper_type';
function renderTagDimensions(){const labels=buildFilterLabels(library.taxonomy);if(!labels[tagDimension])tagDimension='paper_type';$('.at-tag-field-list').innerHTML=Object.entries(labels).map(([key,label])=>`<button type="button" data-tag-dimension="${esc(key)}" aria-pressed="${key===tagDimension}">${esc(label)}</button>`).join('');const summary=$('.at-tag-field summary');summary.textContent=labels[tagDimension];summary.setAttribute('aria-label',locale.text("Filter by: ","标签维度：")+labels[tagDimension]);}
function renderTagFilters(){const labels=buildFilterLabels(library.taxonomy),field=tagDimension,options=filterOptions(library.notes,field,library.taxonomy);$('.at-filter-count').textContent=tagFilters.length?' · '+tagFilters.length:'';$('.at-tag-options').innerHTML=options.map(o=>`<button data-filter-field="${esc(field)}" data-filter-value="${esc(o.value)}" aria-pressed="${tagFilters.some(f=>f.field===field&&f.value===o.value)}">${esc(displayValue(field,o.value,library.taxonomy))} <small>${o.count}</small></button>`).join('')||`<small>${locale.text("No tags in this category","当前没有此类标签")}</small>`;$('.at-tag-selected').innerHTML=tagFilters.map(f=>`<button data-filter-field="${esc(f.field)}" data-filter-value="${esc(f.value)}" aria-pressed="true">${esc(labels[f.field]||f.field)} · ${esc(displayValue(f.field,f.value,library.taxonomy))} ×</button>`).join('');$('.at-tag-help').textContent=`${library.notes.filter(n=>matchesTags(n,tagFilters,library.taxonomy)).length} / ${library.notes.length} ${locale.text("papers · Match any tag within a category and all selected categories. Cyan dashes connect matching tags.","篇 · 同一维度任选其一，不同维度同时满足；青色虚线表示同标签，星点保持原位")}`;}
on($('.at-tag-field-list'),'click',e=>{const button=e.target.closest('[data-tag-dimension]');if(!button)return;tagDimension=button.dataset.tagDimension;const labels=buildFilterLabels(library.taxonomy),picker=$('.at-tag-field'),summary=picker.querySelector('summary');summary.textContent=labels[tagDimension]||tagDimension;summary.setAttribute('aria-label',locale.text("Filter by: ","标签维度：")+(labels[tagDimension]||tagDimension));for(const option of picker.querySelectorAll('button'))option.setAttribute('aria-pressed',String(option===button));picker.open=false;summary.focus({preventScroll:true});renderTagFilters();});on($('.at-tag-picker'),'toggle',()=>{if(!$('.at-tag-picker').open)$('.at-tag-field').open=false;});
renderTagDimensions();
function toast(s){$('.at-status').textContent=s;}
function moveCamera(next){requestPaint();next=constrainCamera(next,width,height,scene.bounds);if(reduced)camera=next;else cameraGoal=next;}
function fit(){
 autoFit=true;
 const legend=$('.at-stellar-key'),key=$('.at-legend');
 const inset=legend?.offsetWidth?legend.offsetLeft+legend.offsetWidth:0;
 const bottom=key?.offsetHeight?height-key.offsetTop+24:Math.min(80,height*.08);
 const top=inset?86:Math.min(76,height*.08);
 const frame=light.overviewFrame(scene.nodes,width,height,inset,top,bottom);
 // Very tall or wide windows may need more sky than the model's default
 // camera bounds. Keep the visible sky inside the panning limits.
 if(scene.bounds&&frame.z>0){
  const {x,y,z}=frame,dx=width/(2*z)+5,dy=height/(2*z)+5;
  const b=scene.bounds;
  b.left=Math.min(b.left,-x-dx);b.right=Math.max(b.right,-x+dx);
  b.top=Math.min(b.top,-y-dy);b.bottom=Math.max(b.bottom,-y+dy);
 }
 moveCamera(frame);
}
function project(){targets=new Map();renderYears();}
function renderYears(){$('.at-year-picker .at-years').innerHTML=`<button data-act="all-years">${locale.text("All years","点亮全部年份")}</button><button data-act="no-years">${locale.text("Clear years","清除年份")}</button>`+scene.years.map(y=>`<button aria-pressed="${yearSelection.has(y)}" data-year="${y}">${y}</button>`).join('');}
function enterGroup(key){autoFit=false;focusedGroup=key;constellationFilter=null;hover=null;hoverGroup=null;renderConstellations();groupFilter=null;selected=null;const g=scene.centers.find(g=>g.key===key),members=[g,...scene.nodes.filter(n=>n.visualMemberships.includes(key))].map(n=>rotatePoint(n.x,n.y,angle)),
 xs=members.map(n=>n.x),ys=members.map(n=>n.y),left=Math.min(...xs)-90,right=Math.max(...xs)+90,top=Math.min(...ys)-90,bottom=Math.max(...ys)+90;moveCamera({x:-(left+right)/2,y:-(top+bottom)/2,z:Math.min(width/Math.max(650,right-left),height/Math.max(570,bottom-top))});renderResults();renderSide();}

function resize(){requestPaint();const r=canvas.getBoundingClientRect();if(r.width<=0||r.height<=0)return;const d=Math.min(view.devicePixelRatio||1,2),pw=Math.round(r.width*d),ph=Math.round(r.height*d);if(canvas.width===pw&&canvas.height===ph&&width===r.width&&height===r.height)return;width=r.width;height=r.height;if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;ctx.setTransform(d,0,0,d,0,0);if(autoFit||!last||camera.z<.15)fit();draw(view.performance.now(),true);}
const ro=new view.ResizeObserver(resize);ro.observe(canvas);
// Rotate only the projected map. Stored positions and camera bounds stay in library coordinates.
let sceneTime = 0;
let overviewTime = 0;
let angle = 0;
let focusShade = 0;
function rotatePoint(x, y, radians) {
 const cos = Math.cos(radians);
 const sin = Math.sin(radians);
 return {x: x*cos - y*sin, y: x*sin + y*cos};
}
function projectPoint(x, y) {
 return {x: width/2 + (x + camera.x)*camera.z, y: height/2 + (y + camera.y)*camera.z};
}
function position(n) {
 const point = rotatePoint(n.dx ?? n.x, n.dy ?? n.y, angle);
 return projectPoint(point.x, point.y);
}
function pick(e){const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,distance=16;for(const n of scene.nodes){if(!matches(n)||(yearSelection.size&&!yearSelection.has(Number(n.year))))continue;const p=position(n),d=Math.hypot(x-p.x,y-p.y);if(d<distance){best=n;distance=d;}}return best;}
// The decorative sky is cached; its particles are never paper hit targets.
function skyTile(tx,ty,level){
 const key=tx+':'+ty+':'+level;if(skyTiles.has(key)){const c=skyTiles.get(key);skyTiles.delete(key);skyTiles.set(key,c);return c;}
 const size=768,scale=2**level,worldSize=size*scale,c=root.ownerDocument.createElement('canvas');c.width=c.height=size;const b=c.getContext('2d'),w=96,pix=b.createImageData(w,w);
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){const wx=tx*worldSize+x/w*worldSize,wy=ty*worldSize+y/w*worldSize,band=wy+wx*.28-180*Math.sin(wx/1400),plane=Math.exp(-((band/450)**2)),outer=1-Math.exp(-(wx*wx+wy*wy)/330000),wisps=.6+.18*Math.sin(wx/170+Math.sin(wy/140))+.14*Math.sin(wy/77+wx/230),light=plane*outer*wisps,i=(y*w+x)*4;pix.data[i]=3+light*24;pix.data[i+1]=6+light*30;pix.data[i+2]=12+light*43;pix.data[i+3]=255;}
 const wash=root.ownerDocument.createElement('canvas');wash.width=wash.height=w;wash.getContext('2d').putImageData(pix,0,0);b.drawImage(wash,0,0,size,size);
 if($('.at-atmosphere').checked)for(let i=0;i<12000;i++){const seed=key+':'+i,nx=hash(seed+'x'),ny=hash(seed+'y'),wx=(tx+nx)*worldSize,wy=(ty+ny)*worldSize,outer=1-Math.exp(-(wx*wx+wy*wy)/330000),plane=Math.exp(-(((wy+wx*.28-180*Math.sin(wx/1400))/420)**2)),m=hash(seed+'m'),alpha=(.12+plane*.24+m**9*.4)*(.22+.78*outer);b.fillStyle=`rgba(${i%7?'187,208,234':'223,199,171'},${alpha})`;const r=m>.998?1.25:m>.95?.85:.48;b.fillRect(nx*size,ny*size,r,r);}
 // Global cells draw overlapping objects into both neighbouring tiles, avoiding cut seams.
 const cell=680;for(let gx=Math.floor(tx*worldSize/cell)-1;gx<=Math.ceil((tx+1)*worldSize/cell)+1;gx++)for(let gy=Math.floor(ty*worldSize/cell)-1;gy<=Math.ceil((ty+1)*worldSize/cell)+1;gy++){const seed='galaxy:'+gx+':'+gy,wx=(gx+hash(seed+'x'))*cell,wy=(gy+hash(seed+'y'))*cell;if(Math.hypot(wx,wy)<600)continue;const x=(wx-tx*worldSize)/scale,y=(wy-ty*worldSize)/scale,r=(30+hash(seed+'s')*70)/scale;if(x<-r*2||x>size+r*2||y<-r*2||y>size+r*2)continue;b.save();b.translate(x,y);b.rotate(hash(seed+'t')*Math.PI);b.scale(1,.22+hash(seed+'e')*.6);const g=b.createRadialGradient(0,0,0,0,0,r);g.addColorStop(0,'#e6ceb780');g.addColorStop(.17,'#b2c9e83a');g.addColorStop(1,'#a2c0ef00');b.fillStyle=g;b.fillRect(-r,-r,r*2,r*2);for(let i=0;i<450;i++){const d=hash(seed+i+'r')**.8*r,a=d/r*7+i%3*Math.PI*2/3+(hash(seed+i+'a')-.5)*.8;b.fillStyle='#c7d6e53b';b.fillRect(Math.cos(a)*d,Math.sin(a)*d,.55,.55);}b.restore();}
 skyTiles.set(key,c);while(skyTiles.size>16)skyTiles.delete(skyTiles.keys().next().value);return c;
}
function drawSky(){const level=Math.max(0,Math.ceil(Math.log2(1/camera.z))),size=768*2**level,left=-width/(2*camera.z)-camera.x,top=-height/(2*camera.z)-camera.y,right=left+width/camera.z,bottom=top+height/camera.z;for(let x=Math.floor(left/size);x<=Math.floor(right/size);x++)for(let y=Math.floor(top/size);y<=Math.floor(bottom/size);y++){const p=projectPoint(x*size,y*size);ctx.drawImage(skyTile(x,y,level),p.x,p.y,size*camera.z+.5,size*camera.z+.5);}}
// Small deterministic value-noise maps are generated once per partition, not per frame.
function nebula(group,index){
 const c=root.ownerDocument.createElement('canvas');c.width=384;c.height=256;const b=c.getContext('2d'),pixels=b.createImageData(c.width,c.height),seed=Math.floor(hash(group.key)*65535),colour=(group.color||graph.groupColor(group.key)).slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*.95));
 function random(x,y){let v=Math.imul(x,374761393)^Math.imul(y,668265263)^seed;v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967295;}
 function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);return (random(ix,iy)*(1-u)+random(ix+1,iy)*u)*(1-v)+(random(ix,iy+1)*(1-u)+random(ix+1,iy+1)*u)*v;}
 function fbm(x,y){let result=0,weight=.53;for(let i=0;i<5;i++){result+=noise(x,y)*weight;x=x*2.03+13.7;y=y*2.03+7.9;weight*=.48;}return result;}
 if(group.key===graph.COMMON){
  // Low-frequency cloud banks and dark pockets, without ridges or tangential strands.
  for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
   const nx=2*x/c.width-1,ny=2*y/c.height-1,r=Math.hypot(nx,ny);
   const edge=Math.max(0,Math.min(1,(1-r)/.45)),center=.34+.66*Math.min(1,r/.40);
   const bank=fbm(nx*3+21,ny*3+11),detail=fbm(nx*9+42,ny*9+17);
   const density=edge*edge*center*(.12+.88*Math.min(1,Math.max(0,(bank+detail*.24-.30)*3.15)));
   const i=(y*c.width+x)*4;pixels.data[i]=colour[0];pixels.data[i+1]=colour[1];pixels.data[i+2]=colour[2];pixels.data[i+3]=density*88;
  }
  b.putImageData(pixels,0,0);return c;
 }
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const nx=(x/c.width-.5)*2,ny=(y/c.height-.5)*2,warp=fbm(nx*2+7,ny*2+11),base=fbm(nx*3+warp*2+21,ny*3+warp*2+41),filament=Math.pow(Math.max(0,1-Math.abs(base-.49)*6),3),spine=ny+.21*Math.sin(nx*4+seed)+.3*(warp-.5),envelope=Math.exp(-nx*nx*2.8-spine*spine*6),lane=fbm(nx*6+63,ny*6+19),density=envelope*Math.max(0,base-.28)*(filament*.8+.22)*Math.max(.05,(lane-.25)*2.8),i=(y*c.width+x)*4;pixels.data[i]=colour[0];pixels.data[i+1]=colour[1];pixels.data[i+2]=colour[2];pixels.data[i+3]=Math.min(145,density*820);}
 b.putImageData(pixels,0,0);return c;
}
let commonMist;
function drawCommonNebula(p,z,shape,time,active){
 if(!commonMist)commonMist=nebula({key:graph.COMMON,color:graph.groupColor(graph.COMMON)});
 const breath=reduced?0:Math.sin(time*.00065);
 ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha=(active?.86:.68)+breath*.035;
 const rx=shape.rx*z*(1+breath*.012),ry=shape.ry*z*(1+breath*.009);
 ctx.drawImage(commonMist,p.x-rx,p.y-ry,rx*2,ry*2);ctx.restore();
}
function groupAt(e,star){if(yearSelection.size)return null;if(star?.commonRegion)return graph.COMMON;const r=canvas.getBoundingClientRect();
 const {x,y}=rotatePoint((e.clientX-r.left-width/2)/camera.z-camera.x,
                         (e.clientY-r.top-height/2)/camera.z-camera.y, -angle);let best=null,score=Infinity;
 if(!star&&graph.insideCommonNebula(scene.commonCloud,x,y)){score=46;best=graph.COMMON;}
 for(const g of scene.centers){let d=Infinity;for(const n of scene.nodes)if(n.visualMemberships.includes(g.key))d=Math.min(d,Math.hypot(n.x-x,n.y-y));const rank=d+Math.hypot(g.x-x,g.y-y)*.12;if(d<95&&rank<score){score=rank;best=g.key;}}return best;}
let tagOverlay={scene:null,key:null,ids:new Set(),segments:[]};
function displayNebula(g,dt){
 const next=g.nebula,shown=g.shownNebula||(g.shownNebula={...next});
 const blend=reduced?1:1-Math.exp(-dt/165);
 for(const k of ['x','y','width','height','rotation','opacity'])shown[k]+=(next[k]-shown[k])*blend;
 return shown;
}
function draw(time,immediate=false){
 if(disposed)return;
 if(!immediate){
  raf=view.requestAnimationFrame(draw);
  if(time-last<15||root.ownerDocument.hidden)return;
  if((selected||reduced)&&!cameraGoal&&time>busyUntil&&time-last<500)return;
 }
 const dt=immediate?0:Math.min(64,time-last||16);if(!immediate)last=time;
 // Freeze at the current phase while reading. Pausing on hover keeps targets under the pointer.
 const reading = selected != null;
 const overview = autoFit && !focusedGroup && !hover && !hoverGroup && !drag &&
   !query && !groupFilter && !constellationFilter && !tagFilters.length && !yearSelection.size;
 if (!reduced && !reading) {
   sceneTime += dt;
   if (overview && $('.at-atmosphere').checked) {
     overviewTime += dt;
     angle = .05 * Math.sin(overviewTime / 16000);
   }
 }
 time = sceneTime;
 const shadeTarget = reading ? .62 : 0;
 focusShade = reduced ? shadeTarget : focusShade + (shadeTarget - focusShade)*(1-Math.exp(-dt/120));
 if(cameraGoal){const rate=1-Math.exp(-dt/150);for(const k of ['x','y','z'])camera[k]+=(cameraGoal[k]-camera[k])*rate;if(Math.abs(camera.x-cameraGoal.x)+Math.abs(camera.y-cameraGoal.y)+Math.abs(camera.z-cameraGoal.z)<.01){camera={...cameraGoal};cameraGoal=null;}}camera=constrainCamera(camera,width,height,scene.bounds);if(cameraGoal)cameraGoal=constrainCamera(cameraGoal,width,height,scene.bounds);ctx.globalAlpha=1;
 const cinema=skyStyle!=='classic',dust=$('.at-atmosphere').checked;
 if(cinema)optics.background(ctx,width,height,camera,time,dust,reduced);else drawSky();
 const nucleus=position({x:0,y:0});$('.at-nucleus').style.left=nucleus.x+'px';$('.at-nucleus').style.top=nucleus.y+'px';$('.at-nucleus').style.setProperty('--at-nucleus-size',2*(Math.max(9,Math.min(26,17*camera.z))+3)+'px');const editor=$('.at-topic-editor');if(!editor.hidden){editor.style.left=Math.max(146,Math.min(width-146,nucleus.x))+'px';editor.style.top=Math.max(8,Math.min(height-105,nucleus.y+29))+'px';}
 if(cinema){
  const drawCloud=(g,shape,alpha,flow=false)=>{
   const p=position(shape),w=shape.width*camera.z,h=shape.height*camera.z;
   const reach=Math.hypot(w,h);
   if(p.x+reach<0||p.x-reach>width||p.y+reach<0||p.y-reach>height)return;
   optics.region(ctx,g.key,g.color,p,w,h,shape.rotation+angle,time,reduced,false,alpha,flow);
   return true;
  };
  if(scene.commonCloud)optics.region(ctx,graph.COMMON,graph.groupColor(graph.COMMON),nucleus,scene.commonCloud.rx*2*camera.z,scene.commonCloud.ry*2*camera.z,angle,time,reduced,true,hoverGroup===graph.COMMON||groupFilter===graph.COMMON?1.15:.92);
  for(const g of scene.centers){
   const shape=displayNebula(g,dt);
   const muted=!!(focusedGroup&&focusedGroup!==g.key||groupFilter&&groupFilter!==g.key);
   const visible=drawCloud(g,shape,(muted?.31:g.visualOnly?.43:.96)*shape.opacity,true);
   if(visible&&dust&&!muted&&!g.visualOnly&&!reading&&skyStyle==='flow'&&!groupFilter&&!query&&!tagFilters.length&&!yearSelection.size)optics.stream(ctx,g.key,g.color,position(shape),shape.width*camera.z,shape.height*camera.z,shape.rotation+angle,time,reduced,.94,g.nebula.count);
   for(const site of g.satellites||[])drawCloud(g,site,site.opacity*.8*shape.opacity);
  }
  if(skyStyle==='flow'&&dust&&!reading&&!focusedGroup&&!query&&!groupFilter&&!tagFilters.length&&!yearSelection.size&&scene.nodes.length)optics.currents(ctx,nucleus,camera.z,angle,time,reduced,1);
 }else{
 // Cached filament clouds: local colour and dust lanes, without a dominant core.
 for(const g of scene.centers){let layer=clouds.get(g.key);if(!layer){const source=nebula(g,scene.centers.indexOf(g)),flow=root.ownerDocument.createElement('canvas');flow.width=source.width;flow.height=source.height;layer={source,flow};clouds.set(g.key,layer);}const {source,flow}=layer,shape=displayNebula(g,dt),c=position(shape),phase=hash(g.key+'drift')*6,t=reduced?0:time*.00042,breath=reduced?0:Math.sin(t+phase),buffer=flow.getContext('2d');buffer.clearRect(0,0,flow.width,flow.height);const bands=32,sw=source.width/bands;for(let i=0;i<bands;i++){const wave=reduced?0:light.cloudWave(i/bands,time,phase);buffer.drawImage(source,i*sw,0,sw,source.height,i*sw,wave,sw,source.height);}ctx.save();ctx.translate(c.x+(reduced?0:Math.sin(t*.65+phase)*6*camera.z),c.y+(reduced?0:Math.cos(t*.55+phase)*4*camera.z));ctx.rotate(shape.rotation + angle);ctx.scale(1+breath*.018,1+breath*.014);ctx.globalCompositeOperation='screen';ctx.globalAlpha=(.7+breath*.075)*shape.opacity;ctx.drawImage(flow,-shape.width*.5*camera.z,-shape.height*.5*camera.z,shape.width*camera.z,shape.height*camera.z);ctx.globalAlpha=.16*shape.opacity;ctx.rotate(reduced?.09:.09+Math.sin(t*.2+phase)*.025);ctx.drawImage(source,(-shape.width*.52+(reduced?0:Math.sin(t*.4+phase)*8))*camera.z,-shape.height*.53*camera.z,shape.width*1.04*camera.z,shape.height*1.06*camera.z);ctx.restore();}
 // Peripheral cloudlets inherit only nebula colours; star colours stay age-based.
 for(const g of scene.centers){const layer=clouds.get(g.key);if(!layer)continue;for(const cloud of g.satellites||[]){const p=position(cloud),t=reduced?0:time*.00042,breath=reduced?1:1+Math.sin(t+hash(cloud.key)*6)*.025;ctx.save();ctx.translate(p.x,p.y);ctx.rotate(cloud.rotation + angle);ctx.globalCompositeOperation='screen';ctx.globalAlpha=cloud.opacity;ctx.drawImage(layer.source,-cloud.width*.5*camera.z*breath,-cloud.height*.5*camera.z*breath,cloud.width*camera.z*breath,cloud.height*camera.z*breath);ctx.restore();}}
 if(scene.commonCloud)drawCommonNebula(nucleus,camera.z,scene.commonCloud,time,hoverGroup===graph.COMMON||groupFilter===graph.COMMON);
 }
 if(dust){const t=reduced?0:time*.00003;for(const f of field){const p=position({x:f.x+Math.sin(t+f.phase)*3,y:f.y+Math.cos(t+f.phase)*2});if(p.x<0||p.x>width||p.y<0||p.y>height)continue;ctx.fillStyle=`rgba(177,191,209,${f.alpha*(reduced?1:.8+.2*Math.sin(time*.0007+f.phase))})`;ctx.fillRect(p.x,p.y,f.size,f.size);}}

 // Occasional peripheral meteors provide motion without moving literature nodes.
 if(!reading&&!reduced&&$('.at-atmosphere').checked){const cycle=Math.floor(time/8200),age=(time%8200)/1000;if(age<1.25){const right=hash('meteorSide'+cycle)>.5,x=width*(right?.76:.12)+age*180,y=height*(.12+hash('meteorY'+cycle)*.55)+age*74,tail=90,fade=Math.sin(age/1.25*Math.PI)*.65,g=ctx.createLinearGradient(x-tail,y-tail*.41,x,y);g.addColorStop(0,'#b8d8ff00');g.addColorStop(1,`rgba(218,232,250,${fade})`);ctx.strokeStyle=g;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x-tail,y-tail*.41);ctx.lineTo(x,y);ctx.stroke();ctx.fillStyle=`rgba(239,246,255,${fade})`;ctx.beginPath();ctx.arc(x,y,1.1,0,Math.PI*2);ctx.fill();}}
 for(const n of scene.nodes){const target=targets.get(n.id)||n,rate=reduced?1:.12;n.dx=(n.dx??n.x)+(target.x-(n.dx??n.x))*rate;n.dy=(n.dy??n.y)+(target.y-(n.dy??n.y))*rate;}
 for(const y of yearSelection){const nodes=scene.nodes.filter(n=>Number(n.year)===y).sort((a,b)=>Math.atan2(a.y,a.x)-Math.atan2(b.y,b.x));ctx.strokeStyle='#e7c68d70';ctx.lineWidth=.8;ctx.setLineDash([2,5]);ctx.beginPath();nodes.forEach((n,i)=>{const p=position(n);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.stroke();ctx.setLineDash([]);}
 if($('.at-constellation-lines').checked)for(const g of constellations.groups){const active=constellationFilter===g.id||g.members.includes(selected)||g.members.includes(hover)||g.parent===(hoverGroup||focusedGroup);if(!active)continue;ctx.save();ctx.strokeStyle='#b8c4db';ctx.globalAlpha=constellationFilter===g.id?.55:.28;ctx.lineWidth=.8;ctx.setLineDash([7,4,1,4]);for(const e of g.edges){const a=byPaper.get(e.from),b=byPaper.get(e.to);if(!matches(a)||!matches(b)||yearSelection.size&&(!yearSelection.has(Number(a.year))||!yearSelection.has(Number(b.year))))continue;const p=position(a),q=position(b);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();}ctx.restore();}
 if(tagFilters.length){const visible=scene.nodes.filter(n=>matches(n)&&(!yearSelection.size||yearSelection.has(Number(n.year)))),key=JSON.stringify([tagFilters,visible.map(n=>n.id)]);if(tagOverlay.scene!==scene||tagOverlay.key!==key){const byId=new Map(visible.map(n=>[n.id,n]));tagOverlay={scene,key,ids:new Set(byId.keys()),segments:graph.tagEdges(visible,tagFilters).map(e=>[byId.get(e.from),byId.get(e.to)])};}ctx.save();ctx.strokeStyle='#64ddd3';ctx.globalAlpha=.65;ctx.lineWidth=1.15;ctx.setLineDash([5,7]);ctx.beginPath();for(const [a,b] of tagOverlay.segments){const from=position(a),to=position(b);ctx.moveTo(from.x,from.y);ctx.lineTo(to.x,to.y);}ctx.stroke();ctx.restore();}
 if(cinema)optics.nucleus(ctx,nucleus,camera.z,time,reduced);else drawNucleus(ctx,nucleus,camera.z,time,reduced);
 if (focusShade > .001) {
   ctx.save();
   ctx.fillStyle = 'rgba(2, 5, 13, ' + focusShade + ')';
   ctx.fillRect(0, 0, width, height);
   ctx.restore();
 }
 const mode=$('.at-lines').value,adjacent=new Set(),manualVisible=$('.at-manual').checked;
 for(const e of edges){const a=byPaper.get(e.from),b=byPaper.get(e.to);if(!a||!b)continue;const picked=e.from===selected||e.to===selected,preview=e.from===hover||e.to===hover,year=yearSelection.has(Number(a.year))&&yearSelection.has(Number(b.year)),wanted=mode!=='off'&&(e.kind!=='manual'||manualVisible)&&(mode==='all'||picked||(!reading&&(preview||year))),strength=wanted?(picked?1:reading?.09:preview?.48:.3):0;e.alpha=reduced?strength:(e.alpha||0)+(strength-(e.alpha||0))*(1-Math.exp(-dt/110));if(wanted&&picked){adjacent.add(a.id);adjacent.add(b.id);}if(e.alpha<.005)continue;const p=position(a),q=position(b);ctx.globalAlpha=e.alpha;ctx.strokeStyle=picked?'#e1c28d':e.kind==='manual'?'#bea486':'#a6bccb';ctx.lineWidth=picked?.85:.5;ctx.setLineDash(e.kind==='manual'?[3,6]:[]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();ctx.setLineDash([]);if(e.kind==='citation'&&cinema&&(picked||preview||mode==='all'&&!reading)){
    if(e.seed==null)e.seed=hash(e.from+e.to);
    if(picked||preview||e.seed<.15)optics.pathLight(ctx,p,q,e.alpha,e.seed,time,reduced||reading,picked);
   }else if(e.kind==='citation'&&!reduced&&!reading&&!cinema){for(let j=0;j<4;j++){const t=(time*.000095+hash(e.from+e.to)+j/4)%1;for(let k=0;k<5;k++){const tail=t-k*.005;if(tail<0)continue;ctx.globalAlpha=e.alpha*(1-k/5);ctx.fillStyle=picked?'#ffe3b1':'#c7ddeb';ctx.shadowColor=picked?'#d6ae6e':'#8aafc7';ctx.shadowBlur=k===0?7:0;ctx.beginPath();ctx.arc(p.x+(q.x-p.x)*tail,p.y+(q.y-p.y)*tail,k===0?1.3:.7,0,Math.PI*2);ctx.fill();}}ctx.shadowBlur=0;}ctx.globalAlpha=1;}

 const activeGroup=reading||constellationFilter?null:hoverGroup||focusedGroup;
 const pillarGlow=$('.at-pillar-glow').checked;
 for(const n of scene.nodes){const p=position(n);if(p.x<-30||p.x>width+30||p.y<-30||p.y>height+30)continue;const active=(n.id===selected||hover===n.id)&&matches(n),lum=yearSelection.has(Number(n.year))?1:brightness(n,scene.min,scene.max),tagPinned=(tagFilters.length>0&&tagOverlay.ids.has(n.id))||(groupFilter===graph.COMMON&&matches(n)),emphasis=stellarEmphasis(n,{pillarGlow,active,group:activeGroup,lum,tagPinned}),dim=!matches(n)||!emphasis.member||(yearSelection.size&&!yearSelection.has(Number(n.year)));
 const related = adjacent.has(n.id);
 if (active) ctx.globalAlpha = 1;
 else if (reading) ctx.globalAlpha = related ? Math.max(.85,lum) : .12;
 else ctx.globalAlpha = tagPinned ? Math.max(lum,.85) : dim ? .12 : activeGroup===graph.COMMON ? Math.max(lum,.85) : lum;
 const core=cinema&&!active?emphasis.core*Math.max(.75,Math.min(1,camera.z+.21)):emphasis.core,halo=cinema&&!active?emphasis.halo*Math.max(.7,Math.min(1,camera.z+.20)):emphasis.halo;
 const profile=n.appearance||(n.appearance=graph.stellarProfile(n)),stellar=n.stellar||(n.stellar=stellarColor(n)),tint=stellar.halo,pulsar=profile.shape==='pulsar',pulse=reduced?.5:(.5+.5*Math.sin(time*.0018+hash(n.id+'pulse')*Math.PI*2));
 if(cinema)optics.optic(ctx,p,stellar,core,halo,active,!reading&&!dim&&recent.has(n.id));
 else{
 const glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,halo);glow.addColorStop(0,tint+'90');glow.addColorStop(.15,tint+'30');glow.addColorStop(1,tint+'00');ctx.fillStyle=glow;ctx.fillRect(p.x-halo,p.y-halo,halo*2,halo*2);
 }
 if(pulsar){ctx.save();ctx.translate(p.x,p.y);ctx.rotate(hash(n.id+'axis')*Math.PI);const reach=(active?31:20)*(1+pulse*.15),beam=ctx.createLinearGradient(-reach,0,reach,0);beam.addColorStop(0,tint+'00');beam.addColorStop(.45,tint+'85');beam.addColorStop(.5,stellar.core+'c0');beam.addColorStop(.55,tint+'85');beam.addColorStop(1,tint+'00');ctx.fillStyle=beam;ctx.globalAlpha*=.65+pulse*.35;ctx.beginPath();ctx.moveTo(-reach,0);ctx.lineTo(0,-2);ctx.lineTo(reach,0);ctx.lineTo(0,2);ctx.closePath();ctx.fill();ctx.strokeStyle=tint+'70';ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(0,0,core+3+pulse,core+2,0,0,Math.PI*2);ctx.stroke();ctx.restore();}
 drawStellarAdornment(ctx,p,profile,stellar,core,time,reduced,active);
 ctx.fillStyle=tint;ctx.beginPath();ctx.arc(p.x,p.y,core*(pulsar?1.15:1),0,Math.PI*2);ctx.fill();ctx.fillStyle=stellar.core;ctx.beginPath();ctx.arc(p.x,p.y,core*.48,0,Math.PI*2);ctx.fill();
 if(!cinema&&!reading&&!dim&&recent.has(n.id)){const reach=active?17:8;ctx.strokeStyle=tint+(active?'80':'40');ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(p.x-reach,p.y);ctx.lineTo(p.x+reach,p.y);ctx.moveTo(p.x,p.y-reach*.65);ctx.lineTo(p.x,p.y+reach*.65);ctx.stroke();}
 if(n.state.memos.some(m=>!m.done)){ctx.fillStyle='#c8ab76';ctx.fillRect(p.x+5,p.y-7,2,2);}ctx.globalAlpha=1;
 }
}
function week(){const now=new Date(),start=new Date(now.getFullYear(),now.getMonth(),now.getDate());start.setDate(start.getDate()-((start.getDay()+6)%7));return library.notes.filter(n=>{if(!n.created)return false;const d=new Date(n.created);return d>=start&&d<=now;});}
function renderResults(){root.querySelectorAll('[data-group]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.group===groupFilter)));const found=library.notes.filter(matches);$('.at-results').innerHTML=query||groupFilter||tagFilters.length?`<small>${found.length} ${locale.text(found.length===1?"match · Select to locate":"matches · Select to locate","篇命中 · 点击定位")}</small>`+found.slice(0,40).map(n=>`<button data-id="${n.id}"><span>${esc(n.title)}</span><small>${esc(n.year)} · ${esc(n.collection)}${n.state.memos.some(m=>m.text.toLowerCase().includes(query))&&query?` ${locale.text("· Memo match","· 命中简记")}`:''}</small></button>`).join(''):'';}
function renderSide(){const panelKey=selected||constellationFilter||focusedGroup||'weekly';if(lastPanel!==panelKey){const animate=lastPanel!==null&&!reduced;lastPanel=panelKey;if(animate)view.queueMicrotask(()=>{if(!disposed)for(const child of $('.at-side').children)child.animate([{opacity:0},{opacity:1}],{duration:200,easing:'ease-out'});});}const fLabels=buildFacetLabels(library.taxonomy),n=library.notes.find(n=>n.id===selected);if(!n&&focusedGroup){const g=scene.centers.find(g=>g.key===focusedGroup),members=scene.nodes.filter(n=>n.visualMemberships.includes(focusedGroup)),branches=constellationDirectory(scene,constellations,g.key),branch=activeBranch(),coverage=library.notes.filter(n=>graph.stellarType(n)==='pulsar'&&groupKeys(n,library.taxonomy).length>1&&groupKeys(n,library.taxonomy).includes(g.key));
$('.at-side').innerHTML=`<button data-act="${branch?'branch-back':'overview'}">← ${branch?`${locale.text("Back","返回")} `+esc(g.label):locale.text("Back to overview","返回总览")}</button><small>${branch?locale.text("Constellations","二级星座"):locale.text("Fields","文献分区")}</small><h2>${esc(branch?.label||g.label)}</h2><p class="at-muted">${branch?branch.members.length:members.length} ${locale.text("papers","篇文献")}</p>${branch?`<p class="at-muted">${esc(branch.definition)}</p>${branch.members.map(id=>scene.nodes.find(n=>n.id===id)).filter(Boolean).map(n=>`<button class="at-entry" data-id="${n.id}">${esc(n.title)}<small>${esc(n.year)}</small></button>`).join('')}`:`<p class="at-muted">${locale.text("Choose a subfield to see its papers in place.","选择一个小分类，查看其中的文献标题。星点保持原位。")}</p>${branches.map(c=>`<button class="at-entry" data-constellation="${esc(c.id)}">${esc(c.label)}<small>${c.members.length} ${locale.text("papers ·","篇 ·")} ${esc(c.definition)}</small></button>`).join('')}${coverage.length?`<details><summary>${locale.text("Review coverage ·","综述讨论覆盖 ·")} ${coverage.length}</summary>${coverage.map(n=>`<button class="at-entry" data-id="${n.id}">${esc(n.title)}</button>`).join('')}</details>`:''}`}`;return;}if(!n){const recent=week();$('.at-side').innerHTML=`<small>THIS WEEK</small><h2>${locale.text("New in your library","知识库的新生长")}</h2><div class="at-number">${recent.length}<span>${locale.text("Notes created this week","本周新建笔记")}</span></div><p class="at-muted">${locale.text("Based on the created field. A note may still need the full text or a close reading.","按笔记 created 字段统计；不等同于已完成全文和精读。")}</p><h3>${locale.text("Shared and pending","跨领域与待核入口")}</h3><p class="at-muted">${locale.text("Shared papers span multiple fields. Pending papers need a classification check.","基础与共性已整理但不强行归团；待核条目仍有具体问题，不代表全部缺原文。")}</p>${['common','needs_source_check'].map(d=>`<button class="at-entry" ${d==='common'?`data-group="${graph.COMMON}"`:`data-filter-field="disposition" data-filter-value="${d}"`}>${esc(displayValue('disposition',d,library.taxonomy))} · ${library.notes.filter(n=>disposition(n)===d).length}</button>`).join('')}<button class="at-entry" data-filter-field="confidence" data-filter-value="provisional">${locale.text("Provisional ·","暂定归属 ·")} ${library.notes.filter(n=>graph.tagValues(n,'confidence',library.taxonomy).includes('provisional')).length}</button>${recent.slice(0,8).map(n=>`<button class="at-entry" data-id="${n.id}">${esc(n.title)}</button>`).join('')||`<p class="at-muted">${locale.text("No new dated notes this week.","本周暂无可确认的新建文献笔记。")}</p>`}<h3>${locale.text("Reports","文献简报")}</h3>${library.reports.length?library.reports.map(r=>`<button class="at-entry" data-report="${esc(r.path)}">${esc(r.title)} ↗</button>`).join(''):`<p class="at-muted">${locale.text("No reports yet. Add Markdown files to the reports folder.","尚未找到简报；检索任务运行后在这里显示。")}</p>`}<h3>${locale.text("How to read the map","图谱说明")}</h3><p class="at-muted">${locale.text("Each star represents one paper, even when it belongs to several clusters. The black hole marks your research topic. Shared papers sit in the golden cloud around it. Unassigned papers appear at the edge. Cloud color indicates field, star shape indicates paper type, and star color shifts from blue for recent papers to red for older ones. Filters highlight stars in place. Constellation outlines and year trails are separate from citation links.","星团按稳定槽位顺序围绕研究主题黑洞排列，数量少时靠中央，拥挤时自动留白；分类更新时平滑调整。一级分类允许多归属，同篇只显示一颗星；基础与共性文献分散在黑洞周围的淡金星云里，较深的交汇位置以直接引用支持为依据；待核归属文献位于外围工作区。星座点划线是二级分类组织线，不计入引用。标签筛选只高亮命中文献，保持原位置；同一维度可多选，不同维度同时满足。新文献蓝白且较亮，旧文献渐变金黄、橙红且较暗；背景星云颜色表示领域，文献星及其光晕颜色始终表示发表年限，形态表示文献类型。出版年份仅原地点亮；年份连线为时间导览，不代表引用。")}</p>`;return;}
const node=scene.nodes.find(x=>x.id===n.id);const related=edges.filter(e=>e.from===n.id||e.to===n.id);
const pairedDefs=pairedFacetDefs(library.taxonomy),pairedHtml=pairedDefs.map(def=>{const items=pairedItems(n,def.key);return `<h3>${esc(def.label||def.key)}</h3>${items.map(p=>{const vals=def.subfields.map(s=>Array.isArray(p[s.key])?(p[s.key].join(' / ')||locale.text("Unknown","未知")):(p[s.key]||locale.text("Unknown","未知")));return `<article><b>${esc(vals.join(' — '))}</b>${def.context_field&&p[def.context_field]?`<small> · ${esc(p[def.context_field])}</small>`:''}${p.quote?`<blockquote>${esc(p.quote)}</blockquote>`:''}</article>`;}).join('')||`<small>${locale.text("Not reported in the available material.","当前材料未报告。")}</small>`}`;}).join('');
const facetSections=primary=>Object.entries(fLabels).filter(([k])=>primary===(k==='clusters'||k==='strategies')&&values(n,k,library.taxonomy).length).map(([k,label])=>`<section><h3>${esc(label)}</h3>${values(n,k,library.taxonomy).map(t=>`<span class="at-chip">${esc(displayValue(k,t,library.taxonomy))}<button type="button" class="at-remove" data-remove="${esc(k)}" data-value="${esc(t)}" aria-label="${locale.text("Remove ","移除")}${esc(displayValue(k,t,library.taxonomy))}" title="${locale.text("Confirm before removing","移除前需确认")}">×</button></span>`).join('')||`<small class="at-muted">${locale.text("Awaiting confirmation","待确认")}</small>`}</section>`).join('');
$('.at-side').innerHTML=`<button data-act="back">← ${focusedGroup?locale.text("Back to field","返回分区"):locale.text("This week","本周动态")}</button>${n.year?`<small>${esc(n.year)}</small>`:''}<h2>${esc(n.title)}</h2><p class="at-muted">${esc(n.author_list?.length?n.author_list.map(a=>[a.first_name,a.last_name].filter(Boolean).join(' ')).join('; '):n.authors)}</p><div class="at-journal-slot">${journalInfo(n.journal)}</div>${(n.state?.removedTags||[]).map(x=>`<button class="at-undo" data-restore="${esc(x.field)}" data-value="${esc(x.value)}">${locale.text("Undo removal ·","撤回移除 ·")} ${esc(displayValue(x.field,x.value,library.taxonomy))}</button>`).join('')}<p>${esc(n.abstract)}</p>${node?.pillar?`<p class="at-muted">${locale.text("Pillar · Cited by","跨分区柱石 · 被")} ${node.incoming} ${locale.text("papers across","篇库内文献引用 · 跨")} ${node.bridgeGroups.length} ${locale.text("fields","个分区")}</p>`:""}${facetSections(true)}${[3,4].includes(n.classification?.schema_version)?`<section><h3>${locale.text("Classification ·","分类依据 ·")} ${esc(displayValue('disposition',disposition(n),library.taxonomy))}</h3><p>${esc(graph.classificationReason(n))}</p>${n.classification.reviewed?.unknowns?.length&&!n.classification.reviewed.unknowns.includes(graph.classificationReason(n))?`<p class="at-muted">${locale.text("To review: ","待核问题：")}${esc(n.classification.reviewed.unknowns.join('；'))}</p>`:''}${(n.classification.reviewed?.confidence||n.classification.reviewed?.route_confidence)?`<p>${locale.text("Confidence: ","分类可信度：")}${esc(displayValue('confidence',n.classification.reviewed.confidence||n.classification.reviewed.route_confidence,library.taxonomy))}</p>`:''}${pairedHtml}${!n.classification.stale&&n.classification.reviewed?.flow?`<p>${locale.text("Documented workflow: ","来源明确的流程：")}${esc(n.classification.reviewed.flow.join(' → '))}</p>`:''}</section>`:''}${classificationEvidence(n.classification,fLabels)}${graph.stellarType(n)==='pulsar'?`<h3>${locale.text("Fields covered by the review","综述的领域讨论范围")}</h3><p>${groupKeys(n,library.taxonomy).map(k=>esc(displayValue('clusters',k,library.taxonomy))).join(' / ')||locale.text("Coverage pending review","尚未完成范围核验")}</p><small>${locale.text("Coverage describes the scope of this review. It does not assign the paper to a research cluster.","这是讨论覆盖，不代表本篇属于单一研究星团，不参与研究星座骨架。")}</small>`:''}<h3>${locale.text("Constellations","二级星座")}</h3>${constellations.groups.filter(g=>g.members.includes(n.id)||g.coverage.includes(n.id)).map(g=>`<p>${g.coverage.includes(n.id)?locale.text("Review coverage","综述讨论覆盖"):locale.text("Research field","研究归属")} · ${esc(g.label)}</p>`).join('')||`<small>${locale.text("No verified subfield yet","尚未完成有依据的二级映射")}</small>`}<h3>${locale.text("Links ·","关系 ·")} ${related.length}</h3>${n.state.enrichment?.references?.length?`<details><summary>${locale.text("Citation evidence ·","引用提取依据 ·")} ${n.state.enrichment.references.length}</summary>${n.state.enrichment.references.map(r=>`<p class="at-muted">${esc(r.method)} · ${esc(r.source)}</p><blockquote>${esc(r.evidence)}</blockquote>`).join('')}</details>`:''}${related.length?related.map(e=>`<p class="at-muted">${e.kind==='manual'?locale.text("Manual link","人工关联"):e.from===n.id?locale.text("Cites →","引用 →"):locale.text("Cited by ←","被引用 ←")} · ${esc(e.label)}<br><button class="at-entry" data-id="${e.from===n.id?e.to:e.from}">${esc(library.notes.find(x=>x.id===(e.from===n.id?e.to:e.from))?.title)}</button></p>`).join(''):`<p class="at-muted">${locale.text("No citations recorded. Other citations may exist.","未收录引用关系，不能据此判断没有引用。")}</p>`}<details><summary>${locale.text("Add a link","手动建立连线")}</summary><form class="at-relationform"><select name="target">${library.notes.filter(x=>x.id!==n.id).map(x=>`<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select><select name="kind"><option value="manual">${locale.text("Manual link","人工关联")}</option><option value="citation">${locale.text("Verified citation to this paper","已核实的引用（本篇引用目标）")}</option></select><input name="evidence" placeholder="${locale.text("Citation evidence, such as reference number or page","引用依据，例如参考文献序号、原文位置")}"><input name="label" placeholder="${locale.text("Describe the link, e.g. a method extension","关系说明，例如：方法改进")}" required maxlength="300"><button>${locale.text("Link papers","建立连线")}</button></form></details><h3>${locale.text("Quick memo","记一下")}</h3><form class="at-memoform"><textarea name="text" placeholder="${locale.text("Ideas, questions or tasks…","临时想法、疑问、待办…")}" required maxlength="10000"></textarea><input name="tags" placeholder="${locale.text("Comma-separated tags","标签，用逗号分隔")}"><input name="locator" placeholder="${locale.text("Page or source location","页码或原文位置")}"><button>${locale.text("Save memo","保存简记")}</button></form>${n.state.memos.slice().reverse().map(m=>`<article class="at-memo"><p>${esc(m.text)}</p><small>${esc(m.tags?.join(' / '))} ${esc(m.locator)} · ${m.done?locale.text("Done","已处理"):locale.text("Open","待处理")}</small><button data-done="${m.id}">${m.done?locale.text("Reopen","重新打开"):locale.text("Mark done","标为已处理")}</button></article>`).join('')}${graph.tagValues(n,'tags',library.taxonomy).length?`<section><h3>${locale.text("Tags","标签")}</h3>${graph.tagValues(n,'tags',library.taxonomy).map(t=>`<span class="at-chip">${esc(t)}</span>`).join('')}</section>`:''}${facetSections(false)}<section><h3>${locale.text("Add tag","添加标签")}</h3><form class="at-tagform"><select name="field" aria-label="${locale.text("Tag category","新增标签分类")}"><option value="manual_tags">${locale.text("Manual tags","人工标签")}</option><option value="clusters">${locale.text("Clusters","所属星团")}</option><option value="themes">${locale.text("Topics","主题")}</option><option value="routes">${locale.text("Methods","技术路线")}</option><option value="objects">${locale.text("Study subjects","研究对象")}</option><option value="endpoints">${locale.text("Outcomes","指标与结果")}</option><option value="uses">${locale.text("Uses","用途")}</option><option value="status">${locale.text("Status","工作状态")}</option><option value="scope">${locale.text("Scope","纳入范围")}</option><option value="teams">${locale.text("Teams","团队")}</option><option value="paper_type">${locale.text("Paper type","文献类型")}</option><option value="publication_format">${locale.text("Publication format","发表形式")}</option><option value="sources">${locale.text("Sources","来源")}</option><option value="collections">${locale.text("Collection","集合")}</option><option value="domains">${locale.text("Fields","领域")}</option></select><input name="value" placeholder="${locale.text("Add tag","添加标签")}" maxlength="100" required><button>${locale.text("Add","添加")}</button></form></section>`;
const slot=$('.at-journal-slot');
if(slot&&adapter.journal)Promise.resolve(adapter.journal(n)).then(j=>{if(slot.isConnected&&selected===n.id)slot.innerHTML=journalInfo(j);}).catch(()=>{});
const tagForm=$('.at-tagform'),tagInput=tagForm.querySelector('input[name=value]');
const choices=library.taxonomy?.clusters||[];
if(choices.length){
 const picker=tagForm.ownerDocument.createElement('select');
 picker.name='value';picker.required=true;picker.setAttribute('aria-label',locale.text("Choose a cluster","选择所属星团"));
 picker.append(new view.Option(locale.text("Select cluster","选择星团"),''));
 for(const c of choices)picker.append(new view.Option(displayValue("clusters",c.code,library.taxonomy),c.code));
 on(tagForm.querySelector('[name=field]'),'change',e=>{
  if(e.target.value==='clusters')tagInput.replaceWith(picker);else picker.replaceWith(tagInput);
 });
}
on($('.at-tagform'),'submit',e=>{e.preventDefault();const f=new view.FormData(e.target);save({action:'tag',field:f.get('field'),value:f.get('value')});});on($('.at-memoform'),'submit',e=>{e.preventDefault();const f=new view.FormData(e.target);save({action:'memo',text:f.get('text'),tags:f.get('tags').split(/[,，]/).map(s=>s.trim()).filter(Boolean),locator:f.get('locator')});});on($('.at-relationform'),'submit',e=>{e.preventDefault();const f=new view.FormData(e.target);save({action:'relation',target:f.get('target'),label:f.get('label'),kind:f.get('kind'),evidence:f.get('evidence')});});}
const fullscreen=createFullscreenController(root,{native:adapter.fullscreen,onChange:active=>{const b=$('[data-act=fullscreen]');if(b){b.textContent=active?locale.text("Exit full screen","退出全屏"):locale.text("Full screen","全屏");b.setAttribute('aria-pressed',String(active));}},onError:e=>toast(locale.text("Could not enter full screen: ","无法进入系统全屏：")+e.message)});
for(const event of ['pointermove','pointerleave','click','input','change','wheel','keydown']){
 on(root,event,requestPaint,{capture:true,passive:true});
}
on(root.ownerDocument,'fullscreenchange',()=>fullscreen.changed());
let readerSerial=0,documentBase=null,readerDirty=false,readerSession=null;
async function flushReader(){if(!readerSession)return !readerDirty;try{await readerSession.flush();return true;}catch(e){toast(locale.text("Sync incomplete: ","同步未完成：")+e.message);return false;}}
async function openReader(kind='note',target=null){
 const n=target||library.notes.find(n=>n.id===selected),pane=$('.at-reader');if(!adapter.read||!n||!await flushReader())return;readerSession=null;readerDirty=false;const serial=++readerSerial;pane.hidden=false;pane.innerHTML=`<p>${locale.text("Loading…","正在读取…")}</p>`;
 try{const doc=await adapter.read(n,kind);if(serial!==readerSerial||disposed)return;documentBase=doc;
 pane.innerHTML=`<nav><button data-reader="note" aria-pressed="${kind==='note'}">${locale.text("Reading note","精读笔记")}</button><button data-act="open" title="${locale.text("Open note in Obsidian","打开 Obsidian 笔记")}">Obsidian ↗</button><button data-reader="close">${locale.text("Close","关闭")}</button>${readerLinks(n,kind)}</nav><h3>${esc(n.title)}</h3>${kind==='note'?`<div class="at-edit-controls"><button data-reader="preview" hidden>${locale.text("Done","完成编辑")}</button><button data-reader="edit">${locale.text("Edit","编辑正文")}</button><button data-reader="save" hidden>${locale.text("Sync now","立即同步")}</button></div>`:''}<div class="at-reader-scroll"><div class="at-document" data-kind="${kind}" ${kind==='note'?`tabindex="0" aria-label="${locale.text("Reading note preview","精读笔记阅读预览")}" title="${locale.text("Click to edit","点击正文可编辑")}"`:''}></div>${kind==='note'?`<textarea class="at-editor" hidden aria-label="${locale.text("Edit reading note","编辑精读正文")}" spellcheck="false"></textarea>`:''}</div><div class="at-reader-footer"><p class="at-reader-status" role="status"></p></div>`;
 const status=pane.querySelector('.at-reader-status'),editor=pane.querySelector('.at-editor'),rendered=pane.querySelector('.at-document');
 async function preview(){rendered.replaceChildren();await adapter.render(documentBase.text,rendered,doc.path);if(serial!==readerSerial||disposed)return;if(kind==='note')hideLegacyLinks(rendered);const title=rendered.querySelector('h1'),normal=t=>t.trim().replace(/\s+/g,' ').toLowerCase();if(title&&normal(title.textContent)===normal(n.title))title.remove();for(const head of rendered.querySelectorAll('thead')){if([...head.querySelectorAll('th')].map(t=>t.textContent.trim()).join('|')==='项目|内容')head.remove();}if(editor){editor.hidden=true;rendered.hidden=false;pane.querySelector('[data-reader=preview]').hidden=true;pane.querySelector('[data-reader=edit]').hidden=false;pane.querySelector('[data-reader=save]').hidden=true;status.textContent=locale.text("Click to edit","点击正文可编辑");}}
 function sizeEditor(){if(editor&&!editor.hidden){editor.style.height='auto';editor.style.height=editor.scrollHeight+'px';}}
 function edit(event){if(!editor||rendered.hidden)return;const offset=event?clickedSourceOffset(rendered,event,editor.value):0;rendered.hidden=true;editor.hidden=false;pane.querySelector('[data-reader=preview]').hidden=false;pane.querySelector('[data-reader=edit]').hidden=true;pane.querySelector('[data-reader=save]').hidden=false;status.textContent=readerSession.state().dirty?locale.text("Editing, waiting to sync…","正在编辑，等待同步…"):locale.text("Changes sync to Obsidian when you pause","停顿后自动同步 Obsidian");sizeEditor();editor.focus({preventScroll:true});editor.setSelectionRange(offset??0,offset??0);
  if(offset!==null){const mirror=root.ownerDocument.createElement('div'),style=view.getComputedStyle(editor);for(const key of ['font','lineHeight','letterSpacing','padding','border','boxSizing','whiteSpace','tabSize','overflowWrap','wordBreak'])mirror.style[key]=style[key];mirror.style.cssText+=';position:absolute;visibility:hidden;pointer-events:none;height:auto;min-height:0;';mirror.style.width=editor.getBoundingClientRect().width+'px';mirror.textContent=editor.value.slice(0,offset);const marker=root.ownerDocument.createElement('span');marker.textContent='\u200b';mirror.append(marker);pane.append(mirror);const caretY=marker.getBoundingClientRect().top-mirror.getBoundingClientRect().top,scroller=pane.querySelector('.at-reader-scroll');scroller.scrollTop+=editor.getBoundingClientRect().top-scroller.getBoundingClientRect().top+caretY-scroller.clientHeight*.4;mirror.remove();}}
 if(kind==='note'){editor.value=doc.text;readerSession=createDraftSession(doc,(base,text)=>adapter.write(n,base,text),state=>{if(serial!==readerSerial||disposed)return;documentBase=state.base;readerDirty=state.dirty;status.textContent=state.error?locale.text("Sync failed. Draft retained: ","同步失败，草稿保留：")+state.error.message:state.saving?locale.text("Syncing to Obsidian…","正在同步 Obsidian…"):state.dirty?locale.text("Editing, waiting to sync…","正在编辑，等待同步…"):locale.text("Synced to Obsidian","已同步 Obsidian");},view);on(editor,'input',()=>{sizeEditor();readerSession.update(editor.value);});on(editor,'keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();e.stopPropagation();flushReader();}});on(rendered,'click',e=>{if(!e.target.closest('a,button,input,summary'))edit(e);});on(rendered,'keydown',e=>{if(e.target===rendered&&e.key==='Enter'){e.preventDefault();edit();}});}
 await preview();
 for(const button of pane.querySelectorAll('[data-reader]'))on(button,'click',async()=>{const act=button.dataset.reader;if(!await flushReader())return;if(act==='close'){++readerSerial;readerSession=null;pane.hidden=true;selected=null;renderSide();if(!focusedGroup)fit();}else if(act==='preview')await preview();else if(act==='edit')edit();else if(act==='save')status.textContent=locale.text("Synced to Obsidian","已同步 Obsidian");else openReader(act,n);});
 }catch(e){if(serial===readerSerial)pane.textContent=e.message;}}
on($('.at-reader'),'click',async e=>{const link=e.target.closest('a.internal-link, a[data-href]');if(!link||!documentBase||!adapter.resolveLink)return;e.preventDefault();e.stopPropagation();if(!await flushReader())return;const href=link.dataset.href||link.getAttribute('href'),path=await adapter.resolveLink(href,documentBase.path);if(!path){toast(locale.text("Cannot find linked note: ","未找到关联笔记：")+href);return;}const note=library.notes.find(n=>n.path===path||n.fulltext_path===path);if(note){await choose(note.id,path===note.fulltext_path?'fulltext':'note');}else if((library.roots||[]).some(r=>path.startsWith(r+'/'))){await openReader('note',{path,title:path.split('/').pop().replace(/\.md$/,'')});}else if(adapter.openLink){if(fullscreen.active())await fullscreen.set(false);adapter.openLink(href,documentBase.path);}},{capture:true});
async function save(p){try{await adapter.mutate({id:selected,revision:library.notes.find(n=>n.id===selected).state.revision,...p});await load(false);toast(`${locale.text("Saved to Obsidian","已保存到 Obsidian /")} `+(library.store||'nebulib-data'));}catch(e){toast(e.message);}}
function frameSelection(id) {
 const mode = $('.at-lines').value;
 const ids = new Set([id]);
 const showManual = $('.at-manual').checked;
 if (mode !== 'off') {
   for (const edge of edges) {
     if (edge.kind === 'manual' && !showManual) continue;
     if (edge.from === id) ids.add(edge.to);
     if (edge.to === id) ids.add(edge.from);
   }
 }
 const pane = $('.at-reader');
 const inset = pane.hidden ? 0 : pane.offsetWidth;
 const points = scene.nodes.filter(n => ids.has(n.id)).map(n => rotatePoint(n.x, n.y, angle));
 if (!points.length || width - inset < 80) return;
 const xs = points.map(p => p.x), ys = points.map(p => p.y);
 const left = Math.min(...xs), right = Math.max(...xs);
 const top = Math.min(...ys), bottom = Math.max(...ys);
 const zoom = Math.min(Math.max(camera.z, .9),
   (width - inset - 72) / Math.max(1, right - left),
   Math.max(1, height - 160) / Math.max(1, bottom - top));
 const {z} = constrainCamera({...camera, z:zoom}, width, height, scene.bounds);
 autoFit = false;
 moveCamera({x:inset/(2*z) - (left+right)/2, y:-(top+bottom)/2, z});
}
async function choose(id, kind='note') {
 if (!await flushReader()) return;
 collapseSearch();
 if (searchDrawer.contains(root.ownerDocument.activeElement)) root.ownerDocument.activeElement.blur();
 selected = id;
 hover = hoverGroup = null;
 $('.at-tooltip').hidden = true;
 $('.at-cluster-info').hidden = true;
 renderSide();
 await openReader(kind);
 if (!disposed && selected === id) frameSelection(id);
}
let loadTail=Promise.resolve();function load(reset=true){const task=loadTail.then(()=>performLoad(reset));loadTail=task.catch(()=>{});return task;}
const topicEditor=$('.at-topic-editor'),topicInput=$('.at-topic-input');let topicSaving=false;
function closeTopic(restoreFocus=true){topicEditor.hidden=true;if(restoreFocus)$('.at-nucleus').focus({preventScroll:true});}
on(topicEditor,'submit',async e=>{e.preventDefault();if(topicSaving)return;const value=topicInput.value.trim();if(!value){toast(locale.text("Enter a research topic","请输入研究主题"));return;}topicSaving=true;const controls=[...topicEditor.elements].filter(el=>el.tagName==='BUTTON'||el.tagName==='INPUT');for(const el of controls)el.disabled=true;try{const saved=await adapter.setResearchTopic(value);updateTopic(saved);closeTopic();}catch(e){toast(e.message);}finally{topicSaving=false;for(const el of controls)el.disabled=false;if(!topicEditor.hidden)topicInput.focus();}});
async function performLoad(reset){if(disposed)return;try{const next=await adapter.load();if(disposed)return;const oldGroups=JSON.stringify(scene.centers.map(g=>[g.key,g.color]));library=next;recent=recentIds(next.notes);updateTopic();requestPaint();skyStyle=['flow','cinema','classic'].includes(next.skyStyle)?next.skyStyle:'flow';$('.at-pillar-glow').checked=library.pillar_glow!==false;const oldNodes=new Map(scene.nodes.map(n=>[n.id,n])),oldClouds=new Map(scene.centers.map(g=>[g.key,g.shownNebula||g.nebula]));scene=layout(library.notes,next.layout_registry||scene.registry||null,library.taxonomy);for(const g of scene.centers){const old=oldClouds.get(g.key);if(old)g.shownNebula={...old};}for(const n of scene.nodes){const old=oldNodes.get(n.id);if(old){n.dx=old.dx??old.x;n.dy=old.dy??old.y;}}edges=scene.edges;byPaper=new Map(scene.nodes.map(n=>[n.id,n]));constellations=graph.constellationScene(scene,next.constellations,library.taxonomy);if(!activeBranch())constellationFilter=null;renderConstellations();if(oldGroups!==JSON.stringify(scene.centers.map(g=>[g.key,g.color]))){sky=null;clouds.clear();optics.resetRegions();}if(selected&&!library.notes.some(n=>n.id===selected)){selected=null;++readerSerial;readerSession=null;$('.at-reader').hidden=true;}if(focusedGroup&&!scene.centers.some(g=>g.key===focusedGroup))focusedGroup=null;field=scene.centers.flatMap(g=>Array.from({length:260},(_,i)=>{const key=g.key+':'+i,a=hash(key+'a')*Math.PI*2,r=Math.pow(hash(key+'r'),.65),shape=g.nebula,dx=Math.cos(a)*r*shape.width*.45,dy=Math.sin(a)*r*shape.height*.4;return {x:shape.x+dx*Math.cos(shape.rotation)-dy*Math.sin(shape.rotation),y:shape.y+dx*Math.sin(shape.rotation)+dy*Math.cos(shape.rotation),size:.2+hash(key+'s')*.47,alpha:.055+hash(key+'l')*.19,phase:hash(key+'p')*Math.PI*2};}));yearSelection=new Set([...yearSelection].filter(y=>scene.years.includes(y)));project();$('.at-stats').innerHTML=[[locale.text("Papers","文献"),library.notes.length,'papers',locale.text("Unique papers in this galaxy, including shared and unassigned records","当前星系全部文献，跨星团去重，包含基础与共性及待分类文献")],[locale.text("Notes","笔记"),library.note_count??library.notes.length,'notes',locale.text("Note files, including multiple notes for the same paper","当前星系收录的文献笔记文件数，含同一文献的多份笔记")],[locale.text("Memos","简记"),library.notes.reduce((c,n)=>c+(n.state.memos?.length||0),0),'memos',locale.text("Nebulib memos","Nebulib简记")],[locale.text("Fields","领域"),scene.centers.filter(g=>!g.visualOnly).length,'groups',locale.text("Classified fields, excluding the pending area","正式分类分区；外围待整理区另计")],[locale.text("Citations","引用"),edges.filter(e=>e.kind==='citation').length,'citations',locale.text("Citations recorded in this library","已收录库内引用")]].map(([label,count,kind,title])=>`<div class="at-stat at-stat-${kind}" title="${esc(title)}"><strong>${esc(count)}</strong><span>${label}</span></div>`).join('');const commonCount=library.notes.filter(n=>disposition(n)==='common').length,commonButton=`<button data-group="${graph.COMMON}" style="--at-color:${graph.groupColor(graph.COMMON,library.taxonomy)}"><i></i>${locale.text("Shared foundations","基础与共性")} ${commonCount}</button>`;$('.at-clusters').innerHTML=scene.centers.map(g=>`<button data-enter="${esc(g.key)}">${esc(g.label)} · ${g.count}</button>`).join('')+commonButton;$('.at-legend').innerHTML=scene.centers.map(g=>`<button data-group="${esc(g.key)}" style="--at-color:${g.color}"><i></i>${esc(g.label)} ${g.count}</button>`).join('')+commonButton;renderTagDimensions();renderTagFilters();renderSide();renderResults();if(reset||autoFit&&!focusedGroup&&!selected)fit();}catch(e){toast(e.message);}}
on(root,'click',async e=>{const el=e.target.closest('button');if(!el)return;if(readerDirty&&!(el.dataset.reader||['fullscreen','zotero','open'].includes(el.dataset.act))&&!await flushReader())return;if(el.dataset.filterField){const field=el.dataset.filterField,value=el.dataset.filterValue,index=tagFilters.findIndex(f=>f.field===field&&f.value===value);if(index>=0)tagFilters.splice(index,1);else tagFilters.push({field,value});renderTagFilters();renderResults();if(['disposition','confidence','route_confidence'].includes(field)&&el.closest('.at-side')){searchDrawer.classList.add('at-search-open');$('.at-search').focus({preventScroll:true});}}if(el.dataset.constellation){const branch=constellations.groups.find(g=>g.id===el.dataset.constellation)||constellationDirectory(scene,constellations,focusedGroup).find(g=>g.id===el.dataset.constellation);if(branch&&focusedGroup!==branch.parent)enterGroup(branch.parent);constellationFilter=el.dataset.constellation;selected=null;hover=null;hoverGroup=null;$('.at-reader').hidden=true;renderConstellations();renderResults();renderSide();$('.at-constellation-picker').open=false;toast(branch?`${locale.text("Constellation ·","星座 ·")} `+branch.label+' · '+branch.members.length+locale.text("papers · Esc for overview","篇 · Esc返回总览"):locale.text("Constellation filter cleared","已清除星座筛选"));}if(el.dataset.enter){enterGroup(el.dataset.enter);el.closest('details').open=false;}if(el.dataset.year){const y=Number(el.dataset.year);yearSelection.has(y)?yearSelection.delete(y):yearSelection.add(y);project();}if(el.dataset.id)choose(el.dataset.id);if(el.dataset.group){const next=groupFilter===el.dataset.group?null:el.dataset.group;if(next===graph.COMMON&&(focusedGroup||constellationFilter)){await goOverview();if(focusedGroup||constellationFilter)return;}groupFilter=next;renderResults();}if(el.dataset.report)adapter.report(el.dataset.report);if(el.dataset.done)save({action:'done',memo_id:el.dataset.done});if(el.dataset.restore){await save({action:'restore',field:el.dataset.restore,value:el.dataset.value});return;}
if(el.dataset.remove){
 const field=el.dataset.remove,value=el.dataset.value;
 if(!el.dataset.armed){
  el.dataset.armed='1';el.textContent=locale.text("Confirm removal","确认移除");el.title=locale.text("Click again within five seconds to confirm","再次点击确认，等待 5 秒取消");
  view.setTimeout(()=>{delete el.dataset.armed;el.textContent='×';el.title=locale.text("Confirm before removing","移除前需确认");},5000);return;
 }
 if(e.detail>1)return;
 await save({action:'untag',field,value});return;
}switch(el.dataset.act){case 'topic':hover=null;hoverGroup=null;$('.at-tooltip').hidden=true;$('.at-cluster-info').hidden=true;const topic=galaxyName(library);if(!adapter.setResearchTopic){toast(topic);break;}if(topicSaving)break;topicInput.value=topic;topicEditor.hidden=false;topicInput.focus({preventScroll:true});topicInput.select();break;case 'cancel-topic':if(!topicSaving)closeTopic();break;case 'branch-back':case 'clear-constellation':constellationFilter=null;selected=null;hover=null;hoverGroup=null;renderConstellations();renderResults();renderSide();break;case 'clear-tags':tagFilters=[];renderTagFilters();renderResults();break;case 'overview':goOverview();break;case 'all-years':yearSelection=new Set(scene.years);project();break;case 'no-years':yearSelection.clear();project();break;case 'fit':fit();break;case 'reload':load(false);break;case 'clear':constellationFilter=null;renderConstellations();toast('');$('.at-app footer').classList.remove('at-search-open');query='';groupFilter=null;tagFilters=[];renderTagFilters();$('.at-search').value='';renderResults();break;case 'back':if(readerDirty){toast(locale.text("Save your draft first","请先保存草稿"));break;}selected=null;$('.at-reader').hidden=true;renderSide();break;case 'zotero':case 'pdf':case 'doi':adapter.resource?.(library.notes.find(n=>n.id===selected),el.dataset.act);break;case 'fullscreen':await fullscreen.set(!fullscreen.active());break;case 'open':adapter.open(library.notes.find(n=>n.id===selected));break;}});
on($('.at-atmosphere'),'change',()=>{sky=null;skyTiles.clear();});
on($('.at-pillar-glow'),'change',async()=>{const toggle=$('.at-pillar-glow'),value=toggle.checked;toggle.disabled=true;try{await adapter.setPillarGlow?.(value);library.pillar_glow=value;toast(value?locale.text("Pillar highlights on","柱石常亮已开启"):locale.text("Pillar highlights off","柱石常亮已关闭"));}catch(e){toggle.checked=!value;toast(locale.text("Could not save pillar highlights: ","未能保存柱石常亮设置：")+e.message);}finally{toggle.disabled=false;}});
const searchDrawer=$('.at-app footer');
function collapseSearch(){searchDrawer.classList.remove('at-search-open');if(searchDrawer.contains(root.ownerDocument.activeElement))root.ownerDocument.activeElement.blur();}
async function goOverview(){if(!await flushReader())return;if(!topicEditor.hidden&&!topicSaving)closeTopic(false);$('.at-reader').hidden=true;yearSelection.clear();constellationFilter=null;toast('');renderConstellations();focusedGroup=null;groupFilter=null;selected=null;hover=null;hoverGroup=null;query='';tagFilters=[];renderTagFilters();$('.at-search').value='';$('.at-tooltip').hidden=true;$('.at-cluster-info').hidden=true;project();renderSide();renderResults();fit();}
on(root.ownerDocument,'pointerdown',e=>{if(!searchDrawer.contains(e.target))collapseSearch();});
on(searchDrawer,'focusout',e=>{if(e.relatedTarget&&searchDrawer.contains(e.relatedTarget))return;view.setTimeout(()=>{if(!disposed&&!searchDrawer.contains(root.ownerDocument.activeElement))collapseSearch();},0);});
on($('.at-search'),'focus',()=>searchDrawer.classList.add('at-search-open'));
on(root.ownerDocument,'keydown',e=>{if(e.key!=='Escape'||e.defaultPrevented||!root.isConnected||!root.getClientRects().length)return;const target=e.target;if(target!==root.ownerDocument.body&&target!==root.ownerDocument&&!root.contains(target))return;if(!topicEditor.hidden){e.preventDefault();e.stopPropagation();if(!topicSaving)closeTopic();}else if($('.at-constellation-picker').open){e.preventDefault();e.stopPropagation();$('.at-constellation-picker').open=false;}else if($('.at-tag-picker').open){e.preventDefault();e.stopPropagation();const picker=$('.at-tag-field');if(picker.open){picker.open=false;picker.querySelector('summary').focus();}else{$('.at-tag-picker').open=false;$('.at-tag-picker summary').focus();}}else if(searchDrawer.classList.contains('at-search-open')){e.preventDefault();e.stopPropagation();collapseSearch();}else if(focusedGroup||selected||constellationFilter||groupFilter){e.preventDefault();e.stopPropagation();goOverview();}else if(fullscreen.active()){e.preventDefault();e.stopPropagation();}},{capture:true});
on($('.at-search'),'input',e=>{query=e.target.value.trim().toLowerCase();renderResults();});
on(canvas,'pointerdown',e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx:camera.x,cy:camera.y,moved:false};});on(canvas,'pointermove',e=>{if(drag){cameraGoal=null;autoFit=false;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.moved||=Math.hypot(dx,dy)>4;camera.x=drag.cx+dx/camera.z;camera.y=drag.cy+dy/camera.z;camera=constrainCamera(camera,width,height,scene.bounds);return;}const n=pick(e);hover=n?.id;hoverGroup=groupAt(e,n);canvas.style.cursor=n||hoverGroup?'pointer':'grab';const info=$('.at-cluster-info');info.hidden=!hoverGroup;if(hoverGroup){const common=hoverGroup===graph.COMMON,g=common?{label:locale.text("Shared foundations","基础与共性"),count:scene.nodes.filter(n=>n.commonRegion).length}:scene.centers.find(g=>g.key===hoverGroup);info.innerHTML=`<span>${esc(g.label)}</span><small>${g.count} ${locale.text("papers","篇")}${common?` ${locale.text("· Filter","· 点击筛选")}`:` ${locale.text("· Open field","· 点击进入分区")}`}</small>`;}const tip=$('.at-tooltip');tip.hidden=!n;if(n){tip.textContent=n.year+' · '+n.title+' · '+(n.memberships.map(k=>displayValue('clusters',k,library.taxonomy)).join(' / ')||graph.classificationReason(n));tip.style.left=Math.min(e.offsetX+14,width-300)+'px';tip.style.top=Math.max(80,e.offsetY-40)+'px';}});on(canvas,'pointerup',async e=>{const clicked=drag&&!drag.moved;drag=null;if(clicked){if(!await flushReader())return;const n=pick(e);if(n){choose(n.id);}else{$('.at-reader').hidden=true;const group=groupAt(e);if(group===graph.COMMON){groupFilter=groupFilter===graph.COMMON?null:graph.COMMON;renderResults();}else if(group)enterGroup(group);else{selected=null;renderSide();}}}drag=null;});on(canvas,'pointercancel',()=>drag=null);on(canvas,'pointerleave',()=>{hover=null;hoverGroup=null;$('.at-tooltip').hidden=true;$('.at-cluster-info').hidden=true;});on(canvas,'wheel',e=>{cameraGoal=null;autoFit=false;e.preventDefault();const r=canvas.getBoundingClientRect(),x=e.clientX-r.left-width/2,y=e.clientY-r.top-height/2,old=camera.z;camera.z=constrainCamera({...camera,z:old*Math.exp(-e.deltaY*.001)},width,height,scene.bounds).z;camera.x+=x/camera.z-x/old;camera.y+=y/camera.z-y/old;camera=constrainCamera(camera,width,height,scene.bounds);},{passive:false});
let refreshTimer=null;
function scheduleRefresh(){if(disposed)return;view.clearTimeout(refreshTimer);refreshTimer=view.setTimeout(()=>{const focused=root.ownerDocument.activeElement;if(readerDirty||focused&&root.contains(focused)&&focused.matches('input,textarea,[contenteditable=true]')){scheduleRefresh();return;}load(false);},800);}
const unsubscribe=adapter.subscribe?.(scheduleRefresh);
on(view,'focus',scheduleRefresh);
resize();load();raf=view.requestAnimationFrame(draw);return ()=>{unsubscribe?.();view.clearTimeout(refreshTimer);const pending=readerSession?.close();const screenPending=fullscreen.set(false);disposed=true;controller.abort();ro.disconnect();view.cancelAnimationFrame(raf);root.replaceChildren();return Promise.all([pending,screenPending]);};
}
const api={classificationEvidence,recentIds,galaxyName,readerLinks,journalInfo,stellarEmphasis,drawStellarAdornment,drawNucleus,constellationDirectory,mountNebulib,layout,relations,createFullscreenController,sourceCaretOffset};if(typeof module!=='undefined')module.exports=api;else scope.NebulibUI=api;
})(typeof window!=='undefined'?window:globalThis);
