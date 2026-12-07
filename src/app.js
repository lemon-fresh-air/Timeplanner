
// ── COLORS ──────────────────────────────────────────────────────
const COLORS=[
  {id:'c1',hex:'#E05A3A',name:'Помаранч'},
  {id:'c2',hex:'#3A7BD5',name:'Синій'},
  {id:'c3',hex:'#2D9E6B',name:'Зелений'},
  {id:'c4',hex:'#9B59B6',name:'Фіолет'},
  {id:'c5',hex:'#D4A017',name:'Жовтий'},
  {id:'c6',hex:'#E05E87',name:'Рожевий'},
  {id:'c7',hex:'#607D8B',name:'Сланець'},
];
const cHex=id=>COLORS.find(c=>c.id===id)?.hex||'#D4A017';
const cName=id=>COLORS.find(c=>c.id===id)?.name||'';


// ── STATE ────────────────────────────────────────────────────────
// task: {id, name, mins, colorId}
let tasks=[], presets=[], dlTime='18:00', dlName='', planMode='deadline', startAt=null;
let events=[], activeEventId=null;
const TRASH_RETENTION_OPTIONS=[1,7,14,30];
const DAY_MS=86400000;
let trashedEvents=[], trashRetentionDays=7;
let trashExpiryTimer;
let startClock='', startDelay=5, startTimestamp=null, deadlineTimestamp=null;
let firstTaskColorId=null;
let accentColorId='c3';
const firstTaskColor=()=>firstTaskColorId??accentColorId;
let selMode=false, selectedIds=new Set();
let tlOrder=[], tlCollapsed={}, tlSelected=null, tlDragSrc=null, groupNames={};

function uid(){return Math.random().toString(36).slice(2,8)}
function createBlankTask(previous){
  return {id:uid(),name:'',mins:15,colorId:previous?.colorId||firstTaskColor()};
}

// ── PERSIST ──────────────────────────────────────────────────────
function save(overrides={}){
  localStorage.setItem('kmt6',JSON.stringify({tasks,presets,dlTime,dlName,planMode,startAt,startClock,startDelay,startTimestamp,deadlineTimestamp,firstTaskColorId,tlOrder,tlCollapsed,groupNames,events,activeEventId,trashedEvents,trashRetentionDays,...overrides}));
}
function load(){
  try{
    const d=JSON.parse(localStorage.getItem('kmt6')||'{}');
    tasks=d.tasks||[];presets=d.presets||defPresets();
    events=Array.isArray(d.events)?d.events:[];
    trashedEvents=validTrash(d.trashedEvents)?d.trashedEvents:[];
    trashRetentionDays=TRASH_RETENTION_OPTIONS.includes(d.trashRetentionDays)?d.trashRetentionDays:7;
    activeEventId=typeof d.activeEventId==='string'?d.activeEventId:null;
    dlTime=isClockTime(d.dlTime)?d.dlTime:'18:00';dlName=d.dlName||'';
    planMode=d.planMode==='clock'?'clock':['start','delay'].includes(d.planMode)?'delay':'deadline';
    startAt=Number.isInteger(d.startAt)?d.startAt:null;
    startClock=isClockTime(d.startClock)?d.startClock:'';
    if(planMode==='clock'&&!startClock)planMode='delay';
    startDelay=Number.isInteger(d.startDelay)&&d.startDelay>=0&&d.startDelay<=1439?d.startDelay:d.startImmediately?1:5;
    startTimestamp=Number.isFinite(d.startTimestamp)?d.startTimestamp:null;
    const storedColor=d.firstTaskColorId===undefined&&d.defaultColorId!=='c5'?d.defaultColorId:d.firstTaskColorId;
    firstTaskColorId=COLORS.some(color=>color.id===storedColor)?storedColor:null;
    tlOrder=d.tlOrder||[];tlCollapsed=d.tlCollapsed||{};
    groupNames=d.groupNames||{};
    deadlineTimestamp=Number.isFinite(d.deadlineTimestamp)?d.deadlineTimestamp:null;
    if(d.deadlineTimestamp===undefined&&planMode==='deadline'&&tasks.length&&tlOrder.length){
      deadlineTimestamp=legacyDeadline();
      save();
    }
  }catch(e){tasks=[];presets=defPresets()}
}
function defPresets(){return[
  {id:'p1',name:'🚿 Ранок',tasks:[
    {id:uid(),name:'Підйом / душ',mins:20,colorId:'c1'},
    {id:uid(),name:'Сніданок',mins:15,colorId:'c5'},
    {id:uid(),name:'Зібратись',mins:10,colorId:'c1'},
  ]},
  {id:'p2',name:'🐾 Джек + дорога',tasks:[
    {id:uid(),name:'Прогулянка з Джеком',mins:25,colorId:'c3'},
    {id:uid(),name:'Доїхати',mins:30,colorId:'c2'},
  ]},
]}

// ── THEME ────────────────────────────────────────────────────────
const systemThemeQuery=matchMedia('(prefers-color-scheme: dark)');
const systemThemeToggle=document.getElementById('systemThemeToggle');
const manualThemeToggle=document.getElementById('manualThemeToggle');
const themeLabel=document.getElementById('themeLabel');
let manualDark=localStorage.getItem('kmt6_t')==='dark';
let useSystemTheme=localStorage.getItem('kmt6_system_theme')!=='0';
function applyTheme(){
  const dark=useSystemTheme?systemThemeQuery.matches:manualDark;
  const root=document.documentElement;
  root.toggleAttribute('data-dark',dark);
  systemThemeToggle.checked=useSystemTheme;
  manualThemeToggle.checked=dark;
  manualThemeToggle.disabled=useSystemTheme;
  const label=dark?'Темна':'Світла';
  themeLabel.textContent=useSystemTheme?'Системна · '+label.toLowerCase():label;
  const themeColor=document.querySelector('meta[name="theme-color"]');
  if(themeColor)themeColor.content=getComputedStyle(root).getPropertyValue('--bg').trim();
}
systemThemeToggle.addEventListener('change',()=>{
  useSystemTheme=systemThemeToggle.checked;
  localStorage.setItem('kmt6_system_theme',useSystemTheme?'1':'0');
  applyTheme();
});
manualThemeToggle.addEventListener('change',()=>{
  manualDark=manualThemeToggle.checked;
  localStorage.setItem('kmt6_t',manualDark?'dark':'light');
  applyTheme();
});
systemThemeQuery.addEventListener('change',()=>{if(useSystemTheme)applyTheme();});

const buttonAccentSetting=document.getElementById('buttonAccentSetting');
const buttonAccentOptions=document.getElementById('buttonAccentOptions');
const buttonAccentSummary=buttonAccentSetting.querySelector('summary');
const legacyButtonAccents=new Map([['green','c3'],['blue','c2'],['violet','c4'],['amber','c5']]);
const savedButtonAccent=localStorage.getItem('kmt6_button_accent');
function applyButtonAccent(color){
  accentColorId=color.id;
  const root=document.documentElement;
  root.style.setProperty('--button-accent',color.hex);
  document.getElementById('buttonAccentDot').style.background=color.hex;
  document.getElementById('buttonAccentLabel').textContent=color.name;
  buttonAccentOptions.querySelectorAll('button').forEach(option=>{
    option.setAttribute('aria-pressed',String(option.value===color.id));
  });
}
COLORS.forEach(color=>{
  const option=document.createElement('button');
  option.type='button';
  option.className='accent-option';
  option.value=color.id;
  const dot=document.createElement('span');
  dot.className='color-dot';
  dot.style.background=color.hex;
  dot.setAttribute('aria-hidden','true');
  option.append(dot,color.name);
  option.addEventListener('click',()=>{
    localStorage.setItem('kmt6_button_accent',color.id);
    applyButtonAccent(color);
    buttonAccentSetting.open=false;
    buttonAccentSummary.focus({preventScroll:true});
  });
  buttonAccentOptions.append(option);
});
const buttonAccentId=legacyButtonAccents.get(savedButtonAccent)??savedButtonAccent;
applyButtonAccent(COLORS.find(color=>color.id===buttonAccentId)||COLORS.find(color=>color.id==='c3'));
buttonAccentSetting.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||!buttonAccentSetting.open)return;
  event.preventDefault();
  event.stopPropagation();
  buttonAccentSetting.open=false;
  buttonAccentSummary.focus({preventScroll:true});
});

// ── TASK NUMBERING ──────────────────────────────────────────────
let showTaskNum=localStorage.getItem('kmt6_num')==='1';
const numberingSetting=document.getElementById('numberingSetting');
function applyNumbering(){
  numberingSetting.checked=showTaskNum;
  document.getElementById('taskListInner')?.classList.toggle('show-num',showTaskNum);
}
numberingSetting.addEventListener('change',()=>{
  showTaskNum=numberingSetting.checked;
  localStorage.setItem('kmt6_num',showTaskNum?'1':'0');
  applyNumbering();
});

// ── DURATION DETECTION ──────────────────────────────────────────
let recognizeBareMinutes=localStorage.getItem('kmt6_bare_minutes')==='1';
const bareMinutesSetting=document.getElementById('bareMinutesSetting');

bareMinutesSetting.checked=recognizeBareMinutes;
bareMinutesSetting.addEventListener('change',()=>{
  recognizeBareMinutes=bareMinutesSetting.checked;
  localStorage.setItem('kmt6_bare_minutes',recognizeBareMinutes?'1':'0');
});

function findDurationInName(name,allowBareMinutes){
  const withUnit=name.match(/(\d+)\s*(хвилин(?:а|и|у|ах)?|хв|мін(?:ута|ути|уту)?|годин(?:а|и|у|ах)?|год|г)(?!\p{L})/iu);
  const match=withUnit||(allowBareMinutes
    ?name.match(/(?<![\p{L}\p{N}+\-−])(?<!\d[.,:/])(\d+)(?![\p{L}\p{N}]|[.,:/-]\d)/u)
    :null);
  if(!match)return null;
  const mins=Number(match[1])*(match[2]?.toLowerCase().startsWith('г')?60:1);
  if(mins<1||mins>600)return null;
  return {mins,index:match.index,text:match[0]};
}

// ── SETTINGS SCREEN ─────────────────────────────────────────────
const settingsScreen=document.getElementById('settingsScreen');
const appShell=settingsScreen.closest('.app');
function openSettings(){
  if(!settingsScreen.hidden)return;
  refreshTrash();
  const settingsButton=document.getElementById('menuBtn');
  settingsButton.setAttribute('aria-expanded','true');
  settingsButton.setAttribute('aria-current','page');
  document.querySelector('.tab.active')?.removeAttribute('aria-current');
  settingsScreen.hidden=false;
  appShell.classList.add('show-settings');
  settingsScreen.scrollTop=0;
  document.getElementById('settingsTitle').focus({preventScroll:true});
}
function closeSettings(restoreFocus=true){
  if(settingsScreen.hidden)return;
  settingsScreen.hidden=true;
  appShell.classList.remove('show-settings');
  const settingsButton=document.getElementById('menuBtn');
  settingsButton.setAttribute('aria-expanded','false');
  settingsButton.removeAttribute('aria-current');
  document.querySelector('.tab.active')?.setAttribute('aria-current','page');
  if(restoreFocus)settingsButton.focus({preventScroll:true});
}
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||settingsScreen.hidden||document.querySelector('.sheet-overlay.open, dialog[open]'))return;
  event.preventDefault();
  closeSettings();
});

// ── TABS ─────────────────────────────────────────────────────────
let tlTickInterval=null;
let showTimelineProgress=localStorage.getItem('kmt6_timeline_progress')!=='0';
const timelineProgressSetting=document.getElementById('timelineProgressSetting');
timelineProgressSetting.checked=showTimelineProgress;
timelineProgressSetting.addEventListener('change',()=>{
  showTimelineProgress=timelineProgressSetting.checked;
  localStorage.setItem('kmt6_timeline_progress',showTimelineProgress?'1':'0');
  if(tlTickInterval)renderTimeline();
});
function switchTab(tab,el){
  if(tab!=='tl')timelineShift=null;
  closeSettings(false);
  document.querySelectorAll('.tab').forEach(button=>{
    button.classList.remove('active');
    button.removeAttribute('aria-current');
  });
  document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
  el.classList.add('active');
  el.setAttribute('aria-current','page');
  document.getElementById('panel-'+tab).classList.add('active');
  if(tab==='events')renderEventLibrary();
  if(tab==='tl'){
    renderTimeline();
    if(tlTickInterval)clearInterval(tlTickInterval);
    tlTickInterval=setInterval(refreshTimeline,1000);
  } else if(tlTickInterval){
    clearInterval(tlTickInterval);
    tlTickInterval=null;
  }
  document.getElementById('scrollArea').scrollTop=0;
}

function setupTabSwipe(){
  const space=document.querySelector('.tab-swipe-space');
  const tabs=[...document.querySelectorAll('.tabs [data-tab]')];
  const scrollArea=document.getElementById('scrollArea');
  const freeSpace='#scrollArea, .panel, #taskListInner, .task-card, #tlGroups, .tl-group, .event-list, .tab-swipe-space';
  let gesture=null;
  let transition=null;

  function canSwipe(tab){
    return space.getClientRects().length>0&&settingsScreen.hidden&&
      !document.querySelector('dialog[open], .sheet-overlay.open')&&
      !(tab==='plan'&&selMode)&&!(tab==='tl'&&(timelineShift||tlSelected));
  }

  function start(event){
    if(event.pointerType!=='touch'||!event.isPrimary||!event.target.matches(freeSpace))return;
    const tab=tabs.find(button=>button.classList.contains('active'));
    if(!tab||!canSwipe(tab.dataset.tab))return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,tab};
  }

  scrollArea.addEventListener('pointerdown',start);
  space.addEventListener('pointerdown',start);
  window.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch'&&!event.isPrimary)gesture=null;
  });
  window.addEventListener('pointercancel',event=>{
    if(gesture?.id===event.pointerId)gesture=null;
  });
  window.addEventListener('pointerup',event=>{
    if(gesture?.id!==event.pointerId)return;
    const {x,y,tab}=gesture;
    gesture=null;
    const dx=event.clientX-x;
    const dy=event.clientY-y;
    const distance=Math.min(96,Math.max(64,innerWidth*.18));
    if(Math.abs(dx)<distance||Math.abs(dx)<Math.abs(dy)*1.15||
      !tab.classList.contains('active')||!canSwipe(tab.dataset.tab))return;
    const step=dx<0?1:-1;
    const next=tabs[tabs.indexOf(tab)+step];
    if(!next)return;
    transition?.cancel();
    switchTab(next.dataset.tab,next);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const panel=document.getElementById('panel-'+next.dataset.tab);
      transition=panel.animate([
        {transform:`translateX(${step*14}px)`,opacity:.7},
        {transform:'translateX(0)',opacity:1}
      ],{duration:180,easing:'ease-out'});
    }
  });
}

