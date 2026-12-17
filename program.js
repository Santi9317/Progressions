/* Training, substitution, and running plans.
   Pure data and functions. The page script owns storage and the screen. */

const DAY_NAMES = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];

/* Four-week wave. Factors are relative to the week-1 working weight.
   Rep ranges follow the public microcycle used by Shortcut to Size
   (volume → hypertrophy → strength → peak). Sessions themselves are original. */
const WEEK_SCHEME = [
  { name:'Volume', reps:'12–15', setsMain:4, setsAcc:3, restMain:90, restAcc:60, factor:1, finisher:'pause' },
  { name:'Hypertrophy', reps:'9–11', setsMain:4, setsAcc:3, restMain:120, restAcc:75, factor:1.08, finisher:'pause' },
  { name:'Strength', reps:'6–8', setsMain:4, setsAcc:3, restMain:150, restAcc:75, factor:1.16, finisher:'drop' },
  { name:'Peak', reps:'3–5', setsMain:4, setsAcc:3, restMain:180, restAcc:90, factor:1.26, finisher:'drop' }
];

const PATTERN_LABEL = {
  horizontal_push:'Horizontal press',
  vertical_push:'Overhead press',
  horizontal_pull:'Row',
  vertical_pull:'Pulldown or pull-up',
  squat:'Squat',
  hinge:'Hinge',
  lunge:'Lunge or split squat',
  leg_curl:'Leg curl',
  leg_ext:'Leg extension',
  calf:'Calf raise',
  lateral:'Lateral raise',
  rear_delt:'Rear delt',
  curl:'Curl',
  tricep:'Triceps',
  core:'Core',
  hip:'Hip'
};

const EQUIP_LABEL = {
  barbell:'Barbell', dumbbell:'Dumbbell', cable:'Cable', machine:'Machine', smith:'Smith', bodyweight:'Bodyweight'
};

const LIBRARY = {};
function ex(id, name, pattern, equip, step, startLb, inc, cue, reps){
  LIBRARY[id] = { id, name, pattern, equip, step, startLb, inc, cue, reps: reps || '' };
}

ex('bb-bench','Barbell Bench Press','horizontal_push','barbell','bar',95,'upper','Lie on a flat bench, feet planted. Lower the bar to mid-chest with elbows about 45° from your sides, then press up without bouncing.');
ex('db-bench','Dumbbell Bench Press','horizontal_push','dumbbell','db',40,'upper','Press the dumbbells from chest level until they nearly meet over you. Keep the descent slow.');
ex('mach-chest','Machine Chest Press','horizontal_push','machine','pin',50,'upper','Set the seat so the handles meet your mid-chest. Press until the arms are long without locking hard, then return under control.');
ex('smith-bench','Smith Bench Press','horizontal_push','smith','bar',85,'upper','Set the bench under the Smith bar so the bar meets mid-chest. Unhook, lower, and press. Keep your feet planted.');
ex('inc-db-press','Incline Dumbbell Press','horizontal_push','dumbbell','db',30,'upper','Set the bench around 30°. Press up and slightly in from the upper chest.');
ex('inc-mach','Incline Machine Press','horizontal_push','machine','pin',45,'upper','Use the incline chest machine. Press through the upper chest and stop short of a hard lockout.');
ex('cable-press','Standing Cable Press','horizontal_push','cable','pin',25,'upper','Set two cables at chest height and press forward. Stand tall so the torso does the bracing, not the lower back.');
ex('cable-fly','Cable Fly','horizontal_push','cable','pin',20,'iso','Cables at chest height. Soft elbows, bring the handles together in front of the chest, and let the chest stretch on the way back.');
ex('inc-cable-fly','Incline Cable Fly','horizontal_push','cable','pin',15,'iso','Set the cables low and bring the handles up toward the upper chest so the upper chest does the work.');
ex('low-high-fly','Low-to-High Cable Fly','horizontal_push','cable','pin',15,'iso','From low pulleys, sweep the handles up to collarbone height. Pause where the chest squeezes.');
ex('pec-deck','Pec Deck','horizontal_push','machine','pin',40,'iso','Seat height so the pads meet the forearms. Bring the pads together and open until you feel a chest stretch.');

ex('db-ohp','Seated Dumbbell Press','vertical_push','dumbbell','db',30,'upper','Sit tall, dumbbells at the shoulders, and press overhead without arching the lower back.');
ex('mach-shoulder','Machine Shoulder Press','vertical_push','machine','pin',40,'upper','Handles start near the shoulders. Press up and stop before the shoulders shrug to the ears.');
ex('arnold','Arnold Press','vertical_push','dumbbell','db',25,'upper','Start with palms toward you at the shoulders, rotate the palms forward as you press, and reverse it on the way down.');
ex('smith-ohp','Smith Shoulder Press','vertical_push','smith','bar',55,'upper','Sit on an upright bench under the Smith bar. Press from the upper chest to just overhead.');

ex('cable-lateral','Cable Lateral Raise','lateral','cable','pin',10,'iso','Stand side-on to a low cable. Raise the far arm to shoulder height, leading with the elbow, and lower slowly.');
ex('cable-lateral-1','Single-Arm Cable Lateral','lateral','cable','pin',10,'iso','One arm at a time from a low cable. Stop at shoulder height and keep the torso still.');
ex('db-lateral','Dumbbell Lateral Raise','lateral','dumbbell','db',10,'iso','Soft elbows, raise the dumbbells out to the side to shoulder height, and resist the drop.');

ex('bb-row','Barbell Row','horizontal_pull','barbell','bar',95,'upper','Hinge until the torso is near 45°, then pull the bar to the lower chest. Keep the back flat.');
ex('db-row','One-Arm Dumbbell Row','horizontal_pull','dumbbell','db',35,'upper','One hand and knee on a bench. Pull the dumbbell to the hip, not the armpit, and lower until the shoulder stretches.');
ex('seat-row','Seated Cable Row','horizontal_pull','cable','pin',60,'upper','Sit tall, pull the handle to the ribs, and let the shoulders reach forward on the return.');
ex('mach-row','Machine Row','horizontal_pull','machine','pin',55,'upper','Chest against the pad. Pull the handles toward the lower ribs and pause.');
ex('sa-cable-row','Single-Arm Cable Row','horizontal_pull','cable','pin',30,'upper','One arm, from a mid pulley. Pull the elbow past the ribs and keep the shoulders square.');
ex('chest-row','Chest-Supported Dumbbell Row','horizontal_pull','dumbbell','db',30,'upper','Lie face down on an incline bench and row both dumbbells to the hips. The bench keeps the lower back out of it.');

