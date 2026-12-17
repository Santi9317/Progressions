/* Progressions. Self-paced days, a 4-week lifting wave, running that follows
   what you logged, and an optional model that stays inside a $3 weekly cap.
   Adaptive coaching refines load, pacing, runs, and mobility without resetting. */

const APP_VERSION = '7';
const SK = 'prog_v1';
const FORWARD_PREVIEW_DAYS = 27;

let state = {
  currentWeek:1, currentDayIdx:0, viewOffset:0,
  logs:[], legacyLogs:[],
  menu:{choices:{},made:{},bought:{}},
  settings:{unit:'lbs',incKg:2.27,level:'advanced',restSec:90,chime:true},
  training:{seed:{},loads:{},patternNudge:{},sessionSub:{},blockSub:{},ai:null,welcome:false,carried:false,migrated:false,coachV7:false},
  running:{level:'consistent',daysPerWeek:2,logs:[],ai:null,lastProgress:null},
  mobility:{screen:null,priorities:[],priorityUntil:0,logs:[]},
  coaching:{shortSession:false,accepted:{},deferred:[]},
  ai:{baseUrl:'https://api.openai.com/v1',model:'gpt-4o-mini',key:'',spend:{weekId:'',milli:0},alerts:[]},
  setProgress:{},
  weightUnitFixed:true
};

let activeTab = 'today';
let mealsPane = 'menu';
let shopOnlyUnmade = false;
let mealWeekOffset = 0;
const draft = {};

function load(){
  try{
    const raw = localStorage.getItem(SK) || sessionStorage.getItem(SK);
    if(raw){
      const parsed = JSON.parse(raw);
      state = Object.assign({}, state, parsed);
      state.settings = Object.assign({unit:'lbs',incKg:2.27,level:'advanced',restSec:90,chime:true}, parsed.settings||{});
      state.training = Object.assign({seed:{},loads:{},patternNudge:{},sessionSub:{},blockSub:{},ai:null,welcome:false,carried:false,migrated:false,coachV7:false}, parsed.training||{});
      state.running = Object.assign({level:'consistent',daysPerWeek:2,logs:[],ai:null,lastProgress:null}, parsed.running||{});
      state.mobility = Object.assign({screen:null,priorities:[],priorityUntil:0,logs:[]}, parsed.mobility||{});
      state.coaching = Object.assign({shortSession:false,accepted:{},deferred:[]}, parsed.coaching||{});
      state.ai = Object.assign({baseUrl:'https://api.openai.com/v1',model:'gpt-4o-mini',key:'',spend:{weekId:'',milli:0},alerts:[]}, parsed.ai||{});
    }
  }catch(e){}
  migrate();
}

function save(){
  try{
    const data = JSON.stringify(state);
    localStorage.setItem(SK, data);
    sessionStorage.setItem(SK, data);
  }catch(e){}
}

function migrate(){
  ensureMenu();
  if(!state.setProgress || typeof state.setProgress !== 'object') state.setProgress = {};
  if(typeof state.viewOffset !== 'number') state.viewOffset = 0;
  if(typeof state.currentWeek !== 'number') state.currentWeek = 1;
  if(typeof state.currentDayIdx !== 'number'){
    const dow = new Date().getDay();
    state.currentDayIdx = [6,0,1,2,3,4,5][dow];
  }
  if(!state.ai.alerts) state.ai.alerts = [];
  if(!state.ai.baseUrl) state.ai.baseUrl = 'https://api.openai.com/v1';
  if(!state.ai.model) state.ai.model = 'gpt-4o-mini';
  if(!state.running.logs) state.running.logs = [];
  if(!state.training.sessionSub) state.training.sessionSub = {};
  if(!state.training.blockSub) state.training.blockSub = {};
  if(!state.training.seed) state.training.seed = {};
  if(!state.legacyLogs) state.legacyLogs = [];
  rollSpend(state.ai);
  if(!state.training.migrated){
    if(state.basePlan) state.weightUnitFixed = fixLegacyWeights(state.basePlan, !!state.weightUnitFixed);
    const old = Array.isArray(state.logs) ? state.logs.filter(l=>l && l.v!==2) : [];
    if(old.length) state.legacyLogs = state.legacyLogs.concat(old);
    state.logs = Array.isArray(state.logs) ? state.logs.filter(l=>l && l.v===2) : [];
    state.training.seed = seedFromLegacy(state.basePlan, true);
    state.training.carried = Object.keys(state.training.seed).length > 0;
    state.training.welcome = state.training.carried || old.length>0;
    state.currentWeek = 1;
    state.currentDayIdx = 0;
    state.viewOffset = 0;
    state.setProgress = {};
    state.training.migrated = true;
  }
  /* Idempotent coach migration: never reset week, day, loads, logs, or substitutions. */
  if(!state.training.coachV7){
    if(!state.mobility || typeof state.mobility !== 'object') state.mobility = {screen:null,priorities:[],priorityUntil:0,logs:[]};
    if(!Array.isArray(state.mobility.logs)) state.mobility.logs = [];
    if(!Array.isArray(state.mobility.priorities)) state.mobility.priorities = [];
    if(!state.coaching || typeof state.coaching !== 'object') state.coaching = {shortSession:false,accepted:{},deferred:[]};
    if(!state.coaching.accepted || typeof state.coaching.accepted !== 'object') state.coaching.accepted = {};
    if(!Array.isArray(state.coaching.deferred)) state.coaching.deferred = [];
    if(typeof state.coaching.shortSession !== 'boolean') state.coaching.shortSession = false;
    if(state.running && state.running.lastProgress==null) state.running.lastProgress = null;
    state.training.coachV7 = true;
  }
  commitLoads();
  save();
}

function commitLoads(){
  const rebuilt = rebuildTraining(state.logs, state.training.seed, state.settings);
  state.training.loads = rebuilt.loads;
  state.training.patternNudge = rebuilt.patternNudge;
}

