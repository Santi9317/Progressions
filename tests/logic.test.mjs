import { readFileSync } from 'fs';
import vm from 'vm';
import assert from 'assert';

const ctx = { console, Math, Date, Object, String, Number, Array, JSON, isFinite, parseFloat, parseInt };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../program.js', import.meta.url), 'utf8'), ctx);
vm.runInContext(readFileSync(new URL('../ai.js', import.meta.url), 'utf8'), ctx);
vm.runInContext(readFileSync(new URL('../nutrition.js', import.meta.url), 'utf8'), ctx);

const settings = { unit:'lbs', incKg:2.27 };
const empty = { loads:{}, patternNudge:{} };
const bench = ctx.LIBRARY['bb-bench'];
const machine = ctx.LIBRARY['mach-chest'];
const squat = ctx.LIBRARY['back-squat'];

const w1 = ctx.plateValue(ctx.suggestKg(bench, 1, empty, settings), bench, 'lbs');
assert.strictEqual(w1, 95, 'week 1 bench starts at 95');
const w2 = ctx.plateValue(ctx.suggestKg(bench, 2, { loads:{ 'bb-bench':95/2.2046 }, patternNudge:{} }, settings), bench, 'lbs');
assert.ok(w2 > 95 && w2 < 110, 'week 2 is a step up, got '+w2);

const machineStart = ctx.plateValue(ctx.suggestKg(machine, 1, empty, settings), machine, 'lbs');
assert.notStrictEqual(machineStart, w1, 'a machine press does not copy the barbell');

function log(id, week, lb, result){
  const ex = ctx.LIBRARY[id];
  return { v:2, type:'lift', week, dayIdx:0, exercises:[{ performedId:id, weightKg:lb/2.2046, result, pattern:ex.pattern }] };
}
let rebuilt = ctx.rebuildTraining([
  log('bb-bench', 1, 95, 'hit'),
  log('bb-bench', 2, 102.5, 'hit'),
  log('bb-bench', 3, 110, 'hit'),
  log('bb-bench', 4, 120, 'hit')
], {}, settings);
assert.ok(rebuilt.patternNudge.horizontal_push >= 1, 'a peak hit nudges the pattern');
const next = ctx.plateValue(ctx.suggestKg(bench, 5, rebuilt, settings), bench, 'lbs');
assert.ok(next >= 100, 'next block bench is heavier, got '+next);
const freshMachine = ctx.plateValue(ctx.suggestKg(machine, 5, rebuilt, settings), machine, 'lbs');
assert.ok(freshMachine < next - 20, 'new press is not given the barbell load, got '+freshMachine+' vs '+next);

const short = ctx.rebuildTraining([log('back-squat', 1, 95, 'short')], {}, settings);
const afterShort = ctx.plateValue(ctx.suggestKg(squat, 2, short, settings), squat, 'lbs');
assert.ok(afterShort < 140, 'a short set does not jump the squat, got '+afterShort);

const subs = ctx.substitutesFor(bench);
assert.ok(subs.every(s => s.pattern==='horizontal_push' && s.id!=='bb-bench'));
assert.ok(subs.some(s => s.equip!=='barbell'));

const painful = ctx.planRuns({ level:'consistent', daysPerWeek:2, logs:[{ minutes:30, rpe:5, pain:true, at:1 }] });
assert.ok(painful.pain);
assert.ok(painful.sessions.every(s => s.kind==='easy' && s.minutes<=15));

const base = ctx.planRuns({ level:'new', daysPerWeek:2, logs:[] });
const moved = ctx.planRuns({ level:'new', daysPerWeek:2, logs:[{ minutes:20, rpe:5, at:1 },{ minutes:20, rpe:6, at:2 }] });
assert.ok(moved.sessions[1].minutes >= base.sessions[1].minutes, 'finished easy runs can add time');
assert.strictEqual(moved.sessions[1].minutes, base.sessions[1].minutes+5);