ex('lat-pd','Lat Pulldown','vertical_pull','cable','pin',70,'upper','Grip just outside the shoulders. Pull the bar to the upper chest, elbows down, and control the rise.');
ex('neutral-pd','Neutral-Grip Pulldown','vertical_pull','cable','pin',70,'upper','Palms facing each other. Pull to the collarbone and let the shoulders rise at the top.');
ex('assist-pullup','Assisted Pull-Up','vertical_pull','machine','pin',50,'assist','A lower assistance number is harder. Pull the chest toward the bar and lower until the arms are long.');
ex('straight-arm','Straight-Arm Pulldown','vertical_pull','cable','pin',25,'iso','Arms stay nearly straight. Pull the bar from overhead down to the thighs by driving the shoulders down.');

ex('face-pull','Face Pull','rear_delt','cable','pin',25,'iso','Rope at face height. Pull toward the nose and finish with the hands outside the ears.');
ex('rev-pec','Reverse Pec Deck','rear_delt','machine','pin',40,'iso','Face the pad. Open the arms until the rear shoulders squeeze, then return slowly.');

ex('bb-curl','Barbell Curl','curl','barbell','bar',45,'iso','Elbows stay under the shoulders. Curl without swinging the torso.');
ex('hammer','Hammer Curl','curl','dumbbell','db',20,'iso','Palms face each other. Curl and lower until the arms are straight.');
ex('inc-curl','Incline Dumbbell Curl','curl','dumbbell','db',20,'iso','Bench at about 45°. Let the arms hang so the biceps stretch, then curl.');
ex('cable-curl','Cable Curl','curl','cable','pin',25,'iso','Low cable, elbows pinned. Squeeze at the top and lower all the way.');
ex('conc-curl','Concentration Curl','curl','dumbbell','db',15,'iso','Sit, elbow braced on the inner thigh, and curl without moving the shoulder.');

ex('rope-pushdown','Rope Pushdown','tricep','cable','pin',30,'iso','Elbows at your sides. Spread the rope at the bottom and let it rise only to about 90°.');
ex('oh-cable-ext','Overhead Cable Extension','tricep','cable','pin',25,'iso','Face away from a high cable, hands behind the head, and extend the elbows overhead.');
ex('oh-ext','Overhead Dumbbell Extension','tricep','dumbbell','db',25,'iso','Both hands on one dumbbell. Lower it behind the head and extend without flaring the elbows.');
ex('dip-assist','Assisted Dip','tricep','machine','pin',40,'assist','A lower assistance number is harder. Lean slightly for chest, stay upright for triceps, and go as deep as the shoulders allow.');
ex('skull','EZ-Bar Skull Crusher','tricep','barbell','bar',40,'iso','Lie on a bench and lower the bar toward the forehead by bending only the elbows, then extend.');

ex('back-squat','Barbell Back Squat','squat','barbell','bar',135,'lower','Bar on the upper back, feet about shoulder width. Sit to at least parallel and drive through the whole foot.');
ex('smith-squat','Smith Squat','squat','smith','bar',95,'lower','Feet slightly in front of the bar. Sit down and stand, keeping the heels down.');
ex('goblet-squat','Goblet Squat','squat','dumbbell','db',40,'lower','Hold one dumbbell at the chest. Elbows inside the knees at the bottom, torso tall.');
ex('leg-press','Leg Press','squat','machine','pin',180,'lower','Feet shoulder width on the platform. Lower until the knees are near 90° and do not let the lower back round.');
ex('leg-press-high','Leg Press, Feet High','squat','machine','pin',160,'lower','Feet higher on the platform so the hips and hamstrings take more of the load. Keep the lower back against the pad.');

ex('bb-rdl','Barbell Romanian Deadlift','hinge','barbell','bar',95,'lower','Soft knees, push the hips back, and lower the bar along the legs until the hamstrings stretch. Stand by driving the hips forward.');
ex('db-rdl','Dumbbell Romanian Deadlift','hinge','dumbbell','db',40,'lower','Dumbbells in front of the thighs. Hinge until you feel the hamstrings, then stand tall.');
ex('sl-rdl','Single-Leg Romanian Deadlift','hinge','dumbbell','db',30,'lower','One dumbbell in the opposite hand. Hinge on the standing leg and keep the hips square.');
ex('deadlift','Deadlift','hinge','barbell','bar',135,'lower','Bar over mid-foot, brace, and push the floor away. Stand all the way up, then lower along the legs.');
ex('hip-thrust','Barbell Hip Thrust','hinge','barbell','bar',95,'lower','Upper back on a bench, bar over the hips. Drive the hips up until the torso is level with the thighs.');
ex('cable-pullthrough','Cable Pull-Through','hinge','cable','pin',30,'lower','Face away from a low cable. Reach through the legs and stand by squeezing the glutes.');

ex('db-lunge','Walking Dumbbell Lunge','lunge','dumbbell','db',25,'lower','Step forward until both knees are near 90°, then push into the next step. Torso stays tall.');
ex('bulgarian','Bulgarian Split Squat','lunge','dumbbell','db',25,'lower','Rear foot on a bench. Drop the back knee toward the floor and keep the front heel down.');
ex('step-up','Dumbbell Step-Up','lunge','dumbbell','db',20,'lower','Use a bench you can own. Drive through the top foot and do not push off the back toes.');
ex('reverse-lunge','Reverse Lunge','lunge','dumbbell','db',25,'lower','Step backward into the lunge and return to standing. Easier on the knee than a long forward step.');

ex('lying-curl','Lying Leg Curl','leg_curl','machine','pin',50,'iso','Hips stay on the pad. Curl the heels toward the glutes and lower slowly.');
ex('seat-curl','Seated Leg Curl','leg_curl','machine','pin',50,'iso','Pad on the lower shin. Curl under the seat and pause where the hamstrings squeeze.');

ex('leg-ext','Leg Extension','leg_ext','machine','pin',60,'iso','Knees line up with the pivot. Extend until the legs are straight and lower without slamming the stack.');

ex('stand-calf','Standing Calf Raise','calf','machine','pin',100,'iso','Pause at the top and let the heels drop below the step at the bottom.');
ex('seated-calf','Seated Calf Raise','calf','machine','pin',70,'iso','The seated machine loads the soleus. Full stretch at the bottom, pause at the top.');
ex('legpress-calf','Leg Press Calf Raise','calf','machine','pin',180,'iso','Balls of the feet on the bottom of the leg-press platform. Press through the toes, then let the heels drop.');

