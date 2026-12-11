(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const key = 'learning-on-the-job-v3';
  const preferenceKey = 'learning-on-the-job-v2-settings';
  const query=new URLSearchParams(location.search),draftPreview=window.SCRIPT_PREVIEW_ENABLED!==false&&query.get('preview')==='1';
  const chapterNames = ['Experience is a beginning.','What counts as progress?','Two project discussions.','What can you explain?'];
  const chapterLabels = ['HIRING','EARLY EXPECTATIONS','A PROPOSAL','UNDERSTANDING'];
  const openingTitles = ['Hiring and onboarding','Early expectations','Discussing a proposal','Understanding and judgment'];
  const kindLabels = {scene:'Authored scene',transition:'Chapter opening',thought:'Imagined player reflection',interview:'Interview paraphrase',research:'Research note',reflection:'Researcher reflection'};
  const panel = $('#panel');
  let story, frames = [], meta = {}, timer = null, typing = false, toastTimer, panelMode = '', tab = 'interview', previousFocus, pendingAction;
  let displayedScene = '', activeWorld = 0, sceneRequest = 0, portraitRequest = 0;
  const worldLayers = [$('#world'),$('#world-buffer')];
  function positionCastLabels(){
    const game=$('#game'),dock=$('.dialogue-dock');
    if(dock.hidden)return;
    const clearance=game.getBoundingClientRect().bottom-dock.getBoundingClientRect().top+12;
    game.style.setProperty('--dialogue-clearance',clearance+'px');
  }
  const castLayoutObserver=new ResizeObserver(positionCastLabels);
  castLayoutObserver.observe($('#game'));castLayoutObserver.observe($('.dialogue-dock'));
  const imageCache = new Map();
  let settings = readStore(preferenceKey) || {instant:false,speed:22,large:false,reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
  settings = {...{instant:false,speed:22,large:false,reduced:false,lang:'zh'},...settings};
  if(draftPreview){settings.instant=true;if(['en','zh'].includes(query.get('lang')))settings.lang=query.get('lang');}
  I18N.language=settings.lang==='en'?'en':'zh';
  const tr=s=>I18N.text(s);
  function voiceOf(speaker,kind){
    if(speaker?.startsWith('Winnie'))return 'winnie';
    if(/^(Jackie|JK)/.test(speaker||''))return 'jackie';
    if(speaker==='You'||speaker==='Your reflection'||kind==='scene'||kind==='thought'||kind==='transition')return 'player';
    return 'research';
  }
  function loadImage(src){
    if(!imageCache.has(src))imageCache.set(src,new Promise(resolve=>{const image=new Image();image.onload=()=>resolve(true);image.onerror=()=>{imageCache.delete(src);resolve(false);};image.src=src;}));
    return imageCache.get(src);
  }
  function renderArt(f,localized){
    const [scene,role]=STUDY.visuals[f.text]||[f.meta.scene||'office','none'];
    $('#game').dataset.scene=scene;$('#game').dataset.cast=role;
    const request=++sceneRequest;
    if(scene!==displayedScene){
      const art=STUDY.scenes[scene];
      loadImage(art.image).then(ready=>{
        if(!ready||request!==sceneRequest)return;
        const next=displayedScene?1-activeWorld:activeWorld;
        worldLayers[next].style.backgroundImage='url("'+art.image+'")';
        worldLayers[next].style.backgroundPosition=art.position;
        worldLayers[next].style.opacity='1';worldLayers[1-next].style.opacity='0';
        activeWorld=next;displayedScene=scene;
      });
    }
    const roles=role==='duo'?['peer','mentor']:[role,'none'];
    [$('#portrait'),$('#portrait-secondary')].forEach((portrait,i)=>{
      const sprite=localized.cast[roles[i]],request=String(++portraitRequest);portrait.dataset.request=request;portrait.hidden=!sprite;
      portrait.classList.toggle('quiet',f.meta.kind==='research'&&role!=='duo');
      if(!sprite)return;
      portrait.dataset.role=roles[i];portrait.querySelector('figcaption').textContent=sprite.caption;
      const img=portrait.querySelector('img');img.alt=sprite.alt;
      if(img.getAttribute('src')===sprite.image&&img.complete&&img.naturalWidth){portrait.classList.remove('loading');return;}
      portrait.classList.add('loading');
      loadImage(sprite.image).then(ready=>{if(!ready||portrait.dataset.request!==request)return;img.src=sprite.image;portrait.classList.remove('loading');});
    });
  }
  function icons(){if(window.lucide)lucide.createIcons();I18N.localize();}
  function readStore(k){try{return JSON.parse(localStorage.getItem(k));}catch{return null;}}
  function writeStore(k,value){try{localStorage.setItem(k,JSON.stringify(value));return true;}catch{toast('Browser storage is unavailable. Progress is not saved.');return false;}}
  function toast(text){$('#toast').textContent=text;$('#toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2700);}
  function createStory(){const s = new inkjs.Story(STORY_DATA);s.onError=(m,t)=>{if(t===2)console.error(m);};return s;}
  function current(){return frames[frames.length-1];}
  function saveData(){return {version:3,time:Date.now(),frames:frames.map(f=>({...f})),chapter:meta.chapter||0};}
  function autoSave(){if(!draftPreview&&frames.filter(f=>f.meta.kind!=='transition').length>1)writeStore(key+'-auto',saveData());}
  function parseTags(tags){const out={};for(const tag of tags){const at=tag.indexOf(':');if(at>=0)out[tag.slice(0,at).trim()]=tag.slice(at+1).trim();}return out;}
  function readFrame(source,previousMeta){
    let text='', tags=[];
    while(source.canContinue&&!text){text=source.Continue().trim();tags=source.currentTags||[];}
    if(!text)return null;
    const nextMeta={...previousMeta,...parseTags(tags)};
    if(!parseTags(tags).ending)delete nextMeta.ending;
    return {text,meta:nextMeta,state:source.state.ToJson(),choices:source.currentChoices.map(c=>({index:c.index,text:c.text.trim()}))};
  }
  function nextFrame(save=true,render=true){
    const frame=readFrame(story,meta);
    if(!frame){openEnding();return;}
    meta={...frame.meta};frames.push(frame);
    if(render)renderFrame();if(save)autoSave();
  }
  function finishTyping(){clearInterval(timer);typing=false;$('#dialogue-text').textContent=tr(current().text);$('#dialogue-text').classList.remove('typing');renderChoices();I18N.localize();}
  function renderChoices(){
    const f=current();
    $('#game').classList.toggle('choosing',!typing&&f.choices.length>0);
    $('#choices').innerHTML=typing?'':f.choices.map((c,i)=>'<button class="choice" data-choice="'+c.index+'"><span class="number" aria-hidden="true">'+(i+1)+'</span><span data-story-copy>'+esc(tr(c.text))+'</span></button>').join('');
    $('#continue').disabled=!typing&&f.choices.length>0;
    $('#continue').textContent=typing?'Show text':f.meta.ending?'Your route':f.choices.length?'Your choice':'Continue';
    positionCastLabels();
  }
  function applySettings(){document.documentElement.classList.toggle('reduced-motion',settings.reduced);document.documentElement.classList.toggle('large-text',settings.large);}
  function renderFrame(immediate=false){
    clearInterval(timer);const f=current();meta={...f.meta};const ch=Number(meta.chapter||0);
    $('#chapter-name').textContent=chapterNames[ch];$('#chapter-kicker').textContent=chapterLabels[ch];
    $('#chapter-count').textContent=I18N.language==='zh'?'第 '+(ch+1)+' / 4 幕':'CHAPTER '+(ch+1)+' / 4';
    [...$('#chapter-ticks').children].forEach((el,i)=>{el.className=i===ch?'current':i<ch?'past':'';});
    $('.chapter-rail').setAttribute('aria-label','Chapter '+(ch+1)+' of 4: '+chapterNames[ch]);
    $('#portrait').classList.toggle('quiet',meta.kind==='research');
    const voice=voiceOf(meta.speaker,meta.kind);
    const voiceTitles={player:'You',winnie:'Winnie',jackie:'Jackie',research:'Research note'};
    $('#speaker').textContent=tr(voiceTitles[voice]);$('#evidence-label').textContent=kindLabels[meta.kind]||'Story scene';
    const localized=I18N.language==='zh'?STUDY_ZH:STUDY;
    renderArt(f,localized);
    const opening=meta.kind==='transition';
    $('#chapter-opening').hidden=!opening;$('.dialogue-dock').hidden=opening;
    if(opening){
      $('#opening-title').textContent=tr(openingTitles[ch]);
      $('#opening-text').textContent=tr(f.text);
    }
    $('#evidence-button').hidden=!meta.note;
    const evidenceLabel=(localized.notes[meta.note]?.voices.length>1)?'Compare the accounts':'Interview evidence';
    $('#evidence-button span').textContent=evidenceLabel;$('#evidence-button').setAttribute('aria-label',tr(evidenceLabel));$('#evidence-button').title=tr(evidenceLabel);$('#back').disabled=frames.length<2;
    $('.dialogue').dataset.voice=voice;
    const el=$('#dialogue-text'),shownText=tr(f.text);el.setAttribute('aria-label',shownText);
    let n=0;typing=!(opening||immediate||settings.instant||settings.reduced);el.classList.toggle('typing',typing);el.textContent=typing?'':shownText;el.scrollTop=0;
    renderChoices();icons();applySettings();
    if(typing){timer=setInterval(()=>{n=Math.min(n+2,shownText.length);el.textContent=shownText.slice(0,n);if(n===shownText.length)finishTyping();},Math.max(8,Number(settings.speed)||22));}
    $('#scene-announcement').textContent=tr(meta.speaker||'')+'。'+shownText;
  }
  function advance(){if(panel.open)return;if(typing){finishTyping();return;}if(current().choices.length)return;if(current().meta.ending){openEnding();return;}nextFrame();}
  function choose(index){if(panel.open||typing)return;const c=current().choices.find(c=>c.index===index);if(!c)return;current().picked=c.text;story.ChooseChoiceIndex(index);nextFrame();}
  function rewind(index){if(index<0||index>=frames.length)return;clearInterval(timer);frames=frames.slice(0,index+1);delete current().picked;story.state.LoadJson(current().state);meta={...current().meta};renderFrame(true);autoSave();}
  function restore(data){
    if(!data||data.version!==3||!Array.isArray(data.frames)||!data.frames.length||data.frames.length>150)throw new Error('Invalid save');
    const candidate=data.frames.at(-1);if(typeof candidate.state!=='string'||typeof candidate.text!=='string'||!candidate.meta||!Array.isArray(candidate.choices))throw new Error('Invalid save');
    for(const f of data.frames){if(!f||typeof f.state!=='string'||typeof f.text!=='string'||!f.meta||!Array.isArray(f.choices))throw new Error('Invalid history');}
    // Replay stable choices rather than loading Ink paths from an older script.
    const target=candidate.text==='s13'?'s14':candidate.text;
    if(!STUDY.lines[target])throw new Error('Unknown saved passage');
    const choices=data.frames.filter(f=>f.picked).map(f=>f.picked),fresh=createStory(),rebuilt=[];
    let previousMeta={},step=0;
    while(rebuilt.length<150){
      const frame=readFrame(fresh,previousMeta);if(!frame)break;
      rebuilt.push(frame);previousMeta=frame.meta;
      if(frame.text===target)break;
      if(frame.choices.length){
        const selected=choices[step++],choice=frame.choices.find(c=>c.text===selected);
        if(!choice)throw new Error('Saved route cannot be replayed');
        frame.picked=choice.text;fresh.ChooseChoiceIndex(choice.index);
      }
    }
    if(rebuilt.at(-1)?.text!==target)throw new Error('Saved passage not reached');
    story=fresh;frames=rebuilt;meta={...current().meta};renderFrame(true);autoSave();
  }
  function restart(){clearInterval(timer);story=createStory();frames=[];meta={};try{localStorage.removeItem(key+'-auto');}catch{}nextFrame(false);}
  function showPanel(mode,title,eyebrow='FIELD NOTES'){
    if(typing)finishTyping();panelMode=mode;$('#panel-title').removeAttribute('data-story-copy');$('#panel-title').textContent=title;$('#panel-eyebrow').textContent=eyebrow;$('#panel-eyebrow').hidden=!eyebrow;$('#panel-nav').innerHTML='';$('#panel-body').innerHTML='';
    if(!panel.open){previousFocus=document.activeElement;panel.showModal();}panel.scrollTop=0;
  }
  function closePanel(){panel.close();pendingAction=null;if(previousFocus?.isConnected)previousFocus.focus({preventScroll:true});}
  function openNotebook(which=tab){tab=Object.hasOwn(STUDY.tabs,which)?which:'interview';showPanel('notebook','Field notebook','');
    const localized=I18N.language==='zh'?STUDY_ZH:STUDY;
    $('#panel-nav').innerHTML='<nav class="notebook-tabs" role="tablist" aria-label="Notebook sections">'+Object.entries(localized.tabs).map(([id,label])=>'<button role="tab" id="tab-'+id+'" data-tab="'+id+'" aria-controls="notebook-page" aria-selected="'+(tab===id)+'" tabindex="'+(tab===id?'0':'-1')+'">'+label+'</button>').join('')+'</nav>';
    $('#panel-body').innerHTML='<div class="note-toolbar"><a class="btn secondary" href="study.html" target="_blank" rel="noopener"><i data-lucide="book-open"></i>Reading edition</a></div><article id="notebook-page" role="tabpanel" aria-labelledby="tab-'+tab+'">'+localized.sections[tab]+'</article>';icons();
  }
  function openNote(){
    const id=meta.note,n=(I18N.language==='zh'?STUDY_ZH.notes:STUDY.notes)[id];if(!n)return;
    const copy=part=>tr('note.'+id+'.'+part);
    const sources=(n.sources||[]).map(id=>STUDY.sources.find(source=>source.id===id)).filter(Boolean);
    showPanel('note',copy('title'),'EVIDENCE NOTE');$('#panel-title').setAttribute('data-story-copy','');
    $('#panel-body').innerHTML='<div class="evidence-voices">'+n.voices.map((v,i)=>'<section data-voice="'+voiceOf(v.speaker,'interview')+'"><h2>'+esc(v.speaker)+'</h2><p data-story-copy>'+esc(copy('voice.'+i))+'</p></section>').join('')+'</div>'
      +'<h2>'+tr('Interview observation')+'</h2>'+copy('body').split(/\n{2,}/).map(p=>'<p data-story-copy>'+esc(p)+'</p>').join('')
      +(sources.length?'<section class="note-readings"><h2>'+tr('Related readings')+'</h2><ul>'+sources.map(s=>'<li><a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.title)+'</a><span class="meta">'+esc(s.year)+'</span></li>').join('')+'</ul></section>':'')
      +'<button class="btn" data-interview-target="'+n.target+'">Read both interviews</button>';icons();
  }
  function openHistory(){showPanel('history','Your story so far','DIALOGUE HISTORY');$('#panel-body').innerHTML=frames.map((f,i)=>'<section class="history-line"><h3>'+esc(tr(f.meta.speaker||'Field note'))+' · '+esc(tr(kindLabels[f.meta.kind]||'Scene'))+'</h3><p>'+esc(tr(f.text))+'</p>'+(f.picked?'<p class="meta">'+tr('Your choice')+': '+esc(tr(f.picked))+'</p>':'')+(i<frames.length-1?'<button data-rewind="'+i+'">Return to this moment</button>':'<span class="meta">Current moment</span>')+'</section>').join('');I18N.localize();}
  function openSaves(){if(draftPreview)return;showPanel('saves','Save your place','BROWSER SAVES');$('#panel-body').innerHTML='<p>Your saves stay in this browser.</p><div class="save-grid">'+[1,2,3].map(i=>{const s=readStore(key+'-slot'+i);return '<section class="save-slot"><h2>Slot '+i+'</h2><p>'+(s?.version===3?esc(chapterNames[s.chapter]||'Saved story')+'<br><span class="meta">'+esc(new Date(s.time).toLocaleString())+'</span>':'Empty slot')+'</p><div class="slot-actions"><button class="btn" data-save="'+i+'">Save here</button><button class="btn secondary" data-load="'+i+'" '+(s?.version===3?'':'disabled')+'>Load</button></div></section>';}).join('')+'</div>';}
  function askConfirm(title,body,action,back='settings'){showPanel('confirm',title,'CONFIRM');pendingAction=action;$('#panel-body').innerHTML='<p>'+esc(body)+'</p><div class="end-actions"><button class="btn danger" id="confirm-action">Confirm</button><button class="btn secondary" data-action="'+back+'">Cancel</button></div>';}
  function openSettings(){showPanel('settings','Story settings','PREFERENCES');$('#panel-body').innerHTML='<div class="settings-row"><span>Language</span><div class="language-switch" role="group" aria-label="Language"><button data-lang="zh" aria-pressed="'+(I18N.language==='zh')+'">中文</button><button data-lang="en" aria-pressed="'+(I18N.language==='en')+'">English</button></div></div><div class="settings-row"><label for="instant">Instant text<small>Display each passage in full.</small></label><input id="instant" type="checkbox" '+(settings.instant?'checked':'')+'></div><div class="settings-row"><label for="speed">Text speed<small>Slow to fast</small></label><input id="speed" type="range" min="8" max="50" value="'+(58-settings.speed)+'"></div><div class="settings-row"><label for="large">Larger dialogue text</label><input id="large" type="checkbox" '+(settings.large?'checked':'')+'></div><div class="settings-row"><label for="motion">Reduced motion</label><input id="motion" type="checkbox" '+(settings.reduced?'checked':'')+'></div><div class="note-toolbar" style="margin-top:28px"><button class="btn secondary" data-action="restart"><i data-lucide="rotate-ccw"></i>Start a new story</button><button class="btn secondary" data-tab-open="interview">Field notebook</button></div>';icons();}
  function getVariable(name){try{return story.variablesState[name];}catch{return '';}}
  function openEnding(){
    if(!current().meta.ending)return;
    const focus=getVariable('focus');
    showPanel('ending','Your route','END OF THIS READING');
    const visited=[['winnie',"Winnie's project"],['jk',"Jackie's feedback to Yohji"]].filter(([v])=>getVariable(v)).map(([,l])=>tr(l));
    $('#panel-body').innerHTML='<h2 class="ending-title" data-story-copy>'+esc(tr('end.'+focus+'.title'))+'</h2><p class="intro" data-story-copy>'+esc(tr('end.'+focus+'.prompt'))+'</p><ul class="route-list"><li><small>Hiring question</small>'+esc(tr(getVariable('hiring')))+'</li><li><small>Early-work question</small>'+esc(tr(getVariable('expectation')))+'</li><li><small>Cases explored</small>'+esc(visited.join(' · '))+'</li></ul><p data-story-copy>'+esc(tr('end.summary'))+'</p><div class="end-actions"><button class="btn" data-tab-open="reflections">Read the reflections</button><button class="btn secondary" data-tab-open="research">Connect to research</button><button class="btn secondary" data-action="restart">Read another route</button></div>';
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.lang){settings.lang=b.dataset.lang;I18N.language=settings.lang;writeStore(preferenceKey,settings);renderFrame(true);openSettings();return;}
    if(b.dataset.interviewTarget){openNotebook('interview');document.getElementById(b.dataset.interviewTarget)?.scrollIntoView({block:'start'});return;}
    if(b.dataset.choice!==undefined){choose(Number(b.dataset.choice));return;}
    if(b.dataset.action){const a=b.dataset.action;if(a==='notebook')openNotebook();if(a==='history')openHistory();if(a==='saves')openSaves();if(a==='settings')openSettings();if(a==='restart')askConfirm('Start again?','Current progress will restart. Manual save slots will be kept.',()=>{closePanel();restart();});return;}
    if(b.dataset.tab){openNotebook(b.dataset.tab);$('#tab-'+b.dataset.tab).focus();return;}
    if(b.dataset.tabOpen){openNotebook(b.dataset.tabOpen);return;}
    if(b.dataset.rewind!==undefined){const i=Number(b.dataset.rewind);closePanel();rewind(i);return;}
    if(b.dataset.save){const i=Number(b.dataset.save),save=()=>{if(writeStore(key+'-slot'+i,saveData())){openSaves();toast('Saved in slot '+i+'.');}};if(readStore(key+'-slot'+i))askConfirm('Replace this save?','The existing story in slot '+i+' will be replaced.',save,'saves');else save();return;}
    if(b.dataset.load){const data=readStore(key+'-slot'+Number(b.dataset.load));try{restore(data);closePanel();toast('Saved story loaded.');}catch{toast('This save could not be loaded.');}return;}
    if(b.id==='confirm-action'&&pendingAction){const fn=pendingAction;pendingAction=null;fn();}
  });
  document.addEventListener('keydown',e=>{
    if(panel.open){if(e.target.matches('[role="tab"]')&&['ArrowLeft','ArrowRight'].includes(e.key)){const ids=Object.keys(STUDY.tabs),i=ids.indexOf(tab),n=(i+(e.key==='ArrowRight'?1:-1)+ids.length)%ids.length;e.preventDefault();openNotebook(ids[n]);$('#tab-'+ids[n]).focus();}return;}
    if(e.target.matches('input,textarea,select'))return;
    if(e.target.id==='dialogue-text'&&e.target.scrollHeight>e.target.clientHeight+1&&['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))return;
    if(/^[1-3]$/.test(e.key)&&!typing){const c=current().choices[Number(e.key)-1];if(c){e.preventDefault();choose(c.index);}}
    if(e.target.matches('a,button'))return;
    if(e.code==='Space'||e.key==='Enter'){e.preventDefault();advance();}
  });
  $('#opening-begin').addEventListener('click',advance);
  $('#continue').addEventListener('click',advance);$('#dialogue-text').addEventListener('click',()=>{const el=$('#dialogue-text');if(typing)finishTyping();else if(el.scrollHeight<=el.clientHeight+1)advance();});
  $('#back').addEventListener('click',()=>rewind(frames.length-2));$('#evidence-button').addEventListener('click',openNote);$('#close-panel').addEventListener('click',closePanel);
  panel.addEventListener('cancel',e=>{e.preventDefault();closePanel();});
  panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel();}});
  panel.addEventListener('input',e=>{const t=e.target;if(t.id==='instant')settings.instant=t.checked;else if(t.id==='speed')settings.speed=58-Number(t.value);else if(t.id==='large')settings.large=t.checked;else if(t.id==='motion')settings.reduced=t.checked;else return;writeStore(preferenceKey,settings);applySettings();});
  const announcement=document.createElement('div');announcement.id='scene-announcement';announcement.className='sr-only';announcement.setAttribute('aria-live','polite');document.body.append(announcement);
  const observer=new MutationObserver(()=>I18N.localize());observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  const startNew=query.get('start')==='1';
  const resumeData=readStore(key+'-auto');story=createStory();nextFrame(false,!draftPreview);
  if(draftPreview){
    const target=ScriptDraft.fields.get(query.get('passage'))?.preview||{target:'s01',route:[]};let step=0;
    while(current().text!==target.target&&frames.length<100){
      if(current().choices.length){const c=current().choices.find(c=>c.text===target.route[step]);if(!c)break;step++;story.ChooseChoiceIndex(c.index);}
      if(!story.canContinue)break;nextFrame(false,false);
    }
    renderFrame(true);$('#brand').href='editor.html';$('#brand').title=I18N.language==='zh'?'返回剧情编辑':'Back to script editor';
    $('#brand span').textContent=I18N.language==='zh'?'草稿预览 · 未发布':'DRAFT PREVIEW · NOT PUBLISHED';
    $('[data-action="saves"]').hidden=true;
  }else if(startNew){try{localStorage.removeItem(key+'-auto');}catch{}history.replaceState(null,'',location.pathname+location.hash);}
  else if(resumeData?.version===3&&resumeData.frames?.length>1){try{restore(resumeData);}catch{toast('The previous story could not be restored.');}}
  icons();
  const warmImages=()=>{for(const scene of Object.values(STUDY.scenes))loadImage(scene.image);for(const role of Object.values(STUDY.cast))loadImage(role.image);};
  if('requestIdleCallback' in window)requestIdleCallback(warmImages,{timeout:1800});else setTimeout(warmImages,800);
  window.addEventListener('pagehide',()=>{if(frames.length>1)autoSave();});
})();