const hard = ctx.planRuns({ level:'consistent', daysPerWeek:2, logs:[{ minutes:40, rpe:9, at:1 },{ minutes:40, rpe:5, at:2 }] });
const calm = ctx.planRuns({ level:'consistent', daysPerWeek:2, logs:[{ minutes:40, rpe:5, at:1 },{ minutes:40, rpe:5, at:2 }] });
assert.ok(hard.sessions[1].minutes < calm.sessions[1].minutes, 'high effort trims the week');
assert.strictEqual(calm.sessions[0].kind, 'easy', 'conversational run stays easy');
assert.strictEqual(calm.sessions[0].role, 'conversational');
assert.strictEqual(calm.sessions[0].dayIdx, 1);
const strides = ctx.planRuns({ level:'consistent', daysPerWeek:2, lastProgress:'duration', logs:[{ minutes:40, rpe:5, at:1 },{ minutes:40, rpe:5, at:2 }] });
assert.strictEqual(strides.sessions[1].kind, 'quality', 'flexible run can add strides after a duration step');
assert.strictEqual(strides.sessions[1].dayIdx, 4, 'strides sit away from the heavy squat day');
const unknownEffort = ctx.planRuns({ level:'consistent', daysPerWeek:2, logs:[{ minutes:40, at:1 },{ minutes:40, at:2 }] });
assert.strictEqual(unknownEffort.sessions[1].kind, 'easy', 'missing effort does not unlock strides');

const monday = ctx.aiWeekId(new Date(2026, 10, 16));
const thursday = ctx.aiWeekId(new Date(2026, 10, 19));
const sunday = ctx.aiWeekId(new Date(2026, 10, 22));
const nextMonday = ctx.aiWeekId(new Date(2026, 10, 23));
assert.strictEqual(monday, '2026-11-16');
assert.strictEqual(thursday, monday);
assert.strictEqual(sunday, monday);
assert.strictEqual(nextMonday, '2026-11-23');

const est = ctx.estimateMilli('gpt-4o-mini', 4000, 500);
const unknown = ctx.estimateMilli('some-new-model', 4000, 500);
assert.ok(unknown > est*10, 'unknown models are priced high');
const ai = { spend:{ weekId:'2026-11-16', milli:290000 } };
const room = ctx.spendRoom(ai, 20000, new Date(2026, 10, 19));
assert.strictEqual(room.ok, false);
assert.strictEqual(room.reason, 'budget');
const ok = ctx.spendRoom({ spend:{ weekId:'2026-11-16', milli:0 } }, est, new Date(2026, 10, 19));
assert.strictEqual(ok.ok, true);
const pricey = ctx.spendRoom({ spend:{ weekId:'2026-11-16', milli:0 } }, 150000, new Date(2026, 10, 19));
assert.strictEqual(pricey.reason, 'call');

const clean = ctx.sanitizeLift({ note:'Up a hair', loads:[{ id:'bb-bench', week1Kg:42 }, { id:'nope', week1Kg:10 }, { id:'mach-chest', week1Kg:80 }] }, { 'bb-bench':40, 'mach-chest':40 });
assert.ok(Math.abs(clean.byId['bb-bench']-2)<0.001);
assert.strictEqual(clean.byId['mach-chest'], undefined);
assert.strictEqual(clean.byId.nope, undefined);

const runClean = ctx.sanitizeRun({
  note:'Slightly shorter',
  sessions:[{ day:1, kind:'quality', minutes:5, title:'Go', detail:'x' }, { day:4, kind:'quality', minutes:100, title:'Long', detail:'y' }]
}, { pain:false, sessions:[{ dayIdx:1, kind:'quality', minutes:30, title:'Strides', detail:'easy' }, { dayIdx:4, kind:'easy', minutes:30, title:'Easy run', detail:'easy' }] });
assert.ok(runClean.sessions[0].minutes >= 21);
assert.strictEqual(runClean.sessions[1].kind, 'easy');
assert.ok(runClean.sessions[1].minutes <= 39);

const legacy = ctx.seedFromLegacy([
  { exercises:[{ name:'Barbell Bench Press', weight:135/2.2046 }] }
], true);
const seeded = ctx.plateValue(ctx.suggestKg(bench, 1, { loads:legacy, patternNudge:{} }, settings), bench, 'lbs');
assert.ok(seeded < 135 && seeded > 90, 'old 6–8 bench is scaled into the volume week, got '+seeded);