function esc(s){
  return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function unit(){ return state.settings.unit==='kg' ? 'kg' : 'lbs'; }
function fmtPlate(n){
  if(!isFinite(n)) return '0';
  if(Math.abs(n-Math.round(n))<0.05) return String(Math.round(n));
  return String(Math.round(n*100)/100);
}
function toKg(val){
  const n = parseFloat(val);
  if(!isFinite(n)) return NaN;
  return unit()==='lbs' ? n/2.2046 : n;
}
function incDisplay(kg, u){
  const n = (u||unit())==='lbs' ? kg*2.2046 : kg;
  const rounded = Math.round(n*4)/4;
  if(Math.abs(rounded-Math.round(rounded))<0.05) return String(Math.round(rounded));
  return String(rounded);
}
function dateLabel(){
  return new Date().toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
}
function currentAbsoluteDay(){ return (state.currentWeek-1)*7+state.currentDayIdx; }
function viewAbsoluteDay(){ return currentAbsoluteDay()+state.viewOffset; }
function viewWeek(){ return Math.floor(viewAbsoluteDay()/7)+1; }
function viewDayIndex(){ return ((viewAbsoluteDay()%7)+7)%7; }
function phaseName(week){ return blockOf(week).scheme.name; }
function isLogged(dayIdx, week){
  week = week || viewWeek();
  return state.logs.some(l=>l && l.v===2 && l.week===week && l.dayIdx===dayIdx);
}
function logEntry(week, dayIdx){
  return state.logs.find(l=>l && l.v===2 && l.week===week && l.dayIdx===dayIdx);
}
function setKey(week, dayIdx, slot, id){ return week+':'+dayIdx+':'+slot+':'+id; }
function draftKey(week, dayIdx, slot){ return week+':'+dayIdx+':'+slot; }

function flagAlert(kind, text, toastIt){
  if(!state.ai.alerts) state.ai.alerts = [];
  const prev = state.ai.alerts.find(a=>a.kind===kind);
  if(prev && prev.text===text){
    renderAlerts();
    return;
  }
  state.ai.alerts = state.ai.alerts.filter(a=>a.kind!==kind);
  state.ai.alerts.unshift({ kind, text, at:Date.now() });
  state.ai.alerts = state.ai.alerts.slice(0, 6);
  save();
  renderAlerts();
  if(toastIt) toast(text);
}

function loggedThisBlock(id, week){
  const key = Math.floor((Math.max(1, week)-1)/4);
  return state.logs.some(l=>l.v===2 && l.type==='lift' && Math.floor((l.week-1)/4)===key && (l.exercises||[]).some(e=>e.performedId===id));
}

function displayKg(ex, week, dayIdx, slot){
  const d = draft[draftKey(week, dayIdx, slot)];
  if(d && typeof d.weightKg==='number') return d.weightKg;
  const accepted = state.coaching && state.coaching.accepted && state.coaching.accepted[draftKey(week, dayIdx, slot)];
  if(accepted && typeof accepted.weightKg==='number') return accepted.weightKg;
  const ai = state.training.ai;
  const blockKey = Math.floor((Math.max(1, week)-1)/4);
  if(ai && ai.blockKey===blockKey && ai.byId && typeof ai.byId[ex.id]==='number' && !loggedThisBlock(ex.id, week)){
    const loads = Object.assign({}, state.training.loads);
    loads[ex.id] = week1Kg(ex, state.training, state.settings)+ai.byId[ex.id];
    const view = Object.assign({}, state.training, { loads });
    return suggestKg(ex, week, view, state.settings);
  }
  return suggestKg(ex, week, state.training, state.settings);
}

function displayRuns(){
  const builtin = planRuns(state.running, state.logs);
  const ai = state.running.ai;
  const sig = runSignature(state.running);
  if(ai && ai.sig===sig && Array.isArray(ai.sessions) && ai.sessions.length===builtin.sessions.length){
    return { note:ai.note || builtin.note, pain:builtin.pain, level:builtin.level, days:builtin.days, sessions:ai.sessions, source:'ai', progressed:builtin.progressed };
  }
  return Object.assign({ source:'builtin' }, builtin);
}

function runForDay(week, dayIdx){
  const plan = displayRuns();
  return plan.sessions.find(s=>s.dayIdx===dayIdx) || null;
}

function changeDay(delta){
  const next = state.viewOffset+delta;
  const abs = currentAbsoluteDay()+next;
  if(abs<0 || next>FORWARD_PREVIEW_DAYS) return;
  state.viewOffset = next;
  save();
  renderToday();
  if(activeTab==='meals') renderMeals();
}

function calcStreak(){
  let abs = currentAbsoluteDay();
  if(!isLogged(state.currentDayIdx, state.currentWeek)) abs -= 1;
  let n = 0;
  while(abs>=0){
    const w = Math.floor(abs/7)+1;
    const d = abs%7;
    if(!isLogged(d, w)) break;
    n++;
    abs--;
  }
  return n;
}

function rewindIfJustCompleted(week, dayIdx){
  const abs = (week-1)*7+dayIdx;
  if(abs!==currentAbsoluteDay()-1) return;
  if(state.currentDayIdx===0){
    if(state.currentWeek>1){ state.currentWeek--; state.currentDayIdx = 6; }
  }else state.currentDayIdx--;
  state.viewOffset = 0;
}

function advance(){
  const prevWeek = state.currentWeek;
  state.currentDayIdx++;
  if(state.currentDayIdx>6){ state.currentDayIdx = 0; state.currentWeek++; }
  state.viewOffset = 0;
  if(state.currentWeek!==prevWeek) personalizeMeals(false);
}

function canUndo(week, dayIdx){
  const abs = (week-1)*7+dayIdx;
  return abs===currentAbsoluteDay()-1;
}

function undoDay(week, dayIdx){
  if(!canUndo(week, dayIdx)) return;
  const idx = state.logs.findIndex(l=>l && l.v===2 && l.week===week && l.dayIdx===dayIdx);
  if(idx<0) return;
  const removed = state.logs.splice(idx, 1)[0];
  if(removed.run){
    const ri = state.running.logs.findIndex(r=>r.at===removed.run.at);
    if(ri>=0) state.running.logs.splice(ri, 1);
    state.running.ai = null;
  }
  if(removed.mobilityLog && removed.mobilityLog.at){
    const mi = (state.mobility.logs||[]).findIndex(m=>m.at===removed.mobilityLog.at);
    if(mi>=0) state.mobility.logs.splice(mi, 1);
  }
  state.coaching.deferred = (state.coaching.deferred||[]).filter(d=>!(d.week===week && d.dayIdx===dayIdx));
  rewindIfJustCompleted(week, dayIdx);
  commitLoads();
  save();
  toast('Session removed');
  renderAll();
}

function collectCoachDetail(week, dayIdx, slot, role){
  const d = draft[draftKey(week, dayIdx, slot)] || {};
  if(role!=='main') return { provided:false };
  const coach = { provided:false };
  if(Number.isFinite(Number(d.actualReps))) coach.actualReps = Number(d.actualReps);
  if(d.rir==='3+' || d.rir===3 || d.rir==='3') coach.rir = '3+';
  else if(d.rir===0||d.rir===1||d.rir===2||d.rir==='0'||d.rir==='1'||d.rir==='2') coach.rir = Number(d.rir);
  if(typeof d.completed==='boolean') coach.completed = d.completed;
  else if(d.completed==='yes') coach.completed = true;
  else if(d.completed==='no') coach.completed = false;
  if(d.pain) coach.pain = true;
  coach.provided = Number.isFinite(coach.actualReps) && (coach.rir===0||coach.rir===1||coach.rir===2||coach.rir==='3+') && typeof coach.completed==='boolean';
  return coach;
}

function collectLift(week, dayIdx){
  const day = dayTemplate(week, dayIdx);
  const short = !!(state.coaching && state.coaching.shortSession);
  const slots = short ? day.slots.filter(s=>s.role==='main') : day.slots;
  return slots.map(s=>{
    const performed = performedExercise(week, dayIdx, s.slot, s.id, state.training);
    const d = draft[draftKey(week, dayIdx, s.slot)] || {};
    const kg = performed.step==='bw' ? 0 : (typeof d.weightKg==='number' ? d.weightKg : displayKg(performed, week, dayIdx, s.slot));
    const advice = adviseLift(performed, week, state.logs, state.training, state.settings);
    const targetReps = (d.repsOverride!=null && d.repsOverride!=='') ? String(d.repsOverride) : (advice.action==='addRep' && state.coaching.accepted[draftKey(week, dayIdx, s.slot)] ? advice.reps : repTarget(performed, day.scheme));
    return {
      slotId:s.slot,
      pattern:performed.pattern,
      prescribedId:s.id,
      performedId:performed.id,
      name:performed.name,
      weightKg:kg,
      reps:targetReps,
      result:d.result==='short'||d.result==='easy' ? d.result : 'hit',
      setsChecked:state.setProgress[setKey(week, dayIdx, s.slot, performed.id)]||0,
      sets:setsFor(s.role, day.scheme),
      role:s.role,
      coach:collectCoachDetail(week, dayIdx, s.slot, s.role)
    };
  });
}

function logCurrent(){
  if(state.viewOffset!==0){ toast('Back on the current day, then log it'); return; }
  const week = state.currentWeek;
  const dayIdx = state.currentDayIdx;
  if(isLogged(dayIdx, week)) return;
  const day = dayTemplate(week, dayIdx);
  if(day.type==='run'){ logRunDay(dayIdx, true); return; }
  if(day.type==='lift'){
    const exercises = collectLift(week, dayIdx);
    state.logs.push({
      v:2, week, dayIdx, type:'lift', name:day.label, date:dateLabel(), timestamp:Date.now(),
      exercises, shortSession:!!(state.coaching && state.coaching.shortSession)
    });
    exercises.forEach(e=>{
      delete state.setProgress[setKey(week, dayIdx, e.slotId, e.performedId)];
      delete state.coaching.accepted[draftKey(week, dayIdx, e.slotId)];
      delete draft[draftKey(week, dayIdx, e.slotId)];
    });
    commitLoads();
  }else{
    const mob = collectMobilityLog(week, dayIdx);
    state.logs.push({
      v:2, week, dayIdx, type:'mobility', name:'Mobility', date:dateLabel(), timestamp:Date.now(),
      mobilityLog:mob
    });
    if(mob) state.mobility.logs.push(mob);
  }
  advance();
  save();
  stopRest(false);
  toast(day.type==='mobility' ? 'Mobility logged' : 'Logged. On to the next day.');
  renderAll();
  afterLog(day.type);
}

function deferCurrent(){
  if(state.viewOffset!==0){ toast('Back on the current day first'); return; }
  const week = state.currentWeek;
  const dayIdx = state.currentDayIdx;
  if(isLogged(dayIdx, week)) return;
  const day = dayTemplate(week, dayIdx);
  if(day.type==='lift'){ toast('Defer is for runs and mobility so the lift sequence stays intact'); return; }
  const entry = {
    v:2, week, dayIdx, type:'deferred', deferredType:day.type,
    name:day.type==='run' ? 'Run deferred' : 'Mobility deferred',
    date:dateLabel(), timestamp:Date.now()
  };
  state.logs.push(entry);
  state.coaching.deferred = (state.coaching.deferred||[]).filter(d=>!(d.week===week && d.dayIdx===dayIdx));
  state.coaching.deferred.push({ week, dayIdx, type:day.type, at:entry.timestamp });
  advance();
  save();
  toast(day.type==='run' ? 'Run parked. Lift sequence unchanged beyond this day.' : 'Mobility parked. Do it standalone when ready.');
  renderAll();
}

function collectMobilityLog(week, dayIdx){
  const d = draft['mob:'+week+':'+dayIdx] || {};
  const screen = {
    kneeWallL: d.kneeWallL!=null && d.kneeWallL!=='' ? Number(d.kneeWallL) : (state.mobility.screen && state.mobility.screen.kneeWallL),
    kneeWallR: d.kneeWallR!=null && d.kneeWallR!=='' ? Number(d.kneeWallR) : (state.mobility.screen && state.mobility.screen.kneeWallR),
    squatLimit: d.squatLimit || (state.mobility.screen && state.mobility.screen.squatLimit) || '',
    overhead: d.overhead || (state.mobility.screen && state.mobility.screen.overhead) || ''
  };
  if(screen.kneeWallL!=null || screen.kneeWallR!=null || screen.squatLimit || screen.overhead){
    state.mobility.screen = Object.assign({}, state.mobility.screen||{}, screen, { at:Date.now() });
    const priorities = mobilityPrioritiesFromScreen(state.mobility.screen);
    state.mobility.priorities = priorities;
    state.mobility.priorityUntil = Date.now() + 14*24*60*60*1000;
  }
  return {
    at:Date.now(), week, dayIdx,
    limitation: d.limitation || '',
    before: d.before || '',
    after: d.after || '',
    priorities:(state.mobility.priorities||[]).slice(),
    screen:Object.assign({}, state.mobility.screen||{})
  };
}

function logRunDay(dayIdx, advanceDay, weekOpt){
  const week = Number.isFinite(weekOpt) ? weekOpt : state.currentWeek;
  const session = runForDay(week, dayIdx) || { dayIdx, title:'Easy run', minutes:20, kind:'easy', role:'flexible' };
  const d = draft['run:'+week+':'+dayIdx] || {};
  const minutes = Math.max(1, Math.round(Number(d.minutes)||session.minutes));
  const km = d.km ? Math.round(Number(d.km)*100)/100 : 0;
  const hasRpe = d.rpe!=null && d.rpe!=='';
  const rpe = hasRpe ? Math.min(10, Math.max(1, Math.round(Number(d.rpe)))) : null;
  let entry = (state.running.logs||[]).find(r=>r.week===week && r.dayIdx===dayIdx);
  if(!entry){
    entry = {
      at:Date.now(), week, dayIdx, minutes, km,
      rpe: rpe==null ? undefined : rpe,
      pain:!!d.pain, title:session.title, kind:session.kind, role:session.role||null
    };
    state.running.logs.push(entry);
    const plan = displayRuns();
    if(plan.progressed) state.running.lastProgress = plan.progressed;
    state.running.ai = null;
  }
  const existing = logEntry(week, dayIdx);
  const deferred = existing && existing.type==='deferred';
  const completeDay = advanceDay || (dayIdx===state.currentDayIdx && !isLogged(dayIdx, week)) || deferred;
  if(deferred){
    existing.type = 'run';
    existing.name = session.title;
    existing.run = entry;
    existing.date = dateLabel();
    existing.timestamp = Date.now();
    state.coaching.deferred = (state.coaching.deferred||[]).filter(d=>!(d.week===week && d.dayIdx===dayIdx));
  }else if(completeDay && !isLogged(dayIdx, week)){
    state.logs.push({ v:2, week, dayIdx, type:'run', name:session.title, date:dateLabel(), timestamp:Date.now(), run:entry });
    if(dayIdx===state.currentDayIdx) advance();
  }
  if(session.mobility && d.logMobility){
    const mob = collectMobilityLog(week, dayIdx);
    entry.mobilityAttached = true;
    if(mob){
      state.mobility.logs.push(mob);
      const dayLog = logEntry(week, dayIdx);
      if(dayLog) dayLog.mobilityLog = mob;
    }
  }
  save();
  stopRest(false);
  toast(entry.pain ? 'Logged. Next week stays easy.' : 'Run logged.');
  renderAll();
  afterLog('run');
}

function afterLog(type){
  if(!String(state.ai.key||'').trim()) return;
  if(type==='run') personalizeRun(true);
  if(type==='lift' && blockOf(state.currentWeek).weekInBlock===1 && state.currentDayIdx===0 && state.currentWeek>1){
    personalizeLift(true);
  }
}

function renderAlerts(){
  const el = document.getElementById('alerts');
  if(!el) return;
  const items = [];
  if(state.training.welcome){
    items.push('<div class="alert welcome" role="status"><span>New 4-week block is ready. Weights from your last plan were scaled into this rep range where the exercise matched. Earlier sessions are kept under Lift.</span><button type="button" data-dismiss="welcome" aria-label="Dismiss">✕</button></div>');
  }
  (state.ai.alerts||[]).forEach(a=>{
    items.push('<div class="alert" role="status"><span>'+esc(a.text)+'</span><button type="button" data-dismiss="'+esc(a.kind)+'" aria-label="Dismiss">✕</button></div>');
  });
  el.innerHTML = items.join('');
}

function renderToday(){
  const week = viewWeek();
  const dayIdx = viewDayIndex();
  const day = dayTemplate(week, dayIdx);
  const b = blockOf(week);
  const label = document.getElementById('day-label');
  const sub = document.getElementById('day-sublabel');
  const weekLabel = document.getElementById('week-label');
  const badge = document.getElementById('week-phase');
  const bar = document.getElementById('week-progress');
  const pill = document.getElementById('today-pill');
  if(label) label.textContent = day.day;
  if(sub) sub.textContent = day.label+' · Day '+(dayIdx+1)+' of 7';
  if(weekLabel) weekLabel.textContent = 'Week '+week+' · '+b.scheme.name;
  if(badge) badge.textContent = b.block.name;
  if(bar) bar.style.width = Math.round((dayIdx/7)*100)+'%';
  const prev = document.getElementById('prev-day');
  const next = document.getElementById('next-day');
  if(prev) prev.disabled = viewAbsoluteDay()<=0;
  if(next) next.disabled = state.viewOffset>=FORWARD_PREVIEW_DAYS;
  if(pill){
    const here = state.viewOffset===0;
    pill.textContent = here ? 'Current' : 'Back to today';
    pill.classList.toggle('jump', !here);
  }
  const host = document.getElementById('day-content');
  if(!host) return;
  const logged = logEntry(week, dayIdx);
  const preview = state.viewOffset>0;
  let html = '';
  if(state.viewOffset===0) html += renderCoachBrief(week, dayIdx);
  if(preview) html += '<p class="menu-hint">Preview. Logging stays on the current day.</p>';
  if(state.training.carried && state.training.welcome && day.type==='lift'){
    html += '<p class="menu-hint">Change any weight. What you log is what the next week is built from.</p>';
  }
  if(logged && logged.type==='deferred'){
    html += '<p class="menu-hint">This '+esc(logged.deferredType)+' was deferred. Log it here or from the Run tab without advancing the lift sequence again.</p>';
  }
  if(day.type==='lift') html += renderLiftDay(week, dayIdx, day, logged);
  else if(day.type==='run' || (logged && logged.deferredType==='run')) html += renderRunDay(week, dayIdx, logged);
  else html += renderMobilityDay(week, dayIdx, day, logged);
  html += renderNutritionCard(week, dayIdx, day);
  host.innerHTML = html;
  const hd = document.getElementById('header-date');
  if(hd) hd.textContent = new Date().toLocaleDateString('en-US',{month:'short',day:'numeric'});
}

function renderCoachBrief(week, dayIdx){
  const plan = displayRuns();
  const pace = pacingAdvice(state.logs, Date.now());
  const nextLift = nextLiftDay(week, dayIdx);
  let liftLine = 'Next lift: stay on the current sequence.';
  if(nextLift){
    const day = dayTemplate(nextLift.week, nextLift.dayIdx);
    const main = day.slots.find(s=>s.role==='main');
    const performed = main ? performedExercise(nextLift.week, nextLift.dayIdx, main.slot, main.id, state.training) : null;
    const advice = performed ? adviseLift(performed, nextLift.week, state.logs, state.training, state.settings) : null;
    liftLine = advice
      ? ('Next lift · '+day.label+': '+advice.reason)
      : ('Next lift · '+day.label);
  }
  const runLines = plan.sessions.filter(s=>s.role==='conversational'||s.role==='flexible'||s.dayIdx===1||s.dayIdx===4)
    .slice(0,2)
    .map(s=>s.title+' · '+s.minutes+' min · '+(s.kind==='quality'?'strides option':'conversational/easy'));
  const priorities = activeMobilityPriorities();
  const mobLine = mobilityFocusText(priorities);
  let html = '<div class="coach-brief" id="coach-brief">';
  html += '<div class="coach-brief-title">What changed and why</div>';
  html += '<p>'+esc(liftLine)+'</p>';
  html += '<p>'+esc(runLines.join(' · '))+'. '+esc(plan.note)+'</p>';
  html += '<p>'+esc(mobLine)+'</p>';
  html += '<p class="ex-note">'+esc(pace.note)+' Lifts logged this calendar week: '+pace.liftsThisWeek+'.</p>';
  html += '</div>';
  return html;
}

function nextLiftDay(week, dayIdx){
  for(let abs=(week-1)*7+dayIdx; abs<(week-1)*7+dayIdx+14; abs++){
    const w = Math.floor(abs/7)+1;
    const d = abs%7;
    if(dayTemplate(w, d).type!=='lift') continue;
    const log = logEntry(w, d);
    if(!log) return { week:w, dayIdx:d };
  }
  return null;
}

function activeMobilityPriorities(){
  if(state.mobility.priorityUntil && Date.now()>state.mobility.priorityUntil) return ['control'];
  return (state.mobility.priorities && state.mobility.priorities.length) ? state.mobility.priorities : ['control'];
}

function renderLiftDay(week, dayIdx, day, logged){
  const tags = day.tags.map(t=>'<span class="info-tag tag-lift">'+esc(t)+'</span>').join('');
  const shortOn = !!(state.coaching && state.coaching.shortSession);
  let body = '<div class="section-block"><div class="info-card" style="border-bottom:0.5px solid var(--border)"><div>'+tags+'</div><p style="margin-top:8px">'+esc(day.scheme.reps)+' on the main lifts · rest '+Math.round(day.scheme.restMain/60)+' min. '+esc(finisherText(day.scheme))+'</p>';
  if(!logged){
    body += '<label class="made-toggle" style="margin-top:10px"><input type="checkbox" data-short-session '+(shortOn?'checked':'')+'> Short session — mains only</label>';
  }else if(logged.shortSession){
    body += '<p class="ex-note" style="margin-top:8px">Logged as a short session (mains only).</p>';
  }
  body += '</div>';
  body += '<div class="mobility-block"><div class="mobility-title">Prep</div>'+day.mobility.map(m=>'<button type="button" class="mobility-item" data-move="'+esc(m)+'"><span class="mobility-item-left"><span class="mobility-dot"></span><span>'+esc(m)+'</span></span></button>').join('')+'</div>';
  const slots = (!logged && shortOn) ? day.slots.filter(s=>s.role==='main') : day.slots;
  slots.forEach(s=>{
    const prescribed = s.exercise;
    const performed = performedExercise(week, dayIdx, s.slot, s.id, state.training);
    const saved = logged && logged.exercises ? logged.exercises.find(e=>e.slotId===s.slot) : null;
    const ex = saved ? (LIBRARY[saved.performedId]||performed) : performed;
    const sets = setsFor(s.role, day.scheme);
    const advice = adviseLift(ex, week, state.logs, state.training, state.settings);
    const d = draft[draftKey(week, dayIdx, s.slot)] || {};
    const accepted = state.coaching.accepted[draftKey(week, dayIdx, s.slot)];
    const reps = saved ? (saved.reps||repTarget(ex, day.scheme)) : (d.repsOverride || (accepted && accepted.reps) || repTarget(ex, day.scheme));
    const kg = saved ? saved.weightKg : displayKg(ex, week, dayIdx, s.slot);
    const plate = ex.step==='bw' ? '' : fmtPlate(plateValue(kg, ex, unit()));
    const result = saved ? (saved.result||'hit') : (d.result||'hit');
    const swapped = ex.id!==prescribed.id;
    const note = saved ? '' : loadNote(ex, week);
    const checked = saved ? (saved.setsChecked||0) : (state.setProgress[setKey(week, dayIdx, s.slot, ex.id)]||0);
    const showChecked = saved && !saved.setsChecked ? sets : checked;
    let pips = '';
    for(let i=0;i<sets;i++){
      const on = i<showChecked;
      if(logged) pips += '<button type="button" class="set-pip'+(on?' done':'')+'" disabled aria-pressed="'+(on?'true':'false')+'">'+(i+1)+'</button>';
      else pips += '<button type="button" class="set-pip'+(on?' done':'')+'" data-pip="'+i+'" data-day="'+dayIdx+'" data-slot="'+s.slot+'" aria-label="Set '+(i+1)+' of '+esc(ex.name)+'">'+(i+1)+'</button>';
    }
    body += '<article class="lift-card">';
    body += '<div class="lift-top"><button type="button" class="ex-name-btn" data-info="'+esc(ex.id)+'"><span class="ex-name">'+esc(ex.name)+(swapped?'<span class="tap-arrow">↺</span>':'')+'</span><span class="ex-note">'+esc(PATTERN_LABEL[ex.pattern]||'')+' · '+esc(EQUIP_LABEL[ex.equip]||'')+(s.role==='main'?' · main':'')+'</span></button>';
    if(!logged) body += '<button type="button" class="quiet-btn" data-swap="'+s.slot+'" data-day="'+dayIdx+'">Swap</button>';
    body += '</div>';
    body += '<div class="ex-note" style="margin-top:6px">'+sets+' × '+esc(reps)+(swapped?' · instead of '+esc(prescribed.name):'')+'</div>';
    if(!logged && s.role==='main'){
      body += '<div class="coach-advice"><p>'+esc(advice.reason)+'</p>';
      body += '<p class="ex-note">Evidence: '+esc(advice.evidence)+'</p>';
      if(!accepted){
        body += '<div class="coach-actions"><button type="button" class="quiet-btn" data-accept-advice="'+s.slot+'" data-day="'+dayIdx+'">Accept</button>';
        body += '<span class="ex-note">Or edit the weight to override.</span></div>';
      }else body += '<p class="ex-note">Suggestion accepted. Edit the plate to override.</p>';
      body += '</div>';
    }
    if(ex.step!=='bw'){
      body += '<div class="lift-load"><input class="plate" inputmode="decimal" '+(logged?'disabled':'')+' data-weight="'+s.slot+'" data-day="'+dayIdx+'" aria-label="Weight for '+esc(ex.name)+'" value="'+esc(plate)+'"><span>'+unit()+'</span></div>';
    }else body += '<div class="ex-note">Bodyweight</div>';
    if(note) body += '<p class="ex-note">'+esc(note)+'</p>';
    body += '<div class="set-row">'+pips+'</div>';
    body += '<div class="result-row" role="group" aria-label="How did '+esc(ex.name)+' feel">';
    ['hit','short','easy'].forEach(r=>{
      const on = result===r;
      body += '<button type="button" class="'+(on?'on '+r:'')+'" data-result="'+r+'" data-day="'+dayIdx+'" data-slot="'+s.slot+'" '+(logged?'disabled':'')+'>'+r.charAt(0).toUpperCase()+r.slice(1)+'</button>';
    });
    body += '</div>';
    if(s.role==='main'){
      body += renderCoachDetailFields(week, dayIdx, s.slot, saved, d);
    }
    body += '</article>';
  });
  body += logButton(week, dayIdx, logged, 'Log workout');
  body += '</div>';
  return body;
}

function renderCoachDetailFields(week, dayIdx, slot, saved, d){
  const locked = !!saved;
  const coach = saved && saved.coach ? saved.coach : d;
  const actual = coach && coach.actualReps!=null ? coach.actualReps : '';
  const rir = coach && (coach.rir===0||coach.rir===1||coach.rir===2||coach.rir==='3+'||coach.rir===3) ? (coach.rir===3?'3+':String(coach.rir)) : '';
  const completed = coach && typeof coach.completed==='boolean' ? (coach.completed?'yes':'no') : (coach && coach.completed) || '';
  const pain = !!(coach && coach.pain);
  let html = '<div class="coach-detail">';
  html += '<div class="ex-note" style="margin-top:8px">Optional final-set detail (targets stay separate from actuals)</div>';
  html += '<label class="run-field">Actual reps on final work set <input inputmode="numeric" data-coach-reps="'+slot+'" data-day="'+dayIdx+'" value="'+esc(actual)+'" '+(locked?'disabled':'')+'></label>';
  html += '<label class="run-field">Estimated reps left <select data-coach-rir="'+slot+'" data-day="'+dayIdx+'" '+(locked?'disabled':'')+'>';
  html += '<option value="">—</option>';
  ['0','1','2','3+'].forEach(v=>{ html += '<option value="'+v+'"'+(String(rir)===v?' selected':'')+'>'+v+'</option>'; });
  html += '</select></label>';
  html += '<label class="run-field">Completed prescribed work at this weight <select data-coach-completed="'+slot+'" data-day="'+dayIdx+'" '+(locked?'disabled':'')+'>';
  html += '<option value="">—</option><option value="yes"'+(completed==='yes'||completed===true?' selected':'')+'>Yes</option><option value="no"'+(completed==='no'||completed===false?' selected':'')+'>No</option>';
  html += '</select></label>';
  html += '<label class="made-toggle"><input type="checkbox" data-coach-pain="'+slot+'" data-day="'+dayIdx+'" '+(pain?'checked':'')+' '+(locked?'disabled':'')+'> Pain on this movement</label>';
  html += '</div>';
  return html;
}

function loadNote(ex){
  if(ex.step==='bw') return '';
  if(ex.inc==='assist') return 'Assistance weight. A lower number is harder, and it is not increased for you.';
  if(state.training.loads && typeof state.training.loads[ex.id]==='number') return '';
  const nudge = (state.training.patternNudge && state.training.patternNudge[ex.pattern]) || 0;
  if(nudge>0) return 'New exercise. The start includes a small bump because this movement has been going well. Set it on the first set.';
  return 'New exercise. This start is its own weight, not a copy of another lift.';
}

function logButton(week, dayIdx, logged, label){
  if(state.viewOffset>0) return '';
  if(logged && week===state.currentWeek && dayIdx===state.currentDayIdx) return '<button type="button" class="log-btn logged" data-skip="1">Next day</button>';
  if(logged && canUndo(week, dayIdx)) return '<button type="button" class="log-btn logged" data-unlog="'+dayIdx+'">Logged · Undo</button>';
  if(logged) return '<button type="button" class="log-btn logged" disabled>Logged</button>';
  if(week===state.currentWeek && dayIdx===state.currentDayIdx) return '<button type="button" class="log-btn ready" data-log="1">'+label+'</button>';
  return '';
}

function renderRunDay(week, dayIdx, logged){
  const plan = displayRuns();
  const session = plan.sessions.find(s=>s.dayIdx===dayIdx) || plan.sessions[0];
  const saved = logged && logged.run;
  const deferred = logged && logged.type==='deferred';
  const locked = !!(saved && !deferred);
  const d = draft['run:'+week+':'+dayIdx] || {};
  const minutes = saved ? saved.minutes : (d.minutes||session.minutes);
  const km = saved ? (saved.km||'') : (d.km||'');
  const rpe = saved && saved.rpe!=null ? saved.rpe : (d.rpe!=null ? d.rpe : '');
  const pain = saved ? saved.pain : !!d.pain;
  const source = plan.source==='ai' ? 'Model explanation only — rules stay built-in' : 'Built-in plan';
  let html = '<div class="section-block"><div class="info-card">';
  html += '<span class="info-tag tag-burn">'+esc(session.role==='conversational'?'Conversational':(session.kind==='quality'?'Strides':'Flexible'))+'</span><span class="info-tag tag-rest">'+esc(source)+'</span>';
  html += '<p style="margin-top:8px"><strong>'+esc(session.title)+'</strong> · '+esc(session.minutes)+' min planned</p>';
  html += '<p>'+esc(session.detail)+'</p>';
  html += '<p class="ex-note">'+esc(plan.note)+'</p></div>';
  html += '<div class="lift-card">';
  html += fieldNum('Minutes', 'data-run-min', minutes, locked);
  html += fieldNum('Kilometers', 'data-run-km', km, locked);
  html += '<label class="run-field">Effort (optional) <select data-run-rpe '+(locked?'disabled':'')+'><option value="">Unknown</option>'+rpeOptions(rpe)+'</select></label>';
  html += '<label class="made-toggle" style="margin-top:8px"><input type="checkbox" data-run-pain '+(pain?'checked':'')+' '+(locked?'disabled':'')+'> Something hurt</label>';
  if(session.mobility && !locked){
    html += '<label class="made-toggle"><input type="checkbox" data-run-mobility '+(d.logMobility?'checked':'')+'> Also log the 20-min mobility block</label>';
  }
  html += '</div>';
  if(session.mobility) html += renderMobilityBlock(week, dayIdx, locked, true);
  if(!locked && state.viewOffset===0 && week===state.currentWeek && dayIdx===state.currentDayIdx && !deferred){
    html += '<button type="button" class="quiet-btn" data-defer="1" style="width:100%;margin:8px 0">Defer run — do next lift in sequence</button>';
  }
  if(deferred && !saved) html += '<button type="button" class="log-btn ready" data-log-run="'+dayIdx+'" data-log-run-week="'+week+'" style="width:100%">Log deferred run</button>';
  else html += logButton(week, dayIdx, locked ? logged : null, 'Log run');
  html += '</div>';
  return html;
}

function fieldNum(label, attr, value, locked){
  return '<label class="run-field">'+label+' <input inputmode="decimal" '+attr+' value="'+esc(value)+'" '+(locked?'disabled':'')+'></label>';
}
function rpeOptions(selected){
  let html = '';
  for(let i=1;i<=10;i++) html += '<option value="'+i+'"'+(Number(selected)===i?' selected':'')+'>'+i+(i<=3?' easy':i>=8?' hard':'')+'</option>';
  return html;
}

function renderMobilityDay(week, dayIdx, day, logged){
  const deferred = logged && logged.type==='deferred';
  const locked = !!(logged && logged.type==='mobility');
  let html = '<div class="section-block"><div class="info-card"><span class="info-tag tag-flex">Mobility</span><span class="info-tag tag-rest">Coaching session</span>';
  html += '<p style="margin-top:8px">About '+MOBILITY_COACH.durationMin+' minutes. Standalone today, or attach it to the conversational run when that lands first. Do not push through sharp pain. This screen does not diagnose causes.</p>';
  html += '<p class="ex-note">'+esc(mobilityFocusText(activeMobilityPriorities()))+'</p></div>';
  html += renderMobilityBlock(week, dayIdx, locked, false);
  if(!locked && state.viewOffset===0 && week===state.currentWeek && dayIdx===state.currentDayIdx && !deferred){
    html += '<button type="button" class="quiet-btn" data-defer="1" style="width:100%;margin:8px 0">Defer mobility — continue the lift sequence</button>';
  }
  if(deferred && !locked){
    html += '<button type="button" class="log-btn ready" data-log-mobility="'+dayIdx+'" data-log-mobility-week="'+week+'" style="width:100%">Log deferred mobility</button>';
  }else{
    html += logButton(week, dayIdx, locked ? logged : null, 'Log mobility');
  }
  html += '</div>';
  return html;
}

function logMobilityDay(dayIdx, weekOpt){
  const week = Number.isFinite(weekOpt) ? weekOpt : state.currentWeek;
  const existing = logEntry(week, dayIdx);
  const mob = collectMobilityLog(week, dayIdx);
  if(existing && existing.type==='deferred'){
    existing.type = 'mobility';
    existing.name = 'Mobility';
    existing.mobilityLog = mob;
    existing.date = dateLabel();
    existing.timestamp = Date.now();
    state.coaching.deferred = (state.coaching.deferred||[]).filter(d=>!(d.week===week && d.dayIdx===dayIdx));
  }else if(!isLogged(dayIdx, week)){
    state.logs.push({ v:2, week, dayIdx, type:'mobility', name:'Mobility', date:dateLabel(), timestamp:Date.now(), mobilityLog:mob });
    if(dayIdx===state.currentDayIdx && week===state.currentWeek) advance();
  }else return;
  if(mob) state.mobility.logs.push(mob);
  save();
  toast('Mobility logged');
  renderAll();
}

function renderMobilityBlock(week, dayIdx, locked, attached){
  const d = draft['mob:'+week+':'+dayIdx] || {};
  const screen = Object.assign({}, state.mobility.screen||{}, d);
  const drills = mobilitySessionPlan(activeMobilityPriorities());
  let html = '<div class="mobility-coach">';
  html += '<div class="mobility-title">'+(attached?'Attached mobility':'Mobility session')+' · ~'+MOBILITY_COACH.durationMin+' min</div>';
  html += '<div class="info-card" style="margin-bottom:10px"><div class="ex-note">Quick screen</div>';
  MOBILITY_COACH.screen.forEach(item=>{
    if(item.unit){
      html += '<label class="run-field">'+esc(item.label)+' <input inputmode="decimal" data-mob-screen="'+item.id+'" data-day="'+dayIdx+'" value="'+esc(screen[item.id]!=null?screen[item.id]:'')+'" '+(locked?'disabled':'')+' placeholder="cm"></label>';
      html += '<p class="ex-note">'+esc(item.cue)+'</p>';
    }else{
      html += '<label class="run-field">'+esc(item.label)+' <select data-mob-screen="'+item.id+'" data-day="'+dayIdx+'" '+(locked?'disabled':'')+'>';
      html += '<option value="">—</option>';
      (item.options||[]).forEach(opt=>{
        html += '<option value="'+esc(opt)+'"'+(screen[item.id]===opt?' selected':'')+'>'+esc(opt)+'</option>';
      });
      html += '</select></label>';
      html += '<p class="ex-note">'+esc(item.cue)+'</p>';
    }
  });
  html += '</div>';
  html += '<div class="mobility-block"><div class="mobility-title">Starter session</div>';
  drills.forEach(drill=>{
    html += '<button type="button" class="mobility-item" data-move="'+esc(drill.name+': '+drill.cue+' ('+drill.sets+')')+'"><span class="mobility-item-left"><span class="mobility-dot"></span><span><strong>'+esc(drill.name)+'</strong> · '+esc(drill.sets)+'<br><span class="ex-note">'+esc(drill.cue)+'</span></span></span></button>';
  });
  html += '</div>';
  html += '<div class="lift-card">';
  html += '<label class="run-field">One limitation today <input data-mob-limitation data-day="'+dayIdx+'" value="'+esc(d.limitation||'')+'" '+(locked?'disabled':'')+' placeholder="e.g. left ankle feels stiff"></label>';
  html += '<label class="run-field">Before recheck <input data-mob-before data-day="'+dayIdx+'" value="'+esc(d.before||'')+'" '+(locked?'disabled':'')+' placeholder="what felt limited"></label>';
  html += '<label class="run-field">After recheck <input data-mob-after data-day="'+dayIdx+'" value="'+esc(d.after||'')+'" '+(locked?'disabled':'')+' placeholder="what improved or did not"></label>';
  html += '</div></div>';
  return html;
}

function renderNutritionCard(week, dayIdx, day){
  ensureWeekMenu(week);
  const train = isTrainingDay(day.type);
  const nut = train ? NUTRITION.training : NUTRITION.rest;
  const made = MEAL_SLOTS.filter(s=>isMealMade(week, dayIdx, s.id)).length;
  let html = '<div class="section-block" style="margin-top:12px"><div class="section-header" data-toggle="nut-'+dayIdx+'" data-chev="nut-chev"><div class="section-header-left"><div class="section-icon icon-food">🍽</div><div><div class="section-title">Meals</div><div class="section-meta" id="nut-meta-'+dayIdx+'">'+made+'/3 meals · '+nut.cal+' cal · '+(train?'Training day':'Rest day')+'</div></div></div><span class="section-chevron" id="nut-chev">▼</span></div>';
  html += '<div class="section-body" id="nut-'+dayIdx+'"><div class="macro-row">';
  [['Cal',nut.cal],['Protein',nut.protein+'g'],['Carbs',nut.carbs+'g'],['Fat',nut.fat+'g']].forEach(pair=>{
    html += '<div class="macro-cell"><div class="macro-val">'+pair[1]+'</div><div class="macro-label">'+pair[0]+'</div></div>';
  });
  html += '</div>';
  MEAL_SLOTS.forEach(slot=>{
    const meal = chosenMeal(week, dayIdx, slot.id);
    const on = isMealMade(week, dayIdx, slot.id);
    html += '<div class="meal-row'+(on?' made':'')+'"><div class="meal-top"><label class="made-toggle"><input type="checkbox" data-made-slot="'+slot.id+'" data-day="'+dayIdx+'" '+(on?'checked':'')+'> '+slot.label+'</label><button type="button" class="recipe-link" data-open-meal data-week="'+week+'" data-day="'+dayIdx+'" data-slot="'+slot.id+'">Recipe</button></div><div class="meal-name">'+esc(meal.name)+'</div><div class="meal-detail">'+esc(meal.description||meal.detail)+'</div></div>';
  });
  html += '</div></div>';
  return html;
}

function renderLift(){
  const host = document.getElementById('lift-body');
  if(!host) return;
  const week = state.currentWeek;
  const b = blockOf(week);
  const lifts = state.logs.filter(l=>l.v===2 && l.type==='lift');
  let html = '<div class="screen-title">Lift</div>';
  html += '<p class="menu-hint">Block '+(b.index+1)+' of '+BLOCKS.length+' · week '+b.weekInBlock+' of 4. '+esc(b.block.blurb)+'</p>';
  html += '<div class="scheme">';
  WEEK_SCHEME.forEach((s,i)=>{
    html += '<div class="'+(i+1===b.weekInBlock?'on':'')+'"><strong>'+esc(s.name)+'</strong><span>'+esc(s.reps)+'</span></div>';
  });
  html += '</div>';
  html += '<p class="menu-hint">Four weeks climb from higher reps to a heavy week. Planned week load stays separate from earned progression — the app does not stack both by default. Main patterns stay; a new exercise never inherits another lift’s weight. Optional final-set detail on mains drives the next suggestion. Without that detail, advice stays conservative.</p>';
  if(state.training.ai && state.training.ai.blockKey===Math.floor((week-1)/4) && state.training.ai.note){
    html += '<div class="settings-note">Model note: '+esc(state.training.ai.note)+'</div>';
  }
  html += '<button type="button" class="quiet-btn" data-refresh="lift" style="margin:8px 0 14px">Refresh loads with the model</button>';
  html += '<div class="stats-grid"><div class="stat-card"><div class="stat-val">'+lifts.length+'</div><div class="stat-label">Lifts logged</div></div><div class="stat-card"><div class="stat-val">'+calcStreak()+'</div><div class="stat-label">Day streak</div></div></div>';
  html += '<div style="font-size:13px;font-weight:600;margin:6px 0 8px">This block</div>';
  WEEK_SHAPE.forEach((shape, di)=>{
    if(shape.type!=='lift') return;
    const day = dayTemplate(week, di);
    html += '<button type="button" class="shop-link" data-jump="'+di+'" style="margin-bottom:8px">'+esc(DAY_NAMES[di])+' · '+esc(day.label)+'</button>';
  });
  html += '<div style="font-size:13px;font-weight:600;margin:14px 0 8px">Recent sessions</div>';
  const recent = state.logs.filter(l=>l.v===2).slice().reverse().slice(0, 8);
  if(!recent.length && !(state.legacyLogs||[]).length) html += '<div class="empty-state">No sessions yet.</div>';
  recent.forEach(l=>{
    html += '<div class="history-item"><div class="history-date">Week '+l.week+' · '+esc(l.date||'')+'</div><div class="history-title">'+esc(l.name||l.type)+'</div><div class="history-detail">'+esc(historyDetail(l))+'</div></div>';
  });
  if((state.legacyLogs||[]).length){
    html += '<p class="menu-hint">'+state.legacyLogs.length+' earlier sessions from the previous plan are saved on this phone.</p>';
  }
  html += '<p class="menu-hint">Equipment is what a Blink or PureGym floor usually has: racks, barbells, dumbbells, cables, a Smith machine, and the common pin-select machines. Swap when a station is taken.</p>';
  host.innerHTML = html;
}

function historyDetail(l){
  if(l.type==='lift' && l.exercises){
    const short = l.exercises.filter(e=>e.result==='short').length;
    const easy = l.exercises.filter(e=>e.result==='easy').length;
    return l.exercises.length+' exercises'+(short?' · '+short+' short':'')+(easy?' · '+easy+' easy':'');
  }
  if(l.run) return l.run.minutes+' min'+(l.run.km?' · '+l.run.km+' km':'')+(l.run.pain?' · pain':'')+' · effort '+l.run.rpe;
  return 'Recovery';
}

function renderRun(){
  const host = document.getElementById('run-body');
  if(!host) return;
  const plan = displayRuns();
  const source = plan.source==='ai' ? 'Adjusted by the model' : 'Built-in plan';
  let html = '<div class="screen-title">Run</div>';
  html += '<p class="menu-hint" id="run-note">'+esc(plan.note)+'</p>';
  html += '<p class="ex-note" id="run-source">'+esc(source)+' · week '+state.currentWeek+'</p>';
  html += '<div class="settings-row"><label for="run-level">Running</label><select id="run-level"><option value="new"'+(state.running.level==='new'?' selected':'')+'>New to it</option><option value="consistent"'+(state.running.level!=='new'&&state.running.level!=='experienced'?' selected':'')+'>Consistent</option><option value="experienced"'+(state.running.level==='experienced'?' selected':'')+'>Experienced</option></select></div>';
  html += '<div class="settings-row"><label for="run-days">Days per week</label><select id="run-days"><option value="2"'+(state.running.daysPerWeek!==3?' selected':'')+'>2</option><option value="3"'+(state.running.daysPerWeek===3?' selected':'')+'>3</option></select></div>';
  html += '<button type="button" class="quiet-btn" data-refresh="run" style="margin:8px 0 14px">Refresh runs with the model</button>';
  plan.sessions.forEach(s=>{
    const logged = logEntry(state.currentWeek, s.dayIdx);
    html += '<article class="section-block" style="padding:12px 14px;margin-bottom:10px">';
    html += '<div class="history-title">'+esc(DAY_NAMES[s.dayIdx])+' · '+esc(s.title)+'</div>';
    html += '<div class="history-detail">'+s.minutes+' min · '+(s.kind==='quality'?'quality':'easy')+'</div>';
    html += '<p class="menu-detail">'+esc(s.detail)+'</p>';
    if(!(logged && logged.type==='run')){
      html += '<button type="button" class="log-btn ready" data-log-run="'+s.dayIdx+'" style="width:100%;margin:10px 0 0">Log this run</button>';
    }else html += '<p class="ex-note" style="margin-top:8px">Logged this week.</p>';
    html += '</article>';
  });
  const runs = (state.running.logs||[]).slice().reverse().slice(0, 6);
  html += '<div style="font-size:13px;font-weight:600;margin:8px 0">Recent runs</div>';
  if(!runs.length) html += '<div class="empty-state">No runs logged yet. The first week is a start, and the next one follows what you record.</div>';
  runs.forEach(r=>{
    html += '<div class="history-item"><div class="history-date">'+esc(r.title||'Run')+'</div><div class="history-detail">'+r.minutes+' min'+(r.km?' · '+r.km+' km':'')+' · effort '+r.rpe+(r.pain?' · pain':'')+'</div></div>';
  });
  html += '<p class="menu-hint">Two runs stay in the plan: one conversational, one flexible (easy or relaxed strides). Strides stay away from heavy lower-body days. Duration and intensity move one at a time, only after logged runs support it. Missing effort is unknown, not proof a run felt easy.</p>';
  const deferredRuns = (state.coaching.deferred||[]).filter(d=>d.type==='run');
  if(deferredRuns.length){
    html += '<div style="font-size:13px;font-weight:600;margin:8px 0">Deferred</div>';
    deferredRuns.forEach(d=>{
      html += '<button type="button" class="shop-link" data-log-run="'+d.dayIdx+'" data-log-run-week="'+d.week+'" style="margin-bottom:8px">Log deferred run · week '+d.week+' · '+esc(DAY_NAMES[d.dayIdx])+'</button>';
    });
  }
  host.innerHTML = html;
}

function setMealsPane(name){
  ['menu','shop','used'].forEach(id=>{
    const el = document.getElementById('pane-'+id);
    if(!el) return;
    const on = mealsPane===id;
    el.classList.toggle('active', on);
    el.setAttribute('aria-selected', on?'true':'false');
  });
}

function renderMeals(){
  const week = Math.max(1, viewWeek()+mealWeekOffset);
  ensureWeekMenu(week);
  const stats = weekMealStats(week);
  const plan = state.menu.plans[String(week)];
  const weekEl = document.getElementById('meals-week');
  if(weekEl){
    const fresh = plan && plan.source==='ai' ? 'Written for this week' : 'Changes each week';
    weekEl.textContent = 'Week '+week+' · '+phaseName(week)+' · '+stats.made+' of '+stats.total+' cooked · '+fresh;
  }
  const prev = document.getElementById('meals-prev');
  const next = document.getElementById('meals-next');
  if(prev) prev.disabled = week<=1;
  if(next) next.disabled = mealWeekOffset>=3;
  setMealsPane(mealsPane);
  const body = document.getElementById('meals-body');
  if(!body) return;
  if(mealsPane==='shop') body.innerHTML = renderShopPane(week, stats);
  else if(mealsPane==='used') body.innerHTML = renderUsedPane(week);
  else body.innerHTML = renderMenuPane(week);
}

function renderMenuPane(week){
  const plan = state.menu.plans[String(week)] || {};
  let html = '';
  if(plan.note) html += '<div class="settings-note" style="margin-bottom:10px">'+esc(plan.note)+'</div>';
  if(plan.sig && plan.sig!==menuSig(week) && weekHasActivity(week)){
    html += '<div class="alert"><span>A new week of meals is ready, and this one stayed because you already started it.</span><button type="button" data-refresh="meals">New menu</button></div>';
  }
  html += '<p class="menu-hint">Check a meal after you cook it. Swap any dish and the shopping list follows. Each new week writes a different menu.</p>';
  html += '<button type="button" class="quiet-btn" data-refresh="meals" style="margin:0 0 12px">New meals for this week</button>';
  for(let di=0; di<7; di++){
    const day = dayTemplate(week, di);
    const kind = day.type==='lift' ? 'Lifting' : day.type==='run' ? 'Running' : 'Rest';
    const nut = isTrainingDay(day.type) ? NUTRITION.training : NUTRITION.rest;
    html += '<section class="menu-day'+(di===viewDayIndex() && mealWeekOffset===0?' current':'')+'"><div class="menu-day-h"><strong>'+esc(day.day)+'</strong><span>'+kind+' · '+nut.cal+' cal</span></div>';
    MEAL_SLOTS.forEach(slot=>{
      const meal = chosenMeal(week, di, slot.id);
      const made = isMealMade(week, di, slot.id);
      html += '<div class="menu-slot'+(made?' made':'')+'"><label class="made-hit"><input type="checkbox" data-meal-made data-week="'+week+'" data-day="'+di+'" data-slot="'+slot.id+'" '+(made?'checked':'')+' aria-label="Mark '+slot.label+' on '+day.day+' cooked"></label><div><div class="meal-meta">'+slot.label+' · '+meal.minutes+' min · about '+fmtMoney(meal.cost)+'</div><select data-meal-choice data-week="'+week+'" data-day="'+di+'" data-slot="'+slot.id+'" aria-label="'+slot.label+' for '+day.day+'">'+mealOptions(week, di, slot.id)+'</select><div class="menu-detail">'+esc(meal.description||meal.detail)+'</div></div><button type="button" class="recipe-link" data-open-meal data-week="'+week+'" data-day="'+di+'" data-slot="'+slot.id+'">Recipe</button></div>';
    });
    html += '</section>';
  }
  return html;
}

function renderShopPane(week, stats){
  const rows = buildWeekShoppingList(week, shopOnlyUnmade);
  const buy = rows.filter(item=>!item.stocked);
  const stocked = rows.filter(item=>item.stocked);
  const boughtN = buy.filter(item=>state.menu.bought[buyKey(week, item.item, item.unit)]).length;
  const leftBuy = buy.length-boughtN;
  let list = '';
  if(!buy.length) list = '<div class="empty-state">Nothing left to buy for the meals still on this list.</div>';
  else {
    let aisle = '';
    buy.forEach(item=>{
      if(item.aisle!==aisle){ aisle = item.aisle; list += '<div class="aisle-label">'+esc(aisle)+'</div>'; }
      const bought = !!state.menu.bought[buyKey(week, item.item, item.unit)];
      const hint = item.hint ? ' · '+esc(item.hint) : '';
      list += '<label class="shop-item'+(bought?' bought':'')+'"><input type="checkbox" data-shop-item data-week="'+week+'" data-item="'+esc(item.item)+'" data-unit="'+esc(item.unit)+'" '+(bought?'checked':'')+'><span><span class="shop-name">'+esc(item.label)+' '+esc(groceryName(item.item, item.qty, item.unit))+'</span><span class="shop-uses">'+esc(usesLabel(item.uses))+hint+'</span></span></label>';
    });
  }
  let parked = '';
  if(stocked.length){
    parked = '<div class="aisle-label">Already in the kitchen</div><p class="menu-hint">Left off the list because you marked them on the Used page.</p>';
    stocked.forEach(item=>{
      parked += '<div class="shop-item"><span><span class="shop-name">'+esc(item.item)+'</span><span class="shop-uses">'+esc(usesLabel(item.uses))+'</span></span></div>';
    });
  }
  return '<div class="shop-hero"><strong>Week '+week+' shopping list</strong><p>Buy this once at the start of the week. Quantities are grocery-store amounts: pounds, dozens, cans, and bags.</p><div class="shop-stat">'+leftBuy+' to buy · about $'+weekCost(week)+' of food · '+stats.left+' meals still to cook</div></div><div class="shop-tools"><label class="made-toggle"><input type="checkbox" data-shop-unmade '+(shopOnlyUnmade?'checked':'')+'> Still to cook</label><div class="shop-actions"><button type="button" class="quiet-btn" data-copy-list>Copy</button><button type="button" class="quiet-btn" data-clear-shop data-week="'+week+'">Clear</button></div></div>'+list+parked;
}

function renderUsedPane(week){
  const prefs = menuPrefs();
  const diets = ['omnivore','pescatarian','vegetarian','dairy-free'];
  let html = '<div class="used-block"><h3>How you like to eat</h3><p class="menu-hint">The next menu uses this. A week you already started cooking stays until you ask for a new one.</p>';
  html += '<div class="edit-grid"><label>Diet<select id="pref-diet">'+diets.map(d=>'<option value="'+d+'"'+(prefs.diet===d?' selected':'')+'>'+d.charAt(0).toUpperCase()+d.slice(1)+'</option>').join('')+'</select></label>';
  html += '<label>Foods to skip<input id="pref-avoid" value="'+esc(prefs.avoid)+'" placeholder="mushrooms, cilantro"></label>';
  html += '<label>Foods you want more of<input id="pref-likes" value="'+esc(prefs.likes)+'" placeholder="beans, eggs, rice"></label>';
  html += '<label>Most meals under (minutes)<input id="pref-minutes" type="number" min="10" max="40" value="'+prefs.minutes+'"></label>';
  html += '<label>Servings<input id="pref-servings" type="number" min="1" max="4" value="'+prefs.servings+'"></label>';
  html += '<label>Anything else<textarea id="pref-note" placeholder="Keep breakfast no-cook on work days.">'+esc(prefs.note)+'</textarea></label></div>';
  html += '<button type="button" class="save-btn" data-save-prefs style="margin-top:10px">Save preferences</button></div>';
  const known = STAPLE_CHOICES.slice();
  Object.keys(state.menu.staples).forEach(name=>{ if(known.indexOf(name)<0) known.push(name); });
  html += '<div class="used-block"><h3>Already in the kitchen</h3><p class="menu-hint">Checked items stay off the shopping list.</p><div class="staple-grid">';
  known.forEach(name=>{
    const on = !!state.menu.staples[name];
    html += '<label><input type="checkbox" data-staple="'+esc(name)+'" '+(on?'checked':'')+'>'+esc(name)+'</label>';
  });
  html += '</div><div class="edit-grid" style="margin-top:8px"><label>Add a staple<input id="staple-add" placeholder="rice vinegar"></label></div><button type="button" class="quiet-btn" data-add-staple style="margin-top:8px">Add</button></div>';
  html += '<div class="used-block"><h3>What you have cooked</h3>';
  const history = state.menu.history||[];
  if(!history.length) html += '<div class="empty-state">Nothing cooked yet. Check a meal on the menu and it lands here, where you can change it.</div>';
  history.forEach((row, i)=>{
    const when = new Date(row.at);
    const date = when.toLocaleDateString('en-US', { month:'short', day:'numeric' });
    html += '<article class="history-item"><div class="history-date">Week '+row.week+' · '+esc(DAY_NAMES[row.dayIdx]||'')+' '+esc(row.slot)+' · '+date+'</div><div class="history-title">'+esc(row.meal.name)+'</div><div class="history-detail">'+esc(row.meal.description||row.meal.detail||'')+'</div><div class="history-actions"><button type="button" class="quiet-btn" data-edit-used="'+i+'">Edit</button><button type="button" class="quiet-btn" data-open-used="'+i+'">Recipe</button><button type="button" class="quiet-btn" data-forget-used="'+i+'">Remove</button></div></article>';
  });
  html += '</div><div class="used-block"><h3>Ingredients you have used</h3>';
  const roll = usedIngredientRollup();
  if(!roll.length) html += '<p class="menu-hint">Cooked meals will add up here.</p>';
  else {
    roll.slice(0, 16).forEach(item=>{
      html += '<div class="shop-item"><span><span class="shop-name">'+esc(fmtQty(item.qty))+' '+esc(item.unit)+' '+esc(item.item)+'</span></span></div>';
    });
  }
  html += '</div>';
  return html;
}

function renderSettings(){
  const u = unit();
  const unitEl = document.getElementById('set-unit');
  if(!unitEl) return;
  unitEl.value = u;
  document.getElementById('set-inc').value = incDisplay(state.settings.incKg, u);
  document.getElementById('set-inc-label').textContent = 'Upper-body increase ('+u+')';
  document.getElementById('set-level').value = state.settings.level==='intermediate' ? 'intermediate' : 'advanced';
  document.getElementById('set-rest').value = String(state.settings.restSec||90);
  document.getElementById('set-chime').checked = state.settings.chime!==false;
  document.getElementById('set-base').value = state.ai.baseUrl || 'https://api.openai.com/v1';
  document.getElementById('set-model').value = state.ai.model || 'gpt-4o-mini';
  document.getElementById('set-key').value = state.ai.key || '';
  const milli = rollSpend(state.ai).milli || 0;
  document.getElementById('spend-label').textContent = formatDollars(milli)+' of $3.00 this week';
  const fill = document.getElementById('spend-fill');
  if(fill){
    fill.style.width = Math.min(100, (milli/AI_CAP_MILLI)*100)+'%';
    fill.style.background = milli>=AI_CAP_MILLI ? 'var(--burn)' : 'var(--lift)';
  }
}

function saveSettings(){
  const u = document.getElementById('set-unit').value==='kg' ? 'kg' : 'lbs';
  const shown = parseFloat(document.getElementById('set-inc').value);
  if(isFinite(shown) && shown>0) state.settings.incKg = u==='lbs' ? shown/2.2046 : shown;
  state.settings.unit = u;
  state.settings.level = document.getElementById('set-level').value==='intermediate' ? 'intermediate' : 'advanced';
  state.settings.restSec = parseInt(document.getElementById('set-rest').value, 10)||90;
  state.settings.chime = document.getElementById('set-chime').checked;
  const base = document.getElementById('set-base').value.trim() || 'https://api.openai.com/v1';
  state.ai.baseUrl = base;
  state.ai.model = document.getElementById('set-model').value.trim() || 'gpt-4o-mini';
  state.ai.key = document.getElementById('set-key').value.trim();
  save();
  renderSettings();
  renderAll();
}

function onUnitChange(){
  const next = document.getElementById('set-unit').value==='kg' ? 'kg' : 'lbs';
  const prev = unit();
  const shown = parseFloat(document.getElementById('set-inc').value);
  if(next!==prev && isFinite(shown)){
    const kg = prev==='lbs' ? shown/2.2046 : shown;
    state.settings.incKg = kg;
    document.getElementById('set-inc').value = incDisplay(kg, next);
  }
  state.settings.unit = next;
  save();
  renderSettings();
  renderAll();
}

function onLevelChange(){
  const level = document.getElementById('set-level').value==='intermediate' ? 'intermediate' : 'advanced';
  state.settings.level = level;
  const u = unit();
  const suggested = level==='intermediate' ? (u==='lbs'?2.5:1.25) : (u==='lbs'?5:2.5);
  state.settings.incKg = u==='lbs' ? suggested/2.2046 : suggested;
  save();
  renderSettings();
}

function showTab(tab){
  if(activeTab==='settings' && tab!=='settings') saveSettings();
  activeTab = tab;
  document.querySelectorAll('.tab-bar button').forEach(btn=>{
    const on = btn.dataset.tab===tab;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on?'true':'false');
  });
  document.querySelectorAll('.screen').forEach(s=>s.classList.toggle('active', s.id==='screen-'+tab));
  const main = document.querySelector('main');
  if(main) main.scrollTop = 0;
  if(tab==='today') renderToday();
  if(tab==='lift'){ renderLift(); personalizeLift(false); }
  if(tab==='run'){ renderRun(); personalizeRun(false); }
  if(tab==='meals'){ renderMeals(); personalizeMeals(false); }
  if(tab==='settings') renderSettings();
}