// ── TIME UTILS ───────────────────────────────────────────────────
const t2m=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const m2t=m=>{m=((m%1440)+1440)%1440;return`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`};
const MINUTE=60000;
const isClockTime=value=>typeof value==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
function clockDate(minutes,now,nextOccurrence=false){
  const date=new Date(now);
  const currentMinute=date.getHours()*60+date.getMinutes();
  if(nextOccurrence&&minutes<currentMinute)date.setDate(date.getDate()+1);
  date.setHours(0,minutes,0,0);
  return date;
}
function localMinutes(timestamp){
  const date=new Date(timestamp);
  return date.getHours()*60+date.getMinutes();
}
function legacyDeadline(now=Date.now()){
  // Older plans stored only a clock time. Approximate their previous waiting window.
  const end=clockDate(t2m(dlTime),now,true);
  const total=tasks.reduce((sum,task)=>sum+task.mins,0);
  if(end-now>(total+720)*MINUTE)end.setDate(end.getDate()-1);
  return end.getTime();
}
function setDeadline(time){
  if(time!==dlTime&&deadlineTimestamp!==null){
    deadlineTimestamp=clockDate(t2m(time),deadlineTimestamp).getTime();
  }
  dlTime=time;
}
const fmtM=m=>m<60?`${m}хв`:m%60?`${Math.floor(m/60)}г ${m%60}хв`:`${Math.floor(m/60)}год`;
function taskWord(n){
  const n10=n%10,n100=n%100;
  if(n100>=11&&n100<=14)return'завдань';
  if(n10===1)return'завдання';
  if(n10>=2&&n10<=4)return'завдання';
  return'завдань';
}

const planTimeButton=document.getElementById('dlTimeBtn');
const planModeLabels={deadline:'Встигнути до',clock:'Почати о',delay:'Почати через'};
const planModeDialog=document.getElementById('planModeDialog');
const planModeForm=document.getElementById('planModeForm');
const planTimeInput=document.getElementById('planTimeValue');
const planTimeLabel=document.getElementById('planTimeLabel');
const planTimeLabels={deadline:'Час події · ГГ:ХХ',clock:'Час початку · ГГ:ХХ',delay:'Хвилин до старту'};
const planTimeFeedback=document.getElementById('planTimeFeedback');
const planModeConfirm=planModeForm.querySelector('.plan-mode-confirm');
const planDelaySteps=planModeForm.querySelectorAll('[data-step]');
const planTimeDraft={};
let planModeTrigger, planViewportHeight, activePlanMode;

function syncPlanViewport(){
  if(!planModeDialog.open)return;
  const viewport=window.visualViewport;
  const height=viewport?.height??window.innerHeight;
  const top=viewport?.offsetTop??0;
  const gap=8;
  planModeDialog.style.setProperty('--plan-height',Math.max(0,height-gap*2)+'px');
  const freeSpace=height-planModeDialog.offsetHeight;
  const keyboardOpen=planViewportHeight-height>100&&(!viewport||viewport.scale===1);
  const offset=keyboardOpen?freeSpace-gap:freeSpace/2;
  planModeDialog.style.setProperty('--plan-offset',(top+Math.max(gap,offset))+'px');
}

function readPlanTime(){
  const mode=planModeForm.elements.mode.value;
  let value=planTimeInput.value.trim();
  if(mode==='delay'){
    if(!/^\d{1,4}$/.test(value)||Number(value)>1439)return {error:'Введіть від 0 до 1439 хвилин'};
    return {value:Number(value)};
  }
  value=value.replace(/^(\d{2})(\d{2})$/,'$1:$2').replace(/^(\d):(\d{2})$/,'0$1:$2');
  if(!isClockTime(value)){
    const incomplete=/^\d{0,2}(?::\d?)?$|^\d{3}$/.test(value);
    return {error:incomplete?'Впишіть години та хвилини':'Введіть час від 00:00 до 23:59'};
  }
  return {value};
}

function updatePlanModeForm(){
  const mode=planModeForm.elements.mode.value;
  if(mode!==activePlanMode){
    if(activePlanMode)planTimeDraft[activePlanMode]=planTimeInput.value;
    activePlanMode=mode;
    planTimeLabel.textContent=planTimeLabels[mode];
    planTimeInput.maxLength=mode==='delay'?4:5;
    planTimeInput.value=planTimeDraft[mode];
    if(document.activeElement===planTimeInput)planTimeInput.setSelectionRange(0,mode==='delay'?1:2);
    planDelaySteps.forEach(button=>{button.hidden=mode!=='delay';});
  }
  const {value,error}=readPlanTime();
  planTimeInput.setAttribute('aria-invalid',String(Boolean(error)));
  planTimeFeedback.classList.toggle('invalid',Boolean(error));
  planModeConfirm.disabled=Boolean(error);
  if(mode==='delay'){
    planDelaySteps[0].disabled=Boolean(error)||value===0;
    planDelaySteps[1].disabled=Boolean(error)||value===1439;
  }
  if(error){
    planTimeFeedback.textContent=error;
    return;
  }
  const total=tasks.reduce((sum,task)=>sum+task.mins,0);
  if(mode==='deadline'){
    planTimeFeedback.textContent='Почати о '+m2t(t2m(value)-total);
  }else if(mode==='clock'){
    planTimeFeedback.textContent='Фініш о '+m2t(t2m(value)+total);
  }else{
    const start=nowMin()+value;
    planTimeFeedback.textContent='Почати о '+m2t(start)+' · фініш о '+m2t(start+total);
  }
}

function openPlanMode(trigger=planTimeButton){
  if(planModeDialog.open)return;
  planModeTrigger=trigger;
  planViewportHeight=window.visualViewport?.height??window.innerHeight;
  planModeForm.elements.mode.value=planMode;
  activePlanMode=null;
  planTimeDraft.deadline=dlTime;
  planTimeDraft.clock=startClock||m2t(nowMin()+5);
  planTimeDraft.delay=planMode==='delay'?String(startDelay):'0';
  planModeDialog.classList.remove('positioned');
  updatePlanModeForm();
  planModeDialog.showModal();
  planTimeInput.setSelectionRange(0,planMode==='delay'?1:2);
  syncPlanViewport();
  requestAnimationFrame(()=>planModeDialog.classList.add('positioned'));
}

planModeForm.addEventListener('input',event=>{
  if(event.target===planTimeInput&&activePlanMode!=='delay'&&!event.isComposing&&
    event.inputType?.startsWith('insert')&&planTimeInput.selectionStart===2&&planTimeInput.selectionEnd===2){
    const value=planTimeInput.value;
    if(/^\d{2}$/.test(value))planTimeInput.value=value+':';
    if(/^\d{2}:/.test(planTimeInput.value))planTimeInput.setSelectionRange(3,planTimeInput.value.length);
  }
  updatePlanModeForm();
});
planModeForm.addEventListener('pointerdown',event=>{
  if(document.activeElement===planTimeInput&&event.target.closest('.plan-mode-choices label, [data-step]')){
    event.preventDefault();
  }
});
planModeForm.querySelectorAll('.plan-mode-choices label').forEach(label=>{
  label.addEventListener('click',event=>{
    if(document.activeElement!==planTimeInput)return;
    event.preventDefault();
    planModeForm.elements.mode.value=label.control.value;
    updatePlanModeForm();
  });
});
planDelaySteps.forEach(button=>button.addEventListener('click',()=>{
  const {value,error}=readPlanTime();
  if(error)return;
  planTimeInput.value=String(Math.min(1439,Math.max(0,value+Number(button.dataset.step))));
  updatePlanModeForm();
  if(button.disabled&&document.activeElement!==planTimeInput){
    const otherStep=planDelaySteps[button===planDelaySteps[0]?1:0];
    otherStep.focus({preventScroll:true});
  }
}));
planModeForm.addEventListener('submit',event=>{
  event.preventDefault();
  const {value,error}=readPlanTime();
  if(error)return;
  const mode=planModeForm.elements.mode.value;
  const clock=mode==='clock'?value:startClock;
  const delay=mode==='delay'?value:startDelay;
  if(mode!==planMode||(mode==='clock'&&clock!==startClock)||(mode==='delay'&&delay!==startDelay)){
    startAt=null;
    startTimestamp=null;
    deadlineTimestamp=null;
  }
  planMode=mode;
  if(mode==='deadline')setDeadline(value);
  if(mode==='clock'){
    startClock=clock;
    startAt=t2m(clock);
    startTimestamp=clockDate(startAt,Date.now()).getTime();
  }
  if(mode==='delay')startDelay=delay;
  save();
  applyPlanMode();
  updateDlTimeDisplay();
  if(tlTickInterval)renderTimeline();
  planModeDialog.close();
});
document.getElementById('planModeClose').addEventListener('click',()=>planModeDialog.close());
planModeDialog.addEventListener('close',()=>planModeTrigger?.focus({preventScroll:true}));
new ResizeObserver(syncPlanViewport).observe(planModeForm);
window.visualViewport?.addEventListener('resize',syncPlanViewport);
window.visualViewport?.addEventListener('scroll',syncPlanViewport);
window.addEventListener('resize',syncPlanViewport);

function plannedStart(now){
  return startAt??(planMode==='clock'&&startClock?t2m(startClock):now+startDelay);
}
function applyPlanMode(){
  const starting=planMode!=='deadline';
  document.getElementById('deadlinePlan').hidden=starting;
  document.getElementById('dlTimeDisplay').hidden=starting;
  document.getElementById('startPlan').hidden=!starting;
  document.getElementById('startModeTime').hidden=!starting;
  document.getElementById('planModeSetting').textContent=planModeLabels[planMode];
  document.getElementById('startModeLabel').textContent=planMode==='delay'?`Почати через ${startDelay} хв`:'Почати о';
  updateStartModePreview();
}
function updateStartModePreview(){
  const start=plannedStart(nowMin());
  const total=tasks.reduce((sum,task)=>sum+task.mins,0);
  const startTime=document.getElementById('startModeTime');
  startTime.textContent=m2t(start);
  document.getElementById('startModeFinish').textContent=(total?'Фініш о '+m2t(start+total):'Від старту');
  const description=planMode!=='deadline'
    ?'Старт о '+startTime.textContent+'. Режими планування'
    :'Час події '+dlTime+'. Встановити час';
  planTimeButton.setAttribute('aria-label',description+'. Довге натискання змінює режим');
}

function setupPressActions(button, onClick, onLongPress){
  let press=null, suppressClick=false;
  function cancelPress(event){
    if(event&&event.pointerId!==press?.id)return;
    clearTimeout(press?.timer);
    press=null;
  }
  button.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    suppressClick=false;
    const timer=setTimeout(()=>{
      suppressClick=true;
      button.setPointerCapture(event.pointerId);
      onLongPress();
    },650);
    press={id:event.pointerId,x:event.clientX,y:event.clientY,timer};
  });
  window.addEventListener('pointermove',event=>{
    if(event.pointerId!==press?.id||Math.hypot(event.clientX-press.x,event.clientY-press.y)<9)return;
    suppressClick=true;
    cancelPress(event);
  });
  window.addEventListener('pointerup',cancelPress);
  window.addEventListener('pointercancel',cancelPress);
  window.addEventListener('blur',()=>cancelPress());
  button.addEventListener('contextmenu',event=>event.preventDefault());
  button.addEventListener('click',event=>{
    if(event.detail&&suppressClick){suppressClick=false;return;}
    onClick();
  });
  button.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||!event.shiftKey)return;
    event.preventDefault();
    if(!event.repeat)onLongPress();
  });
}

// ── SELECTION MODE ───────────────────────────────────────────────
function enterSelMode(id){
  if(!selMode&&document.activeElement?.matches('#taskListInner input, #taskListInner textarea'))document.activeElement.blur();
  selectedIds.add(id);
  selMode=true;
  updateSelBar();
}
function exitSelMode(){
  selMode=false;
  selectedIds.clear();
  updateSelBar();
}
function toggleSelect(id){
  if(selectedIds.delete(id)){
    if(!selectedIds.size){exitSelMode();return;}
  } else selectedIds.add(id);
  updateSelBar();
}
function updateSelBar(){
  const bar=document.getElementById('selBar');
  document.getElementById('planHeader').classList.toggle('selecting',selMode);
  document.getElementById('planEvent').inert=selMode;
  bar.inert=!selMode;
  document.getElementById('taskCard').classList.toggle('sel-mode',selMode);
  document.getElementById('taskListInner').classList.toggle('selecting',selMode);
  document.getElementById('selCount').textContent=`Вибрано ${selectedIds.size}`;
  document.querySelectorAll('#taskListInner .task-row').forEach(row=>{
    const selected=selectedIds.has(row.dataset.tid);
    row.classList.toggle('selected',selected);
    const input=row.querySelector('.task-name-inp');
    const duration=row.querySelector('.duration-button');
    input.readOnly=selMode;
    input.tabIndex=duration.tabIndex=selMode?-1:0;
    if(selMode){
      row.setAttribute('role','checkbox');
      row.setAttribute('aria-checked',String(selected));
      row.setAttribute('aria-label',input.value||input.placeholder);
    } else {
      row.removeAttribute('role');
      row.removeAttribute('aria-checked');
      row.removeAttribute('aria-label');
    }
  });
}

const bulkDurationDialog=document.getElementById('bulkDurationDialog');
const bulkDurationInput=document.getElementById('bulkDurationInput');
function openBulkDuration(){
  const selected=tasks.filter(t=>selectedIds.has(t.id));
  if(!selected.length)return;
  const duration=selected[0].mins;
  bulkDurationInput.value=selected.every(t=>t.mins===duration)?duration:'';
  bulkDurationDialog.showModal();
  bulkDurationInput.select();
}
document.getElementById('bulkDurationForm').addEventListener('submit',event=>{
  event.preventDefault();
  const mins=bulkDurationInput.valueAsNumber;
  const selected=tasks.filter(t=>selectedIds.has(t.id));
  if(selected.some(t=>t.mins!==mins)){
    pushHistory();
    selected.forEach(t=>{t.mins=mins;});
    save();
    renderTaskList();
  }
  bulkDurationDialog.close();
  exitSelMode();
  showToast('Тривалість змінено');
});