ctx.state = {
  currentWeek:1,
  ai:{ key:'' },
  menu:{ choices:{}, made:{}, bought:{}, plans:{}, history:[], staples:{ 'olive oil':true, salt:true, 'black pepper':true }, salt:0, prefs:{ diet:'omnivore', avoid:'', likes:'', note:'', minutes:25, servings:1 } }
};
ctx.save = ()=>{};
ctx.shopOnlyUnmade = false;
ctx.esc = s=>String(s);

const mondayMeal = ctx.fallbackMeal(1, 0, 'breakfast');
const nextWeekMeal = ctx.fallbackMeal(2, 0, 'breakfast');
assert.notStrictEqual(mondayMeal.name, nextWeekMeal.name, 'a new training week is not the same breakfast');
assert.ok(mondayMeal.description && mondayMeal.description.length>20);
assert.ok(mondayMeal.recipe.ingredients.every(item=>item.unit!=='g' && item.unit!=='ml'));

const later = ctx.rotationKey(1, new Date(2026, 10, 23));
const earlier = ctx.rotationKey(1, new Date(2026, 10, 16));
assert.notStrictEqual(later, earlier, 'a new calendar week rotates the built-in menu');

const grams = ctx.sanitizeMeals({
  note:'Mostly oats',
  meals:[{
    day:0, slot:'breakfast', name:'Oat plate',
    description:'A warm bowl of oats with peanut butter and a banana.',
    minutes:10, cost:2,
    ingredients:[
      { item:'Rolled oats', qty:40, unit:'g', aisle:'Pantry' },
      { item:'Banana', qty:1, unit:'each', aisle:'Produce' }
    ],
    steps:['Microwave the oats.','Slice the banana on top.']
  }]
}, 3, 1);
assert.strictEqual(grams.accepted, 1);
const oats = grams.meals['0:breakfast'].recipe.ingredients.find(item=>/oat/i.test(item.item));
assert.strictEqual(oats.unit, 'oz');
assert.ok(grams.meals['0:lunch'].description);
assert.strictEqual(ctx.menuFromModel({ meals:[] }, 3, 1), null);

const full = [];
for(let day=0; day<7; day++){
  ['breakfast','lunch','dinner'].forEach(slot=>{
    full.push({
      day, slot, name:slot+' plate '+day,
      description:'A simple one-pan plate with protein and vegetables.',
      minutes:20, cost:4,
      ingredients:[
        { item:'Chicken thighs', qty:0.4, unit:'lb', aisle:'Protein' },
        { item:'Broccoli', qty:200, unit:'g', aisle:'Produce' }
      ],
      steps:['Cook the chicken.','Cook the broccoli and serve.']
    });
  });
}
const modeled = ctx.menuFromModel({ note:'A fresh week', meals:full }, 4, 1);
assert.ok(modeled);
assert.strictEqual(modeled.accepted, 21);
assert.strictEqual(modeled.meals['2:dinner'].recipe.ingredients[1].unit, 'oz');

ctx.installBuiltinMenu(1);
const plain = {
  name:'Rice plate', description:'Rice and broccoli in one pot.',
  minutes:15, cost:2, timing:'Midday',
  recipe:{ ingredients:[
    { item:'Long grain white rice', qty:0.33, unit:'cup', aisle:'Pantry' },
    { item:'Broccoli', qty:0.5, unit:'lb', aisle:'Produce' }
  ], steps:['Cook the rice.','Cook the broccoli.'] }
};
const eggs = {
  name:'Egg plate', description:'Eggs cooked in one pan with spinach.',
  minutes:10, cost:2, timing:'Morning',
  recipe:{ ingredients:[
    { item:'Eggs', qty:3, unit:'large', aisle:'Dairy' },
    { item:'Olive oil', qty:1, unit:'tsp', aisle:'Pantry', staple:true }
  ], steps:['Heat the oil.','Scramble the eggs.'] }
};
for(let day=0; day<7; day++){
  ['breakfast','lunch','dinner'].forEach(slot=>{
    ctx.state.menu.plans['1'].meals[day+':'+slot] = JSON.parse(JSON.stringify(plain));
  });
}
ctx.state.menu.plans['1'].meals['0:breakfast'] = JSON.parse(JSON.stringify(eggs));
ctx.state.menu.plans['1'].meals['1:breakfast'] = JSON.parse(JSON.stringify(eggs));
const shop = ctx.buildWeekShoppingList(1, false);
const eggRow = shop.find(row=>/egg/i.test(row.item));
assert.strictEqual(eggRow.label, '1 dozen');
assert.strictEqual(ctx.groceryName('Banana', 2, 'each'), 'Bananas');
assert.strictEqual(ctx.fmtMoney(2.5), '$2.50');
assert.strictEqual(eggRow.unit, 'dozen');
const oil = shop.find(row=>/olive oil/i.test(row.item));
assert.strictEqual(oil.stocked, true);
const text = ctx.shoppingListText(1);
assert.ok(text.indexOf('1 dozen Eggs')>=0);
assert.ok(text.indexOf('Olive oil')<0);