function renderAll(){
  renderAlerts();
  renderToday();
  if(activeTab==='lift') renderLift();
  if(activeTab==='run') renderRun();
  if(activeTab==='meals') renderMeals();
  if(activeTab==='settings') renderSettings();
}

function openSwap(dayIdx, slot){
  const week = viewWeek();
  const prescribed = dayTemplate(week, dayIdx).slots[slot];
  const current = performedExercise(week, dayIdx, slot, prescribed.id, state.training);
  const keep = !!(state.training.blockSub||{})[subKey('block', week, dayIdx, slot)];
  const options = [];
  if(current.id!==prescribed.id) options.push(prescribed.exercise);
  substitutesFor(current).forEach(a=>options.push(a));
  const rows = options.map(a=>{
    const kg = suggestKg(a, week, state.training, state.settings);
    const w = a.step==='bw' ? 'Bodyweight' : fmtPlate(plateValue(kg, a, unit()))+' '+unit();
    return '<button type="button" class="sub-pick'+(a.id===current.id?' on':'')+'" data-pick="'+a.id+'" data-day="'+dayIdx+'" data-slot="'+slot+'"><span>'+esc(a.name)+'</span><span class="sub-meta">'+esc(EQUIP_LABEL[a.equip]||'')+' · '+esc(w)+'</span></button>';
  }).join('');
  openModal('If this station is taken', '<p>Same movement, different station. The weight shown is for the exercise you switch to.</p><label class="made-toggle" style="margin:10px 0 12px"><input type="checkbox" id="keep-block" '+(keep?'checked':'')+'> Keep for this 4-week block</label>'+rows);
}