function setupTaskDrag(){
  const list=document.getElementById('taskListInner');
  const deleteThreshold=72;
  let gesture=null, suppressClick=false;

  function updateDrop(){
    const {preview,offsetX,offsetY,x,y,scrollArea}=gesture;
    preview.style.transform=`translate3d(${x-offsetX}px,${y-offsetY}px,0)`;
    const bounds=scrollArea.getBoundingClientRect();
    const withinList=x>=bounds.left && x<=bounds.right && y>=bounds.top && y<=bounds.bottom;
    if(withinList){
      const edge=48;
      if(y<bounds.top+edge)scrollArea.scrollTop-=10;
      else if(y>bounds.bottom-edge)scrollArea.scrollTop+=10;
    }
    const candidates=[...list.querySelectorAll('.task-row')].filter(row=>!selectedIds.has(row.dataset.tid));
    const before=withinList?candidates.find(row=>{
      const rect=row.getBoundingClientRect();
      return y<rect.top+rect.height/2;
    }):null;
    gesture.indicator?.classList.remove('drop-above','drop-below');
    gesture.before=before;
    gesture.canDrop=withinList;
    gesture.indicator=withinList?(before||candidates.at(-1)):null;
    gesture.indicator?.classList.add(before?'drop-above':'drop-below');
    gesture.frame=requestAnimationFrame(updateDrop);
  }

  function startDrag(event){
    const row=gesture.row;
    const rect=row.getBoundingClientRect();
    const preview=document.createElement('div');
    preview.className='task-drag-preview';
    preview.style.width=`${rect.width}px`;
    preview.setAttribute('aria-hidden','true');
    preview.inert=true;
    const clone=row.cloneNode(true);
    preview.append(clone);
    const sources=[...list.querySelectorAll('.task-row')].filter(item=>selectedIds.has(item.dataset.tid));
    if(sources.length>1){
      const count=document.createElement('span');
      count.className='task-drag-count';
      count.textContent=sources.length;
      preview.append(count);
    }
    sources.forEach(item=>item.classList.add('task-drag-source'));
    document.body.append(preview);
    const panel=list.closest('.panel');
    Object.assign(gesture,{
      preview,sources,
      scrollArea:getComputedStyle(panel).overflowY==='auto'?panel:document.getElementById('scrollArea'),
      x:event.clientX,y:event.clientY
    });
    row.setPointerCapture(event.pointerId);
    updateDrop();
  }

  function finish(commit, swipeDistance=0){
    if(!gesture)return;
    const {timer,preview,frame,sources,indicator,before,canDrop,row,swiping}=gesture;
    gesture=null;
    clearTimeout(timer);
    if(swiping){
      row.parentElement.classList.remove('swiping');
      row.style.removeProperty('--swipe-x');
      if(commit&&swipeDistance<=-deleteThreshold&&row.isConnected&&!selMode){
        deleteTasksWithUndo([row.dataset.tid]);
      }
    }
    if(!preview)return;
    cancelAnimationFrame(frame);
    preview.remove();
    indicator?.classList.remove('drop-above','drop-below');
    sources.forEach(row=>row.classList.remove('task-drag-source'));
    if(!commit||!canDrop||!indicator)return;
    const moved=tasks.filter(t=>selectedIds.has(t.id));
    const remaining=tasks.filter(t=>!selectedIds.has(t.id));
    const index=before?remaining.findIndex(t=>t.id===before.dataset.tid):remaining.length;
    if(index<0)return;
    remaining.splice(index,0,...moved);
    if(remaining.every((task,i)=>task===tasks[i]))return;
    pushHistory();
    tasks=remaining;
    save();
    renderTaskList();
  }

  document.addEventListener('pointerdown',()=>{suppressClick=false;},true);
  document.addEventListener('click',event=>{
    if(!suppressClick||!event.detail)return;
    suppressClick=false;
    event.preventDefault();
    event.stopPropagation();
  },true);
  list.addEventListener('pointerdown',event=>{
    const row=event.target.closest('.task-row');
    if(!row||gesture||!event.isPrimary||event.button!==0)return;
    const control=event.target.closest('button,input,textarea');
    const canSwipe=!selMode&&event.pointerType==='touch'&&
      !control?.matches('input')&&!(control?.matches('textarea')&&control===document.activeElement);
    const canSelect=selMode||(!control?.matches('button,input')&&
      !(control?.matches('textarea')&&control===document.activeElement));
    if(!canSwipe&&!canSelect)return;
    const id=row.dataset.tid;
    const rect=row.getBoundingClientRect();
    gesture={row,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,
      offsetX:event.clientX-rect.left,offsetY:event.clientY-rect.top,armed:selectedIds.has(id),canSwipe};
    if(canSelect&&!gesture.armed)gesture.timer=setTimeout(()=>{
      suppressClick=true;
      gesture.selecting=true;
      if(!row.isConnected)return;
      row.setPointerCapture(event.pointerId);
      enterSelMode(id);
    },450);
  });
  // Keep the selection press still until release. A new press on a selected row can drag.
  list.addEventListener('touchmove',event=>{
    if((gesture?.armed||gesture?.selecting)&&event.cancelable)event.preventDefault();
  },{passive:false});
  window.addEventListener('pointermove',event=>{
    if(gesture?.pointerId!==event.pointerId||gesture.selecting)return;
    if(gesture.preview){
      gesture.x=event.clientX;
      gesture.y=event.clientY;
      return;
    }
    const dx=event.clientX-gesture.startX,dy=event.clientY-gesture.startY;
    if(gesture.swiping){
      gesture.row.style.setProperty('--swipe-x',`${Math.max(-gesture.row.offsetWidth,Math.min(0,dx))}px`);
      return;
    }
    if(Math.hypot(dx,dy)<8)return;
    clearTimeout(gesture.timer);
    if(!gesture.armed){
      if(gesture.canSwipe&&dx<0&&-dx>Math.abs(dy)*1.25&&gesture.row.isConnected){
        suppressClick=true;
        gesture.swiping=true;
        gesture.row.setPointerCapture(event.pointerId);
        gesture.row.parentElement.classList.add('swiping');
        gesture.row.style.setProperty('--swipe-x',`${Math.max(-gesture.row.offsetWidth,dx)}px`);
      }
      gesture.canSwipe=false;
      return;
    }
    suppressClick=true;
    startDrag(event);
  });
  window.addEventListener('pointerup',event=>{
    if(gesture?.pointerId!==event.pointerId)return;
    if(gesture.preview){
      cancelAnimationFrame(gesture.frame);
      gesture.x=event.clientX;
      gesture.y=event.clientY;
      updateDrop();
    }
    finish(true,event.clientX-gesture.startX);
  });
  window.addEventListener('pointercancel',event=>{
    if(gesture?.pointerId===event.pointerId)finish(false);
  });
  window.addEventListener('blur',()=>finish(false));
  list.addEventListener('contextmenu',event=>{
    if(gesture)event.preventDefault();
  });
  list.addEventListener('click',event=>{
    const row=event.target.closest('.task-row');
    if(!row)return;
    if(selMode||event.ctrlKey||event.metaKey){
      event.preventDefault();
      event.stopPropagation();
      if(selMode)toggleSelect(row.dataset.tid);
      else enterSelMode(row.dataset.tid);
    }
  },true);
  list.addEventListener('keydown',event=>{
    if(!event.target.matches('.task-row')||![' ','Enter'].includes(event.key))return;
    event.preventDefault();
    const id=event.target.dataset.tid;
    if(selMode)toggleSelect(id);
    else enterSelMode(id);
  });
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||event.defaultPrevented||!settingsScreen.hidden||!selMode||bulkDurationDialog.open||
        document.getElementById('colorSheet').classList.contains('open'))return;
    if(gesture)finish(false);
    else exitSelMode();
  });
}

// ── COLOR SHEET ──────────────────────────────────────────────────
let colorSheetMode=''; // 'bulk' | 'default' | 'add' | taskId

function openColorSheet(mode){
  colorSheetMode=mode;
  updateNewColorPill();
  document.getElementById('newColorPill').hidden=mode==='default'||mode==='add';
  const title=mode==='add'?'Колір нового завдання':mode==='bulk'?'Колір для вибраних':mode==='default'?'Колір першого завдання':'Колір завдання';
  document.getElementById('sheetTitle').textContent=title;
  const accentOption=document.getElementById('firstTaskAccentOption');
  accentOption.hidden=mode!=='default';
  accentOption.setAttribute('aria-pressed',String(firstTaskColorId===null));
  document.getElementById('firstTaskAccentName').textContent=cName(accentColorId);
  const grid=document.getElementById('colorGrid');
  grid.innerHTML='';
  COLORS.forEach(c=>{
    const opt=document.createElement('div');opt.className='color-option';
    const currentId=mode==='default'?firstTaskColorId:mode==='bulk'?null:tasks.find(t=>t.id===mode)?.colorId;
    opt.innerHTML=`<button type="button" aria-label="${c.name}" class="color-swatch${c.id===currentId?' sel':''}" style="background:${c.hex}" data-cid="${c.id}"></button><div class="color-name">${c.name}</div>`;
    opt.querySelector('.color-swatch').addEventListener('click',()=>applyColor(c.id));
    grid.appendChild(opt);
  });
  document.getElementById('colorSheet').classList.add('open');
}
function closeColorSheet(e){
  if(!e||e.target===document.getElementById('colorSheet'))
    document.getElementById('colorSheet').classList.remove('open');
}
function applyColor(cid){
  if(typeof colorSheetMode==='string'&&colorSheetMode.startsWith('preset_')){
    const tid=colorSheetMode.slice(7);
    const t=presetEditTasks.find(t=>t.id===tid);
    if(t){t.colorId=cid;renderPresetEditList();}
    closeColorSheet();return;
  }
  if(colorSheetMode==='add'){
    closeColorSheet();
    addTask(cid);
    return;
  }
  if(colorSheetMode==='default'){
    firstTaskColorId=cid;
    save();
    updateNewColorPill();
  } else if(colorSheetMode==='bulk'){
    const changed=tasks.filter(t=>selectedIds.has(t.id)&&t.colorId!==cid);
    if(changed.length){
      pushHistory();
      changed.forEach(t=>{t.colorId=cid;});
      save();
      renderTaskList();
    }
    exitSelMode();showToast('Колір змінено');
  } else {
    const t=tasks.find(t=>t.id===colorSheetMode);
    if(t){t.colorId=cid;save();renderTaskList();}
  }
  closeColorSheet();
}

function updateNewColorPill(){
  const color=firstTaskColor();
  document.getElementById('newColorDot').style.background=cHex(color);
  document.getElementById('newColorName').textContent=firstTaskColorId?cName(color):'Як акцент застосунку';
}

// ── ACTION HISTORY (up to 5 steps) ───────────────────────────────
let actionHistory=[]; // array of {tasks, dlTime, dlName} snapshots, newest last
const MAX_HISTORY=5;

function pushHistory(){
  actionHistory.push({
    tasks:JSON.parse(JSON.stringify(tasks)),
    dlTime,dlName,planMode,startClock,startDelay,startAt,startTimestamp,deadlineTimestamp,activeEventId,
    tlOrder:[...tlOrder],tlCollapsed:{...tlCollapsed},groupNames:{...groupNames}
  });
  if(actionHistory.length>MAX_HISTORY) actionHistory.shift();
  updateUndoBtn();
}

function updateUndoBtn(){
  const btn=document.getElementById('ddUndo');
  if(!btn) return;
  if(actionHistory.length){
    btn.style.display='';
    document.getElementById('ddUndoText').textContent=` Скасувати (${actionHistory.length})`;
  } else {
    btn.style.display='none';
  }
}

function restoreHistorySnapshot(snap,alreadySaved=false){
  ({tasks,dlTime,dlName,planMode,startClock,startDelay,startAt,startTimestamp,deadlineTimestamp,activeEventId,tlOrder,tlCollapsed,groupNames}=snap);
  applyPlanMode();
  if(tlTickInterval)renderTimeline();
  if(!alreadySaved)save();
  renderTaskList();
  updateDlTimeDisplay();
  closeDeadlineName();
  updateUndoBtn();
}

function undoAction(){
  if(!actionHistory.length)return;
  const latest=actionHistory.at(-1);
  if(latest.trashEntry)return undoActiveEventDeletion(latest);
  const snapshot=actionHistory.pop();
  restoreHistorySnapshot(snapshot);
  showToast(actionHistory.length?`Відновлено · ще ${actionHistory.length}`:'Відновлено');
}

// wrap save to push history before any real change
const _origSave=save;
function saveWithHistory(){
  pushHistory();
  _origSave();
}

// ── CLEAR EVENT ───────────────────────────────────────────────────
function resetTimelineState(){
  groupNames={};
  tlOrder=[];tlCollapsed={};tlSelected=null;startAt=null;startTimestamp=null;deadlineTimestamp=null;
  document.querySelectorAll('.tl-name-inp').forEach(input=>{input.value=''});
}

const deleteEventDialog=document.getElementById('deleteEventDialog');

function clearEvent(){
  if(!confirm('Очистити подію і всі завдання?'))return;
  if(!resetEvent('Подію очищено'))return;
  closeSettings();
  showToast('Подію очищено');
}

function resetEvent(message,deleteCurrent=false){
  const next=emptyPlan();
  const remaining=deleteCurrent?events.filter(event=>event.id!==activeEventId):events;
  const entry=deleteCurrent?trashEntry(archivedPlan(currentPlan())):null;
  const trash=entry?[entry,...unexpiredTrash()]:trashedEvents;
  try{
    save({...next,events:remaining,activeEventId:deleteCurrent?null:activeEventId,trashedEvents:trash});
  }catch{
    showToast('Не вдалося зберегти зміни');
    return null;
  }
  pushHistory();
  if(entry)actionHistory.at(-1).trashEntry=entry;
  trashedEvents=trash;
  if(entry)refreshTrash();
  ({tasks,dlTime,dlName,planMode,startClock,startDelay}=next);
  events=remaining;
  if(deleteCurrent)activeEventId=null;
  applyPlanMode();
  resetTimelineState();
  exitSelMode();renderTaskList();
  updateDlTimeDisplay();
  closeDeadlineName();
  renderEmptyTimeline(message);
  return actionHistory.at(-1);
}

document.getElementById('deleteEventConfirm').addEventListener('click',()=>{
  deleteEventDialog.close('delete');
  const snapshot=resetEvent('Подію видалено',true);
  if(!snapshot)return;
  switchTab('plan',document.querySelector('[data-tab="plan"]'));
  showUndoToast('Подію переміщено в кошик',()=>undoActiveEventDeletion(snapshot),3000,'plan');
  document.querySelector('#undoToast .undo-btn').focus({preventScroll:true});
});
deleteEventDialog.addEventListener('close',()=>{
  if(deleteEventDialog.returnValue!=='delete')document.querySelector('.tl-event-delete')?.focus({preventScroll:true});
});

// ── SORT BY COLOR ─────────────────────────────────────────────────
function sortByColor(){
  pushHistory();
  // preserve color order of first appearance
  const colorOrder=[];
  tasks.forEach(t=>{ if(!colorOrder.includes(t.colorId)) colorOrder.push(t.colorId); });
  tasks.sort((a,b)=>colorOrder.indexOf(a.colorId)-colorOrder.indexOf(b.colorId));
  save(); renderTaskList();
  closeSettings();
  showToast('Завдання відсортовано по кольору');
}

// ── DELETE WITH UNDO ─────────────────────────────────────────────
function deleteTasksWithUndo(ids){
  const removed=tasks.flatMap((task,index)=>ids.includes(task.id)?[{task,index}]:[]);
  if(!removed.length)return;
  pushHistory();
  const snapshot=actionHistory.at(-1);
  const count=removed.length;
  tasks=tasks.filter(t=>!ids.includes(t.id));
  save();renderTaskList();
  exitSelMode();
  if(tlTickInterval)renderTimeline();
  showUndoToast(count===1?'Завдання видалено':`${count} ${taskWord(count)} видалено`,()=>{
    for(const {task,index} of removed){
      if(!tasks.some(item=>item.id===task.id))tasks.splice(index,0,task);
    }
    const historyIndex=actionHistory.indexOf(snapshot);
    if(historyIndex!==-1)actionHistory.splice(historyIndex,1);
    save();renderTaskList();updateUndoBtn();showToast('Відновлено');
    if(tlTickInterval)renderTimeline();
  },3000,'plan');
}