ex('plank','Plank','core','bodyweight','bw',0,'none','Forearms under the shoulders. A straight line from head to heels, glutes on, hips level.', '30–45 sec');
ex('side-plank','Side Plank','core','bodyweight','bw',0,'none','Elbow under the shoulder. Hips up, body in one line. Switch sides each set.', '20–30 sec');
ex('dead-bug','Dead Bug','core','bodyweight','bw',0,'none','Lower back stays on the floor. Reach the opposite arm and leg away and move slowly.', '8 / side');
ex('hanging-knee','Hanging Knee Raise','core','bodyweight','bw',0,'none','From a pull-up bar, lift the knees toward the chest without swinging.', '8–12');
ex('cable-crunch','Cable Crunch','core','cable','pin',30,'iso','Kneel facing a high cable. Round the spine and crunch the ribs toward the pelvis.');
ex('pallof','Pallof Press','core','cable','pin',20,'iso','Stand side-on to a mid cable. Press the handle straight out and hold the ribs still.', '10 / side');
ex('woodchop','Cable Woodchop','core','cable','pin',20,'iso','From a high cable, pull diagonally across the body by rotating the hips and ribs together.', '10 / side');
ex('ab-wheel','Ab Wheel','core','bodyweight','bw',0,'none','Knees down. Roll out only as far as the lower back stays braced, then pull back.', '6–10');
ex('abductor','Abductor Machine','hip','machine','pin',70,'iso','Sit tall and press the knees out. This is a small glute muscle, so keep the reps smooth.');

const WEEK_SHAPE = [
  { type:'lift', key:'push' },
  { type:'run', which:0 },
  { type:'lift', key:'lowerS' },
  { type:'lift', key:'pull' },
  { type:'run', which:1 },
  { type:'lift', key:'lowerP' },
  { type:'mobility' }
];

function slot(id, role){ return [id, role]; }

const BLOCKS = [
  {
    name:'Barbell strength',
    blurb:'Racks, a barbell, and cables. The main lifts stay put so you can add weight. The rep target changes every week.',
    push:{ label:'Upper push', tags:['Strength','Chest · Shoulders · Triceps'],
      slots:[slot('bb-bench','main'),slot('inc-db-press','main'),slot('cable-fly','acc'),slot('db-ohp','main'),slot('cable-lateral','acc'),slot('rope-pushdown','acc')],
      mobility:['Doorway chest stretch — 40 sec each side','Arm circles — 20 sec','Open-book rotation — 5 each side'] },
    lowerS:{ label:'Lower strength', tags:['Strength','Squat · Hinge'],
      slots:[slot('back-squat','main'),slot('bb-rdl','main'),slot('db-lunge','acc'),slot('lying-curl','acc'),slot('stand-calf','acc'),slot('plank','acc')],
      mobility:['Hip flexor stretch — 40 sec each side','Leg swings — 8 each','Bodyweight squat — 8 slow'] },
    pull:{ label:'Upper pull', tags:['Strength','Back · Biceps · Rear delts'],
      slots:[slot('bb-row','main'),slot('lat-pd','main'),slot('seat-row','acc'),slot('face-pull','acc'),slot('bb-curl','acc'),slot('hammer','acc')],
      mobility:['Dead hang — 20 sec','Cat-cow — 6','Thread the needle — 5 each side'] },
    lowerP:{ label:'Lower physique', tags:['Physique','Quads · Hamstrings · Calves'],
      slots:[slot('leg-press','main'),slot('bulgarian','main'),slot('seat-curl','acc'),slot('leg-ext','acc'),slot('seated-calf','acc'),slot('hanging-knee','acc')],
      mobility:['Figure-4 stretch — 40 sec each','Hamstring reach — 40 sec','Ankle circles — 20 sec each'] }
  },
  {
    name:'Machines and dumbbells',
    blurb:'A fresh menu on the same movement patterns. Loads you already logged stay on that exercise. A new exercise starts at its own weight.',
    push:{ label:'Upper push', tags:['Physique','Chest · Shoulders · Triceps'],
      slots:[slot('db-bench','main'),slot('mach-chest','main'),slot('inc-cable-fly','acc'),slot('mach-shoulder','main'),slot('db-lateral','acc'),slot('oh-cable-ext','acc')],
      mobility:['Floor pec stretch — 40 sec','Wall slides — 8','T-spine rotation — 5 each side'] },
    lowerS:{ label:'Lower strength', tags:['Strength','Squat · Hinge'],
      slots:[slot('smith-squat','main'),slot('db-rdl','main'),slot('step-up','acc'),slot('seat-curl','acc'),slot('legpress-calf','acc'),slot('dead-bug','acc')],
      mobility:['90/90 sit — 30 sec each','World’s greatest stretch — 3 each side','Glute bridge — 10'] },
    pull:{ label:'Upper pull', tags:['Physique','Back · Biceps'],
      slots:[slot('db-row','main'),slot('neutral-pd','main'),slot('mach-row','acc'),slot('rev-pec','acc'),slot('inc-curl','acc'),slot('cable-curl','acc')],
      mobility:['Child’s pose — 40 sec','Scapular pull-up — 6','Neck side bend — 20 sec each'] },
    lowerP:{ label:'Lower physique', tags:['Physique','Single leg · Hamstrings'],
      slots:[slot('leg-press-high','main'),slot('reverse-lunge','main'),slot('lying-curl','acc'),slot('leg-ext','acc'),slot('stand-calf','acc'),slot('cable-crunch','acc')],
      mobility:['Couch stretch — 40 sec each','Seated hamstring — 40 sec','Calf stretch on a step — 30 sec each'] }
  },
  {
    name:'Cables and single-leg',
    blurb:'More unilateral work and cables, which a busy floor usually has free when the racks are taken.',
    push:{ label:'Upper push', tags:['Physique','Cables · Shoulders'],
      slots:[slot('inc-mach','main'),slot('cable-press','main'),slot('low-high-fly','acc'),slot('arnold','main'),slot('cable-lateral-1','acc'),slot('dip-assist','acc')],
      mobility:['Lat stretch on a bar — 30 sec','Shoulder circles — 20 sec','Bench thoracic extension — 5'] },
    lowerS:{ label:'Lower strength', tags:['Strength','Unilateral'],
      slots:[slot('goblet-squat','main'),slot('sl-rdl','main'),slot('reverse-lunge','acc'),slot('seat-curl','acc'),slot('seated-calf','acc'),slot('side-plank','acc')],
      mobility:['Ankle rock — 8 each','Hip airplane hold — 20 sec each','Deep squat hold — 30 sec'] },
    pull:{ label:'Upper pull', tags:['Strength','Pull-up · Row'],
      slots:[slot('sa-cable-row','main'),slot('assist-pullup','main'),slot('straight-arm','acc'),slot('face-pull','acc'),slot('conc-curl','acc'),slot('hammer','acc')],
      mobility:['Doorway pec stretch — 40 sec each','Band-less pull-apart — 12','Cat-cow — 6'] },
    lowerP:{ label:'Lower physique', tags:['Physique','Hinge · Core'],
      slots:[slot('bulgarian','main'),slot('hip-thrust','main'),slot('cable-pullthrough','acc'),slot('leg-ext','acc'),slot('stand-calf','acc'),slot('pallof','acc')],
      mobility:['Pigeon or figure-4 — 40 sec each','Supine twist — 30 sec each','Easy walk — 3 min'] }
  }
];