function pickSub(dayIdx, slot, id){
  const week = viewWeek();
  const prescribed = dayTemplate(week, dayIdx).slots[slot].id;
  const keepEl = document.getElementById('keep-block');
  const keep = !!(keepEl && keepEl.checked);
  const sk = subKey('session', week, dayIdx, slot);
  const bk = subKey('block', week, dayIdx, slot);
  if(id===prescribed){
    delete state.training.sessionSub[sk];
    delete state.training.blockSub[bk];
  }else if(keep){
    state.training.blockSub[bk] = id;
    delete state.training.sessionSub[sk];
  }else{
    state.training.sessionSub[sk] = id;
    delete state.training.blockSub[bk];
  }
  delete draft[draftKey(week, dayIdx, slot)];
  save();
  closeModal();
  renderAll();
}

function openInfo(id){
  const ex = LIBRARY[id];
  if(!ex) return;
  openModal(ex.name, '<p>'+esc(ex.cue)+'</p><p>'+esc(PATTERN_LABEL[ex.pattern]||'')+' · '+esc(EQUIP_LABEL[ex.equip]||'')+'</p>');
}

function mealSheet(meal, editBtn){
  if(!meal || !meal.recipe) return '<p>No recipe for this one.</p>';
  const ing = meal.recipe.ingredients.map(i=>'<li>'+fmtQty(i.qty)+(i.unit?' '+esc(i.unit):'')+' '+esc(i.item)+'</li>').join('');
  const steps = meal.recipe.steps.map(s=>'<li>'+esc(s)+'</li>').join('');
  const meta = (meal.minutes?meal.minutes+' min':'')+(meal.cost?' · about '+fmtMoney(meal.cost):'');
  return '<p>'+esc(meal.description||meal.detail||'')+'</p>'+(meta?'<p>'+esc(meta)+'</p>':'')+'<h4>Ingredients</h4><ul>'+ing+'</ul><h4>Steps</h4><ul>'+steps+'</ul>'+(editBtn||'');
}
function openMeal(week, dayIdx, slot){
  const meal = chosenMeal(week, dayIdx, slot);
  openModal(meal.name, mealSheet(meal, '<button type="button" class="quiet-btn" data-edit-slot data-week="'+week+'" data-day="'+dayIdx+'" data-slot="'+slot+'" style="margin-top:12px">Edit this recipe</button>'));
}
function openUsedMeal(index){
  const row = (state.menu.history||[])[index];
  if(!row) return;
  openModal(row.meal.name, mealSheet(row.meal, '<button type="button" class="quiet-btn" data-edit-used="'+index+'" style="margin-top:12px">Edit this recipe</button>'));
}
function openMealEditor(target){
  const meal = target.kind==='history' ? state.menu.history[target.index] && state.menu.history[target.index].meal : chosenMeal(target.week, target.day, target.slot);
  if(!meal) return;
  const attr = target.kind==='history'
    ? 'data-save-edit data-kind="history" data-index="'+target.index+'"'
    : 'data-save-edit data-kind="slot" data-week="'+target.week+'" data-day="'+target.day+'" data-slot="'+target.slot+'"';
  const body = '<div class="edit-grid"><label>Name<input id="edit-name" value="'+esc(meal.name)+'"></label><label>Description<textarea id="edit-desc">'+esc(meal.description||meal.detail||'')+'</textarea></label><label>Minutes<input id="edit-min" type="number" min="5" max="40" value="'+(meal.minutes||20)+'"></label><label>About this much ($)<input id="edit-cost" type="number" min="1" max="12" step="0.25" value="'+(meal.cost||4)+'"></label><label>Ingredients, one per line<textarea id="edit-ing">'+esc(ingredientLines(meal))+'</textarea></label><p class="menu-hint">Example: 0.5 lb chicken thighs</p><label>Steps, one per line<textarea id="edit-steps">'+esc((meal.recipe.steps||[]).join('\n'))+'</textarea></label></div><button type="button" class="save-btn" '+attr+' style="margin-top:12px">Save recipe</button>';
  openModal('Edit recipe', body);
}
function saveMealEditor(btn){
  const name = document.getElementById('edit-name').value.replace(/\s+/g,' ').trim().slice(0, 80);
  const description = document.getElementById('edit-desc').value.replace(/\s+/g,' ').trim().slice(0, 400);
  const minutes = Math.round(Number(document.getElementById('edit-min').value));
  const cost = Number(document.getElementById('edit-cost').value);
  const ingredients = parseIngredientLines(document.getElementById('edit-ing').value);
  const steps = document.getElementById('edit-steps').value.split('\n').map(s=>s.trim()).filter(Boolean).slice(0, 6);
  if(name.length<3 || description.length<12 || ingredients.length<2 || steps.length<2){
    toast('Add a name, a description, two ingredients, and two steps');
    return;
  }
  const prev = btn.dataset.kind==='history' ? state.menu.history[+btn.dataset.index].meal : chosenMeal(+btn.dataset.week, +btn.dataset.day, btn.dataset.slot);
  const meal = {
    name, description, detail:description,
    timing:prev.timing||'',
    minutes: isFinite(minutes)?Math.max(5, Math.min(40, minutes)):20,
    cost: isFinite(cost)?Math.max(0.5, Math.min(12, Math.round(cost*100)/100)):4,
    recipe:{ ingredients, steps }
  };
  if(btn.dataset.kind==='history'){
    const row = state.menu.history[+btn.dataset.index];
    const previous = normName(row.meal.name);
    row.meal = meal;
    const plan = state.menu.plans[String(row.week)];
    const key = row.dayIdx+':'+row.slot;
    if(plan && plan.meals && plan.meals[key] && normName(plan.meals[key].name)===previous) plan.meals[key] = cloneMeal(meal);
  }else{
    replaceSlotMeal(+btn.dataset.week, +btn.dataset.day, btn.dataset.slot, meal);
    const id = mealKey(+btn.dataset.week, +btn.dataset.day, btn.dataset.slot)+':'+normName(meal.name);
    const row = state.menu.history.find(item=>item.id===id);
    if(row) row.meal = cloneMeal(meal);
  }
  save();
  closeModal();
  renderAll();
  toast('Recipe saved');
}
function saveMealPrefs(){
  const prefs = menuPrefs();
  prefs.diet = document.getElementById('pref-diet').value || 'omnivore';
  prefs.avoid = document.getElementById('pref-avoid').value.trim().slice(0, 160);
  prefs.likes = document.getElementById('pref-likes').value.trim().slice(0, 160);
  prefs.note = document.getElementById('pref-note').value.trim().slice(0, 240);
  prefs.minutes = Math.max(10, Math.min(40, Math.round(Number(document.getElementById('pref-minutes').value)||25)));
  prefs.servings = clampServings(document.getElementById('pref-servings').value);
  save();
  const week = Math.max(1, viewWeek()+mealWeekOffset);
  if(weekHasActivity(week)) toast('Saved. This week stays until you ask for a new menu.');
  else {
    toast('Saved. The next menu will use this.');
    personalizeMeals(false);
  }
  renderMeals();
}