function bulkDelete(){
  deleteTasksWithUndo([...selectedIds]);
}

// ── RENDER TASK LIST ─────────────────────────────────────────────
function renderTaskList(){
  const inner=document.getElementById('taskListInner');
  inner.innerHTML='';
  tasks.forEach((t,i)=>{
    const swipeRow=document.createElement('div');swipeRow.className='task-swipe-row';
    const reveal=document.createElement('span');reveal.className='task-delete-reveal';
    reveal.textContent='Видалити';reveal.setAttribute('aria-hidden','true');
    swipeRow.append(reveal,makeTaskRow(t,i));
    inner.append(swipeRow);
  });
  updateStartModePreview();
  updateNewColorPill();
  selectedIds=new Set(tasks.filter(t=>selectedIds.has(t.id)).map(t=>t.id));
  selMode=selectedIds.size>0;
  updateSelBar();
}

// ── SHARED: duration stepper with editable number ────────────────
function makeDurWrap(obj, key, onchange){
  // obj[key] = minutes
  const wrap=document.createElement('div');wrap.className='dur-wrap';
  const bm=document.createElement('button');bm.className='dur-btn';bm.textContent='−';

  const vl=document.createElement('input');
  vl.className='dur-val';vl.autocomplete='off';
  vl.type='number';
  vl.min=5;vl.step=5;
  vl.value=obj[key];

  const bp=document.createElement('button');bp.className='dur-btn';bp.textContent='＋';

  function setVal(v){
    v=Math.max(5,Math.round(v/5)*5);
    obj[key]=v;
    vl.value=v;
    if(onchange) onchange(v);
  }

  bm.addEventListener('click',e=>{e.stopPropagation();setVal(obj[key]-5)});
  bp.addEventListener('click',e=>{e.stopPropagation();setVal(obj[key]+5)});

  vl.addEventListener('focus',()=>{vl.select()});
  vl.addEventListener('blur',()=>{
    const v=parseInt(vl.value)||5;
    setVal(v);
  });
  vl.addEventListener('keydown',e=>{
    if(e.key==='Enter'){e.preventDefault();vl.blur();}
  });
  // stop tap from triggering row long-press
  vl.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
  vl.addEventListener('mousedown',e=>e.stopPropagation());

  // prevent focus steal on desktop
  bm.addEventListener('mousedown',e=>e.preventDefault());
  bp.addEventListener('mousedown',e=>e.preventDefault());
  // on mobile: after tap refocus the active textarea so keyboard stays
  [bm,bp].forEach(btn=>btn.addEventListener('touchend',()=>{
    const active=document.activeElement;
    if(active&&active.tagName==='TEXTAREA'){
      setTimeout(()=>active.focus(),0);
    }
  },{passive:true}));

  wrap.append(bm,vl,bp);
  return wrap;
}

function makeTaskRow(t,i){
  const row=document.createElement('div');
  row.className='task-row';
  row.tabIndex=0;
  row.dataset.tid=t.id;
  row.style.setProperty('--task-color',cHex(t.colorId));

  // left: color dot always visible; number shows when numbering is on
  const left=document.createElement('div');left.className='task-left';
  const num=document.createElement('div');num.className='task-num';num.textContent=i+1;
  const dot=document.createElement('div');dot.className='color-dot';dot.style.background=cHex(t.colorId);
  left.append(num,dot);

  // tap dot = open color picker (not in sel mode)
  left.addEventListener('click',e=>{
    if(selMode)return;
    e.stopPropagation();
    openColorSheet(t.id);
  });

  const inp=document.createElement('textarea');inp.className='task-name-inp';inp.autocomplete='off';
  inp.placeholder='Завдання...';inp.value=t.name;
  inp.rows=1;
  const nameWrapRef=document.createElement('div');nameWrapRef.className='task-name-wrap';
  const nameSize=document.createElement('div');nameSize.className='task-name-size';
  // Keep the final line measurable even when the name ends with a newline.
  function syncNameSize(){nameSize.textContent=inp.value+'\u200b'}
  syncNameSize();
  nameWrapRef.append(nameSize,inp);

  // ── DURATION DETECTION ──
  let durHintEl=null, durHintMatch=null;

  function removeDurHint(){
    if(durHintEl){
      if(durHintEl._cleanupPos) durHintEl._cleanupPos();
      durHintEl.remove();durHintEl=null;
    }
    durHintMatch=null;
  }

  function checkDurHint(){
    const match=findDurationInName(inp.value,recognizeBareMinutes);
    if(!match){removeDurHint();return;}
    const {mins,index,text}=match;
    if(durHintEl&&durHintMatch?.mins===mins&&durHintMatch.index===index&&durHintMatch.text===text)return;
    removeDurHint();
    durHintMatch=match;
    // show hint bubble near dur-wrap
    durHintEl=document.createElement('div');
    durHintEl.className='dur-hint';
    durHintEl.style.cssText+='display:flex;align-items:center;gap:8px;padding-right:8px';

    const hintText=document.createElement('span');
    hintText.textContent=`⏱ ${fmtM(mins)}`;

    const hintApply=document.createElement('span');
    hintApply.textContent='застосувати';
    hintApply.style.cssText='opacity:.7;font-weight:500;font-size:13px';

    const hintX=document.createElement('button');
    hintX.textContent='✕';
    hintX.style.cssText='background:rgba(255,255,255,.18);border:none;color:inherit;border-radius:5px;width:22px;height:22px;font-size:12px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-family:var(--font)';
    hintX.addEventListener('mousedown',e=>e.preventDefault());
    hintX.addEventListener('click',e=>{
      e.stopPropagation();
      removeDurHint();
      inp.focus();
    });

    durHintEl.append(hintText, hintApply, hintX);

    function applyHint(){
      t.mins=mins;
      t.name=(inp.value.slice(0,index)+inp.value.slice(index+text.length)).replace(/\s{2,}/g,' ').trim();
      inp.value=t.name;
      const dv=dur.querySelector('.dur-val');
      if(dv) dv.value=mins;
      refreshDuration();
      save();updateStartModePreview();syncNameSize();
      removeDurHint();
    }

    durHintEl.addEventListener('click',e=>{
      if(e.target===hintX) return;
      e.stopPropagation();
      applyHint();
    });
    document.body.appendChild(durHintEl);

    function positionHint(){
      if(!durHintEl) return;
      const anchor=durWrapContainer.getBoundingClientRect();
      const margin=8;
      // measure after appended (has real size now)
      const hintW=durHintEl.offsetWidth;
      const hintH=durHintEl.offsetHeight;
      // preferred: centered above the duration stepper
      let left=anchor.left+anchor.width/2-hintW/2;
      let top=anchor.top-hintH-8;
      // clamp horizontally to viewport
      const maxLeft=window.innerWidth-hintW-margin;
      if(left>maxLeft) left=maxLeft;
      if(left<margin) left=margin;
      // if it would go above the viewport (e.g. row near top of screen), show it below the stepper instead
      if(top<margin){
        top=anchor.bottom+8;
      }
      durHintEl.style.left=left+'px';
      durHintEl.style.top=top+'px';
      // point the little arrow at the stepper's center, clamped inside the bubble
      const arrowLeft=Math.max(14,Math.min(hintW-14,(anchor.left+anchor.width/2)-left));
      durHintEl.style.setProperty('--arrow-left',arrowLeft+'px');
      if(top>anchor.top){
        // hint is below anchor: flip arrow to point up from the top of the bubble
        durHintEl.classList.add('dur-hint-flip');
      } else {
        durHintEl.classList.remove('dur-hint-flip');
      }
    }
    positionHint();
    const repos=()=>positionHint();
    window.addEventListener('scroll',repos,true);
    window.addEventListener('resize',repos);
    durHintEl._cleanupPos=()=>{
      window.removeEventListener('scroll',repos,true);
      window.removeEventListener('resize',repos);
    };
    // store apply fn for Enter key
    durHintEl._apply=applyHint;
  }

  inp.addEventListener('input',e=>{t.name=e.target.value;save();syncNameSize();checkDurHint()});
  inp.addEventListener('blur',()=>{ setTimeout(removeDurHint,150); });
  inp.addEventListener('keydown',e=>{
    if(e.key==='Enter'){
      e.preventDefault();
      if(durHintEl&&durHintEl._apply){
        // apply hint
        durHintEl._apply();
        // flash animation on the dur-wrap
        const dw=durWrapContainer.querySelector('.dur-wrap');
        if(dw){
          dw.style.transition='background .08s';
          dw.style.background='color-mix(in srgb,var(--text) 18%,var(--surface2))';
          setTimeout(()=>{dw.style.background='';},180);
        }
        // auto-open next task after short delay
        setTimeout(()=>{
          const newT=createBlankTask(t);
          tasks.splice(i+1,0,newT);save();renderTaskList();
          setTimeout(()=>{
            const rows=document.querySelectorAll('.task-row');
            if(rows[i+1])rows[i+1].querySelector('.task-name-inp')?.focus({preventScroll:true});
          },20);
        },120);
        return;
      }
      const newT=createBlankTask(t);
      tasks.splice(i+1,0,newT);save();renderTaskList();
      setTimeout(()=>{
        const rows=document.querySelectorAll('.task-row');
        if(rows[i+1])rows[i+1].querySelector('.task-name-inp')?.focus({preventScroll:true});
      },20);
    }
    if(e.key==='Backspace'&&inp.value===''&&tasks.length>1){
      e.preventDefault();
      tasks.splice(i,1);save();renderTaskList();
      setTimeout(()=>{
        const rows=document.querySelectorAll('.task-row');
        if(rows[i-1])rows[i-1].querySelector('.task-name-inp')?.focus({preventScroll:true});
      },20);
    }
  });
  inp.addEventListener('focus',()=>{
    const scrollArea=document.getElementById('scrollArea');
    const viewport=scrollArea.getBoundingClientRect();
    const footer=scrollArea.querySelector('.build-sticky').getBoundingClientRect();
    const field=inp.getBoundingClientRect();
    const visibleBottom=Math.min(viewport.bottom,footer.top);
    if(field.bottom>visibleBottom)scrollArea.scrollTop+=field.bottom-visibleBottom;
    else if(field.top<viewport.top)scrollArea.scrollTop-=viewport.top-field.top;
  });

  // duration wrapper (for hint positioning)
  const durWrapContainer=document.createElement('div');
  durWrapContainer.style.cssText='position:relative;flex-shrink:0';
  const durationButton=document.createElement('button');
  durationButton.type='button';
  durationButton.className='duration-button';
  const refreshDuration=()=>{durationButton.textContent=fmtM(t.mins);};
  refreshDuration();
  const dur=makeDurWrap(t,'mins',()=>{refreshDuration();save();updateStartModePreview();});
  const durationInput=dur.querySelector('input');
  durationInput.addEventListener('keydown',event=>{
    if(event.key==='Enter')durationButton.focus();
  });
  dur.hidden=true;
  durationButton.addEventListener('click',event=>{
    event.stopPropagation();
    if(selMode)return;
    dur.hidden=false;
    durationInput.focus();
    durationButton.hidden=true;
  });
  durWrapContainer.addEventListener('focusout',event=>{
    if(durWrapContainer.contains(event.relatedTarget))return;
    dur.hidden=true;
    durationButton.hidden=false;
  });
  durWrapContainer.append(durationButton,dur);

  row.append(left,nameWrapRef,durWrapContainer);
  return row;
}

// ── ADD TASK ─────────────────────────────────────────────────────
function addTask(colorId){
  if(selMode)return;
  const task=createBlankTask(tasks.at(-1));
  if(colorId)task.colorId=colorId;
  tasks.push(task);
  save();renderTaskList();
  setTimeout(()=>{
    const rows=document.querySelectorAll('.task-row');
    if(rows.length)rows[rows.length-1].querySelector('.task-name-inp')?.focus({preventScroll:true});
  },20);
}

// ── CLEAR ALL ────────────────────────────────────────────────────
function clearAll(){
  if(!confirm('Очистити всі завдання?'))return;
  tasks=[];
  resetTimelineState();
  save();exitSelMode();renderTaskList();renderEmptyTimeline('Подію очищено');
}

// ── PRESETS ──────────────────────────────────────────────────────
let presetsMode='manage'; // 'manage' | 'pick'
let editingPreset=null; // preset being edited (or null = new)

function openPresets(mode='manage'){
  presetsMode=mode;
  document.getElementById('presetsSheetTitle').textContent=mode==='pick'?'Вибрати пресет':'Пресети';
  renderPresetList();
  document.getElementById('presetsSheet').classList.add('open');
}
function closePresetsSheet(e){
  if(!e||e.target===document.getElementById('presetsSheet'))
    document.getElementById('presetsSheet').classList.remove('open');
}

function renderPresetList(){
  const list=document.getElementById('presetList');
  list.innerHTML='';
  if(!presets.length){
    list.innerHTML='<div style="color:var(--text3);font-size:14px;padding:16px 0;text-align:center">Немає пресетів. Натисни «＋ Новий»</div>';
    return;
  }
  presets.forEach(p=>{
    const tot=p.tasks.reduce((s,t)=>s+t.mins,0);
    const dots=p.tasks.slice(0,6).map(t=>`<div style="width:8px;height:8px;border-radius:50%;background:${cHex(t.colorId)};flex-shrink:0"></div>`).join('');

    const item=document.createElement('div');item.className='preset-item';
    item.style.cssText='display:flex;align-items:center;gap:10px;background:var(--surface2);border-radius:var(--r-sm);padding:14px 16px;margin-bottom:8px;cursor:pointer';

    const info=document.createElement('div');info.style.flex='1';
    info.innerHTML=`<div class="preset-name">${p.name}</div><div style="display:flex;gap:4px;align-items:center;margin-top:5px">${dots}<span class="preset-meta" style="margin-left:4px">${p.tasks.length} ${taskWord(p.tasks.length)} · ${fmtM(tot)}</span></div>`;

    const btns=document.createElement('div');btns.style.cssText='display:flex;gap:6px;flex-shrink:0';

    if(presetsMode==='manage'){
      const editBtn=document.createElement('button');
      editBtn.style.cssText='width:40px;height:40px;border-radius:10px;border:none;background:var(--surface2);color:var(--text2);font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0';
      editBtn.textContent='✏️';
      editBtn.addEventListener('click',e=>{e.stopPropagation();openPresetEdit(p)});

      const delBtn=document.createElement('button');
      delBtn.style.cssText='width:40px;height:40px;border-radius:10px;border:none;background:#FFE5E5;color:#D63031;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0';
      delBtn.textContent='✕';
      delBtn.addEventListener('click',e=>{e.stopPropagation();deletePresetWithUndo(p)});

      btns.append(editBtn,delBtn);
      // in manage mode tapping info area also opens edit
      info.style.cursor='pointer';
      info.addEventListener('click',()=>openPresetEdit(p));
    } else {
      // pick mode — tap = add to tasks
      item.addEventListener('click',()=>{
        p.tasks.forEach(pt=>tasks.push({id:uid(),name:pt.name,mins:pt.mins,colorId:pt.colorId}));
        save();renderTaskList();closePresetsSheet();showToast(`Додано: ${p.name}`);
      });
    }

    item.append(info,btns);
    list.appendChild(item);
  });

  // save current as preset (manage mode)
  if(presetsMode==='manage'&&tasks.length){
    const saveBtn=document.createElement('button');
    saveBtn.style.cssText='width:100%;padding:14px;border:1.5px dashed var(--border);border-radius:var(--r-sm);background:transparent;font-size:14px;font-weight:600;color:var(--text3);cursor:pointer;font-family:var(--font);margin-top:4px';
    saveBtn.textContent='＋ Зберегти поточні завдання як пресет';
    saveBtn.addEventListener('click',()=>openPresetEdit(null));
    list.appendChild(saveBtn);
  }
}