const MOBILITY = [
  ['World’s greatest stretch — 3 each side','90/90 hip switches — 8 each side','Open books — 6 each side','Dead hang — 2 × 20 sec','Couch stretch — 45 sec each side'],
  ['Cat-cow — 8','Half-kneeling hip flexor — 45 sec each','Wall slides — 8','Ankle rocks — 8 each','Squat hold with easy breathing — 45 sec'],
  ['Side-lying windmill — 5 each','Figure-4 stretch — 45 sec each','Scapular push-ups — 8','Calf stretch on a step — 30 sec each','Easy walk — 5 min']
];

/* Dedicated ~20 min coaching block. Attached to the conversational/easy run,
   with a standalone option when that run is deferred or moved. */
const MOBILITY_COACH = {
  durationMin:20,
  screen:[
    { id:'kneeWallL', label:'Knee-to-wall left', cue:'Big toe a fist from the wall. Drive the knee toward the wall without lifting the heel. Note the distance when the heel wants to rise.', unit:'cm' },
    { id:'kneeWallR', label:'Knee-to-wall right', cue:'Same test on the right. Compare sides; do not force past a sharp pinch.', unit:'cm' },
    { id:'squatLimit', label:'Slow bodyweight squat', cue:'Take 3 seconds down. What stops you first?', options:['ankles','hips','balance/control','depth feels fine'] },
    { id:'overhead', label:'Overhead reach', cue:'Arms long overhead while standing tall. Does a shoulder or upper back feel restricted?', options:['feels free','feels restricted'] }
  ],
  starter:[
    { id:'ankle-rocks', name:'Ankle rocks', sets:'2 × 8 / side', cue:'Hands on a wall or rack. Rock the knee forward over the toes. Stop before sharp pain; mild stretch is fine.' },
    { id:'ninety', name:'Supported 90/90 switches', sets:'2 × 6 / side', cue:'Sit 90/90. Use a hand on the floor for support. Switch sides slowly; chase control, not the deepest twist.' },
    { id:'split-squat', name:'Paused supported split squat', sets:'2 × 6 / side', cue:'Light hold on a rack. 2-second pause near the bottom. If support makes this clearly easier, keep the support and own the pause.' },
    { id:'wall-slides', name:'Wall slides', sets:'2 × 8', cue:'Back and arms against the wall. Slide up only as far as ribs stay down and the low back stays quiet.' }
  ]
};

function mobilityPrioritiesFromScreen(screen){
  const out = [];
  if(!screen || typeof screen !== 'object') return ['control'];
  const left = Number(screen.kneeWallL);
  const right = Number(screen.kneeWallR);
  if(Number.isFinite(left) && Number.isFinite(right) && Math.abs(left-right)>=2){
    out.push('ankle');
  }else if((Number.isFinite(left) && left<8) || (Number.isFinite(right) && right<8)){
    out.push('ankle');
  }
  if(screen.squatLimit==='balance/control') out.push('squat_control');
  else if(screen.squatLimit==='hips') out.push('hip');
  else if(screen.squatLimit==='ankles' && out.indexOf('ankle')<0) out.push('ankle');
  if(screen.overhead==='feels restricted') out.push('overhead');
  if(!out.length) out.push('control');
  return out.slice(0, 2);
}

function mobilityFocusText(priorities){
  const map = {
    ankle:'ankle rocks and knee-over-toe control',
    hip:'supported 90/90 and hip rotation control',
    squat_control:'paused supported split squats for squat control',
    overhead:'wall slides for overhead reach',
    control:'slow supported positions before chasing more range'
  };
  const list = (priorities&&priorities.length ? priorities : ['control']).map(p=>map[p]||p);
  if(list.length===1) return 'Priority: '+list[0]+'. Progress one of range, control, or difficulty — not all three.';
  return 'Priorities: '+list.join('; ')+'. Progress one quality at a time.';
}

function mobilitySessionPlan(priorities){
  const focus = priorities&&priorities.length ? priorities : ['control'];
  const starter = MOBILITY_COACH.starter.slice();
  const score = id=>{
    if(focus.indexOf('ankle')>=0 && id==='ankle-rocks') return 0;
    if(focus.indexOf('hip')>=0 && id==='ninety') return 0;
    if(focus.indexOf('squat_control')>=0 && id==='split-squat') return 0;
    if(focus.indexOf('overhead')>=0 && id==='wall-slides') return 0;
    if(focus.indexOf('control')>=0 && (id==='split-squat'||id==='ninety')) return 1;
    return 2;
  };
  return starter.sort((a,b)=>score(a.id)-score(b.id) || starter.indexOf(a)-starter.indexOf(b));
}

/* Old plan seeds, in pounds, used only to convert a never-edited legacy save. */
const LEGACY_LB = [
  { 'Barbell Bench Press':135, 'Incline Dumbbell Press':40, 'Cable Lateral Raises':15, 'Dumbbell Overhead Press':35, 'Cable Tricep Pushdown':40, 'Overhead Tricep Extension':30 },
  { 'Barbell Back Squat':185, 'Romanian Deadlift':135, 'Walking Lunges (Dumbbell)':30, 'Leg Extension':80, 'Seated Calf Raise':90, 'Cable Woodchop':25, 'Plank':0 },
  null,
  { 'Deadlift':225, 'Barbell Row':135, 'Lat Pulldown (Cable)':100, 'Face Pulls (Cable)':35, 'Incline Dumbbell Curl':25, 'Hammer Curl':25 },
  { 'Hip Thrust (Barbell)':185, 'Bulgarian Split Squat':35, 'Lying Leg Curl':60, 'Abductor Machine':100, 'Standing Calf Raise':100, 'Hanging Knee Raise':0, 'Ab Wheel Rollout':0 }
];
const LEGACY_NAME = {
  'Barbell Bench Press':'bb-bench','Incline Dumbbell Press':'inc-db-press','Cable Lateral Raises':'cable-lateral',
  'Dumbbell Overhead Press':'db-ohp','Cable Tricep Pushdown':'rope-pushdown','Overhead Tricep Extension':'oh-ext',
  'Barbell Back Squat':'back-squat','Romanian Deadlift':'bb-rdl','Walking Lunges (Dumbbell)':'db-lunge',
  'Leg Extension':'leg-ext','Seated Calf Raise':'seated-calf','Cable Woodchop':'woodchop','Plank':'plank',
  'Deadlift':'deadlift','Barbell Row':'bb-row','Lat Pulldown (Cable)':'lat-pd','Face Pulls (Cable)':'face-pull',
  'Incline Dumbbell Curl':'inc-curl','Hammer Curl':'hammer','Hip Thrust (Barbell)':'hip-thrust',
  'Bulgarian Split Squat':'bulgarian','Lying Leg Curl':'lying-curl','Abductor Machine':'abductor',
  'Standing Calf Raise':'stand-calf','Hanging Knee Raise':'hanging-knee','Ab Wheel Rollout':'ab-wheel'
};

