// One serialized save stream per open document. Edits made during a write are
// saved against its returned revision; a conflict leaves the draft intact.
function createDraftSession(base, write, changed=()=>{}, clock=globalThis) {
 let text=base.text, running=null, timer=null, error=null;
 const state=()=>({text,base,dirty:text!==base.text,saving:!!running,error});
 const notify=()=>changed(state());
 function flush(){
  if(timer!==null){clock.clearTimeout(timer);timer=null;}
  if(running)return running;
  if(text===base.text)return Promise.resolve(base);
  error=null;
  running=Promise.resolve().then(async()=>{
   while(text!==base.text){const snapshot=text;base=await write(base,snapshot);}
   return base;
  }).catch(e=>{error=e;throw e;}).finally(()=>{running=null;notify();});
  notify();return running;
 }
 return {
  state,flush,
  update(next){text=next;error=null;if(timer!==null)clock.clearTimeout(timer);timer=clock.setTimeout(()=>{timer=null;flush().catch(()=>{});},550);notify();},
  close(){if(timer!==null){clock.clearTimeout(timer);timer=null;}return flush();}
 };
}
if(typeof module!=='undefined')module.exports={createDraftSession};else window.NebulibDraft={createDraftSession};
