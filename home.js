(() => {
  'use strict';
  const key='learning-on-the-job-v2-settings';
  let prefs={};try{prefs=JSON.parse(localStorage.getItem(key))||{};}catch{}
  const copy={
    zh:{title:'在工作中学习',question:'当实习要求你带着经验入职，学习该发生在哪里？',start:'开始故事',restart:'从头开始',resume:'继续进度'},
    en:{title:'Learning on the job',question:'If an internship expects experience, where is the learning supposed to happen?',start:'Start the story',restart:'Start again',resume:'Continue story'}
  };
  function savedProgress(){try{const s=JSON.parse(localStorage.getItem('learning-on-the-job-v3-auto'));return s?.version===3&&s.frames?.length>1&&typeof s.frames.at(-1).state==='string';}catch{return false;}}
  function render(){
    const lang=prefs.lang==='en'?'en':'zh',c=copy[lang],saved=savedProgress();
    document.documentElement.lang=lang==='zh'?'zh-CN':'en';document.title=c.title+' · CFS388';
    document.querySelectorAll('[data-home-copy]').forEach(el=>el.textContent=c[el.dataset.homeCopy]);
    document.querySelector('[data-home-copy="start"]').textContent=saved?c.restart:c.start;
    document.getElementById('home-resume').hidden=!saved;
    document.querySelectorAll('[data-home-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.homeLang===lang)));
  }
  document.querySelectorAll('[data-home-lang]').forEach(b=>b.addEventListener('click',()=>{prefs.lang=b.dataset.homeLang;try{localStorage.setItem(key,JSON.stringify(prefs));}catch{}render();}));
  window.addEventListener('pageshow',render);window.addEventListener('storage',render);render();
  if(window.lucide)lucide.createIcons();
})();