function blockOf(week){
  const w = Math.max(1, week|0);
  const index = Math.floor((w-1)/4) % BLOCKS.length;
  const cycle = Math.floor((w-1)/4);
  const weekInBlock = ((w-1)%4)+1;
  return { index, cycle, weekInBlock, scheme:WEEK_SCHEME[weekInBlock-1], block:BLOCKS[index] };
}

function dayTemplate(week, dayIdx){
  const b = blockOf(week);
  const shape = WEEK_SHAPE[dayIdx];
  const day = DAY_NAMES[dayIdx];
  if(shape.type==='lift'){
    const spec = b.block[shape.key];
    return {
      type:'lift', day, label:spec.label, tags:spec.tags, mobility:spec.mobility,
      scheme:b.scheme, blockIndex:b.index, blockName:b.block.name,
      slots:spec.slots.map((pair,i)=>({ slot:i, id:pair[0], role:pair[1], exercise:LIBRARY[pair[0]] }))
    };
  }
  if(shape.type==='run'){
    return { type:'run', day, label:'Run', which:shape.which, tags:['Running'], scheme:b.scheme, blockName:b.block.name, blockIndex:b.index };
  }
  return { type:'mobility', day, label:'Mobility', tags:['Mobility','Rest'], items:MOBILITY[b.index], scheme:b.scheme, blockName:b.block.name, blockIndex:b.index };
}

function subKey(kind, week, dayIdx, slot){
  if(kind==='block') return Math.floor((Math.max(1,week)-1)/4)+':'+dayIdx+':'+slot;
  return week+':'+dayIdx+':'+slot;
}

function performedExercise(week, dayIdx, slot, prescribedId, training){
  training = training || {};
  const session = (training.sessionSub||{})[subKey('session', week, dayIdx, slot)];
  const block = (training.blockSub||{})[subKey('block', week, dayIdx, slot)];
  const id = session || block || prescribedId;
  return LIBRARY[id] || LIBRARY[prescribedId];
}

function substitutesFor(ex){
  return Object.keys(LIBRARY).map(id=>LIBRARY[id]).filter(o=>o.pattern===ex.pattern && o.id!==ex.id)
    .sort((a,b)=>((a.equip===ex.equip)-(b.equip===ex.equip)) || a.name.localeCompare(b.name));
}

function incKgFor(ex, settings){
  const base = (settings && settings.incKg) || 2.27;
  if(ex.inc==='lower') return base*2;
  if(ex.inc==='iso') return base*0.5;
  if(ex.inc==='upper') return base;
  return 0;
}

function plateStep(ex, unit){
  if(ex.step==='bw') return 0;
  if(unit==='kg') return ex.step==='bar' ? 1.25 : 2.5;
  return ex.step==='bar' ? 2.5 : 5;
}

function roundPlateKg(kg, ex, unit){
  if(!kg || ex.step==='bw') return 0;
  const step = plateStep(ex, unit);
  const raw = unit==='kg' ? kg : kg*2.2046;
  const n = Math.round(raw/step)*step;
  return unit==='kg' ? n : n/2.2046;
}

function plateValue(kg, ex, unit){
  if(!kg || ex.step==='bw') return 0;
  const step = plateStep(ex, unit);
  const raw = unit==='kg' ? kg : kg*2.2046;
  const n = Math.round(raw/step)*step;
  return Math.round(n*100)/100;
}

function week1Kg(ex, training, settings){
  if(training.loads && typeof training.loads[ex.id]==='number') return training.loads[ex.id];
  if(ex.step==='bw' || ex.inc==='assist') return ex.startLb/2.2046;
  let kg = ex.startLb/2.2046;
  const nudge = Math.min(4, (training.patternNudge && training.patternNudge[ex.pattern]) || 0);
  if(nudge>0) kg += nudge * incKgFor(ex, settings);
  return kg;
}

function suggestKg(ex, week, training, settings){
  if(!ex || ex.step==='bw') return 0;
  const unit = (settings && settings.unit) || 'lbs';
  if(ex.inc==='assist') return roundPlateKg(week1Kg(ex, training, settings), ex, unit);
  const factor = blockOf(week).scheme.factor;
  return roundPlateKg(week1Kg(ex, training, settings)*factor, ex, unit);
}

function repTarget(ex, scheme){
  if(ex.reps) return ex.reps;
  if(ex.pattern==='calf') return scheme.finisher==='drop' ? '8–12' : '15–20';
  if(ex.pattern==='core') return '10–15';
  return scheme.reps;
}

function setsFor(exRole, scheme){
  return exRole==='main' ? scheme.setsMain : scheme.setsAcc;
}

function restFor(exRole, scheme){
  return exRole==='main' ? scheme.restMain : scheme.restAcc;
}

function finisherText(scheme){
  if(scheme.finisher==='drop') return 'Last set: optional drop set. Finish the reps, take off about 25%, and continue.';
  return 'Last set: optional rest-pause. Finish the reps, rest 15 seconds, then go again.';
}

/* Replay every logged set so undo stays honest. `seed` is the starting week-1 weight.
   Entries without a `coach` field keep the original hit/easy/short replay so mid-block
   saves open with the same suggested weights. New logs set `coach` (even if sparse). */
function rebuildTraining(logs, seed, settings){
  const loads = Object.assign({}, seed||{});
  const patternNudge = {};
  const training = { loads, patternNudge };
  (logs||[]).filter(l=>l && l.v===2 && l.type==='lift' && l.exercises)
    .slice().sort((a,b)=>a.week-b.week || a.dayIdx-b.dayIdx || (a.timestamp||0)-(b.timestamp||0))
    .forEach(l=>applyLogToLoads(l.exercises, l.week, training, settings, l));
  return { loads, patternNudge };
}