function startNewPreset(){ openPresetEdit(null); }
let presetEditTasks=[];

function openPresetEdit(p){
  editingPreset=p;
  // new preset: start with one empty task; existing: copy its tasks
  presetEditTasks=p?JSON.parse(JSON.stringify(p.tasks)):[createBlankTask()];
  document.getElementById('presetEditName').value=p?p.name:'';
  renderPresetEditList();
  document.getElementById('presetEditSheet').classList.add('open');
}
function closePresetEdit(e){
  if(!e||e.target===document.getElementById('presetEditSheet'))
    document.getElementById('presetEditSheet').classList.remove('open');
}

function renderPresetEditList(){
  const list=document.getElementById('presetEditTaskList');
  list.innerHTML='';
  presetEditTasks.forEach((t,i)=>{
    const row=document.createElement('div');row.className='preset-edit-row';

    const dot=document.createElement('div');dot.className='preset-edit-dot';
    dot.style.background=cHex(t.colorId);
    dot.addEventListener('click',()=>openColorSheet('preset_'+t.id));

    const inp=document.createElement('input');inp.className='preset-edit-inp';inp.autocomplete='off';
    inp.placeholder='Завдання...';inp.value=t.name;
    inp.addEventListener('input',e=>{t.name=e.target.value});

    const dur=makeDurWrap(t,'mins',null);
    // compact dur for preset editor
    dur.querySelectorAll&&setTimeout(()=>{
      dur.querySelectorAll('.dur-btn').forEach(b=>{b.style.width='32px';b.style.height='36px';b.style.fontSize='18px'});
      const dv=dur.querySelector('.dur-val');if(dv){dv.style.width='40px';dv.style.height='36px';dv.style.fontSize='13px';}
    },0);

    const del=document.createElement('button');
    del.style.cssText='width:32px;height:32px;border-radius:8px;border:none;background:#FFE5E5;color:#D63031;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-family:var(--font)';
    del.textContent='✕';
    del.addEventListener('click',()=>{
      if(presetEditTasks.length<=1){showToast('Має бути хоча б одне завдання');return}
      presetEditTasks.splice(i,1);renderPresetEditList();
    });

    row.append(dot,inp,dur,del);
    list.appendChild(row);
  });
}

function addPresetTask(){
  presetEditTasks.push(createBlankTask(presetEditTasks.at(-1)));
  renderPresetEditList();
  setTimeout(()=>{
    const inps=document.querySelectorAll('.preset-edit-inp');
    if(inps.length) inps[inps.length-1].focus();
  },20);
}

function savePresetEdit(){
  const name=document.getElementById('presetEditName').value.trim();
  if(!name){document.getElementById('presetEditName').focus();return}
  if(editingPreset){
    editingPreset.name=name;
    editingPreset.tasks=JSON.parse(JSON.stringify(presetEditTasks));
  } else {
    presets.push({id:uid(),name,tasks:JSON.parse(JSON.stringify(presetEditTasks))});
  }
  save();
  document.getElementById('presetEditSheet').classList.remove('open');
  renderPresetList();
  showToast(editingPreset?'Пресет оновлено':'Пресет збережено');
}

// ── BUILD TIMELINE ───────────────────────────────────────────────
function buildTimeline(){
  const namedTasks=tasks.filter(task=>task.name?.trim());
  if(!namedTasks.length){
    if(tasks.length){
      pushHistory();
      tasks=[];
      tlOrder=[];tlCollapsed={};tlSelected=null;
      save();
      renderTaskList();
      renderEmptyTimeline();
    }
    showToast('Спочатку додай завдання з назвами');
    return false;
  }

  const name=currentPlan().name;

  const now=Date.now();
  const schedule={
    startAt,startTimestamp,deadlineTimestamp,
    tlOrder:[...new Set(namedTasks.map(task=>task.colorId))],
    tlCollapsed:{}
  };
  if(planMode==='deadline'){
    schedule.deadlineTimestamp=clockDate(t2m(dlTime),now,true).getTime();
  }else{
    schedule.startTimestamp=planMode==='clock'
      ?startTimestamp??clockDate(t2m(startClock),now).getTime()
      :now+startDelay*MINUTE;
    schedule.startAt=localMinutes(schedule.startTimestamp);
  }
  const snapshot={...schedule,tasks:namedTasks};
  try{
    save({...snapshot,dlName:name});
  }catch{
    showToast('Не вдалося зберегти план');
    return false;
  }
  dlName=name;
  closeDeadlineName();
  if(namedTasks.length!==tasks.length){
    pushHistory();
    tasks=namedTasks;
    renderTaskList();
  }
  ({startAt,startTimestamp,deadlineTimestamp,tlOrder,tlCollapsed}=schedule);
  tlSelected=null;
  switchTab('tl',document.querySelector('[data-tab="tl"]'));
  return true;
}

// ── RENDER TIMELINE ──────────────────────────────────────────────
let timelineShift=null;
let renderedStart=null, renderedElapsed=null;
function refreshTimeline(){
  if(timelineShift)return;
  const now=Date.now();
  const elapsed=renderedStart===null?Math.floor(now/MINUTE):Math.floor((now-renderedStart)/MINUTE);
  if(tasks.length?elapsed!==renderedElapsed:renderedElapsed!==null)renderTimeline();
}
function nowMin(){const d=new Date();return d.getHours()*60+d.getMinutes()}
// distance forward from a to b on a 24h wraparound clock (0..1439)
function fwdDiff(a,b){return ((b-a)%1440+1440)%1440}

function renderEmptyTimeline(message='Додай завдання, щоб побудувати таймлайн'){
  timelineShift=null;
  renderedStart=null;
  renderedElapsed=null;
  document.getElementById('tlStart').textContent='—';
  document.getElementById('tlEndTime').textContent='—';
  document.getElementById('tlEndName').textContent='';
  document.getElementById('tlStartLabel').textContent='Таймлайн';
  document.getElementById('tlEndLabel').textContent='';
  const banner=document.getElementById('tlNowBanner');
  banner.innerHTML='';banner.classList.remove('show','waiting','done');
  const container=document.getElementById('tlGroups');
  container.innerHTML=`<div class="tl-empty">${escH(message)}</div>`;
  requestAnimationFrame(()=>container.querySelector('.tl-empty')?.classList.add('show'));
}

function renderTimeline(shiftCap=null){
  const shift=timelineShift?.offset??0;
  const total=tasks.reduce((s,t)=>s+t.mins,0);
  if(!tasks.length){renderEmptyTimeline();return}
  const nowM=nowMin();
  const fromStart=planMode!=='deadline';
  const endName=fromStart?'Завершення завдань':dlName;
  const now=Date.now();
  const clockAnchor=planMode==='clock'&&startTimestamp===null
    ?clockDate(t2m(startClock),now).getTime()
    :null;
  const anchor=timelineShift?.anchor??(fromStart?startTimestamp??clockAnchor:deadlineTimestamp);
  const scheduled=anchor!==null;
  renderedStart=scheduled?anchor+(shift-(fromStart?0:total))*MINUTE:null;
  const startM=scheduled?localMinutes(renderedStart):fromStart?plannedStart(nowM):t2m(dlTime)-total;
  const endM=startM+total;
  const elapsed=scheduled?Math.floor((now-renderedStart)/MINUTE):fwdDiff(startM,nowM);
  renderedElapsed=scheduled?elapsed:Math.floor(now/MINUTE);

  const timelineTime=minute=>scheduled?m2t(localMinutes(renderedStart+(minute-startM)*MINUTE)):m2t(minute);

  document.getElementById('tlStart').textContent=timelineTime(startM);
  document.getElementById('tlStartLabel').textContent=fromStart?'Старт о':'Починати о';
  document.getElementById('tlEndLabel').textContent=fromStart?'Завершиш о':'Дедлайн';
  document.getElementById('tlEndTime').textContent=timelineTime(endM);
  document.getElementById('tlEndName').textContent=endName;

  // group tasks by colorId, in tlOrder
  const groups=tlOrder.map(cid=>({
    colorId:cid,
    hex:cHex(cid),
    tasks:tasks.filter(t=>t.colorId===cid),
  })).filter(g=>g.tasks.length);

  const totalForPx=total||1;
  // smaller blocks: ~2px per minute, min 64px per group
  const PX=Math.min(3.5,Math.max(1.8,180/Math.max(totalForPx,30)));
  const container=document.getElementById('tlGroups');
  container.classList.toggle('shifting',Boolean(timelineShift));
  if(shiftCap){
    for(const child of [...container.children])if(child!==shiftCap)child.remove();
  }else container.replaceChildren();

  // figure out which task (if any) is happening right now, walking the full sequence
  let activeTaskId=null;
  {
    let walk=startM;
    for(const cid of tlOrder){
      const gtasks=tasks.filter(t=>t.colorId===cid);
      for(const t of gtasks){
        const tStart=walk,tEnd=walk+t.mins;
        if(total>0&&elapsed>=tStart-startM&&elapsed<tEnd-startM){
          activeTaskId=t.id;
        }
        walk+=t.mins;
      }
    }
  }

  // status banner: before start / in progress / done
  const banner=document.getElementById('tlNowBanner');
  if(banner){
    banner.classList.remove('show','waiting','done');
    if(total>0){
      if(elapsed>=0&&elapsed<total){
        if(activeTaskId){
          const at=tasks.find(t=>t.id===activeTaskId);
          banner.innerHTML=`<span class="tl-now-dot"></span>Зараз: ${escH(at?.name)||'Завдання'}`;
          banner.classList.add('show');
        }
      } else {
        // either before start (haven't reached startM yet today) or already past deadline
        const toStart=scheduled?-elapsed:fwdDiff(nowM,startM);
        const sinceEnd=fwdDiff(endM,nowM);
        if(scheduled?elapsed<0:toStart<=720){
          banner.innerHTML=`<span class="tl-now-dot"></span>Почати о ${timelineTime(startM)} · через ${fmtM(toStart)}`;
          banner.classList.add('show','waiting');
        } else if(scheduled||sinceEnd<=720){
          banner.innerHTML=`<span class="tl-now-dot"></span>${fromStart?'Усі завдання завершені':'Час вийшов'}`;
          banner.classList.add('show','done');
        }
      }
    }
  }

  let cur=startM;
  groups.forEach(g=>{
    const gTot=g.tasks.reduce((s,t)=>s+t.mins,0);
    const gStart=cur;
    const colorName=COLORS.find(c=>c.id===g.colorId)?.name||'';

    const grpEl=document.createElement('div');grpEl.className='tl-group';

    const isCol=tlCollapsed[g.colorId];

    // calc each task's start time
    let taskCur=gStart;
    const subList=g.tasks.map((t,idx)=>{
      const tStart=taskCur;
      taskCur+=t.mins;
      const active=t.id===activeTaskId;
      const showProgress=active&&showTimelineProgress;
      const taskElapsed=showProgress?elapsed-(tStart-startM):0;
      const nextIsNow=g.tasks[idx+1]&&g.tasks[idx+1].id===activeTaskId;
      return `<div class="tl-task-row${active?' tl-now':''}${showProgress?' has-progress':''}${nextIsNow?' before-now':''}">
        <span class="tl-task-start">${timelineTime(tStart)}</span>
        <span class="tl-task-name">${escH(t.name)||'Завдання'}</span>
        <span class="tl-task-dur">${fmtM(t.mins)}</span>
        ${showProgress?`<div class="tl-task-progress">
          <progress aria-label="Минуло часу" max="${t.mins}" value="${taskElapsed}"></progress>
          <span>Ще ${fmtM(t.mins-taskElapsed)}</span>
        </div>`:''}
      </div>`;
    }).join('');

    const tasksMaxH=Math.max(600,Math.round(gTot*2.4)); // generous cap so a normal task list never gets clipped when expanded; only extreme cases scroll
    const blk=document.createElement('div');
    blk.className='tl-block'+(isCol?' collapsed':'')+(tlSelected===g.colorId?' sel':'');
    blk.dataset.cid=g.colorId;
    blk.style.setProperty('--group-color',g.hex);
    blk.innerHTML=`<div class="tl-inner">
      <div class="tl-top">
        <div class="tl-title-row">
          <div class="tl-time">${timelineTime(gStart)}</div>
          <input class="tl-name-inp" autocomplete="off" data-cid="${g.colorId}" value="${escH(groupNames[g.colorId]||'')}" placeholder="${colorName}" maxlength="24">
        </div>
        <div class="tl-dur-label">${fmtM(gTot)}</div>
        <button class="tl-toggle" aria-expanded="${!isCol}" aria-label="${isCol?'Розгорнути блок':'Згорнути блок'}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 10 4-4 4 4"/></svg></button>
      </div>
      <div class="tl-actions">
        <button class="tl-act tl-drag" aria-label="Перемістити групу">⠿</button>
        <button class="tl-act tl-del" aria-label="Видалити групу">✕</button>
      </div>
      <div class="tl-tasks-wrap"><div class="tl-tasks-inner" style="max-height:${tasksMaxH}px"><div class="tl-tasks">${subList}</div></div></div>
      <div class="tl-summary"><div class="tl-summary-inner"><div class="tl-summary-text">${g.tasks.length} ${taskWord(g.tasks.length)}</div></div></div>
    </div>`;

    const nameInp=blk.querySelector('.tl-name-inp');
    nameInp.addEventListener('click',e=>e.stopPropagation());
    nameInp.addEventListener('mousedown',e=>e.stopPropagation());
    nameInp.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
    nameInp.addEventListener('change',()=>{
      const v=nameInp.value.trim();
      if(v)groupNames[g.colorId]=v;else delete groupNames[g.colorId];
      save();
    });
    nameInp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();nameInp.blur()}});

    // long press select
    let lpt=null;
    const ss=()=>{lpt=setTimeout(()=>{tlSelected=tlSelected===g.colorId?null:g.colorId;renderTimeline();if(navigator.vibrate)navigator.vibrate(25)},420)};
    const cs=()=>clearTimeout(lpt);
    blk.addEventListener('touchstart',ss,{passive:true});blk.addEventListener('touchend',cs);blk.addEventListener('touchmove',cs,{passive:true});
    blk.addEventListener('mousedown',ss);blk.addEventListener('mouseup',cs);
    blk.addEventListener('click',()=>{if(tlSelected===g.colorId){tlSelected=null;renderTimeline()}});

    const tog=blk.querySelector('.tl-toggle');
    const wrapEl0=blk.querySelector('.tl-tasks-wrap');
    const innerEl0=blk.querySelector('.tl-tasks-inner');
    const checkClip=()=>{
      if(innerEl0&&wrapEl0){
        wrapEl0.classList.toggle('clipped',innerEl0.scrollHeight>innerEl0.clientHeight+1);
      }
    };
    // make the open/close speed scale with content height so tall blocks don't feel rushed
    const setToggleSpeed=()=>{
      if(!wrapEl0)return;
      const contentH=blk.querySelector('.tl-tasks')?.scrollHeight||0;
      const dur=Math.min(640,Math.max(280,contentH*0.9));
      wrapEl0.style.transitionDuration=dur+'ms';
    };
    setToggleSpeed();
    if(tog)tog.addEventListener('click',e=>{
      e.stopPropagation();
      const willCollapse=!blk.classList.contains('collapsed');
      tlCollapsed[g.colorId]=willCollapse;
      save();
      setToggleSpeed();
      blk.classList.toggle('collapsed',willCollapse);
      tog.setAttribute('aria-expanded',String(!willCollapse));
      tog.setAttribute('aria-label',willCollapse?'Розгорнути блок':'Згорнути блок');
      if(!willCollapse)setTimeout(checkClip,parseFloat(wrapEl0?.style.transitionDuration)||340);
    });
    blk.addEventListener('click',()=>{
      if(blk.classList.contains('collapsed')&&tlSelected!==g.colorId){
        tlCollapsed[g.colorId]=false;
        save();
        setToggleSpeed();
        blk.classList.remove('collapsed');
        if(tog){tog.setAttribute('aria-expanded','true');tog.setAttribute('aria-label','Згорнути блок')}
        setTimeout(checkClip,parseFloat(wrapEl0?.style.transitionDuration)||340);
      }
    });

    blk.querySelector('.tl-del').addEventListener('click',e=>{
      e.stopPropagation();
      tasks=tasks.filter(t=>t.colorId!==g.colorId);
      tlOrder=tlOrder.filter(c=>c!==g.colorId);
      tlSelected=null;save();renderTimeline();
    });

    // drag
    const dragBtn=blk.querySelector('.tl-drag');
    let tdTarget=null, tlGhostEl=null;
    dragBtn.addEventListener('touchstart',e=>{
      if(tlSelected!==g.colorId)return;
      e.preventDefault();
      tlDragSrc=g.colorId;blk.classList.add('drag-src');
      tlGhostEl=document.createElement('div');
      tlGhostEl.style.cssText=`position:fixed;z-index:999;background:var(--text);color:var(--bg);padding:10px 18px;border-radius:12px;font-size:14px;font-weight:700;pointer-events:none;opacity:.9;transform:scale(1.05);box-shadow:0 8px 24px rgba(0,0,0,.25)`;
      tlGhostEl.textContent=groupNames[g.colorId]||colorName;
      document.body.appendChild(tlGhostEl);
      const touch=e.touches[0];
      tlGhostEl.style.left=(touch.clientX-40)+'px';
      tlGhostEl.style.top=(touch.clientY-20)+'px';
    },{passive:false});
    dragBtn.addEventListener('touchmove',e=>{
      if(!tlDragSrc)return;
      e.preventDefault();
      const touch=e.touches[0];
      if(tlGhostEl){
        tlGhostEl.style.left=(touch.clientX-40)+'px';
        tlGhostEl.style.top=(touch.clientY-20)+'px';
      }
      const els=document.elementsFromPoint(touch.clientX,touch.clientY);
      const target=els.find(el=>el.classList.contains('tl-block')&&el!==blk);
      document.querySelectorAll('.tl-block').forEach(b=>b.classList.remove('drag-over'));
      tdTarget=target?target.dataset.cid:null;
      if(target)target.classList.add('drag-over');
    },{passive:false});
    dragBtn.addEventListener('touchend',()=>{
      blk.classList.remove('drag-src');
      document.querySelectorAll('.tl-block').forEach(b=>b.classList.remove('drag-over'));
      if(tlGhostEl){tlGhostEl.remove();tlGhostEl=null;}
      if(tlDragSrc&&tdTarget&&tlDragSrc!==tdTarget){
        const si=tlOrder.indexOf(tlDragSrc),ti=tlOrder.indexOf(tdTarget);
        if(si>-1&&ti>-1){tlOrder.splice(si,1);tlOrder.splice(ti,0,tlDragSrc)}
        save();renderTimeline();
      }
      tlDragSrc=null;tdTarget=null;
    });
    dragBtn.addEventListener('mousedown',()=>{if(tlSelected===g.colorId)blk.draggable=true});
    blk.addEventListener('dragstart',e=>{tlDragSrc=g.colorId;blk.classList.add('drag-src');e.dataTransfer.effectAllowed='move'});
    blk.addEventListener('dragend',()=>{blk.draggable=false;blk.classList.remove('drag-src');tlDragSrc=null;document.querySelectorAll('.tl-block').forEach(b=>b.classList.remove('drag-over'))});
    blk.addEventListener('dragover',e=>{e.preventDefault();blk.classList.add('drag-over')});
    blk.addEventListener('dragleave',()=>blk.classList.remove('drag-over'));
    blk.addEventListener('drop',e=>{
      e.preventDefault();blk.classList.remove('drag-over');
      if(tlDragSrc&&tlDragSrc!==g.colorId){
        const si=tlOrder.indexOf(tlDragSrc),ti=tlOrder.indexOf(g.colorId);
        if(si>-1&&ti>-1){tlOrder.splice(si,1);tlOrder.splice(ti,0,tlDragSrc)}
        save();renderTimeline();
      }
    });

    grpEl.appendChild(blk);container.insertBefore(grpEl,shiftCap);

    if(!isCol){
      const tasksEl=blk.querySelector('.tl-tasks');
      const wrapEl=blk.querySelector('.tl-tasks-wrap');
      if(tasksEl&&wrapEl&&tasksEl.scrollHeight>tasksEl.clientHeight+1){
        wrapEl.classList.add('clipped');
      }
    }

    cur+=gTot;
  });

  const capLabel=fromStart?'Завершення':'Дедлайн';
  if(shiftCap){
    const time=shiftCap.querySelector('.tl-cap-time');
    time.textContent=timelineTime(endM);
    time.setAttribute('aria-label',capLabel+' о '+time.textContent);
    return;
  }
  const cap=document.createElement('div');cap.className='tl-cap';
  cap.innerHTML=`<div><button type="button" class="tl-cap-time" aria-label="${capLabel} о ${timelineTime(endM)}. Утримуй, щоб посунути час" aria-expanded="${Boolean(timelineShift)}">${timelineTime(endM)}</button><div class="tl-cap-lbl">${capLabel}</div></div><div class="tl-cap-name">${escH(endName)}</div>`;
  const eventActions=document.createElement('div');
  eventActions.className='tl-event-actions';
  const saveButton=document.createElement('button');
  saveButton.type='button';
  saveButton.className='tl-event-save';
  saveButton.setAttribute('aria-label','Зберегти поточну подію');
  saveButton.title='Зберегти поточну подію';
  saveButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 21H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h13l4 4v13a1 1 0 0 1-1 1Z"/><path d="M7 3v6h10V3M7 21v-8h10v8"/></svg>';
  saveButton.addEventListener('click',()=>saveCurrentPlan());
  const deleteButton=document.createElement('button');
  deleteButton.type='button';
  deleteButton.className='tl-event-delete';
  deleteButton.setAttribute('aria-label','Видалити подію');
  deleteButton.setAttribute('aria-haspopup','dialog');
  deleteButton.innerHTML='<svg viewBox="0 0 24 26" aria-hidden="true"><path d="M5 9v12a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V9M3 6h18M9 2h6"/></svg>';
  deleteButton.addEventListener('click',()=>{
    deleteEventDialog.returnValue='';
    deleteEventDialog.showModal();
  });
  eventActions.append(saveButton,deleteButton);
  cap.appendChild(eventActions);
  container.appendChild(cap);
  setupTimelineShift(cap,startM,anchor);
}