function openModal(title, bodyHtml){
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  const overlay = document.getElementById('modal-overlay');
  overlay.classList.add('show');
  document.body.style.overflow = 'hidden';
  const closeBtn = overlay.querySelector('.modal-close');
  if(closeBtn) closeBtn.focus();
}
function closeModal(){
  document.getElementById('modal-overlay').classList.remove('show');
  document.body.style.overflow = '';
}
function closeModalBg(e){ if(e.target.id==='modal-overlay') closeModal(); }

function toast(msg){
  const el = document.getElementById('toast');
  if(!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(()=>el.classList.remove('show'), 2400);
}

function toggle(bodyId, chevId){
  const body = document.getElementById(bodyId);
  const chev = document.getElementById(chevId);
  if(!body) return;
  body.classList.toggle('open');
  if(chev) chev.classList.toggle('open');
}

let restTimer = null, restUntil = 0, restTotal = 90, audioCtx = null;
function unlockAudio(){
  try{
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return;
    audioCtx = audioCtx || new Ctx();
    if(audioCtx.state==='suspended') audioCtx.resume();
  }catch(e){}
}
function chime(){
  if(state.settings.chime===false) return;
  try{
    unlockAudio();
    if(!audioCtx) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = 880;
    o.type = 'sine';
    const t = audioCtx.currentTime;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t+0.38);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(t); o.stop(t+0.4);
  }catch(e){}
}
function startRest(seconds, label){
  unlockAudio();
  restTotal = seconds || state.settings.restSec || 90;
  restUntil = Date.now()+restTotal*1000;
  document.getElementById('rest-label').textContent = label || 'Rest';
  document.getElementById('rest-bar').classList.add('show');
  document.body.classList.add('resting');
  tickRest();
  if(restTimer) clearInterval(restTimer);
  restTimer = setInterval(tickRest, 250);
}
function tickRest(){
  const leftMs = restUntil-Date.now();
  if(leftMs<=0){ stopRest(true); return; }
  const left = Math.ceil(leftMs/1000);
  document.getElementById('rest-time').textContent = Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
  const fill = document.getElementById('rest-fill');
  if(fill) fill.style.transform = 'scaleX('+(leftMs/(restTotal*1000))+')';
}
function stopRest(done){
  if(restTimer){ clearInterval(restTimer); restTimer = null; }
  restUntil = 0;
  const bar = document.getElementById('rest-bar');
  if(bar) bar.classList.remove('show');
  document.body.classList.remove('resting');
  if(!done) return;
  try{ if(navigator.vibrate) navigator.vibrate([180,80,180]); }catch(e){}
  chime();
  toast('Rest done');
}