function applyLogToLoads(entries, week, training, settings, session){
  const peak = blockOf(week).weekInBlock===4;
  const factor = blockOf(week).scheme.factor;
  (entries||[]).forEach(e=>{
    const ex = LIBRARY[e.performedId];
    if(!ex || ex.step==='bw' || ex.inc==='none' || !e.weightKg) return;
    if(ex.inc==='assist'){
      training.loads[ex.id] = e.weightKg;
      return;
    }
    let week1 = e.weightKg / factor;
    const result = e.result==='short' || e.result==='easy' ? e.result : 'hit';
    const prev = training.loads[ex.id];
    const step = incKgFor(ex, settings) || e.weightKg*0.02;
    if(result==='hit' && typeof prev==='number' && Math.abs(week1-prev)<=step) week1 = prev;
    if(e.coach === undefined){
      /* Legacy path — do not change. */
      if(result==='easy' || (result==='hit' && peak)) week1 += incKgFor(ex, settings);
      if(peak && result!=='short'){
        training.patternNudge[ex.pattern] = (training.patternNudge[ex.pattern]||0)+1;
      }
      training.loads[ex.id] = week1;
      return;
    }
    const decision = earnedLoadDecision(e, ex, week, training, settings, session);
    if(decision.delta) week1 += decision.delta;
    if(decision.nudge && peak && result!=='short'){
      training.patternNudge[ex.pattern] = (training.patternNudge[ex.pattern]||0)+1;
    }
    training.loads[ex.id] = week1;
  });
}

function parseRepRange(reps){
  const m = String(reps||'').match(/(\d+)\s*[–-]\s*(\d+)/);
  if(m) return { lo:+m[1], hi:+m[2] };
  const n = String(reps||'').match(/(\d+)/);
  if(n) return { lo:+n[1], hi:+n[1] };
  return null;
}

function coachFields(entry){
  const c = entry && entry.coach;
  if(!c || typeof c !== 'object') return { provided:false };
  const rirRaw = c.rir;
  const rir = rirRaw==='3+' || rirRaw===3 ? 3 : (rirRaw===0||rirRaw===1||rirRaw===2 ? +rirRaw : null);
  const actualReps = Number.isFinite(Number(c.actualReps)) ? Number(c.actualReps) : null;
  const completed = typeof c.completed === 'boolean' ? c.completed : null;
  const pain = !!c.pain;
  const provided = actualReps!=null && rir!=null && completed!=null;
  return { provided, actualReps, rir, completed, pain };
}

function sameEquipment(a, b){
  return !!(a && b && a.equip && a.equip===b.equip);
}

function comparablePhase(weekA, weekB){
  return blockOf(weekA).weekInBlock === blockOf(weekB).weekInBlock;
}

function liftEntriesForExercise(logs, exerciseId){
  const out = [];
  (logs||[]).forEach(l=>{
    if(!l || l.v!==2 || l.type!=='lift' || !l.exercises) return;
    (l.exercises||[]).forEach(e=>{
      if(e && e.performedId===exerciseId) out.push({ session:l, entry:e });
    });
  });
  return out.sort((a,b)=>(a.session.timestamp||0)-(b.session.timestamp||0) || a.session.week-b.session.week);
}

function comparableHistory(logs, ex, week){
  return liftEntriesForExercise(logs, ex.id).filter(row=>{
    if(!comparablePhase(row.session.week, week)) return false;
    const performed = LIBRARY[row.entry.performedId];
    return sameEquipment(performed, ex);
  });
}

/* Earned progression only — planned wave factors stay in suggestKg. */
function earnedLoadDecision(entry, ex, week, training, settings, session){
  const step = incKgFor(ex, settings);
  const fields = coachFields(entry);
  const result = entry.result==='short' || entry.result==='easy' ? entry.result : 'hit';
  if(fields.pain || entry.pain){
    return { delta:0, nudge:false, action:'pain-hold', reason:'Pain flagged; no progression for this movement.' };
  }
  if(!fields.provided){
    if(result==='short'){
      return { delta:0, nudge:false, action:'hold', reason:'Short without reps-left detail; holding load and reassessing.' };
    }
    /* Conservative when detail is missing: keep baseline, rely on the planned week factor. */
    return { delta:0, nudge:result!=='short', action:'hold', reason:'No final-set detail logged; keeping the load conservative.' };
  }
  const range = parseRepRange(entry.reps || repTarget(ex, blockOf(week).scheme));
  const atTop = range ? fields.actualReps >= range.hi : false;
  const belowTop = range ? fields.actualReps < range.hi : false;
  if(result==='short' || fields.completed===false){
    return { delta:0, nudge:false, action:'hold', reason:'Prescribed work was short or incomplete; holding and reassessing.' };
  }
  if(atTop && fields.completed && fields.rir>=2 && step>0){
    return { delta:step, nudge:true, action:'addLoad', reason:'Top of the rep range with about '+fields.rir+' reps left; earned the smallest load increase.' };
  }
  if(belowTop && fields.completed && fields.rir>=2){
    return { delta:0, nudge:true, action:'addRep', reason:'Clean work with reps left under the top of the range; earn another rep before adding load.' };
  }
  if(fields.completed && fields.rir<=1){
    return { delta:0, nudge:true, action:'hold', reason:'Target hit with '+fields.rir+' rep'+(fields.rir===1?'':'s')+' left; holding load.' };
  }
  return { delta:0, nudge:true, action:'hold', reason:'Logged; holding the baseline for the next comparable session.' };
}

function countRecentMisses(logs, ex, week){
  const hist = comparableHistory(logs, ex, week).slice(-4);
  let misses = 0;
  for(let i=hist.length-1;i>=0;i--){
    const row = hist[i];
    const fields = coachFields(row.entry);
    const short = row.entry.result==='short' || fields.completed===false;
    if(short) misses++;
    else break;
  }
  return misses;
}