function setupTimelineShift(cap,start,anchor){
  const time=cap.querySelector('.tl-cap-time');
  const focusControl=control=>document.querySelector(`#tlGroups ${control}`)?.focus({preventScroll:true});
  function open(){
    if(timelineShift||!time.isConnected)return;
    timelineShift={anchor:anchor??(planMode==='deadline'?legacyDeadline():clockDate(start,Date.now(),true).getTime()),offset:0};
    renderTimeline();
    document.querySelector('#tlGroups .tl-shift')?.scrollIntoView({block:'nearest'});
    focusControl('.tl-shift-minus');
  }
  let press;
  const cancel=()=>{clearTimeout(press?.timer);press=null;};
  time.addEventListener('pointerdown',event=>{
    if(timelineShift||!event.isPrimary||event.button!==0)return;
    time.setPointerCapture(event.pointerId);
    press={x:event.clientX,y:event.clientY,timer:setTimeout(open,650)};
  });
  time.addEventListener('pointermove',event=>{
    if(press&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>=9)cancel();
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])time.addEventListener(event,cancel);
  time.addEventListener('click',event=>{if(!event.detail)open();});
  if(!timelineShift)return;
  const controls=document.createElement('div');controls.className='tl-shift';
  controls.setAttribute('role','group');controls.setAttribute('aria-label','Посунути час');
  controls.innerHTML='<button type="button" class="tl-shift-minus">−5 хв</button><button type="button" class="tl-shift-plus">+5 хв</button><button type="button" class="tl-shift-done">Готово</button>';
  cap.append(controls);
  controls.querySelector('.tl-shift-minus').onclick=()=>adjust(-5);
  controls.querySelector('.tl-shift-plus').onclick=()=>adjust(5);
  controls.querySelector('.tl-shift-done').onclick=()=>finish(true);
  cap.addEventListener('cancelshift',()=>finish(false));
  cap.addEventListener('keydown',event=>{if(event.key==='Escape')finish(false);});

  function adjust(delta){
    const panel=cap.closest('.panel');
    const scroller=getComputedStyle(panel).overflowY==='auto'?panel:document.getElementById('scrollArea');
    const scrollTop=scroller.scrollTop;
    timelineShift.offset+=delta;
    renderTimeline(cap);
    scroller.scrollTop=scrollTop;
  }
  function finish(commit){
    const draft=timelineShift;
    timelineShift=null;
    if(commit&&draft.offset){
      const shifted=draft.anchor+draft.offset*MINUTE;
      if(planMode==='deadline'){
        deadlineTimestamp=shifted;
        dlTime=m2t(localMinutes(shifted));
      }else{
        startTimestamp=shifted;
        startAt=localMinutes(shifted);
        if(planMode==='clock')startClock=m2t(startAt);
      }
      save();updateDlTimeDisplay();
    }
    renderTimeline();
    focusControl('.tl-cap-time');
  }
}

// ── UTILS ────────────────────────────────────────────────────────
function escH(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function showToast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}
const bottomNav=document.querySelector('.app > .tabs');
const undoToast=document.getElementById('undoToast');
function positionUndoToast(){
  undoToast.style.setProperty('--bottom-nav-height',bottomNav.offsetHeight+'px');
}
positionUndoToast();
new ResizeObserver(positionUndoToast).observe(bottomNav);

let undoToastTimer, undoToastAction, undoToastScope;
function showUndoToast(msg,action,duration,scope){
  hideUndoToast();
  undoToastAction=action;
  undoToastScope=scope;
  const toast=document.getElementById('undoToast');
  toast.inert=false;
  toast.style.setProperty('--undo-duration',`${duration}ms`);
  document.getElementById('undoMsg').textContent=msg;
  toast.classList.add('show');
  const ring=document.getElementById('undoRing');
  ring.classList.remove('animating');
  ring.style.strokeDashoffset='0';
  void ring.getBoundingClientRect();
  ring.classList.add('animating');
  ring.style.strokeDashoffset='88';
  undoToastTimer=setTimeout(hideUndoToast,duration);
}
function hideUndoToast(){
  clearTimeout(undoToastTimer);
  undoToastAction=null;
  undoToastScope=null;
  const toast=document.getElementById('undoToast');
  toast.inert=true;
  toast.classList.remove('show');
  const ring=document.getElementById('undoRing');
  ring.classList.remove('animating');
  ring.style.strokeDashoffset='0';
}

const deadlineNameForm=document.getElementById('dlNameForm');
const deadlineNameInput=document.getElementById('dlName');
const deadlineNameToggle=document.getElementById('dlNameToggle');

function closeDeadlineName(){
  deadlineNameForm.hidden=true;
  deadlineNameInput.value=dlName;
  const name=dlName.trim();
  deadlineNameToggle.textContent=name||'＋ Додати назву';
  deadlineNameToggle.classList.toggle('is-empty',!name);
  deadlineNameToggle.setAttribute('aria-expanded','false');
  deadlineNameToggle.setAttribute('aria-label',name?`Редагувати назву події: ${name}`:'Додати назву події');
}

deadlineNameToggle.addEventListener('click',()=>{
  if(!deadlineNameForm.hidden){closeDeadlineName();return;}
  deadlineNameForm.hidden=false;
  deadlineNameToggle.setAttribute('aria-expanded','true');
  deadlineNameInput.focus();
  deadlineNameInput.select();
});

deadlineNameForm.addEventListener('submit',event=>{
  event.preventDefault();
  const name=deadlineNameInput.value.trim();
  try{
    save({dlName:name});
  }catch{
    showToast('Не вдалося зберегти назву');
    return;
  }
  dlName=name;
  closeDeadlineName();
  deadlineNameToggle.focus();
});

deadlineNameForm.addEventListener('keydown',event=>{
  if(event.key!=='Escape')return;
  event.stopPropagation();
  closeDeadlineName();
  deadlineNameToggle.focus();
});

// ── CUSTOM TIME PICKER ────────────────────────────────────────────
function updateDlTimeDisplay(){
  document.getElementById('dlTimeDisplay').textContent=dlTime;
  updateStartModePreview();
}

function openTimePicker(){
  const [h,m]=dlTime.split(':').map(Number);
  buildDrum('tpHours', 0, 23, h);
  buildDrum('tpMins', 0, 59, m);
  // prefill manual inputs
  document.getElementById('tpHInp').value=String(h).padStart(2,'0');
  document.getElementById('tpMInp').value=String(m).padStart(2,'0');
  setupManualInputs();
  document.getElementById('timePickerSheet').classList.add('open');
  document.getElementById('tpHInp').focus({preventScroll:true});
}

function buildDrum(id, min, max, selected){
  const drum=document.getElementById(id);
  drum.innerHTML='';
  for(let i=min;i<=max;i++){
    const item=document.createElement('div');
    item.className='tp-item';
    item.textContent=String(i).padStart(2,'0');
    item.dataset.val=i;
    drum.appendChild(item);
  }
  requestAnimationFrame(()=>{
    drum.scrollTop=(selected-min)*44;
    updateDrumHighlight(drum);
  });
  drum.onscroll=()=>{
    updateDrumHighlight(drum);
    const input=document.getElementById(id==='tpHours'?'tpHInp':'tpMInp');
    input.value=String(getSelectedVal(id)).padStart(2,'0');
  };
}

