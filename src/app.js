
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
function buttonAccentTextColor(hex){
  const [r,g,b]=hex.slice(1).match(/../g).map(channel=>{
    const srgb=parseInt(channel,16)/255;
    return srgb<=.04045?srgb/12.92:((srgb+.055)/1.055)**2.4;
  });
  const luminance=.2126*r+.7152*g+.0722*b;
  return (luminance+.05)/.05>=1.05/(luminance+.05)?'#000':'#fff';
}

// ── STATE ────────────────────────────────────────────────────────
// task: {id, name, mins, colorId}
let tasks=[], presets=[], dlTime='18:00', dlName='', planMode='deadline', startAt=null, startImmediately=false;
let defaultColorId='c5'; // yellow
let selMode=false, selectedIds=new Set();
let tlOrder=[], tlCollapsed={}, tlSelected=null, tlDragSrc=null, groupNames={};

function uid(){return Math.random().toString(36).slice(2,8)}
function createBlankTask(previous){
  return {id:uid(),name:'',mins:15,colorId:previous?.colorId||defaultColorId};
}

// ── PERSIST ──────────────────────────────────────────────────────
function save(){
  localStorage.setItem('kmt6',JSON.stringify({tasks,presets,dlTime,dlName,planMode,startAt,startImmediately,defaultColorId,tlOrder,tlCollapsed,groupNames}));
}
function load(){
  try{
    const d=JSON.parse(localStorage.getItem('kmt6')||'{}');
    tasks=d.tasks||[];presets=d.presets||defPresets();
    dlTime=d.dlTime||'18:00';dlName=d.dlName||'';
    planMode=d.planMode==='start'?'start':'deadline';
    startAt=Number.isInteger(d.startAt)?d.startAt:null;
    startImmediately=Boolean(d.startImmediately);
    defaultColorId=d.defaultColorId||'c5';
    tlOrder=d.tlOrder||[];tlCollapsed=d.tlCollapsed||{};
    groupNames=d.groupNames||{};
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
  manualThemeToggle.checked=manualDark;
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
  const root=document.documentElement;
  root.style.setProperty('--button-accent',color.hex);
  root.style.setProperty('--on-button-accent',buttonAccentTextColor(color.hex));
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
function applyNumbering(){
  const chk=document.getElementById('ddNumCheck');
  if(chk) chk.textContent=showTaskNum?'✓':'';
  document.getElementById('taskListInner')?.classList.toggle('show-num',showTaskNum);
}
function toggleNumbering(){
  showTaskNum=!showTaskNum;
  localStorage.setItem('kmt6_num',showTaskNum?'1':'0');
  applyNumbering();
}

// ── DURATION DETECTION ──────────────────────────────────────────
let recognizeBareMinutes=localStorage.getItem('kmt6_bare_minutes')==='1';
const bareMinutesSetting=document.getElementById('bareMinutesSetting');

function applyBareMinutesSetting(){
  bareMinutesSetting.setAttribute('aria-pressed',String(recognizeBareMinutes));
  document.getElementById('bareMinutesCheck').textContent=recognizeBareMinutes?'✓':'';
}
function toggleBareMinutes(){
  recognizeBareMinutes=!recognizeBareMinutes;
  localStorage.setItem('kmt6_bare_minutes',recognizeBareMinutes?'1':'0');
  applyBareMinutesSetting();
}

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
  settingsScreen.hidden=false;
  appShell.classList.add('show-settings');
  settingsScreen.scrollTop=0;
  document.getElementById('settingsTitle').focus({preventScroll:true});
}
function closeSettings(){
  if(settingsScreen.hidden)return;
  settingsScreen.hidden=true;
  appShell.classList.remove('show-settings');
  document.getElementById('menuBtn').focus({preventScroll:true});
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
  document.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.panel').forEach(p=>p.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('panel-'+tab).classList.add('active');
  if(tab==='tl'){
    renderTimeline();
    if(tlTickInterval)clearInterval(tlTickInterval);
    tlTickInterval=setInterval(renderTimeline,30000);
  } else if(tlTickInterval){
    clearInterval(tlTickInterval);
    tlTickInterval=null;
  }
  document.getElementById('scrollArea').scrollTop=0;
}

// ── TIME UTILS ───────────────────────────────────────────────────
const t2m=t=>{const[h,m]=t.split(':').map(Number);return h*60+m};
const m2t=m=>{m=((m%1440)+1440)%1440;return`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`};
const fmtM=m=>m<60?`${m}хв`:m%60?`${Math.floor(m/60)}г ${m%60}хв`:`${Math.floor(m/60)}год`;
function taskWord(n){
  const n10=n%10,n100=n%100;
  if(n100>=11&&n100<=14)return'задач';
  if(n10===1)return'задача';
  if(n10>=2&&n10<=4)return'задачі';
  return'задач';
}

function updateTotalLabel(){
  const m=tasks.reduce((s,t)=>s+t.mins,0);
  document.getElementById('totalLabel').textContent=m?` · ${fmtM(m)}`:'';
  updateStartModePreview();
}

const planTimeButton=document.getElementById('dlTimeBtn');
function togglePlanMode(){
  planMode=planMode==='start'?'deadline':'start';
  save();applyPlanMode();
}
function setStartImmediately(checked){
  startImmediately=checked;
  save();applyPlanMode();
}
function applyPlanMode(){
  const starting=planMode==='start';
  document.getElementById('deadlinePlan').hidden=starting;
  document.getElementById('dlTimeDisplay').hidden=starting;
  document.getElementById('startPlan').hidden=!starting;
  document.getElementById('startModeTime').hidden=!starting;
  document.getElementById('planModeSetting').textContent=starting?'Від старту':'До події';
  document.getElementById('startNowCheck').checked=startImmediately;
  updateStartModePreview();
}
function updateStartModePreview(){
  const buffer=startImmediately?1:5;
  const start=startAt??nowMin()+buffer;
  const total=tasks.reduce((sum,task)=>sum+task.mins,0);
  const startTime=document.getElementById('startModeTime');
  startTime.textContent=m2t(start);
  document.getElementById('startModeFinish').textContent=(total?'Фініш о '+m2t(start+total):'Від старту');
  const description=planMode==='start'
    ?'Старт о '+startTime.textContent+'. Змінити затримку старту'
    :'Час події '+dlTime+'. Встановити час';
  planTimeButton.setAttribute('aria-label',description+'. Довге натискання змінює режим');
}

function setupPlanTimeButton(){
  let press=null, suppressClick=false;
  function cancelPress(event){
    if(event&&event.pointerId!==press?.id)return;
    clearTimeout(press?.timer);
    press=null;
  }
  planTimeButton.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    suppressClick=false;
    const timer=setTimeout(()=>{
      suppressClick=true;
      planTimeButton.setPointerCapture(event.pointerId);
      togglePlanMode();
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
  planTimeButton.addEventListener('contextmenu',event=>event.preventDefault());
  planTimeButton.addEventListener('click',event=>{
    if(event.detail&&suppressClick){suppressClick=false;return;}
    if(planMode==='deadline')openTimePicker();
    else setStartImmediately(!startImmediately);
  });
  planTimeButton.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||!event.shiftKey)return;
    event.preventDefault();
    if(!event.repeat)togglePlanMode();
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
  bar.hidden=!selMode;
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
    const candidates=[...list.children].filter(row=>!selectedIds.has(row.dataset.tid));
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
    const sources=[...list.children].filter(item=>selectedIds.has(item.dataset.tid));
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

  function finish(commit){
    if(!gesture)return;
    const {timer,preview,frame,sources,indicator,before,canDrop}=gesture;
    gesture=null;
    clearTimeout(timer);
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
    if(!selMode&&(event.target.closest('button,input')||
        event.target.matches('textarea')&&event.target===document.activeElement))return;
    const id=row.dataset.tid;
    const rect=row.getBoundingClientRect();
    gesture={row,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,
      offsetX:event.clientX-rect.left,offsetY:event.clientY-rect.top,armed:selectedIds.has(id)};
    if(!gesture.armed)gesture.timer=setTimeout(()=>{
      suppressClick=true;
      gesture.armed=true;
      if(!row.isConnected)return;
      row.setPointerCapture(event.pointerId);
      enterSelMode(id);
    },450);
  });
  // A long press can arm a touch that began while the row was scrollable.
  list.addEventListener('touchmove',event=>{
    if(gesture?.armed&&event.cancelable)event.preventDefault();
  },{passive:false});
  window.addEventListener('pointermove',event=>{
    if(gesture?.pointerId!==event.pointerId)return;
    if(gesture.preview){
      gesture.x=event.clientX;
      gesture.y=event.clientY;
      return;
    }
    if(Math.hypot(event.clientX-gesture.startX,event.clientY-gesture.startY)<8)return;
    clearTimeout(gesture.timer);
    if(!gesture.armed)return;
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
    finish(true);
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
let colorSheetMode=''; // 'bulk' | 'default' | taskId

function openColorSheet(mode){
  colorSheetMode=mode;
  document.getElementById('newColorPill').hidden=mode==='default';
  const title=mode==='bulk'?'Колір для вибраних':mode==='default'?'Колір першої задачі':'Колір задачі';
  document.getElementById('sheetTitle').textContent=title;
  const grid=document.getElementById('colorGrid');
  grid.innerHTML='';
  COLORS.forEach(c=>{
    const opt=document.createElement('div');opt.className='color-option';
    const currentId=mode==='default'?defaultColorId:mode==='bulk'?null:tasks.find(t=>t.id===mode)?.colorId;
    opt.innerHTML=`<div class="color-swatch${c.id===currentId?' sel':''}" style="background:${c.hex}" data-cid="${c.id}"></div><div class="color-name">${c.name}</div>`;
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
  if(colorSheetMode==='default'){
    defaultColorId=cid;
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
  document.getElementById('newColorDot').style.background=cHex(defaultColorId);
  document.getElementById('newColorName').textContent=cName(defaultColorId);
}

// ── ACTION HISTORY (up to 5 steps) ───────────────────────────────
let actionHistory=[]; // array of {tasks, dlTime, dlName} snapshots, newest last
const MAX_HISTORY=5;

function pushHistory(){
  actionHistory.push({
    tasks:JSON.parse(JSON.stringify(tasks)),
    dlTime,dlName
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

function undoAction(){
  if(!actionHistory.length) return;
  const snap=actionHistory.pop();
  tasks=snap.tasks; dlTime=snap.dlTime; dlName=snap.dlName;
  save(); renderTaskList(); updateTotalLabel();
  updateDlTimeDisplay();
  document.getElementById('dlName').value=dlName;
  updateUndoBtn();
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
  tlOrder=[];tlCollapsed={};tlSelected=null;startAt=null;
  document.querySelectorAll('.tl-name-inp').forEach(input=>{input.value=''});
}

function clearEvent(){
  if(!confirm('Очистити подію і всі задачі?')) return;
  pushHistory();
  tasks=[]; dlTime='18:00'; dlName='';
  resetTimelineState();
  save(); exitSelMode(); renderTaskList();
  updateDlTimeDisplay();
  document.getElementById('dlName').value='';
  renderEmptyTimeline('Подію очищено');
  closeSettings();
  showToast('Подію очищено');
}

// ── SORT BY COLOR ─────────────────────────────────────────────────
function sortByColor(){
  pushHistory();
  // preserve color order of first appearance
  const colorOrder=[];
  tasks.forEach(t=>{ if(!colorOrder.includes(t.colorId)) colorOrder.push(t.colorId); });
  tasks.sort((a,b)=>colorOrder.indexOf(a.colorId)-colorOrder.indexOf(b.colorId));
  save(); renderTaskList();
  closeSettings();
  showToast('Задачі відсортовано по кольору');
}

// ── DELETE WITH UNDO (kept for single/bulk delete toast) ─────────
let undoTimer=null;

function deleteTasksWithUndo(ids){
  pushHistory();
  const count=ids.length;
  tasks=tasks.filter(t=>!ids.includes(t.id));
  save();renderTaskList();updateTotalLabel();
  exitSelMode();
  clearTimeout(undoTimer);
  showUndoToast(count===1?'Задачу видалено':`${count} задач видалено`);
  undoTimer=setTimeout(()=>{hideUndoToast()},3200);
}

function bulkDelete(){
  deleteTasksWithUndo([...selectedIds]);
}

function undoDelete(){
  clearTimeout(undoTimer);
  undoAction();
  hideUndoToast();
}

// ── RENDER TASK LIST ─────────────────────────────────────────────
function renderTaskList(){
  const inner=document.getElementById('taskListInner');
  inner.innerHTML='';
  tasks.forEach((t,i)=>inner.appendChild(makeTaskRow(t,i)));
  updateTotalLabel();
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

  // name — textarea for multiline (max 3 lines visually, then fades out)
  const inp=document.createElement('textarea');inp.className='task-name-inp';inp.autocomplete='off';
  inp.placeholder='Задача...';inp.value=t.name;
  inp.rows=1;
  const nameWrapRef=document.createElement('div');nameWrapRef.className='task-name-wrap';
  nameWrapRef.appendChild(inp);
  const LINE_H=16*1.32;
  const PAD_V=16; // 8px top + 8px bottom padding
  const MAX_LINES=3;
  const MAX_H=Math.round(LINE_H*MAX_LINES+PAD_V);
  function autoResize(){
    inp.style.height='auto';
    const full=inp.scrollHeight;
    inp.style.height=Math.min(full, MAX_H)+'px';
    const isClamped=full>MAX_H+1;
    inp.classList.toggle('clamped', isClamped);
    nameWrapRef.classList.toggle('clamped', isClamped);
  }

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
      save();updateTotalLabel();autoResize();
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

  inp.addEventListener('input',e=>{t.name=e.target.value;save();autoResize();checkDurHint()});
  inp.addEventListener('blur',()=>{ setTimeout(removeDurHint,150); });
  requestAnimationFrame(autoResize);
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
            if(rows[i+1])rows[i+1].querySelector('.task-name-inp')?.focus();
          },20);
        },120);
        return;
      }
      const newT=createBlankTask(t);
      tasks.splice(i+1,0,newT);save();renderTaskList();
      setTimeout(()=>{
        const rows=document.querySelectorAll('.task-row');
        if(rows[i+1])rows[i+1].querySelector('.task-name-inp')?.focus();
      },20);
    }
    if(e.key==='Backspace'&&inp.value===''&&tasks.length>1){
      e.preventDefault();
      tasks.splice(i,1);save();renderTaskList();
      setTimeout(()=>{
        const rows=document.querySelectorAll('.task-row');
        if(rows[i-1])rows[i-1].querySelector('.task-name-inp')?.focus();
      },20);
    }
  });
  inp.addEventListener('focus',()=>{
    setTimeout(()=>inp.scrollIntoView({behavior:'smooth',block:'center'}),320);
  });

  // duration wrapper (for hint positioning)
  const durWrapContainer=document.createElement('div');
  durWrapContainer.style.cssText='position:relative;flex-shrink:0';
  const durationButton=document.createElement('button');
  durationButton.type='button';
  durationButton.className='duration-button';
  const refreshDuration=()=>{durationButton.textContent=fmtM(t.mins);};
  refreshDuration();
  const dur=makeDurWrap(t,'mins',()=>{refreshDuration();save();updateTotalLabel();});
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
function addTask(){
  if(selMode)return;
  tasks.push(createBlankTask(tasks.at(-1)));
  save();renderTaskList();
  setTimeout(()=>{
    const rows=document.querySelectorAll('.task-row');
    if(rows.length)rows[rows.length-1].querySelector('.task-name-inp')?.focus();
  },20);
}

// ── CLEAR ALL ────────────────────────────────────────────────────
function clearAll(){
  if(!confirm('Очистити всі задачі?'))return;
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
    info.innerHTML=`<div class="preset-name">${p.name}</div><div style="display:flex;gap:4px;align-items:center;margin-top:5px">${dots}<span class="preset-meta" style="margin-left:4px">${p.tasks.length} задач · ${fmtM(tot)}</span></div>`;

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
    saveBtn.textContent='＋ Зберегти поточні задачі як пресет';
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
    inp.placeholder='Задача...';inp.value=t.name;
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
      if(presetEditTasks.length<=1){showToast('Має бути хоча б одна задача');return}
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
  if(namedTasks.length!==tasks.length){
    pushHistory();
    tasks=namedTasks;
    renderTaskList();
    if(!tasks.length){
      tlOrder=[];tlCollapsed={};tlSelected=null;
      save();
      renderEmptyTimeline();
    }
  }
  if(!tasks.length){showToast('Спочатку додай задачі з назвами');return;}
  if(planMode==='deadline')dlName=document.getElementById('dlName').value.trim()||'Подія';
  else startAt=nowMin()+(startImmediately?1:5);
  const seen=[];tasks.forEach(t=>{if(!seen.includes(t.colorId))seen.push(t.colorId)});
  tlOrder=seen;tlCollapsed={};tlSelected=null;save();
  switchTab('tl',document.querySelector('[data-tab="tl"]'));
}

// ── RENDER TIMELINE ──────────────────────────────────────────────
function nowMin(){const d=new Date();return d.getHours()*60+d.getMinutes()}
// distance forward from a to b on a 24h wraparound clock (0..1439)
function fwdDiff(a,b){return ((b-a)%1440+1440)%1440}

function renderEmptyTimeline(message='Додай задачі, щоб побудувати таймлайн'){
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

function renderTimeline(){
  const dlM=t2m(dlTime);
  const total=tasks.reduce((s,t)=>s+t.mins,0);
  if(!tasks.length){renderEmptyTimeline();return}
  const nowM=nowMin();
  const startM=planMode==='start'?(startAt??nowM+5):dlM-total;
  const endM=planMode==='start'?startM+total:dlM;
  const endName=planMode==='start'?'Завершення задач':dlName;

  document.getElementById('tlStart').textContent=m2t(startM);
  document.getElementById('tlStartLabel').textContent=planMode==='start'?`Старт через ${startImmediately?1:5} хв`:'Починати о';
  document.getElementById('tlEndLabel').textContent=planMode==='start'?'Завершиш о':'Дедлайн';
  document.getElementById('tlEndTime').textContent=m2t(endM);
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
  container.innerHTML='';

  // figure out which task (if any) is happening right now, walking the full sequence
  let activeTaskId=null;
  {
    let walk=startM;
    for(const cid of tlOrder){
      const gtasks=tasks.filter(t=>t.colorId===cid);
      for(const t of gtasks){
        const tStart=walk,tEnd=walk+t.mins;
        if(total>0&&fwdDiff(startM,nowM)>=fwdDiff(startM,tStart)&&fwdDiff(startM,nowM)<fwdDiff(startM,tEnd)){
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
      const elapsed=fwdDiff(startM,nowM);
      if(elapsed<0||nowM===startM){
        // shouldn't happen due to wraparound, kept for safety
      }
      if(fwdDiff(startM,nowM)<total){
        if(activeTaskId){
          const at=tasks.find(t=>t.id===activeTaskId);
          banner.innerHTML=`<span class="tl-now-dot"></span>Зараз: ${escH(at?.name)||'Задача'}`;
          banner.classList.add('show');
        }
      } else {
        // either before start (haven't reached startM yet today) or already past deadline
        const toStart=fwdDiff(nowM,startM);
        const sinceEnd=fwdDiff(endM,nowM);
        if(toStart<=720){
          banner.innerHTML=`<span class="tl-now-dot"></span>Почати о ${m2t(startM)} · через ${fmtM(toStart)}`;
          banner.classList.add('show','waiting');
        } else if(sinceEnd<=720){
          banner.innerHTML=`<span class="tl-now-dot"></span>${planMode==='start'?'Усі задачі завершені':'Час вийшов'}`;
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
      const elapsed=showProgress?fwdDiff(tStart,nowM):0;
      const nextIsNow=g.tasks[idx+1]&&g.tasks[idx+1].id===activeTaskId;
      return `<div class="tl-task-row${active?' tl-now':''}${showProgress?' has-progress':''}${nextIsNow?' before-now':''}">
        <span class="tl-task-start">${m2t(tStart)}</span>
        <span class="tl-task-name">${escH(t.name)||'Задача'}</span>
        <span class="tl-task-dur">${fmtM(t.mins)}</span>
        ${showProgress?`<div class="tl-task-progress">
          <progress aria-label="Минуло часу" max="${t.mins}" value="${elapsed}"></progress>
          <span>Ще ${fmtM(t.mins-elapsed)}</span>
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
          <div class="tl-time">${m2t(gStart)}</div>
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

    grpEl.appendChild(blk);container.appendChild(grpEl);

    if(!isCol){
      const tasksEl=blk.querySelector('.tl-tasks');
      const wrapEl=blk.querySelector('.tl-tasks-wrap');
      if(tasksEl&&wrapEl&&tasksEl.scrollHeight>tasksEl.clientHeight+1){
        wrapEl.classList.add('clipped');
      }
    }

    cur+=gTot;
  });

  const cap=document.createElement('div');cap.className='tl-cap';
  const capLabel=planMode==='start'?'Завершення':'Дедлайн';
  cap.innerHTML=`<div><div class="tl-cap-time">${m2t(endM)}</div><div class="tl-cap-lbl">${capLabel}</div></div><div class="tl-cap-name">${escH(endName)}</div>`;
  container.appendChild(cap);
}

// ── UTILS ────────────────────────────────────────────────────────
function escH(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function showToast(msg){const t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}
function showUndoToast(msg){
  hideUndoToast();
  document.getElementById('undoMsg').textContent=msg;
  document.getElementById('undoToast').classList.add('show');
  const ring=document.getElementById('undoRing');
  ring.classList.remove('animating');
  ring.style.strokeDashoffset='0';
  void ring.getBoundingClientRect();
  ring.classList.add('animating');
  ring.style.strokeDashoffset='88';
}
function hideUndoToast(){
  document.getElementById('undoToast').classList.remove('show');
  const ring=document.getElementById('undoRing');
  ring.classList.remove('animating');
  ring.style.strokeDashoffset='0';
}

document.getElementById('dlName').addEventListener('input',e=>{dlName=e.target.value;save()});

// ── CUSTOM TIME PICKER ────────────────────────────────────────────
function updateDlTimeDisplay(){
  document.getElementById('dlTimeDisplay').textContent=dlTime;
  updateStartModePreview();
}

function openTimePicker(){
  const [h,m]=dlTime.split(':').map(Number);
  buildDrum('tpHours', 0, 23, h);
  // minutes: 0,5,10,...55
  buildDrumMins(m);
  // prefill manual inputs
  document.getElementById('tpHInp').value=String(h).padStart(2,'0');
  document.getElementById('tpMInp').value=String(Math.round(m/5)*5%60).toString().padStart(2,'0');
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
  drum.addEventListener('scroll',()=>{
    updateDrumHighlight(drum);
    syncManualFromDrums();
  },{passive:true});
}

function buildDrumMins(selectedMin){
  const drum=document.getElementById('tpMins');
  drum.innerHTML='';
  const steps=[0,5,10,15,20,25,30,35,40,45,50,55];
  steps.forEach(v=>{
    const item=document.createElement('div');
    item.className='tp-item';
    item.textContent=String(v).padStart(2,'0');
    item.dataset.val=v;
    drum.appendChild(item);
  });
  // find closest step
  const closest=steps.reduce((a,b)=>Math.abs(b-selectedMin)<Math.abs(a-selectedMin)?b:a,0);
  const idx=steps.indexOf(closest);
  requestAnimationFrame(()=>{
    drum.scrollTop=idx*44;
    updateDrumHighlight(drum);
  });
  drum.addEventListener('scroll',()=>{
    updateDrumHighlight(drum);
    syncManualFromDrums();
  },{passive:true});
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

function syncManualFromDrums(){
  const h=getSelectedVal('tpHours');
  const m=getSelectedVal('tpMins');
  document.getElementById('tpHInp').value=String(h).padStart(2,'0');
  document.getElementById('tpMInp').value=String(m).padStart(2,'0');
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

  // minutes: snap to nearest 5
  const snapMinutes=()=>Math.round(Math.min(59,Math.max(0,parseInt(mInp.value)||0))/5)*5%60;
  mInp.oninput=()=>{
    mInp.value=mInp.value.replace(/\D/g,'').slice(-2);
    if(mInp.value.length===2)scrollDrumTo('tpMins',snapMinutes());
  };
  mInp.onblur=()=>{
    const minutes=snapMinutes();
    mInp.value=String(minutes).padStart(2,'0');
    scrollDrumTo('tpMins',minutes);
  };
  mInp.onkeydown=event=>{
    if(event.key!=='Enter'||event.isComposing)return;
    event.preventDefault();
    confirmTimePicker(snapMinutes());
  };
  mInp.onfocus=()=>mInp.select();
}

function confirmTimePicker(m=getSelectedVal('tpMins')){
  const h=getSelectedVal('tpHours');
  dlTime=`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
  save();updateDlTimeDisplay();
  closeTimePicker();
  document.getElementById('dlTimeBtn').focus({preventScroll:true});
}

function closeTimePicker(e){
  if(!e||e.target===document.getElementById('timePickerSheet'))
    document.getElementById('timePickerSheet').classList.remove('open');
}

function undoLastDeletion(){
  if(presetUndoStack) undoPresetDelete();
  else undoDelete();
}

let presetUndoStack=null, presetUndoTimer=null;

function deletePresetWithUndo(p){
  presetUndoStack=JSON.parse(JSON.stringify(p));
  presets=presets.filter(x=>x.id!==p.id);
  save();renderPresetList();
  clearTimeout(presetUndoTimer);
  showUndoToast(`Пресет «${p.name}» видалено`);
  presetUndoTimer=setTimeout(()=>{presetUndoStack=null;hideUndoToast()},3200);
}

function undoPresetDelete(){
  if(!presetUndoStack) return;
  clearTimeout(presetUndoTimer);
  presets.push(presetUndoStack);
  presetUndoStack=null;
  save();renderPresetList();
  hideUndoToast();
  showToast('Пресет відновлено');
}
function exportJSON(){
  const data={
    version:1,
    event:{ name:dlName, time:dlTime },
    tasks:JSON.parse(JSON.stringify(tasks)),
    presets:JSON.parse(JSON.stringify(presets)),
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

function importJSON(e){
  const file=e.target.files[0];
  if(!file) return;
  const reader=new FileReader();
  reader.onload=ev=>{
    try{
      const data=JSON.parse(ev.target.result);
      if(!data.version||!data.tasks){showToast('Невірний формат файлу');return}
      pushHistory();
      if(data.event){
        dlName=data.event.name||'';
        dlTime=data.event.time||'18:00';
      }
      tasks=data.tasks.map(t=>({
        id:uid(),
        name:t.name||'',
        mins:t.mins||15,
        colorId:t.colorId||'c5',
      }));
      if(data.presets&&Array.isArray(data.presets)){
        // merge: add presets that don't exist by name
        data.presets.forEach(p=>{
          if(!presets.find(x=>x.name===p.name)){
            presets.push({id:uid(),name:p.name,tasks:(p.tasks||[]).map(t=>({id:uid(),name:t.name||'',mins:t.mins||15,colorId:t.colorId||'c5'}))});
          }
        });
      }
      save();renderTaskList();updateDlTimeDisplay();
      document.getElementById('dlName').value=dlName;
      updateUndoBtn();
      showToast(`Імпортовано: ${dlName||'подія'}`);
    }catch(err){
      showToast('Помилка читання файлу');
    }
  };
  reader.readAsText(file);
}
setupTaskDrag();
setupPlanTimeButton();
load();applyTheme();applyNumbering();applyBareMinutesSetting();applyPlanMode();renderTaskList();
updateDlTimeDisplay();
document.getElementById('dlName').value=dlName;
setInterval(updateStartModePreview,10000);
if(tasks.length&&tlOrder.length){
  switchTab('tl',document.querySelector('[data-tab="tl"]'));
}

// Block browser text selection everywhere except inputs
document.addEventListener('selectstart', e=>{
  if(!e.target.matches('input,textarea')) e.preventDefault();
});
document.addEventListener('contextmenu', e=>{
  if(!e.target.matches('input,textarea')) e.preventDefault();
});