function adviseLift(ex, week, logs, training, settings){
  const plannedKg = suggestKg(ex, week, training, settings);
  const scheme = blockOf(week).scheme;
  const reps = repTarget(ex, scheme);
  const range = parseRepRange(reps);
  const unitLabel = ((settings&&settings.unit)==='kg') ? 'kg' : 'lb';
  const fmt = kg => {
    const n = plateValue(kg, ex, (settings&&settings.unit)||'lbs');
    if((settings&&settings.unit)==='kg') return fmtNum(n)+' kg';
    return fmtNum(n)+' lb';
  };
  if(!ex || ex.step==='bw' || ex.inc==='assist' || ex.inc==='none'){
    return { weightKg:plannedKg, reps, action:'hold', reason:'Bodyweight or assistance work stays as prescribed.', evidence:'planned session', acceptKg:plannedKg };
  }
  const hist = comparableHistory(logs, ex, week);
  const last = hist.length ? hist[hist.length-1] : null;
  if(last && (coachFields(last.entry).pain || last.entry.pain)){
    return {
      weightKg:plannedKg, reps, action:'pain-hold',
      reason:'Hold at '+fmt(plannedKg)+': pain was flagged on the last comparable set.',
      evidence:'pain on week '+last.session.week, acceptKg:plannedKg
    };
  }
  const misses = countRecentMisses(logs, ex, week);
  if(misses>=2){
    const step = incKgFor(ex, settings);
    const reduced = Math.max(0, plannedKg - step);
    return {
      weightKg:reduced, reps, action:'reduce',
      reason:'Drop to '+fmt(reduced)+': missed the same target on '+misses+' comparable sessions.',
      evidence:misses+' recent shorts on '+ex.name+' at this rep phase',
      acceptKg:reduced
    };
  }
  if(misses===1){
    return {
      weightKg:plannedKg, reps, action:'hold',
      reason:'Hold at '+fmt(plannedKg)+': one short session — reassess before assuming you are weaker.',
      evidence:'single short on the last comparable session', acceptKg:plannedKg
    };
  }
  if(!last || last.entry.coach===undefined){
    return {
      weightKg:plannedKg, reps, action:'hold',
      reason:'Use '+fmt(plannedKg)+' for '+reps+': planned week load from your saved baseline.',
      evidence:last ? 'prior logs without coaching detail' : 'no comparable history yet',
      acceptKg:plannedKg
    };
  }
  const fields = coachFields(last.entry);
  if(!fields.provided){
    return {
      weightKg:plannedKg, reps, action:'hold',
      reason:'Hold at '+fmt(plannedKg)+': last log had no final-set detail, so the advice stays conservative.',
      evidence:'missing actual reps / reps left / completed flag', acceptKg:plannedKg
    };
  }
  const decision = earnedLoadDecision(last.entry, ex, last.session.week, training, settings, last.session);
  if(decision.action==='addRep' && range){
    const nextReps = Math.min(range.hi, (fields.actualReps||range.lo)+1);
    return {
      weightKg:plannedKg, reps:String(nextReps), action:'addRep',
      reason:'Try '+nextReps+' reps at '+fmt(plannedKg)+': you were under the top of the range with reps left.',
      evidence:'last comparable actual '+fields.actualReps+' reps, RIR '+fields.rir,
      acceptKg:plannedKg
    };
  }
  if(decision.action==='addLoad'){
    /* Load was already earned into training.loads via replay; plannedKg includes it only through week1.
       Do not stack another plate on top of the wave factor. */
    return {
      weightKg:plannedKg, reps, action:'addLoad',
      reason:'Use '+fmt(plannedKg)+': earned the smallest increase after finishing the top of the range with reps left.',
      evidence:'last comparable actual '+fields.actualReps+' reps, RIR '+fields.rir+', completed',
      acceptKg:plannedKg
    };
  }
  if(decision.action==='hold' && fields.rir!=null && fields.rir<=1){
    return {
      weightKg:plannedKg, reps, action:'hold',
      reason:'Hold at '+fmt(plannedKg)+': you hit the target with '+fields.rir+' rep'+(fields.rir===1?'':'s')+' left.',
      evidence:'last comparable RIR '+fields.rir, acceptKg:plannedKg
    };
  }
  return {
    weightKg:plannedKg, reps, action:decision.action||'hold',
    reason:decision.reason || ('Use '+fmt(plannedKg)+' for '+reps+'.'),
    evidence:'planned factor for week '+blockOf(week).weekInBlock+' of 4',
    acceptKg:plannedKg
  };
}

function fmtNum(n){
  if(!isFinite(n)) return '0';
  if(Math.abs(n-Math.round(n))<0.05) return String(Math.round(n));
  return String(Math.round(n*100)/100);
}

function liftsInCalendarWeek(logs, now){
  now = now || Date.now();
  const start = new Date(now);
  const day = (start.getDay()+6)%7; /* Monday=0 */
  start.setHours(0,0,0,0);
  start.setDate(start.getDate()-day);
  const from = start.getTime();
  const to = from + 7*24*60*60*1000;
  return (logs||[]).filter(l=>l && l.v===2 && l.type==='lift' && Number.isFinite(l.timestamp) && l.timestamp>=from && l.timestamp<to);
}

function pacingAdvice(logs, now){
  const count = liftsInCalendarWeek(logs, now).length;
  if(count<=2){
    return { liftsThisWeek:count, note:'About three lifting days in a calendar week is a solid pace. The fourth session can land next week — keep the sequence, do not cram.' };
  }
  if(count===3){
    return { liftsThisWeek:count, note:'Three lifts logged this calendar week. A fourth is fine if recovery feels good; otherwise keep the sequence and continue next week.' };
  }
  return { liftsThisWeek:count, note:'Four lifts already this calendar week. Prefer recovery or a short session over rushing the next heavy day.' };
}

function seedFromLegacy(basePlan, weightUnitFixed){
  const seed = {};
  if(!basePlan) return seed;
  basePlan.forEach((day, di)=>{
    if(!day || !day.exercises) return;
    day.exercises.forEach(ex=>{
      const id = LEGACY_NAME[ex.name];
      const lib = id && LIBRARY[id];
      if(!lib || lib.step==='bw') return;
      let kg = Number(ex.weight);
      if(!kg) return;
      if(!weightUnitFixed){
        const lb = LEGACY_LB[di] && LEGACY_LB[di][ex.name];
        if(lb && Math.abs(kg-lb)<0.001) kg = lb/2.2046;
      }
      /* Old base was a 6–8 rep working weight, close to this plan's strength week. */
      seed[id] = kg/1.16;
    });
  });
  return seed;
}

function fixLegacyWeights(basePlan, weightUnitFixed){
  if(weightUnitFixed || !basePlan) return true;
  basePlan.forEach((day, di)=>{
    const table = LEGACY_LB[di];
    if(!day || !day.exercises || !table) return;
    day.exercises.forEach(ex=>{
      const lb = table[ex.name];
      if(!lb) return;
      if(Math.abs(Number(ex.weight)-lb)<0.001) ex.weight = lb/2.2046;
    });
  });
  return true;
}

/* Two kept runs: a conversational easy run, and a flexible run that can be
   easy or relaxed strides. Strides stay off the day before heavy lower work.
   Duration and intensity move one at a time, only after logged support.
   Missing effort is unknown — never treated as proof the run felt easy. */