function updateDrumHighlight(drum){
  const center=drum.scrollTop+drum.clientHeight/2;
  drum.querySelectorAll('.tp-item').forEach(item=>{
    const itemCenter=item.offsetTop+22;
    const dist=Math.abs(center-itemCenter);
    if(dist<22){
      item.style.color='var(--text)';item.style.fontSize='26px';item.style.fontWeight='700';
    } else if(dist<66){
      item.style.color='var(--text2)';item.style.fontSize='22px';item.style.fontWeight='600';
    } else {
      item.style.color='var(--text3)';item.style.fontSize='18px';item.style.fontWeight='500';
    }
  });
}

function getSelectedVal(drumId){
  const drum=document.getElementById(drumId);
  const idx=Math.round(drum.scrollTop/44);
  const items=drum.querySelectorAll('.tp-item');
  const item=items[Math.min(idx,items.length-1)];
  return item?parseInt(item.dataset.val):0;
}

function scrollDrumTo(drumId, val){
  const drum=document.getElementById(drumId);
  const items=[...drum.querySelectorAll('.tp-item')];
  const idx=items.findIndex(it=>parseInt(it.dataset.val)===val);
  if(idx>-1){
    drum.scrollTop=idx*44; // instant, no smooth
    updateDrumHighlight(drum);
  }
}

function setupManualInputs(){
  const hInp=document.getElementById('tpHInp');
  const mInp=document.getElementById('tpMInp');

  // hours: 2 digits then auto-jump to minutes
  hInp.oninput=()=>{
    let v=hInp.value.replace(/\D/g,'');
    if(v.length>2) v=v.slice(-2);
    hInp.value=v;
    if(v.length===2){
      const n=Math.min(23,Math.max(0,parseInt(v)||0));
      hInp.value=String(n).padStart(2,'0');
      // instant scroll, no smooth — avoids animation conflict
      const drum=document.getElementById('tpHours');
      drum.scrollTop=n*44;
      updateDrumHighlight(drum);
      mInp.focus();mInp.select();
    }
    // don't scroll on first digit — wait for second
  };
  hInp.onfocus=()=>hInp.select();

  const readMinutes=()=>Math.min(59,parseInt(mInp.value)||0);
  mInp.oninput=()=>{
    mInp.value=mInp.value.replace(/\D/g,'').slice(-2);
    if(mInp.value.length===2)scrollDrumTo('tpMins',readMinutes());
  };
  mInp.onblur=()=>{
    const minutes=readMinutes();
    mInp.value=String(minutes).padStart(2,'0');
    scrollDrumTo('tpMins',minutes);
  };
  mInp.onkeydown=event=>{
    if(event.key!=='Enter'||event.isComposing)return;
    event.preventDefault();
    confirmTimePicker();
  };
  mInp.onfocus=()=>mInp.select();
}

function confirmTimePicker(){
  const h=Math.min(23,parseInt(document.getElementById('tpHInp').value)||0);
  const m=Math.min(59,parseInt(document.getElementById('tpMInp').value)||0);
  setDeadline(m2t(h*60+m));
  save();updateDlTimeDisplay();
  closeTimePicker();
  if(tlTickInterval)renderTimeline();
  document.getElementById('dlTimeBtn').focus({preventScroll:true});
}

function closeTimePicker(e){
  if(!e||e.target===document.getElementById('timePickerSheet'))
    document.getElementById('timePickerSheet').classList.remove('open');
}

function undoLastDeletion(){
  const action=undoToastAction;
  hideUndoToast();
  action?.();
}

function deletePresetWithUndo(p){
  presets=presets.filter(x=>x.id!==p.id);
  save();renderPresetList();
  showUndoToast(`Пресет «${p.name}» видалено`,()=>{
    presets.push(p);
    save();renderPresetList();showToast('Пресет відновлено');
  },3200);
}
// ── SAVED EVENTS ────────────────────────────────────────────────
const eventList=document.getElementById('eventList');
const eventCurrent=document.getElementById('eventCurrent');

function timelineFields({
  startAt=null,startTimestamp=null,deadlineTimestamp=null,tlOrder=[],tlCollapsed={},groupNames={}
}={}){
  return {startAt,startTimestamp,deadlineTimestamp,tlOrder:[...tlOrder],tlCollapsed:{...tlCollapsed},groupNames:{...groupNames}};
}

function emptyPlan(){
  return {dlName:'',planMode:'deadline',dlTime:'18:00',startClock:'',startDelay:5,tasks:[],...timelineFields()};
}

function currentPlan(){
  const name=(deadlineNameForm.hidden?dlName:deadlineNameInput.value).trim();
  return {name,planMode,dlTime,startClock,startDelay,tasks,...timelineFields({
    startAt,startTimestamp,deadlineTimestamp,tlOrder,tlCollapsed,groupNames
  })};
}

function eventMatchesPlan(event,plan){
  const fields=({name,planMode,dlTime,startClock,startDelay,tasks,...schedule})=>[
    name,planMode,dlTime,startClock,startDelay,tasks.map(task=>[task.name,task.mins,task.colorId]),
    timelineFields(schedule)
  ];
  return JSON.stringify(fields(event))===JSON.stringify(fields(plan));
}

function archivedPlan(plan){
  if(!activeEventId&&eventMatchesPlan({...emptyPlan(),name:''},plan))return null;
  return {id:activeEventId??newEventId(),...plan,tasks:plan.tasks.map(task=>({...task}))};
}

function newEventId(){
  let id;
  do{id=uid()}while(id===activeEventId||events.some(event=>event.id===id)||
    trashedEvents.some(entry=>entry.event.id===id));
  return id;
}

function updateEventList(record){
  if(!record)return events;
  return events.some(event=>event.id===record.id)
    ?events.map(event=>event.id===record.id?record:event)
    :[...events,record];
}

function renderEventLibrary(){
  eventList.replaceChildren();
  const collected=events.filter(event=>event.id!==activeEventId);
  document.getElementById('eventEmpty').hidden=collected.length>0;
  eventCurrent.replaceChildren(eventRow(currentPlan(),true));
  for(const event of collected)eventList.append(eventRow(event));
}

function eventRow(event,current=false){
  const row=document.createElement(current?'div':'li');
  row.className='event-row';
  row.innerHTML=`<button type="button" class="event-info"><span class="event-title"></span><span class="event-detail"></span></button>
    <details class="event-menu" name="event-actions"><summary>⋯</summary>
      <div class="event-menu-actions">
        <button class="settings-row" data-action="edit" type="button">Редагувати назву</button>
        <button class="settings-row" data-action="duplicate" type="button">Дублювати</button>
        <button class="settings-row danger" data-action="delete" type="button">Видалити</button>
      </div>
    </details>`;
  const title=event.name.trim()||'Без назви';
  row.querySelector('.event-title').textContent=title;
  row.querySelector('.event-info').addEventListener('click',()=>current?goToPlan():switchEvent(event));
  const time=event.planMode==='deadline'?`До ${event.dlTime}`:
    event.planMode==='clock'?`Початок о ${event.startClock}`:`Початок через ${event.startDelay} хв`;
  const count=event.tasks.length;
  const total=event.tasks.reduce((sum,task)=>sum+task.mins,0);
  row.querySelector('.event-detail').textContent=`${time} · ${count} ${taskWord(count)} · ${total} хв`;
  if(current){row.querySelector('.event-menu').remove();return row;}
  row.querySelector('summary').setAttribute('aria-label',`Дії для події «${title}»`);
  const menu=row.querySelector('.event-menu');
  menu.querySelector('.event-menu-actions').addEventListener('click',click=>{
    const action=click.target.closest('button')?.dataset.action;
    if(!action)return;
    menu.open=false;
    menu.querySelector('summary').focus();
    if(action==='delete')deleteSavedEvent(event);
    else if(action==='duplicate')duplicateSavedEvent(event);
    else if(switchEvent(event))deadlineNameToggle.click();
  });
  return row;
}

document.addEventListener('click',event=>{
  const menu=eventList.querySelector('.event-menu[open]');
  if(menu&&!menu.contains(event.target))menu.open=false;
});
eventList.addEventListener('keydown',event=>{
  const menu=event.target.closest('.event-menu[open]');
  if(event.key==='Escape'&&menu){
    menu.open=false;
    menu.querySelector('summary').focus();
  }
});

document.getElementById('eventAdd').addEventListener('click',()=>switchEvent());

function saveCurrentPlan(){
  const record=archivedPlan(currentPlan());
  if(!record)return;
  const next=updateEventList(record);
  try{
    save({events:next,activeEventId:record.id,dlName:record.name});
  }catch{
    showToast('Не вдалося зберегти план');
    return;
  }
  events=next;
  activeEventId=record.id;
  dlName=record.name;
  closeDeadlineName();
  showToast('Поточну подію збережено');
}

function goToPlan(){
  const tab=document.querySelector('[data-tab="plan"]');
  switchTab('plan',tab);
  tab.focus({preventScroll:true});
}

function switchEvent(target){
  const next=target?{
    dlName:target.name,planMode:target.planMode,dlTime:target.dlTime,startClock:target.startClock,
    startDelay:target.startDelay,tasks:target.tasks.map(task=>({...task,id:task.id??uid()})),
    ...timelineFields(target)
  }:emptyPlan();
  const nextEvents=updateEventList(archivedPlan(currentPlan()));
  const nextId=target?.id??null;
  try{
    save({...next,events:nextEvents,activeEventId:nextId});
  }catch{
    goToPlan();
    showToast('Не вдалося зберегти поточний план. Спробуйте ще раз.');
    return false;
  }
  events=nextEvents;
  activeEventId=nextId;
  ({tasks,dlName,planMode,dlTime,startClock,startDelay,startAt,startTimestamp,
    deadlineTimestamp,tlOrder,tlCollapsed,groupNames}=next);
  tlSelected=null;
  actionHistory=[];
  updateUndoBtn();
  if(undoToastAction&&undoToastScope==='plan')hideUndoToast();
  exitSelMode();
  renderTaskList();
  applyPlanMode();
  updateDlTimeDisplay();
  closeDeadlineName();
  goToPlan();
  return true;
}

function duplicateSavedEvent(event){
  const copy={
    ...event,
    ...timelineFields(event),
    id:newEventId(),
    name:`${event.name.trim()||'Без назви'} (копія)`,
    tasks:event.tasks.map(task=>({...task}))
  };
  const next=[...events,copy];
  try{
    save({events:next});
  }catch{
    showToast('Не вдалося дублювати подію');
    return;
  }
  events=next;
  eventList.append(eventRow(copy));
  showToast('Копію події створено');
}

function trashEntry(event){
  if(!event)return null;
  return {event,expiresAt:new Date(Date.now()+trashRetentionDays*DAY_MS).toISOString()};
}

function unexpiredTrash(entries=trashedEvents){
  const now=Date.now();
  return entries.filter(entry=>Date.parse(entry.expiresAt)>now);
}

const trashRetention=document.getElementById('trashRetention');
const trashList=document.getElementById('trashList');
const trashSummary=document.querySelector('#trashSetting summary');

function refreshTrash(){
  const live=unexpiredTrash();
  clearTimeout(trashExpiryTimer);
  if(live.length!==trashedEvents.length){
    try{
      save({trashedEvents:live});
      trashedEvents=live;
    }catch{}
    const expiredDeletion=actionHistory.findLastIndex(snapshot=>snapshot.trashEntry&&!live.includes(snapshot.trashEntry));
    if(expiredDeletion!==-1){
      actionHistory.splice(0,expiredDeletion+1);
      updateUndoBtn();
    }
  }
  if(live.length){
    const nextExpiry=live.reduce((next,entry)=>Math.min(next,Date.parse(entry.expiresAt)),Infinity);
    trashExpiryTimer=setTimeout(refreshTrash,Math.min(nextExpiry-Date.now()+1,2147483647));
  }
  trashRetention.value=trashRetentionDays;
  document.getElementById('trashCount').textContent=live.length||'';
  document.getElementById('trashEmpty').hidden=live.length>0;
  const dateFormat=new Intl.DateTimeFormat('uk',{dateStyle:'medium',timeStyle:'short'});
  const rows=live.map(entry=>{
    const row=document.createElement('li');
    row.className='settings-row';
    const description=document.createElement('span');
    description.textContent=entry.event.name.trim()||'Без назви';
    const expiry=document.createElement('small');
    expiry.textContent='Зберігається до '+dateFormat.format(new Date(entry.expiresAt));
    description.append(expiry);
    const restore=document.createElement('button');
    restore.type='button';
    restore.className='trash-restore';
    restore.textContent='Відновити';
    restore.setAttribute('aria-label',`Відновити подію «${entry.event.name.trim()||'Без назви'}»`);
    restore.addEventListener('click',()=>restoreTrashedEvent(entry));
    row.append(description,restore);
    return row;
  });
  if(trashList.contains(document.activeElement))trashSummary.focus({preventScroll:true});
  trashList.replaceChildren(...rows);
}

trashRetention.addEventListener('change',()=>{
  const days=Number(trashRetention.value);
  if(!TRASH_RETENTION_OPTIONS.includes(days))return;
  try{
    save({trashRetentionDays:days});
    trashRetentionDays=days;
  }catch{
    trashRetention.value=trashRetentionDays;
    showToast('Не вдалося зберегти термін');
  }
});

function restoreTrashedEvent(entry,plan,position=events.length){
  const live=unexpiredTrash();
  if(!live.includes(entry)){
    refreshTrash();
    showToast('Події вже немає в кошику');
    return false;
  }
  const {event}=entry;
  const id=event.id===activeEventId||events.some(item=>item.id===event.id)?newEventId():event.id;
  const nextEvents=[...events];
  nextEvents.splice(position,0,{...event,id});
  const nextTrash=live.filter(item=>item!==entry);
  const nextPlan=plan?{...plan,activeEventId:id}:null;
  try{
    save({...nextPlan,events:nextEvents,trashedEvents:nextTrash});
  }catch{
    showToast('Не вдалося відновити подію');
    return false;
  }
  events=nextEvents;
  trashedEvents=nextTrash;
  actionHistory=actionHistory.filter(snapshot=>snapshot.trashEntry!==entry);
  if(nextPlan)restoreHistorySnapshot(nextPlan,true);
  else updateUndoBtn();
  refreshTrash();
  if(document.getElementById('panel-events').classList.contains('active'))renderEventLibrary();
  showToast('Подію відновлено');
  return true;
}

function undoActiveEventDeletion(snapshot){
  const {trashEntry:entry,...plan}=snapshot;
  if(!entry)return;
  const restoredIds=new Set(plan.tasks.map(task=>task.id));
  const addedTasks=tasks.filter(task=>!restoredIds.has(task.id));
  if(restoreTrashedEvent(entry,{...plan,tasks:[...plan.tasks,...addedTasks]}))hideUndoToast();
}