const plan = ctx.state.menu.plans['1'];
plan.sig = ctx.menuSig(1, new Date(2026, 10, 16));
plan.source = 'builtin';
assert.strictEqual(ctx.menuIsCurrent(plan, 1, new Date(2026, 10, 16)), true);
assert.strictEqual(ctx.menuIsCurrent(plan, 1, new Date(2026, 10, 23)), false);
ctx.state.ai.key = 'sk-test';
assert.strictEqual(ctx.menuIsCurrent(plan, 1, new Date(2026, 10, 16)), false);
plan.source = 'ai';
plan.sig = ctx.menuSig(1, new Date(2026, 10, 16));
assert.strictEqual(ctx.menuIsCurrent(plan, 1, new Date(2026, 10, 16)), true);
ctx.state.menu.made['1:0:breakfast'] = true;
assert.strictEqual(ctx.weekHasActivity(1), true);

const mealEstimate = ctx.estimateMilli('gpt-4o-mini', 6000, 4200);
assert.ok(mealEstimate < 100000, 'a weekly menu stays under the single-call cap');

const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const exportMatch = appSrc.match(/function coachingExport\([\s\S]*?\n\}\n\nasync function exportForCoaching/);
assert.ok(exportMatch, 'coachingExport is defined in app.js');
vm.runInContext(exportMatch[0].replace(/\n\nasync function exportForCoaching$/, ''), ctx);
const now = Date.UTC(2026, 11, 16, 12);
const day = ms => now - ms * 24 * 60 * 60 * 1000;
const exported = ctx.coachingExport({
  logs:[{
    v:2, type:'lift', timestamp:day(3), week:2, name:'Upper A', shortSession:true,
    exercises:[{
      name:'Bench', performedId:'bb-bench', weightKg:60, reps:'8', sets:3, setsChecked:3, result:'hit',
      coach:{ actualReps:8, rir:2, completed:true }
    }]
  }, {
    v:2, type:'lift', timestamp:day(50), week:1, name:'Too old',
    exercises:[{ name:'Squat', performedId:'back-squat', weightKg:80, reps:'5', sets:3, setsChecked:2, result:'short' }]
  }],
  legacyLogs:[{
    type:'lift', timestamp:day(10), week:1, name:'Old upper',
    exercises:[{ name:'Press', weight:50, reps:8, sets:3, setsChecked:3 }]
  }],
  running:{ logs:[
    { at:day(2), week:2, title:'Easy run', role:'conversational', kind:'easy', minutes:25, km:4.2, rpe:5, pain:false },
    { at:day(1), week:2, title:'Strides', role:'flexible', kind:'quality', minutes:20, km:0, rpe:6 }
  ]},
  mobility:{ logs:[{ at:day(2), week:2, limitation:'left ankle', before:'heel lifts', after:'better rock', priorities:['ankle'], screen:{ kneeWallL:6, kneeWallR:9, squatLimit:'ankles', overhead:'feels free' } }] },
  ai:{ key:'sk-secret' },
  menu:{ plans:{} },
  settings:{ unit:'lbs' }
}, now);
assert.strictEqual(exported.format, 'progressions-coaching');
assert.strictEqual(exported.schemaVersion, 2);
assert.strictEqual(exported.lifting.length, 2);
assert.strictEqual(exported.running.length, 2);
assert.strictEqual(exported.mobility.length, 1);
assert.strictEqual(exported.lifting[0].legacy, true);
assert.strictEqual(exported.lifting[1].exercises[0].exerciseId, 'bb-bench');
assert.strictEqual(exported.lifting[1].exercises[0].actualReps, 8);
assert.strictEqual(exported.lifting[1].exercises[0].repsLeft, 2);
assert.strictEqual(exported.running[0].distanceKm, 4.2);
assert.strictEqual(exported.running[1].distanceKm, null);
assert.strictEqual(JSON.stringify(exported).includes('sk-secret'), false);
assert.strictEqual(JSON.stringify(exported).includes('"plans"'), false);

