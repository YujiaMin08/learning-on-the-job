window.SCRIPT_PREVIEW_ENABLED=false;
(() => {
  const fields=new Map(SCRIPT_EDITOR_DATA.fields.map(f=>[f.id,f]));
  window.ScriptDraft={text(id,lang){return fields.get(id)?.text[lang==='zh'?1:0];}};
})();