function deleteSavedEvent(event){
  const index=events.indexOf(event);
  const entry=trashEntry(event);
  const next=events.filter(item=>item!==event);
  const trash=[entry,...unexpiredTrash()];
  try{
    save({events:next,trashedEvents:trash});
  }catch{
    showToast('Не вдалося видалити подію');
    return;
  }
  events=next;
  trashedEvents=trash;
  refreshTrash();
  renderEventLibrary();
  showUndoToast('Подію переміщено в кошик',()=>restoreTrashedEvent(entry,null,index),5000);
  document.querySelector('#undoToast .undo-btn').focus({preventScroll:true});
}

function exportJSON(){
  const plan=currentPlan();
  const data={
    format:'timeplanner-backup',
    appId:'timeplanner',
    formatVersion:5,
    exportedAt:new Date().toISOString(),
    data:{
      event:{name:plan.name,time:dlTime},
      schedule:{planMode,startClock,startDelay,...timelineFields(plan)},
      tasks,presets,activeEventId,events:events.filter(event=>event.id!==activeEventId),
      trashedEvents:unexpiredTrash(),trashRetentionDays,
    },
  };
  const json=JSON.stringify(data,null,2);
  const blob=new Blob([json],{type:'application/json'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  const safeName=(dlName||'подія').replace(/[^\wа-яёіїє\s]/gi,'').trim().replace(/\s+/g,'_')||'подія';
  a.href=url;
  a.download=`${safeName}_${dlTime.replace(':','-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── EXPORT / IMPORT ──────────────────────────────────────────────
function triggerImport(){
  document.getElementById('importFileInput').value='';
  document.getElementById('importFileInput').click();
}

function validTimelineFields(schedule){
  const validMap=(map,type)=>map===undefined||map!==null&&typeof map==='object'&&!Array.isArray(map)&&
    Object.values(map).every(value=>typeof value===type);
  const validTimestamp=value=>value==null||Number.isFinite(value)&&Number.isFinite(new Date(value).getTime());
  return (schedule.startAt==null||Number.isInteger(schedule.startAt)&&schedule.startAt>=0&&schedule.startAt<1440)&&
    validTimestamp(schedule.startTimestamp)&&validTimestamp(schedule.deadlineTimestamp)&&
    (schedule.tlOrder===undefined||Array.isArray(schedule.tlOrder)&&schedule.tlOrder.every(color=>typeof color==='string'))&&
    validMap(schedule.tlCollapsed,'boolean')&&validMap(schedule.groupNames,'string');
}

function validSavedEvents(list){
  if(!Array.isArray(list))return false;
  const ids=new Set();
  return list.every(event=>{
    if(typeof event?.id!=='string'||!event.id||ids.has(event.id))return false;
    ids.add(event.id);
    return typeof event.name==='string'&&validTimelineFields(event)&&
      ['deadline','clock','delay'].includes(event.planMode)&&isClockTime(event.dlTime)&&
      (isClockTime(event.startClock)||event.startClock===''&&event.planMode!=='clock')&&
      Number.isInteger(event.startDelay)&&event.startDelay>=0&&event.startDelay<=1439&&
      Array.isArray(event.tasks)&&event.tasks.every(task=>
        typeof task?.name==='string'&&Number.isInteger(task.mins)&&task.mins>0&&typeof task.colorId==='string');
  });
}

function validTrash(list){
  return Array.isArray(list)&&list.every(entry=>
    typeof entry?.expiresAt==='string'&&Number.isFinite(Date.parse(entry.expiresAt))&&
    validSavedEvents([entry.event]));
}

function importJSON(e){
  const file=e.target.files[0];
  if(!file) return;
  const reader=new FileReader();
  reader.onload=ev=>{
    try{
      const backup=JSON.parse(ev.target.result);
      const modern=backup?.format==='timeplanner-backup'&&backup.appId==='timeplanner'&&[2,3,4,5].includes(backup.formatVersion);
      const legacy=backup?.version===1&&backup.format===undefined;
      const data=modern?backup.data:legacy?backup:null;
      const schedule=modern?data?.schedule:null;
      const importedEvents=modern&&backup.formatVersion>=3?data?.events:[];
      const importedActiveId=modern&&backup.formatVersion>=4?data?.activeEventId:null;
      const hasTrash=modern&&backup.formatVersion===5;
      const importedTrash=hasTrash?data?.trashedEvents:[];
      const taskList=list=>Array.isArray(list)&&list.every(task=>task&&typeof task==='object');
      if(!validSavedEvents(importedEvents)||!validTrash(importedTrash)||
        hasTrash&&!TRASH_RETENTION_OPTIONS.includes(data?.trashRetentionDays)||importedActiveId!=null&&
        (typeof importedActiveId!=='string'||!importedActiveId||importedEvents.some(event=>event.id===importedActiveId))||
        !taskList(data?.tasks)||data.presets!=null&&(!Array.isArray(data.presets)||
        !data.presets.every(preset=>typeof preset?.name==='string'&&taskList(preset.tasks??[])))||
        modern&&(!['deadline','clock','delay'].includes(schedule?.planMode)||!isClockTime(data.event?.time)||
        schedule.planMode==='clock'&&!isClockTime(schedule.startClock)||
        !Number.isInteger(schedule.startDelay)||schedule.startDelay<0||schedule.startDelay>1439||
        !Array.isArray(schedule.tlOrder)||!validTimelineFields(schedule))){
        showToast('Невірний формат файлу');return;
      }
      const next={
        activeEventId:null,
        dlName:typeof data.event?.name==='string'?data.event.name:'',
        dlTime:isClockTime(data.event?.time)?data.event.time:'18:00',
        planMode:schedule?.planMode??'deadline',
        startClock:isClockTime(schedule?.startClock)?schedule.startClock:'',
        startDelay:schedule?.startDelay??5,
        ...timelineFields(schedule??{}),
        tasks:data.tasks.map(task=>({
          id:uid(),
          name:typeof task.name==='string'?task.name:'',
          mins:Number.isInteger(task.mins)&&task.mins>0?task.mins:15,
          colorId:typeof task.colorId==='string'?task.colorId:'c5',
        })),
        presets:[...presets],
        events:[...events],
        trashedEvents:unexpiredTrash(),
        trashRetentionDays:hasTrash?data.trashRetentionDays:trashRetentionDays,
      };
      for(const entry of unexpiredTrash(importedTrash)){
        if(!next.trashedEvents.some(item=>item.expiresAt===entry.expiresAt&&
          item.event.id===entry.event.id&&eventMatchesPlan(item.event,entry.event)))next.trashedEvents.push(entry);
      }
      next.trashedEvents.sort((a,b)=>Date.parse(b.expiresAt)-Date.parse(a.expiresAt));
      if(schedule?.startAt===undefined&&next.startTimestamp!==null)next.startAt=localMinutes(next.startTimestamp);
      for(const preset of data.presets??[]){
        if(!next.presets.some(item=>item.name===preset.name)){
          next.presets.push({id:uid(),name:preset.name,tasks:(preset.tasks||[]).map(task=>({
            id:uid(),name:task.name||'',mins:task.mins||15,colorId:task.colorId||'c5',
          }))});
        }
      }
      const incoming=[...importedEvents];
      if(importedActiveId){
        incoming.push({
          id:importedActiveId,name:next.dlName,planMode:next.planMode,dlTime:next.dlTime,
          startClock:next.startClock,startDelay:next.startDelay,tasks:next.tasks,...timelineFields(next)
        });
      }
      for(const event of incoming){
        let id=event.id;
        let existing=next.events.find(item=>item.id===id);
        let suffix=2;
        while(existing&&!eventMatchesPlan(existing,event)){
          do{id=event.id+'-'+suffix++}while(incoming.some(item=>item.id===id));
          existing=next.events.find(item=>item.id===id);
        }
        if(!existing)next.events.push({...event,id});
        if(event.id===importedActiveId)next.activeEventId=id;
      }
      if((tasks.length||currentPlan().name)&&
        !confirm('Імпорт замінить поточний план. Щоб зробити резервну копію, скасуйте імпорт і виберіть «Експорт JSON». Продовжити?'))return;
      save(next);
      pushHistory();
      hideUndoToast();
      timelineShift=null;
      resetTimelineState();
      ({activeEventId,dlName,dlTime,planMode,startClock,startDelay,startTimestamp,deadlineTimestamp,
        startAt,tlOrder,tlCollapsed,groupNames,tasks,presets,events,trashedEvents,trashRetentionDays}=next);
      refreshTrash();
      renderTaskList();
      applyPlanMode();
      updateDlTimeDisplay();
      renderEventLibrary();
      if(tlTickInterval)renderTimeline();
      closeDeadlineName();
      updateUndoBtn();
      showToast(`Імпортовано: ${dlName||'подія'}`);
    }catch(err){
      showToast('Помилка читання файлу');
    }
  };
  reader.readAsText(file);
}
// ── MOBILE BACK ──────────────────────────────────────────────────
function setupMobileBack(){
  const mobile=matchMedia('(max-width: 899px), (pointer: coarse)');
  const session=uid();
  const entries=[];
  let index=0, guard=false, rewinding=false;

  function layers(){
    const items=[];
    const add=(id,close)=>items.push({id,close});
    const tab=document.querySelector('.tab.active').dataset.tab;
    if(tab==='plan'&&settingsScreen.hidden){
      if(!deadlineNameForm.hidden)add('name',closeDeadlineName);
      if(selMode)add('selection',exitSelMode);
    }
    if(timelineShift)add('shift',()=>document.querySelector('.tl-cap')?.dispatchEvent(new Event('cancelshift')));
    const menuScope=!settingsScreen.hidden?'#settingsScreen':tab==='events'?'#eventList':null;
    for(const menu of menuScope?document.querySelectorAll(menuScope+' details[open]'):[]){
      add(menu,()=>{menu.open=false;menu.querySelector('summary').focus({preventScroll:true});});
    }
    for(const [id,close] of [
      ['timePickerSheet',closeTimePicker],['presetsSheet',closePresetsSheet],
      ['presetEditSheet',closePresetEdit],['colorSheet',closeColorSheet],
    ]){
      if(document.getElementById(id).classList.contains('open'))add(id,close);
    }
    for(const dialog of document.querySelectorAll('dialog[open]'))add(dialog.id,()=>dialog.close('cancel'));
    return items;
  }

  function current(){
    const tab=document.querySelector('.tab.active').dataset.tab;
    return {tab,settings:!settingsScreen.hidden,layers:layers().map(layer=>layer.id)};
  }

  function sameScreen(a,b){
    return a.tab===b.tab&&a.settings===b.settings;
  }

  function sameView(a,b){
    return sameScreen(a,b)&&a.layers.length===b.layers.length&&a.layers.every((id,i)=>id===b.layers[i]);
  }

  function state(position){
    return {timeplannerBack:session,position};
  }

  function addEntry(view){
    entries.splice(index+1,entries.length,view);
    history.pushState(state(++index),'');
  }

  function start(activated=false){
    if(!mobile.matches||guard)return;
    // Reserve a same-document step beneath the app's first screen.
    const alreadyGuarded=Boolean(history.state?.timeplannerBack);
    if(!activated&&!alreadyGuarded)return;
    const view=current();
    entries[1]=entries[1]??view;
    index=1;
    guard=true;
    if(alreadyGuarded)history.replaceState(state(1),'');
    else{
      history.replaceState(state(0),'');
      history.pushState(state(1),'');
    }
    record();
  }

  function record(){
    if(!guard||!mobile.matches||rewinding)return;
    const view=current();
    const previous=entries[index];
    if(sameView(view,previous))return;

    const fromAddOptions=sameScreen(view,previous)&&previous.layers.at(-1)==='addTaskDialog'&&
      ['presetsSheet','colorSheet'].includes(view.layers.at(-1));
    let ancestor=index;
    if(!fromAddOptions){
      // Consume layers already closed by an in-app button before recording a new destination.
      while(ancestor>1){
        const entry=entries[ancestor];
        if(!entry.layers.length||sameScreen(entry,view)&&entry.layers.every((id,i)=>id===view.layers[i]))break;
        ancestor--;
      }
    }
    if(previous.settings&&!view.settings&&ancestor>1&&sameView(entries[ancestor-1],view))ancestor--;
    if(ancestor<index){
      rewinding=true;
      history.go(ancestor-index);
    }else addEntry(view);
  }

  function restore(view){
    for(const layer of layers().reverse()){
      if(!view.layers.includes(layer.id))layer.close();
    }
    if(!sameScreen(current(),view)){
      switchTab(view.tab,document.querySelector(`[data-tab="${view.tab}"]`));
      if(view.settings)openSettings();
    }
    if(view.layers.includes('addTaskDialog')&&!addTaskDialog.open)addTaskDialog.showModal();
  }

  const observer=new MutationObserver(record);
  for(const element of [settingsScreen,deadlineNameForm,
    document.querySelector('.tabs'),eventList,document.getElementById('tlGroups'),document.getElementById('selBar'),
    ...document.querySelectorAll('.sheet-overlay, dialog')]){
    observer.observe(element,{subtree:true,childList:true,attributes:true,attributeFilter:['class','hidden','open','inert']});
  }

  entries[1]=current();
  // Wait for a real interaction so browsers count the first history entry as user initiated.
  for(const type of ['pointerup','keydown','click']){
    document.addEventListener(type,event=>{if(event.isTrusted)start(true);},{capture:true});
  }
  start();

  window.addEventListener('popstate',event=>{
    if(!guard||!mobile.matches)return;
    const position=event.state?.timeplannerBack===session?event.state.position:0;
    if(!position){
      index=1;
      restore(entries[1]);
      history.pushState(state(1),'');
      return;
    }
    index=position;
    if(rewinding){
      rewinding=false;
      const view=current();
      if(!sameView(view,entries[index]))addEntry(view);
      return;
    }
    restore(entries[index]);
    // Forward to an old confirmation restores its screen without reviving the action.
    entries[index]=current();
  });
}

setupTaskDrag();
setupPressActions(planTimeButton,()=>{
  if(planMode==='deadline')openTimePicker();
  else openPlanMode();
},()=>openPlanMode());

const addTaskButton=document.getElementById('addTaskButton');
const addTaskDialog=document.getElementById('addTaskDialog');
setupPressActions(addTaskButton,()=>addTask(),()=>{
  if(!selMode&&!addTaskDialog.open)addTaskDialog.showModal();
});
document.getElementById('addFromPreset').addEventListener('click',()=>{
  addTaskDialog.close();
  openPresets('pick');
});
document.getElementById('addWithColor').addEventListener('click',()=>{
  addTaskDialog.close();
  openColorSheet('add');
  document.querySelector('#colorGrid .color-swatch')?.focus();
});
load();refreshTrash();applyTheme();applyNumbering();applyPlanMode();renderTaskList();
updateDlTimeDisplay();
closeDeadlineName();
setInterval(updateStartModePreview,10000);
if(tasks.length&&tlOrder.length){
  switchTab('tl',document.querySelector('[data-tab="tl"]'));
}

setupMobileBack();
setupTabSwipe();

// Block browser text selection everywhere except inputs
document.addEventListener('selectstart', e=>{
  if(!e.target.matches('input,textarea')) e.preventDefault();
});
document.addEventListener('contextmenu', e=>{
  if(!e.target.matches('input,textarea')) e.preventDefault();
});