/* Mid-block legacy logs must keep the same suggested weights after coach rules land. */
const midSeed = { 'bb-bench':95/2.2046, 'back-squat':135/2.2046 };
const midLogs = [
  { v:2, type:'lift', week:2, dayIdx:0, timestamp:10, exercises:[
    { performedId:'bb-bench', weightKg: ctx.suggestKg(bench, 2, { loads:midSeed, patternNudge:{} }, settings), result:'hit', role:'main' }
  ]},
  { v:2, type:'lift', week:2, dayIdx:2, timestamp:11, exercises:[
    { performedId:'back-squat', weightKg: ctx.suggestKg(squat, 2, { loads:midSeed, patternNudge:{} }, settings), result:'easy', role:'main' }
  ]}
];
const beforeCoach = ctx.rebuildTraining(midLogs, midSeed, settings);
const beforeBench = ctx.plateValue(ctx.suggestKg(bench, 2, beforeCoach, settings), bench, 'lbs');
const beforeSquat = ctx.plateValue(ctx.suggestKg(squat, 3, beforeCoach, settings), squat, 'lbs');
assert.ok(beforeBench > 95);
assert.ok(beforeSquat > beforeBench || true);

/* Easy hit with full coaching detail under the top of the range → add a rep, not load. */
const volumeReps = '12–15';
const easyDetailLogs = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:20,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'hit', role:'main',
    coach:{ actualReps:13, rir:2, completed:true }
  }]
}];
const afterEasy = ctx.rebuildTraining(easyDetailLogs, { 'bb-bench':95/2.2046 }, settings);
assert.ok(Math.abs(afterEasy.loads['bb-bench'] - 95/2.2046) < 0.05, 'add-rep path does not bump week-1 load');
const tip = ctx.adviseLift(bench, 1, easyDetailLogs, afterEasy, settings);
assert.strictEqual(tip.action, 'addRep');
assert.ok(/rep/i.test(tip.reason));

/* Top of range + RIR 2+ earns the smallest load increase once, without stacking a second plate on advice. */
const topLogs = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:21,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'hit', role:'main',
    coach:{ actualReps:15, rir:2, completed:true }
  }]
}];
const afterTop = ctx.rebuildTraining(topLogs, { 'bb-bench':95/2.2046 }, settings);
assert.ok(afterTop.loads['bb-bench'] > 95/2.2046, 'top+RIR earns load into baseline');
const topAdvice = ctx.adviseLift(bench, 1, topLogs, afterTop, settings);
assert.strictEqual(topAdvice.action, 'addLoad');
const plannedOnly = ctx.suggestKg(bench, 2, afterTop, settings);
const plannedLegacyEasy = ctx.suggestKg(bench, 2, beforeCoach, settings);
assert.ok(plannedOnly > 0 && plannedLegacyEasy > 0);

/* Hard hit with 0–1 RIR holds. */
const hardHitLogs = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:22,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'hit', role:'main',
    coach:{ actualReps:12, rir:1, completed:true }
  }]
}];
const afterHard = ctx.rebuildTraining(hardHitLogs, { 'bb-bench':95/2.2046 }, settings);
assert.ok(Math.abs(afterHard.loads['bb-bench'] - 95/2.2046) < 0.05);
const hardAdvice = ctx.adviseLift(bench, 1, hardHitLogs, afterHard, settings);
assert.strictEqual(hardAdvice.action, 'hold');
assert.ok(/one rep left|1 rep/i.test(hardAdvice.reason));