function planRuns(running, liftLogs){
  const level = running && (running.level==='new' || running.level==='experienced') ? running.level : 'consistent';
  const days = running && running.daysPerWeek===3 ? 3 : 2;
  const logs = ((running && running.logs) || []).slice().sort((a,b)=>(a.at||0)-(b.at||0));
  const recent = logs.slice(-6);
  const pain = recent.some(l=>l && l.pain);
  const finished = recent.filter(l=>l && l.minutes>0 && !l.pain);
  const last3 = finished.slice(-3);
  const knownEffort = last3.filter(l=>Number.isFinite(Number(l.rpe)));
  const high = knownEffort.some(l=>Number(l.rpe)>=8);
  const lastRun = logs.length ? logs[logs.length-1] : null;
  const lastHard = lastRun && Number.isFinite(Number(lastRun.rpe)) && Number(lastRun.rpe)>=8;
  const legsBeat = legsFeelBeatUp(liftLogs, logs);
  const caps = { new:40, consistent:55, experienced:80 };
  const floors = { new:15, consistent:25, experienced:30 };
  const seeds = { new:20, consistent:32, experienced:40 };
  let easy = seeds[level];
  if(last3.length){
    easy = last3.reduce((s,l)=>s+Number(l.minutes),0)/last3.length;
  }
  let note;
  let progressed = null;
  if(pain){
    const minutes = Math.max(10, Math.min(15, Math.round(easy)));
    note = 'A recent run was marked painful, so both runs stay short and conversational. Skip strides until nothing hurts. Attach the 20-minute mobility block to the easy run, or do it standalone.';
    return {
      note, pain:true, level, days,
      sessions:fillCoachRuns(days, minutes, 'easy', level, true)
    };
  }
  const canBumpTime = last3.length>=2 && knownEffort.length>=2 && !high && !legsBeat;
  const canAddStrides = level!=='new' && !lastHard && !legsBeat && knownEffort.length>=2 && !high
    && !recent.some(l=>l && l.kind==='quality' && Number(l.rpe)>=7);
  if(canBumpTime && !canAddStrides){
    const bump = level==='new' ? 5 : Math.max(3, Math.round(easy*0.08));
    easy += bump;
    progressed = 'duration';
    note = 'Recent logged runs support a small time increase. Intensity stays conversational this round.';
  }else if(canAddStrides && !canBumpTime){
    progressed = 'intensity';
    note = 'Recent runs support relaxed strides on the flexible day. Easy duration holds steady.';
  }else if(canBumpTime && canAddStrides){
    /* One lever at a time: prefer duration unless the last change was duration. */
    const lastProgress = running && running.lastProgress;
    if(lastProgress==='duration'){
      progressed = 'intensity';
      note = 'Last time duration moved, so this round keeps time steady and allows relaxed strides on the flexible run.';
    }else{
      const bump = level==='new' ? 5 : Math.max(3, Math.round(easy*0.08));
      easy += bump;
      progressed = 'duration';
      note = 'Recent runs support a little more easy time. Strides wait until after a duration step.';
    }
  }else if(lastHard || legsBeat){
    easy = Math.round(easy*0.95);
    note = lastHard
      ? 'The last logged run felt hard, so the flexible run stays easy and conversational.'
      : 'Legs look beat up from recent lifting, so the flexible run stays easy and strides wait.';
  }else if(knownEffort.length<2 && last3.length>=2){
    note = 'Recent runs are missing effort ratings, so intensity stays easy. Missing effort is unknown, not proof it felt easy.';
  }else if(level==='new'){
    note = 'Two easy conversational runs. Keep it slow enough for full sentences. Add time only after you log finishes.';
  }else{
    note = 'Two runs: one conversational, one flexible. Log minutes and effort so the next week can move duration or intensity — one at a time.';
  }
  easy = clamp(Math.round(easy), floors[level], caps[level]);
  const flexibleKind = (progressed==='intensity' || (level!=='new' && canAddStrides && progressed!=='duration')) && !lastHard && !legsBeat
    ? 'quality' : 'easy';
  if(flexibleKind==='quality' && !note.includes('strides')){
    note += ' Strides sit after upper pull work, away from the heavy squat day.';
  }
  note += ' A 20-minute mobility block attaches to the conversational run.';
  const sessions = fillCoachRuns(days, easy, flexibleKind, level, false);
  return { note, pain:false, level, days, sessions, progressed };
}

function legsFeelBeatUp(liftLogs, runLogs){
  const now = Date.now();
  const weekAgo = now - 7*24*60*60*1000;
  const lower = (liftLogs||[]).filter(l=>{
    if(!l || l.v!==2 || l.type!=='lift' || !l.timestamp || l.timestamp<weekAgo) return false;
    return (l.exercises||[]).some(e=>{
      const ex = LIBRARY[e.performedId];
      if(!ex) return false;
      if(ex.pattern!=='squat' && ex.pattern!=='hinge' && ex.pattern!=='lunge') return false;
      const fields = coachFields(e);
      return e.result==='short' || fields.pain || e.pain || (fields.provided && fields.rir===0);
    });
  });
  return lower.length>0;
}

function fillCoachRuns(days, easy, flexibleKind, level, forceEasy){
  const talk = conversationalSession(1, easy, forceEasy);
  const flex = forceEasy || flexibleKind==='easy'
    ? easySession(4, easy, 'Flexible easy run')
    : stridesSession(4, easy, level);
  const sessions = [talk, flex];
  if(days>=3){
    const cap = level==='experienced' ? 100 : 65;
    sessions.push(easySession(6, clamp(Math.round(easy*1.25), easy, cap), 'Optional longer easy'));
  }
  return sessions;
}

function conversationalSession(dayIdx, minutes, allowShort){
  const mins = allowShort ? clamp(minutes, 10, 55) : clamp(minutes, 20, 55);
  return {
    dayIdx, kind:'easy', role:'conversational', minutes:mins, title:'Conversational run',
    detail:mins+' min easy and conversational — full sentences the whole time. Walk breaks count. Pair with the 20-minute mobility block when you can.',
    mobility:true
  };
}

function easySession(dayIdx, minutes, title){
  return {
    dayIdx, kind:'easy', role:'flexible', minutes, title:title||'Easy run',
    detail:minutes+' min easy, slow enough for full sentences. Walk breaks count. Use a treadmill if the weather is bad.',
    mobility:false
  };
}

function stridesSession(dayIdx, easy, level){
  const minutes = clamp(easy, 20, 40);
  return {
    dayIdx, kind:'quality', role:'flexible', minutes, title:'Relaxed strides',
    detail:'Easy jog for most of '+minutes+' min, with 6 × 20 seconds a little quicker and a full minute of easy between. Stay well short of a sprint. If legs feel heavy, keep the whole run conversational instead.',
    mobility:false
  };
}

function runSignature(running){
  const logs = (running && running.logs) || [];
  const tail = logs.slice(-3).map(l=>[l.minutes, l.rpe, l.pain?1:0, l.km||0].join(':')).join('|');
  return [(running&&running.level)||'', (running&&running.daysPerWeek)||'', logs.length, tail].join('/');
}

function clamp(n, lo, hi){ return Math.max(lo, Math.min(hi, n)); }

function isTrainingDay(type){ return type==='lift' || type==='run'; }

this.LIBRARY = LIBRARY;
this.WEEK_SCHEME = WEEK_SCHEME;
this.BLOCKS = BLOCKS;
