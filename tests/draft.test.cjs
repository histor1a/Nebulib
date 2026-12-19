const test=require('node:test');
const assert=require('node:assert/strict');
const {createDraftSession}=require('../plugin/nebulib-draft');
const clock=()=>({setTimeout:()=>1,clearTimeout(){}});

test('autosave serializes typing during a write against the returned revision',async()=>{
 let release;const calls=[];
 const draft=createDraftSession({raw:'v0',text:'old'},async(base,text)=>{
  calls.push({raw:base.raw,text});
  if(calls.length===1)await new Promise(resolve=>release=resolve);
  return {raw:'v'+calls.length,text};
 },()=>{},clock());
 draft.update('first');const saving=draft.flush();await Promise.resolve();
 draft.update('second');assert.equal(draft.flush(),saving);release();await saving;
 assert.deepEqual(calls,[{raw:'v0',text:'first'},{raw:'v1',text:'second'}]);
 assert.equal(draft.state().dirty,false);assert.equal(draft.state().base.raw,'v2');
});

test('failed autosave preserves the unsaved text and base for explicit retry',async()=>{
 let fail=true;
 const draft=createDraftSession({raw:'v0',text:'old'},async(base,text)=>{
  if(fail)throw Error('external change');return {raw:'v1',text};
 },()=>{},clock());
 draft.update('keep my draft');await assert.rejects(draft.flush(),/external change/);
 assert.equal(draft.state().text,'keep my draft');assert.equal(draft.state().base.raw,'v0');
 assert.equal(draft.state().dirty,true);fail=false;await draft.close();
 assert.equal(draft.state().dirty,false);
});

test('closing flushes the latest edit and cancels the pending debounce',async()=>{
 let cancelled=0,saved='';
 const draft=createDraftSession({text:'old'},async(base,text)=>{saved=text;return {text};},()=>{},
  {setTimeout:()=>7,clearTimeout:id=>{assert.equal(id,7);cancelled++;}});
 draft.update('latest');await draft.close();assert.equal(saved,'latest');assert.equal(cancelled,1);
});