function onPip(dayIdx, slot, pip){
  const week = viewWeek();
  const day = dayTemplate(week, dayIdx);
  const spec = day.slots[slot];
  const ex = performedExercise(week, dayIdx, slot, spec.id, state.training);
  const key = setKey(week, dayIdx, slot, ex.id);
  const cur = state.setProgress[key]||0;
  const sets = setsFor(spec.role, day.scheme);
  const next = pip+1===cur ? pip : pip+1;
  state.setProgress[key] = Math.max(0, Math.min(sets, next));
  save();
  if(next>cur) startRest(restFor(spec.role, day.scheme), ex.name);
  renderToday();
}

function jumpToDay(dayIdx){
  const target = (state.currentWeek-1)*7+dayIdx;
  const offset = target-currentAbsoluteDay();
  if(offset<0 || offset>FORWARD_PREVIEW_DAYS) { showTab('today'); return; }
  state.viewOffset = offset;
  save();
  showTab('today');
}

// Coaching exports deliberately project workout fields, never the full saved state.
function coachingExport(source, now = Date.now()){
  const since = now - 42 * 24 * 60 * 60 * 1000;
  const rows = list => Array.isArray(list) ? list : [];
  const inWindow = at => Number.isFinite(at) && at >= since && at <= now;
  const number = value => Number.isFinite(value) ? value : null;
  const label = value => typeof value === 'string' ? value : null;
  const reps = value => typeof value === 'string' || Number.isFinite(value) ? value : null;
  const date = ms => {
    const d = new Date(ms);
    return [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')].join('-');
  };
  const lifting = [
    ...rows(source.logs).filter(l => l?.type === 'lift' && l.v === 2).map(l => [l, false]),
    ...rows(source.legacyLogs).filter(l => l?.type === 'lift').map(l => [l, true])
  ].filter(([l]) => inWindow(l.timestamp)).sort(([a],[b]) => a.timestamp-b.timestamp)
    .map(([l, legacy]) => ({
      date: date(l.timestamp),
      programWeek: number(l.week),
      session: label(l.name),
      legacy,
      shortSession: !legacy && !!l.shortSession,
      exercises: rows(l.exercises).filter(e => e && typeof e === 'object').map(e => {
        const coach = e.coach && typeof e.coach === 'object' ? e.coach : null;
        return {
          exercise: label(e.name),
          exerciseId: legacy ? null : label(e.performedId),
          weightKg: number(legacy ? e.weight : e.weightKg),
          targetReps: reps(e.reps),
          targetSets: number(e.sets),
          setsChecked: number(e.setsChecked),
          result: !legacy && ['hit', 'short', 'easy'].includes(e.result) ? e.result : null,
          actualReps: coach && Number.isFinite(Number(coach.actualReps)) ? Number(coach.actualReps) : null,
          repsLeft: coach ? (coach.rir==='3+'||coach.rir===3 ? '3+' : (coach.rir===0||coach.rir===1||coach.rir===2 ? coach.rir : null)) : null,
          completedPrescribed: coach && typeof coach.completed === 'boolean' ? coach.completed : null,
          pain: coach && typeof coach.pain === 'boolean' ? coach.pain : null
        };
      })
    }));
  // The same run can also be embedded in a day log. Read the run list only.
  const running = rows(source.running?.logs).filter(r => r && inWindow(r.at))
    .sort((a,b) => a.at-b.at).map(r => ({
      date: date(r.at),
      programWeek: number(r.week),
      session: label(r.title),
      role: label(r.role),
      kind: label(r.kind),
      minutes: number(r.minutes),
      distanceKm: Number.isFinite(r.km) && r.km > 0 ? r.km : null,
      effortOutOf10: number(r.rpe),
      painReported: typeof r.pain === 'boolean' ? r.pain : null
    }));
  const mobility = rows(source.mobility?.logs).filter(m => m && inWindow(m.at))
    .sort((a,b)=>a.at-b.at).map(m => ({
      date: date(m.at),
      programWeek: number(m.week),
      limitation: label(m.limitation),
      before: label(m.before),
      after: label(m.after),
      priorities: Array.isArray(m.priorities) ? m.priorities : [],
      screen: m.screen && typeof m.screen === 'object' ? {
        kneeWallL: number(m.screen.kneeWallL),
        kneeWallR: number(m.screen.kneeWallR),
        squatLimit: label(m.screen.squatLimit),
        overhead: label(m.screen.overhead)
      } : null
    }));
  return {
    format: 'progressions-coaching',
    schemaVersion: 2,
    window: { days: 42, from: date(since), through: date(now) },
    notes: [
      'Lifting target reps and sets are prescriptions, not measured actual counts. Actual reps and reps left are optional coaching fields.',
      'Sets checked are button taps, not proof every rep was completed.',
      'Running effort may be null when unknown. A null distance means unlogged. Missing effort is not proof a run felt easy.',
      'Legacy lifting entries came from the previous program; check their weights before comparing across versions.',
      'Mobility priorities come from a simple screen and logs; they are not a diagnosis.'
    ],
    lifting,
    running,
    mobility
  };
}

async function exportForCoaching(){
  const data = coachingExport(state);
  if(!data.lifting.length && !data.running.length && !(data.mobility&&data.mobility.length)){
    toast('No lifts, runs, or mobility logged in the last 6 weeks.');
    return;
  }
  const filename = 'Progressions-coaching-' + data.window.through + '.json';
  const contents = JSON.stringify(data, null, 2);
  if(typeof File === 'function' && navigator.canShare && navigator.share){
    try{
      const file = new File([contents], filename, { type:'application/json' });
      if(navigator.canShare({ files:[file] })){
        await navigator.share({ files:[file] });
        return;
      }
    }catch(e){
      if(e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(new Blob([contents], { type:'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function onClick(e){
  const t = e.target;
  if(e.target && e.target.id==='modal-overlay'){ closeModal(); return; }
  if(t.closest('#modal-close')){ closeModal(); return; }
  const tab = t.closest('.tab-bar [data-tab]');
  if(tab){ showTab(tab.dataset.tab); return; }
  if(t.closest('#prev-day')){ changeDay(-1); return; }
  if(t.closest('#next-day')){ changeDay(1); return; }
  if(t.closest('#today-pill')){
    if(state.viewOffset!==0){ state.viewOffset = 0; save(); renderToday(); }
    return;
  }
  const dismiss = t.closest('[data-dismiss]');
  if(dismiss){
    const kind = dismiss.dataset.dismiss;
    if(kind==='welcome') state.training.welcome = false;
    else state.ai.alerts = (state.ai.alerts||[]).filter(a=>a.kind!==kind);
    save();
    renderAlerts();
    return;
  }
  if(t.closest('[data-skip]')){ advance(); save(); renderAll(); return; }
  if(t.closest('[data-defer]')){ deferCurrent(); return; }
  if(t.closest('[data-log]')){ logCurrent(); return; }
  const accept = t.closest('[data-accept-advice]');
  if(accept){
    const week = viewWeek();
    const dayIdx = +accept.dataset.day;
    const slot = +accept.dataset.acceptAdvice;
    const day = dayTemplate(week, dayIdx);
    const spec = day.slots.find(s=>s.slot===slot);
    if(spec){
      const performed = performedExercise(week, dayIdx, slot, spec.id, state.training);
      const advice = adviseLift(performed, week, state.logs, state.training, state.settings);
      state.coaching.accepted[draftKey(week, dayIdx, slot)] = { weightKg:advice.acceptKg, reps:advice.reps, action:advice.action };
      const key = draftKey(week, dayIdx, slot);
      draft[key] = Object.assign({ result:'hit' }, draft[key], { weightKg:advice.acceptKg, repsOverride:advice.reps });
      save();
      renderToday();
      toast('Suggestion accepted — edit to override');
    }
    return;
  }
  const unlog = t.closest('[data-unlog]');
  if(unlog){ undoDay(viewWeek(), +unlog.dataset.unlog); return; }
  const pip = t.closest('[data-pip]');
  if(pip){ onPip(+pip.dataset.day, +pip.dataset.slot, +pip.dataset.pip); return; }
  const swap = t.closest('[data-swap]');
  if(swap){ openSwap(+swap.dataset.day, +swap.dataset.swap); return; }
  const pick = t.closest('[data-pick]');
  if(pick){ pickSub(+pick.dataset.day, +pick.dataset.slot, pick.dataset.pick); return; }
  const info = t.closest('[data-info]');
  if(info){ openInfo(info.dataset.info); return; }
  const move = t.closest('[data-move]');
  if(move){ openModal('Prep', '<p>'+esc(move.dataset.move)+'</p>'); return; }
  const result = t.closest('[data-result]');
  if(result && !result.disabled){
    const key = draftKey(viewWeek(), +result.dataset.day, +result.dataset.slot);
    draft[key] = Object.assign({ result:'hit' }, draft[key], { result:result.dataset.result });
    renderToday();
    return;
  }
  const recipe = t.closest('[data-open-meal]');
  if(recipe){ openMeal(recipe.dataset.week?+recipe.dataset.week:viewWeek(), +recipe.dataset.day, recipe.dataset.slot); return; }
  const editSlot = t.closest('[data-edit-slot]');
  if(editSlot){ openMealEditor({ kind:'slot', week:+editSlot.dataset.week, day:+editSlot.dataset.day, slot:editSlot.dataset.slot }); return; }
  const editUsed = t.closest('[data-edit-used]');
  if(editUsed){ openMealEditor({ kind:'history', index:+editUsed.dataset.editUsed }); return; }
  const openUsed = t.closest('[data-open-used]');
  if(openUsed){ openUsedMeal(+openUsed.dataset.openUsed); return; }
  const forget = t.closest('[data-forget-used]');
  if(forget){
    state.menu.history.splice(+forget.dataset.forgetUsed, 1);
    save(); renderMeals(); return;
  }
  const saveEdit = t.closest('[data-save-edit]');
  if(saveEdit){ saveMealEditor(saveEdit); return; }
  if(t.closest('[data-save-prefs]')){ saveMealPrefs(); return; }
  if(t.closest('[data-add-staple]')){
    const input = document.getElementById('staple-add');
    const name = normName(input && input.value);
    if(name){ state.menu.staples[name] = true; save(); renderMeals(); }
    return;
  }
  const tog = t.closest('[data-toggle]');
  if(tog && !t.closest('input,select,button.recipe-link')){ toggle(tog.dataset.toggle, tog.dataset.chev); return; }
  const jump = t.closest('[data-jump]');
  if(jump){ jumpToDay(+jump.dataset.jump); return; }
  const refresh = t.closest('[data-refresh]');
  if(refresh){
    if(refresh.dataset.refresh==='meals'){
      const week = Math.max(1, viewWeek()+mealWeekOffset);
      if(weekHasActivity(week) && !confirm('Replace this week’s meals? Cooked checks reset. What you already cooked stays on the Used page.')) return;
      if(weekHasActivity(week)) clearWeekProgress(week);
      state.menu.salt = (state.menu.salt||0)+1;
      save();
      if(!String(state.ai.key||'').trim()){
        installBuiltinMenu(week);
        save();
        renderAll();
        toast('New built-in meals for this week');
      }else personalizeMeals(true);
      return;
    }
    if(!String(state.ai.key||'').trim()){ toast('Add an API key in Settings. The built-in plan stays on until then.'); return; }
    if(refresh.dataset.refresh==='run') personalizeRun(true);
    else personalizeLift(true);
    return;
  }
  const logRunBtn = t.closest('[data-log-run]');
  if(logRunBtn){
    const weekOpt = logRunBtn.dataset.logRunWeek!=null ? +logRunBtn.dataset.logRunWeek : undefined;
    logRunDay(+logRunBtn.dataset.logRun, false, weekOpt);
    return;
  }
  const logMobBtn = t.closest('[data-log-mobility]');
  if(logMobBtn){
    const weekOpt = logMobBtn.dataset.logMobilityWeek!=null ? +logMobBtn.dataset.logMobilityWeek : undefined;
    logMobilityDay(+logMobBtn.dataset.logMobility, weekOpt);
    return;
  }
  const pane = t.closest('[data-meals-pane]');
  if(pane){ mealsPane = pane.dataset.mealsPane; renderMeals(); return; }
  if(t.closest('#meals-prev')){ if(mealWeekOffset>-viewWeek()+1){ mealWeekOffset--; renderMeals(); personalizeMeals(false); } return; }
  if(t.closest('#meals-next')){ if(mealWeekOffset<3){ mealWeekOffset++; renderMeals(); personalizeMeals(false); } return; }
  if(t.closest('[data-copy-list]')){ copyShoppingList(); return; }
  const clearShop = t.closest('[data-clear-shop]');
  if(clearShop){
    if(confirm('Clear the check marks on this week’s shopping list?')){ clearShopChecks(+clearShop.dataset.week); renderMeals(); }
    return;
  }
  if(t.closest('#open-shop')){ mealsPane = 'shop'; showTab('meals'); return; }
  if(t.closest('#export-coaching')){ exportForCoaching(); return; }
  if(t.closest('#save-settings')){ saveSettings(); toast('Saved'); return; }
  if(t.closest('#reset-week')){
    if(!confirm('Go back to day 1 of week 1? Logged sessions stay.')) return;
    state.currentWeek = 1; state.currentDayIdx = 0; state.viewOffset = 0;
    save(); renderAll(); toast('Back to day 1');
    return;
  }
  if(t.closest('#clear-history')){
    if(!confirm('Clear logged sessions, run history, and saved weights? Meals and the API key stay.')) return;
    state.logs = []; state.legacyLogs = []; state.setProgress = {};
    state.training.seed = {}; state.training.loads = {}; state.training.patternNudge = {};
    state.training.sessionSub = {}; state.training.blockSub = {}; state.training.ai = null;
    state.training.carried = false;
    state.running.logs = []; state.running.ai = null; state.running.lastProgress = null;
    state.mobility = {screen:null,priorities:[],priorityUntil:0,logs:[]};
    state.coaching = {shortSession:false,accepted:{},deferred:[]};
    state.currentWeek = 1; state.currentDayIdx = 0; state.viewOffset = 0;
    commitLoads(); save(); renderAll(); toast('History cleared');
  }
}

function onChange(e){
  const t = e.target;
  if(t.matches('[data-weight]')){
    const kg = toKg(t.value);
    if(!isFinite(kg)) return;
    const key = draftKey(viewWeek(), +t.dataset.day, +t.dataset.weight);
    draft[key] = Object.assign({ result:'hit' }, draft[key], { weightKg:kg });
    delete state.coaching.accepted[key];
    return;
  }
  if(t.matches('[data-short-session]')){
    state.coaching.shortSession = !!t.checked;
    save();
    renderToday();
    return;
  }
  if(t.matches('[data-coach-reps],[data-coach-rir],[data-coach-completed],[data-coach-pain]')){
    const slot = +(t.dataset.coachReps||t.dataset.coachRir||t.dataset.coachCompleted||t.dataset.coachPain);
    const dayIdx = +t.dataset.day;
    const key = draftKey(viewWeek(), dayIdx, slot);
    const d = draft[key] || { result:'hit' };
    const root = t.closest('.lift-card') || document.getElementById('day-content');
    if(root){
      const reps = root.querySelector('[data-coach-reps="'+slot+'"]');
      const rir = root.querySelector('[data-coach-rir="'+slot+'"]');
      const completed = root.querySelector('[data-coach-completed="'+slot+'"]');
      const pain = root.querySelector('[data-coach-pain="'+slot+'"]');
      if(reps) d.actualReps = reps.value;
      if(rir) d.rir = rir.value;
      if(completed) d.completed = completed.value;
      if(pain) d.pain = pain.checked;
    }
    draft[key] = d;
    return;
  }
  if(t.matches('[data-mob-screen],[data-mob-limitation],[data-mob-before],[data-mob-after]')){
    const week = viewWeek();
    const dayIdx = t.dataset.day!=null ? +t.dataset.day : viewDayIndex();
    const key = 'mob:'+week+':'+dayIdx;
    const d = draft[key] || {};
    if(t.matches('[data-mob-screen]')) d[t.dataset.mobScreen] = t.value;
    if(t.matches('[data-mob-limitation]')) d.limitation = t.value;
    if(t.matches('[data-mob-before]')) d.before = t.value;
    if(t.matches('[data-mob-after]')) d.after = t.value;
    draft[key] = d;
    return;
  }
  if(t.matches('[data-result]')) return;
  if(t.matches('[data-run-min],[data-run-km],[data-run-rpe],[data-run-pain],[data-run-mobility]')){
    const week = viewWeek();
    const dayIdx = viewDayIndex();
    const key = 'run:'+week+':'+dayIdx;
    const d = draft[key] || {};
    const root = document.getElementById('day-content');
    if(root){
      const min = root.querySelector('[data-run-min]');
      const km = root.querySelector('[data-run-km]');
      const rpe = root.querySelector('[data-run-rpe]');
      const pain = root.querySelector('[data-run-pain]');
      const mob = root.querySelector('[data-run-mobility]');
      if(min) d.minutes = min.value;
      if(km) d.km = km.value;
      if(rpe) d.rpe = rpe.value;
      if(pain) d.pain = pain.checked;
      if(mob) d.logMobility = mob.checked;
      draft[key] = d;
    }
    return;
  }
  if(t.matches('[data-made-slot]')){
    setMealMade(viewWeek(), +t.dataset.day, t.dataset.madeSlot, t.checked);
    const row = t.closest('.meal-row');
    if(row) row.classList.toggle('made', t.checked);
    const meta = document.getElementById('nut-meta-'+t.dataset.day);
    if(meta){
      const n = MEAL_SLOTS.filter(s=>isMealMade(viewWeek(), +t.dataset.day, s.id)).length;
      const day = dayTemplate(viewWeek(), +t.dataset.day);
      const train = isTrainingDay(day.type);
      const nut = train ? NUTRITION.training : NUTRITION.rest;
      meta.textContent = n+'/3 meals · '+nut.cal+' cal · '+(train?'Training day':'Rest day');
    }
    return;
  }
  if(t.matches('[data-meal-choice]')){
    applyMealChoice(+t.dataset.week, +t.dataset.day, t.dataset.slot, t.value);
    renderToday(); renderMeals(); return;
  }
  if(t.matches('[data-staple]')){
    const name = t.dataset.staple;
    if(t.checked) state.menu.staples[name] = true;
    else delete state.menu.staples[name];
    save();
    return;
  }
  if(t.matches('[data-meal-made]')){
    setMealMade(+t.dataset.week, +t.dataset.day, t.dataset.slot, t.checked);
    renderToday(); renderMeals(); return;
  }
  if(t.matches('[data-shop-item]')){
    ensureMenu();
    const week = +t.dataset.week || viewWeek();
    const k = buyKey(week, t.dataset.item, t.dataset.unit||'');
    if(t.checked) state.menu.bought[k] = true; else delete state.menu.bought[k];
    save(); renderMeals(); return;
  }
  if(t.matches('[data-shop-unmade]')){ shopOnlyUnmade = t.checked; renderMeals(); return; }
  if(t.matches('#run-level')){
    state.running.level = t.value;
    state.running.ai = null;
    save(); renderRun(); renderToday(); return;
  }
  if(t.matches('#run-days')){
    state.running.daysPerWeek = t.value==='3' ? 3 : 2;
    state.running.ai = null;
    save(); renderRun(); return;
  }
  if(t.matches('#set-unit')) onUnitChange();
  if(t.matches('#set-level')) onLevelChange();
}

async function copyShoppingList(){
  const week = Math.max(1, viewWeek()+mealWeekOffset);
  const text = shoppingListText(week);
  if(!text){ toast('Nothing left to copy'); return; }
  try{ await navigator.clipboard.writeText(text); toast('Unchecked items copied'); }
  catch(e){ toast('Could not copy the list'); }
}

async function watchUpdates(){
  if(sessionStorage.getItem('prog-just-updated')==='1'){
    sessionStorage.removeItem('prog-just-updated');
    toast('Updated to the latest version');
  }
  const check = async ()=>{
    try{
      const res = await fetch('./version.json?ts='+Date.now(), { cache:'no-store' });
      if(!res.ok) return;
      const data = await res.json();
      if(!data.version || String(data.version)===APP_VERSION){
        const url = new URL(location.href);
        if(url.searchParams.has('v')){
          url.searchParams.delete('v');
          history.replaceState(null, '', url.pathname+url.search+url.hash);
        }
        return;
      }
      if(sessionStorage.getItem('prog-reload')===String(data.version)){
        flagAlert('update', 'A newer version is on the site. If this screen still looks old, delete the home-screen icon once and add it again. After this version, opening the app pulls updates on its own.', false);
        return;
      }
      sessionStorage.setItem('prog-reload', String(data.version));
      sessionStorage.setItem('prog-just-updated', '1');
      const url = new URL(location.href);
      url.searchParams.set('v', data.version);
      location.replace(url.href);
    }catch(e){}
  };
  await check();
  document.addEventListener('visibilitychange', ()=>{ if(!document.hidden){ check(); if(restTimer) tickRest(); } });
  if(!('serviceWorker' in navigator)) return;
  try{
    const reg = await navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' });
    const kick = ()=>reg.update().catch(()=>{});
    kick();
    document.addEventListener('visibilitychange', ()=>{ if(!document.hidden) kick(); });
    if(reg.waiting) reg.waiting.postMessage({ type:'SKIP_WAITING' });
    reg.addEventListener('updatefound', ()=>{
      const nw = reg.installing;
      if(!nw) return;
      nw.addEventListener('statechange', ()=>{
        if(nw.state==='installed' && navigator.serviceWorker.controller) nw.postMessage({ type:'SKIP_WAITING' });
      });
    });
    let once = false;
    navigator.serviceWorker.addEventListener('controllerchange', ()=>{
      if(once) return;
      once = true;
      sessionStorage.setItem('prog-just-updated', '1');
      location.reload();
    });
  }catch(e){}
}

load();
ensureWeekMenu(state.currentWeek);
renderAll();
personalizeMeals(false);
document.body.addEventListener('click', onClick);
document.body.addEventListener('change', onChange);
document.getElementById('rest-skip').addEventListener('click', ()=>stopRest(false));
document.addEventListener('keydown', e=>{
  if(e.key!=='Escape') return;
  if(document.getElementById('modal-overlay').classList.contains('show')) closeModal();
  else if(document.getElementById('rest-bar').classList.contains('show')) stopRest(false);
});
watchUpdates();