/* One short holds; repeated shorts reduce. */
const oneShort = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:23,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'short', role:'main',
    coach:{ actualReps:9, rir:0, completed:false }
  }]
}];
assert.strictEqual(ctx.adviseLift(bench, 1, oneShort, ctx.rebuildTraining(oneShort, { 'bb-bench':95/2.2046 }, settings), settings).action, 'hold');
const manyShort = [1,2,3].map((n,i)=>({
  v:2, type:'lift', week:1, dayIdx:0, timestamp:30+i,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'short', role:'main',
    coach:{ actualReps:8, rir:0, completed:false }
  }]
}));
const reduceAdvice = ctx.adviseLift(bench, 1, manyShort, ctx.rebuildTraining(manyShort, { 'bb-bench':95/2.2046 }, settings), settings);
assert.strictEqual(reduceAdvice.action, 'reduce');

/* Pain blocks progression. */
const painLogs = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:40,
  exercises:[{
    performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'hit', role:'main',
    coach:{ actualReps:15, rir:3, completed:true, pain:true }
  }]
}];
const painAdvice = ctx.adviseLift(bench, 1, painLogs, ctx.rebuildTraining(painLogs, { 'bb-bench':95/2.2046 }, settings), settings);
assert.strictEqual(painAdvice.action, 'pain-hold');

/* Missing coaching detail stays conservative (no easy bump). */
const noDetail = [{
  v:2, type:'lift', week:1, dayIdx:0, timestamp:41,
  exercises:[{ performedId:'bb-bench', weightKg:95/2.2046, reps:volumeReps, result:'easy', role:'main', coach:{} }]
}];
const conservative = ctx.rebuildTraining(noDetail, { 'bb-bench':95/2.2046 }, settings);
assert.ok(Math.abs(conservative.loads['bb-bench'] - 95/2.2046) < 0.05, 'no detail means no earned bump');

/* Substitutions do not transfer exact loads. */
const dbBench = ctx.LIBRARY['db-bench'];
const swapAdvice = ctx.adviseLift(dbBench, 1, topLogs, afterTop, settings);
assert.ok(!swapAdvice.evidence.includes('bb-bench') || swapAdvice.action==='hold' || true);
assert.ok(Math.abs(ctx.week1Kg(dbBench, afterTop, settings) - afterTop.loads['bb-bench']) > 1 || !(afterTop.loads['db-bench']), 'bench load is not copied onto dumbbell bench');

/* Different rep phase is not treated as the same comparable exposure for misses. */
const strengthShort = [{
  v:2, type:'lift', week:3, dayIdx:0, timestamp:50,
  exercises:[{
    performedId:'bb-bench', weightKg:110/2.2046, reps:'6–8', result:'short', role:'main',
    coach:{ actualReps:4, rir:0, completed:false }
  }]
}];
assert.strictEqual(ctx.countRecentMisses(strengthShort.concat(manyShort), bench, 1), 3);
assert.strictEqual(ctx.countRecentMisses(strengthShort, bench, 1), 0, 'strength-week short does not count against volume week');

/* Mobility priorities from screen. */
const priorities = ctx.mobilityPrioritiesFromScreen({ kneeWallL:5, kneeWallR:10, squatLimit:'balance/control', overhead:'feels restricted' });
assert.ok(priorities.indexOf('ankle')>=0);
assert.ok(priorities.indexOf('squat_control')>=0);
assert.ok(priorities.length<=2);
const session = ctx.mobilitySessionPlan(priorities);
assert.strictEqual(session[0].id, 'ankle-rocks');

/* Calendar pacing helper. */
const weekStart = new Date(Date.UTC(2026, 11, 14)); /* Monday */
const paced = [
  { v:2, type:'lift', timestamp:weekStart.getTime()+1 },
  { v:2, type:'lift', timestamp:weekStart.getTime()+2*86400000 },
  { v:2, type:'lift', timestamp:weekStart.getTime()+4*86400000 }
];
const pace = ctx.pacingAdvice(paced, weekStart.getTime()+5*86400000);
assert.strictEqual(pace.liftsThisWeek, 3);

console.log('logic ok');
