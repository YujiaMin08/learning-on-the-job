'use strict';
let preferences;try{preferences=JSON.parse(localStorage.getItem('learning-on-the-job-v2-settings'))||{};}catch{preferences={};}
I18N.language=preferences.lang==='en'?'en':'zh';
function renderReading(){
  const data=I18N.language==='zh'?STUDY_ZH:STUDY;
  document.getElementById('reading-content').innerHTML=Object.entries(data.tabs).map(([id,title])=>'<section id="'+id+'" class="reading-section"><h2 class="section-title">'+title+'</h2>'+data.sections[id]+'</section>').join('');
  document.querySelectorAll('[data-reading-lang]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.readingLang===I18N.language)));
  I18N.localize();
}
document.querySelectorAll('[data-reading-lang]').forEach(b=>b.addEventListener('click',()=>{I18N.language=b.dataset.readingLang;preferences.lang=I18N.language;try{localStorage.setItem('learning-on-the-job-v2-settings',JSON.stringify(preferences));}catch{}renderReading();}));
renderReading();
