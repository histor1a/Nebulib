/* This module belongs to one plugin instance. Only literal UI labels go through it. */
(function(scope){
 'use strict';
 let language='en';
 const locale={
  get language(){return language;},
  set(value){language=value==='zh'?'zh':'en';},
  text(en,zh){return language==='zh'?zh:en;},
 };
 if(typeof module!=='undefined')module.exports=locale;else scope.NebulibLocale=locale;
})(typeof window!=='undefined'?window:globalThis);
