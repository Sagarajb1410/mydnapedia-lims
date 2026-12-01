// What goes into the action plan, test by test. The plan follows the layout of
// the team's own sports plan (Nov 2026): one table that puts each area's
// genetic result next to what the client told the counsellor and our advice,
// then the baseline checks, blood tests and assessments worth doing, and the
// consultations to book.
//
// Every word here is ours and rule-based. Nothing is sent to any outside
// service, and no partner lab is named.
//
// An area:
//   key, title       title may be a function of the flagged rows
//   tests            which tests show it (default: every test but Skin)
//   pri              matching order: a result goes to the first area (lowest
//                    pri) whose `match` fits its name, among the test's areas
//   match            RegExp on the result's name, or (row) => bool
//   notes            RegExp on the label of a counsellor note ("Iron: ...")
//   history(c)       lines from the counselling form
//   concern(c)       a history reason to show the area even with no flagged gene
//   advice(c, a)     our recommendation; a = { rows, flagged, lvl, has(re) }

const T_ALL = ['fitness', '360', 'cardiac', 'skin'];
const T_BODY = ['fitness', '360', 'cardiac'];

const TESTS = {
  fitness: {
    product: 'MDP FITNESS', label: 'Fitness', who: 'ATHLETE DETAILS', roleLabel: 'Sport / role',
    focus: ['Injury Prevention', 'Heart Health', 'Bone & Nutrition'],
    areas: ['heart', 'iron', 'b12', 'vitamins', 'bone', 'weight', 'allergy', 'lactose', 'gut', 'fatigue', 'injury', 'habits', 'mind', 'sleep', 'detox', 'other'],
    assessTitle: 'Bone, body and musculoskeletal',
    consults: ['Physician (post-tests)', 'Sports Nutritionist', 'Fitness Consultant'],
  },
  '360': {
    product: 'MDP 360 PREMIUM', label: '360 Premium', who: 'CLIENT DETAILS', roleLabel: 'Occupation / activity',
    focus: ['Heart & Metabolism', 'Nutrition', 'Prevention & Screening'],
    areas: ['heart', 'sugar', 'lipids', 'weight', 'iron', 'b12', 'bone', 'vitamins', 'thyroid', 'gut', 'allergy', 'lactose', 'fatigue', 'injury', 'immune', 'brain', 'mind', 'sleep', 'habits', 'detox', 'skin', 'eyes', 'cancer', 'carrier', 'drugs', 'other'],
    assessTitle: 'Screening and specialist checks',
    consults: ['Physician (post-tests)', 'Clinical Nutritionist'],
  },
  cardiac: {
    product: 'MDP CARDIAC HEALTH', label: 'Cardiac Health', who: 'CLIENT DETAILS', roleLabel: 'Occupation / activity',
    focus: ['Blood Pressure', 'Cholesterol & Sugar', 'Heart Rhythm'],
    areas: ['heart', 'rhythm', 'lipids', 'sugar', 'weight', 'iron', 'vitamins', 'thyroid', 'fatigue', 'habits', 'sleep', 'mind', 'drugs', 'other'],
    assessTitle: 'Heart checks and monitoring',
    consults: ['Cardiologist', 'Physician (post-tests)', 'Clinical Nutritionist'],
  },
  skin: {
    product: 'MDP SKIN HEALTH', label: 'Skin Health', who: 'CLIENT DETAILS', roleLabel: 'Occupation / activity',
    focus: ['Skin Ageing', 'Sun Protection', 'Skin Nutrition'],
    areas: ['skinAgeing', 'sun', 'skinInflam', 'hair', 'skinNutrition', 'other'],
    assessTitle: 'Skin and hair assessments',
    consults: ['Dermatologist', 'Clinical Nutritionist'],
  },
};

function testOf(name) {
  const t = String(name || '');
  if (/skin/i.test(t)) return 'skin';
  if (/cardiac|heart/i.test(t)) return 'cardiac';
  if (/fitness|sport/i.test(t)) return 'fitness';
  return '360';
}

const join = (xs, last = 'and') => {
  const a = xs.filter(Boolean);
  return a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} ${last} ${a[a.length - 1]}`;
};
// Short names for titles: "Vitamin A", "Vitamin B6", "Magnesium" -> "Vitamin A, B6 & Magnesium".
function nutrientTitle(names, fallback) {
  const short = [];
  let sawVitamin = false;
  for (const n of names) {
    const m = /^vitamin\s+(\w+)/i.exec(n);
    if (m) { short.push(sawVitamin ? m[1].toUpperCase() : `Vitamin ${m[1].toUpperCase()}`); sawVitamin = true; } else short.push(n.replace(/\s*\(.*?\)\s*/g, ' ').replace(/ levels?$/i, '').trim());
  }
  const u = [...new Set(short)].slice(0, 4);
  if (!u.length) return fallback;
  return u.length === 1 ? u[0] : `${u.slice(0, -1).join(', ')} & ${u[u.length - 1]}`;
}

// The part of the diet notes about fruit and vegetables.
const stripFruit = (s) => String(s).split(/[;.]/).map((x) => x.trim()).filter((x) => /fruit|vegetable/i.test(x)).join('; ');

const AREAS = [
  // ---------- Heart, sugar, cholesterol ----------
  {
    key: 'heart', title: 'Heart & Blood Pressure', pri: 8, tests: T_BODY,
    match: /blood pressure|hypertens|stroke|coronary|cardiomyopathy|sudden cardiac|atrial|long qt|venous thrombo|heart|cardi|diabet|insulin|cholesterol|ldl|hdl|triglycer|homocysteine/i,
    notes: /heart|bp|blood pressure|cardiac|chest/i,
    history: (c) => [c.symptomLine(/chest|faint|palpit|breath|dizz/i), c.famLine(['heart', 'hypertension', 'diabetes']), c.condLine(['hypertension', 'cholesterol', 'diabetes']), c.bpLine(), c.hrLine(), c.investLine(/bp|ecg|lipid|sugar|hba1c|cholesterol|vitamin/i), c.medsLine(), c.tobaccoLine(true)],
    concern: (c) => c.bpHigh || c.fam('hypertension') || c.fam('heart') || c.cond('hypertension'),
    advice: (c, a) => {
      if (c.bpHigh) return `High priority — BP ${c.f.bp} mmHg at counselling is above 130/80. See a physician in the next few weeks and record home readings twice a week until it is reviewed.`;
      if (a.has(/blood pressure|hypertens|stroke/)) return 'Hypertension and stroke rarely show symptoms early. Monitor BP regularly at home; if 3 consecutive readings exceed 120/80 mmHg, consult a physician. Regular monitoring now supports early detection and treatment later.';
      if (a.has(/coronary|cholesterol|ldl|hdl|triglycer|diabet|insulin/)) return 'Heart disease builds silently over years. Keep a yearly lipid profile, fasting sugar/HbA1c and BP check, and keep fried food, sugar and tobacco low.';
      if (a.has(/atrial|long qt|cardiomyopathy|sudden cardiac/)) return 'Report palpitations, fainting or unusual breathlessness straight away, and have a baseline ECG so later changes can be compared.';
      return 'Family history and readings put this area on the watch list. A yearly BP and sugar check is enough for now.';
    },
  },
  {
    key: 'sugar', title: 'Blood Sugar & Metabolism', pri: 2, tests: ['360', 'cardiac'],
    match: /diabet|insulin|glucose|hba1c|metabolic syndrome/i, notes: /sugar|diabet|glucose/i,
    history: (c) => [c.famLine(['diabetes']), c.condLine(['diabetes']), c.bmiLine(), c.activityLine(), c.dietLine(true), c.investLine(/sugar|hba1c|glucose/i)],
    concern: (c) => c.cond('diabetes') || (c.fam('diabetes') && c.bmi >= 23),
    advice: (c, a) => (c.cond('diabetes') ? 'Already under care — keep HbA1c reviews every 3 months with your physician and follow the diet plan agreed with your nutritionist.'
      : a.lvl >= 2 || c.fam('diabetes') ? 'High priority — check fasting sugar and HbA1c now and every year. Replace white rice and maida with millets and whole grains, cut sugary drinks, and walk 10 minutes after main meals.'
        : 'Keep fasting sugar/HbA1c in your yearly check, and favour whole grains, dals and vegetables over refined carbohydrates.'),
  },
  {
    key: 'lipids', title: 'Cholesterol & Triglycerides', pri: 2, tests: ['360', 'cardiac'],
    match: /cholesterol|ldl|hdl|triglycer|homocysteine|lipoprotein/i, notes: /cholesterol|lipid/i,
    history: (c) => [c.famLine(['heart']), c.condLine(['cholesterol']), c.fatLine(), c.investLine(/lipid|cholesterol|ldl|hdl|triglycer/i), c.medsLine(/statin|lipid|cholesterol/i)],
    concern: (c) => c.cond('cholesterol'),
    advice: (c, a) => (a.has(/homocysteine/) && !a.has(/ldl|hdl|cholesterol|triglycer/) ? 'Add homocysteine with B12 and folate to the next blood draw; leafy greens, dals and (if advised) B-vitamins bring it down.'
      : `${a.lvl >= 2 ? 'High priority — g' : 'G'}et a fasting lipid profile now and yearly. Use 3–4 teaspoons of oil a day, keep ghee, butter, bakery and fried snacks for occasions, and add oats, dals, nuts and 30 minutes of brisk activity most days.`),
  },
  {
    key: 'rhythm', title: 'Heart Rhythm & Heart Muscle', pri: 1, tests: ['cardiac'],
    match: /atrial|long qt|cardiomyopathy|sudden cardiac|arrhythm|venous thrombo|brugada/i, notes: /rhythm|palpit|ecg/i,
    history: (c) => [c.symptomLine(/palpit|faint|dizz|breath/i), c.hrLine(), c.caffeineLine(), c.famLine(['heart'])],
    advice: (c, a) => `${a.lvl >= 2 ? 'High priority — r' : 'R'}esting ECG now${a.has(/cardiomyopathy|sudden cardiac/) ? ' and an echocardiogram' : ''}. Report palpitations, fainting or breathlessness on effort without delay, and keep caffeine to 1–2 cups a day.`,
  },

  // ---------- Nutrients ----------
  {
    key: 'iron', title: 'Iron', pri: 2, tests: T_BODY, match: /\biron\b|ferritin|haemochromat|hemochromat|transferrin/i, notes: /iron|anaem|anem|haemoglobin|hemoglobin|fatigu|tired/i,
    history: (c) => [c.dietLine(), c.symptomLine(/tired|fatigu|breath|anaem|anem|pale/i), c.investLine(/iron|ferritin|hb\b|haemoglobin|hemoglobin|cbc/i)],
    advice: (c, a) => (a.has(/overload|haemochromat|hemochromat/)
      ? 'Avoid iron supplements unless prescribed, and check ferritin with transferrin saturation; regular blood donation is an option if your doctor finds stores high.'
      : `Get a baseline CBC + ferritin — iron need is genetically flagged${c.tired ? ', and the reported tiredness is worth checking as a contributing factor' : ''}. Pair iron-rich foods (${c.food('iron')}) with lemon or amla, and keep tea/coffee an hour away from meals.`),
  },
  {
    key: 'b12', title: 'Vitamin B12 & Folate', pri: 2, tests: T_BODY, match: /b12|cobalamin|\bb9\b|folate|folic/i, notes: /b12|folate|folic/i,
    title2: (names) => (names.some((n) => /b9|folate|folic/i.test(n)) && names.some((n) => /b12/i.test(n)) ? 'Vitamin B12 & Folate' : names.some((n) => /b12/i.test(n)) ? 'Vitamin B12' : 'Folate (Vitamin B9)'),
    history: (c) => [c.dietLine(), c.dairyLine(), c.investLine(/b12|folate/i)],
    advice: (c) => `Add B12/folate to the next blood draw; diet changes (${c.food('b12')}) and supplements, if needed, to follow the physician's advice based on results.`,
  },
  {
    key: 'bone', title: 'Bone Mineral Density', pri: 2, tests: T_BODY, match: /bone mineral|bone density|osteopor|osteopen|vitamin d\b|calcium/i, notes: /bone|vit(amin)? ?d\b|calcium|fracture/i,
    title2: (names) => (names.some((n) => /bone|osteo/i.test(n)) ? (names.some((n) => /vitamin d|calcium/i.test(n)) ? 'Bone, Vitamin D & Calcium' : 'Bone Mineral Density') : nutrientTitle(names, 'Vitamin D & Calcium')),
    history: (c) => [c.dairyLine(), c.sunLine(), c.injuryLine(/fractur|stress|shin|back|bone/i), c.investLine(/vitamin d|calcium|dexa|bmd/i)],
    advice: (c, a) => {
      const bmd = a.has(/bone|osteo/);
      const why = ['genetic BMD risk', c.lowDairy && 'reduced dairy intake', c.test === 'fitness' && 'a heavy lower-limb training load', c.life.sun === 'Minimal' && 'little sun exposure'].filter(Boolean);
      if (bmd) return `Get a DEXA scan and Vitamin D–Calcium–Magnesium panel — ${join(why)} ${why.length > 1 ? 'make' : 'makes'} a baseline worthwhile.`;
      return `Check Vitamin D and calcium at the next blood draw. 15–20 minutes of morning sun most days and calcium foods (${c.food('calcium')}) cover most needs; supplement only on the doctor's advice.`;
    },
  },
  {
    key: 'vitamins', title: 'Vitamins & Minerals', pri: 6, tests: T_BODY,
    match: /vitamin|magnesium|zinc|biotin|selenium|copper|choline|omega|pufa|healthy fat|iodine|niacin|riboflavin|thiamin/i, notes: /vitamin|magnesium|zinc|mineral|fruit|vegetable/i,
    title2: (names) => nutrientTitle(names, 'Vitamins & Minerals'),
    history: (c) => [c.dietLine(true), c.investLine(/vitamin|magnesium|zinc/i)],
    advice: (c, a) => `Diet-first approach — ${c.foodsFor(a.flaggedNames)}; no blood test needed at this point unless symptoms appear.`,
  },

  // ---------- Weight, food sensitivities, gut ----------
  {
    key: 'weight', title: 'Weight, Appetite & Obesity', pri: 6, tests: T_BODY,
    match: /obes|weight|appetite|satiety|fat sensitiv|carbohydrate|protein|fib(er|re)|meal freq|eating|bmi|waist/i, notes: /weight|appetite|bmi|waist|diet|eating/i,
    history: (c) => [c.bmiLine(true), c.activityLine(), c.mealLine(), c.fatLine()],
    concern: (c) => c.bmi >= 25 || c.waistHigh,
    advice: (c, a) => {
      if (c.bmi >= 25 || c.waistHigh) return `High priority — ${c.bmi >= 25 ? `BMI ${c.bmi} is in the obesity range for Asian adults` : 'waist is above the healthy limit'}. Aim for slow, steady loss (about 0.5 kg a week): fixed meal times, half the plate vegetables, protein at every meal, and 150+ minutes of activity a week with strength work twice a week.`;
      if (c.bmi >= 23) return 'Weight is just above the healthy range for Asian adults and the genes make gain easier — keep portions measured, limit fried food and sweets, and check weight and waist monthly.';
      if (c.bmi && a.lvl >= 1) return `Not a current concern — ${c.sporty ? 'training load and disciplined eating keep' : 'current habits keep'} weight in a healthy range. Worth keeping in mind during breaks${c.sporty ? ' and after high-volume training ends' : ', festivals and busy periods'}.`;
      return 'Keep portions measured, limit fried food and sweets, and check weight and waist every month.';
    },
  },
  {
    key: 'allergy', title: 'Food Allergy', pri: 3, tests: T_BODY, match: /allerg|gluten|celiac|coeliac/i, notes: /allerg|peanut|gluten|celiac|wheat/i,
    title2: (names) => nutrientTitle(names.map((n) => n.replace(/ disease$/i, '')), 'Food Allergy'),
    history: (c) => [c.noteFor(/allerg|peanut|gluten|wheat|reaction/i) || 'No reaction recorded on the counselling form'],
    advice: (c, a) => (a.has(/gluten|celiac|coeliac/)
      ? 'Do not cut out wheat on your own. If there is bloating, loose motions or weight loss after wheat, ask for a tTG-IgA blood test first — it must be done while still eating gluten.'
      : `Avoid ${a.has(/peanut/) ? 'peanuts' : 'the flagged food'} given the higher genetic risk; a specific IgE / skin-prick test is needed only if it is to be reintroduced.`),
  },
  {
    key: 'lactose', title: 'Lactose Intolerance', pri: 1, tests: T_BODY, match: /lactose/i, notes: /lactose|milk|dairy/i,
    history: (c) => [c.dairyLine(true)],
    concern: (c) => c.life.dairyBloat === 'Yes',
    advice: (c) => (c.life.dairyBloat === 'Yes' || c.life.dairy === 'Avoids'
      ? 'Already well managed if milk is limited — curd, paneer and lactose-free milk are usually tolerated, and keep calcium up from other foods. A lactose breath test can confirm intolerance if needed.'
      : 'Watch for bloating or loose motions after milk; if they appear, switch to curd, paneer or lactose-free milk rather than cutting out dairy altogether.'),
  },
  {
    key: 'gut', title: 'Liver, Gut & Kidney', pri: 3, tests: T_BODY,
    match: /liver|cirrhos|hepat|gallstone|gall bladder|gallbladder|crohn|colitis|bowel|kidney|renal(?! cell)|biliary|gastr|pancreatitis|ibs/i, notes: /liver|gut|stomach|acid|kidney|gall/i,
    history: (c) => [c.condLine(['liver', 'gallstones', 'gastric']), c.alcoholLine(), c.investLine(/liver|lft|kidney|creatinine|ultrasound/i)],
    concern: (c) => c.cond('liver') || c.cond('gallstones'),
    advice: (c, a) => `${a.has(/kidney|renal/) ? 'Keep a yearly creatinine and urine test, drink enough water and avoid regular painkillers. ' : ''}${a.has(/liver|cirrhos|hepat|gall|biliary/) || c.cond('liver') ? 'Keep alcohol minimal and fried food low, and add a liver function test to the next blood draw. ' : ''}${a.has(/crohn|colitis|bowel|ibs|gastr/) ? 'Report persistent bowel changes, blood in stool or weight loss to a physician. ' : ''}`.trim() || 'Keep a yearly liver and kidney blood test in the routine check.',
  },

  // ---------- Exercise, injury ----------
  {
    key: 'fatigue', title: 'Muscle Fatigue & Exercise Timing', pri: 4, tests: T_BODY,
    match: /fatigue|exercise time|vo2|muscle perform|motivation|endurance|power|recovery|lactate|muscle|exercise/i, notes: /fatigu|exercise|training|stamina|recovery|endurance/i,
    history: (c) => [c.noteFor(/fatigu|tire|stamina/i), c.sportLine(), c.activityLine(), c.chronoLine()],
    advice: (c, a) => {
      const fatigue = a.has(/fatigue|exercise time/);
      const morning = a.flagged.some((r) => /morning/i.test(r.result || ''));
      if (fatigue && c.tired) return `High priority — clearly showing up in ${c.sporty ? 'the training workload' : 'daily life'}. Prioritise structured recovery and conditioning${morning ? ', and weight key sessions toward the morning' : ''}.`;
      if (fatigue) return `Build recovery into the week — rest days, sleep and protein after training — and progress load gradually${morning ? '; morning sessions are likely to feel easier' : ''}.`;
      if (a.has(/motivation/)) return 'Make activity social or scheduled — a training partner, a class or fixed times help motivation more than willpower.';
      return 'Mix endurance and strength work through the week, and increase training load by no more than about 10% a week.';
    },
  },
  {
    key: 'injury', title: 'Injury & Joint Risk', pri: 4, tests: T_BODY,
    match: /injur|acl|cruciate|tendon|tendin|achilles|disc|ligament|inflammation|osteoarth|joint|rheumat|ankylos|interleukin/i, notes: /injur|joint|knee|back|hamstring|shin|ankle|tear|sprain|pain/i,
    history: (c) => [c.injuryLine(), c.condLine(['joint']), c.sportLine(true)],
    concern: (c) => Boolean(c.f.injuries),
    advice: (c, a) => (c.f.injuries
      ? `High priority — the injury history needs a structured physiotherapy/S&C programme for strengthening and ongoing load management${c.sporty ? ', especially around the heaviest sport-specific workload' : ''}.`
      : `Prevention first — warm up well, add strength work for the hips, hamstrings and core twice a week${a.has(/disc|back/) ? ', and protect the back with good lifting technique' : ''}.`),
  },
  {
    key: 'immune', title: 'Immunity & Inflammation', pri: 4, tests: ['360'], match: /asthma|lupus|rheumatoid|ankylos|autoimm|inflamm|multiple sclerosis|psoriatic|type 1 diabetes/i, notes: /asthma|autoimm|immune|inflamm/i,
    history: (c) => [c.condLine(['asthma', 'joint']), c.famLine(['autoimmune'])],
    concern: (c) => c.cond('asthma'),
    advice: (c, a) => `${a.has(/asthma/) || c.cond('asthma') ? 'Keep inhalers and reviews up to date and avoid smoke and dust. ' : ''}Report joint swelling, morning stiffness lasting over 30 minutes or unexplained rashes early — early treatment protects the joints.`,
  },

  // ---------- Habits, mind, sleep ----------
  {
    key: 'habits', title: 'Nicotine, Alcohol & Caffeine', pri: 3, tests: T_BODY, match: /nicotine|alcohol|caffeine|smok|tobacco|addict/i, notes: /smok|tobacco|alcohol|caffeine|tea|coffee|vap/i,
    history: (c) => [c.tobaccoLine(), c.alcoholLine(), c.caffeineLine()],
    concern: (c) => c.life.tobacco === 'Current' || c.life.alcohol === 'Regular',
    advice: (c, a) => {
      if (c.life.tobacco === 'Current') return 'High priority — stop tobacco. With a genetic tendency to addiction, a structured quit plan (counselling plus nicotine replacement if the doctor advises) works far better than willpower alone.';
      if (c.life.alcohol === 'Regular') return 'Cut alcohol to well under 7 units a week, with at least 3 alcohol-free days; the genetic tendency makes regular use harder to step back from.';
      if (a.has(/caffeine/) && ['3-4', '5 or more'].includes(c.life.caffeine)) return `Caffeine is already at ${c.life.caffeine} cups a day${c.life.caffeineSymptoms && c.life.caffeineSymptoms !== 'None' ? ` with ${c.life.caffeineSymptoms.toLowerCase()}` : ''} — cut down gradually to 1–2 cups, none after 2 pm; the genetic tendency makes it easy to drift up. Keep tobacco at zero and alcohol occasional.`;
      const top = [...a.flagged].sort((x, y) => y.level - x.level)[0];
      const name = top ? (/nicotine|smok|tobacco/i.test(top.name) ? 'nicotine' : /alcohol/i.test(top.name) ? 'alcohol' : 'caffeine') : 'nicotine';
      return `Good — none of these tendencies are currently a problem. Awareness only; ${name} is the one to never start or step up, given the ${top && top.level >= 2 ? 'high ' : ''}genetic risk.`;
    },
  },
  {
    key: 'brain', title: 'Brain & Nerve Health', pri: 3, tests: ['360'], match: /alzheim|parkinson|dementia|multiple scler|migraine|restless|amyotrophic|epilep|neuropath/i, notes: /memory|migraine|headache|brain|nerve/i,
    history: (c) => [c.condLine(['migraine']), c.famLine(['neuro'])],
    advice: (c, a) => `${a.has(/migraine/) || c.cond('migraine') ? 'Keep a headache diary (sleep, meals, screen time, stress) to find triggers. ' : ''}What protects the heart protects the brain — keep BP, sugar and cholesterol in range, stay active, sleep well and keep learning new skills.`,
  },
  {
    key: 'mind', title: 'Mind, Learning & Stress', pri: 6, tests: T_BODY,
    match: /memory|learning|resilien|stress|anxiety|depress|personality|pain sensitiv|bipolar|schizo|cognit|intellig|mood|neurotic|perfection|novelty|empathy|optimism/i, notes: /stress|mood|anxi|learn|mind|nervous|focus/i,
    history: (c) => [c.noteFor(/learn|video|coach/i), c.stressLine(), c.condLine(['mood'])],
    concern: (c) => c.life.stress === 'High' || c.cond('mood'),
    advice: (c, a) => {
      if (c.life.stress === 'High' || c.cond('mood')) return `High priority — stress is already ${c.cond('mood') ? 'affecting mood' : 'high'}. Build a daily wind-down (10 minutes of breathing or mindfulness), keep regular exercise, and see a psychologist${c.sporty ? ' or sports psychologist' : ''} if it affects sleep, work or performance.`;
      const fb = a.has(/learning/);
      const stress = a.has(/resilien|stress|anxiety|neurotic/);
      const parts = [];
      if (fb) parts.push(`Lean into demonstration and repetition${c.sporty ? ' (video-based coaching)' : ''} to suit the feedback-learning tendency, and ask questions freely while learning.`);
      if (stress) parts.push(`Given the stress-vulnerability flag, keep a simple routine for pressure moments and talk to ${c.sporty ? 'coaches or a sports psychologist' : 'someone you trust or a counsellor'} if it starts to affect ${c.sporty ? 'performance' : 'sleep or work'}.`);
      return parts.join(' ') || 'Keep learning new skills and protect sleep and exercise — both sharpen memory and focus.';
    },
  },
  {
    key: 'sleep', title: 'Sleep', pri: 3, tests: T_BODY, match: /sleep|circadian|chronotype|insomnia|morning person|body clock/i, notes: /sleep|bed|wake|rest/i,
    history: (c) => [c.sleepLine(), c.chronoLine(), c.caffeineLine(true)],
    concern: (c) => c.poorSleep,
    advice: (c) => (c.poorSleep
      ? 'High priority — sleep is short or poor. Fix bed and wake times (within 30 minutes, weekends too), keep screens out of the last hour, and no caffeine after 2 pm. See a physician if snoring or daytime sleepiness persist.'
      : 'Good — sleep duration is adequate. Keep bed/wake times consistent given the tendency toward lighter, delayed-rhythm sleep, and get morning daylight.'),
  },

  // ---------- Skin (in body tests) ----------
  {
    key: 'detox', title: 'Detox Capacity & Skin', pri: 7, tests: T_BODY, match: /detox|antioxid|oxidative|glutathione|sod2/i, notes: /detox|skin|sun/i,
    history: (c) => [c.sunLine(), c.noteFor(/fruit|vegetable|water|hydrat/i) || (/fruit|vegetable/i.test(c.life.dietNotes || '') ? stripFruit(c.life.dietNotes) : ''), c.tobaccoLine(true)],
    advice: (c) => `Build in antioxidant-rich foods (fruits, vegetables, nuts) and consistent hydration; use sunscreen outdoors.${c.sporty ? ' Consult the nutritionist before adding antioxidants — avoid supplements, keeping anti-doping testing in mind.' : ' Avoid smoke and charred or deep-fried food.'}`,
  },
  {
    key: 'skin', title: 'Skin & Hair', pri: 6, tests: ['360'],
    match: /sun ?burn|tanning|freckl|pigment|acne|wrinkle|collagen|hair|bald|greying|graying|dandruff|psoria|dermatitis|eczema|vitiligo|rosacea|eyebrow|skin/i, notes: /skin|hair|acne|sun/i,
    history: (c) => [c.sunLine(), c.condLine(['skin'])],
    advice: (c, a) => `${a.has(/sun|tann|freckl|pigment|melan/) ? 'Use SPF 30+ sunscreen daily and reapply outdoors. ' : ''}${a.has(/hair|bald|grey|gray/) ? 'Check ferritin, Vitamin D and thyroid if hair fall increases. ' : ''}${a.has(/psoria|dermatitis|eczema|vitiligo|acne|rosacea/) ? 'See a dermatologist early for any persistent rash or patches. ' : ''}`.trim() || 'Daily sunscreen, gentle cleansing and moisturising are enough for now.',
  },
  {
    key: 'eyes', title: 'Eyes', pri: 3, tests: ['360'], match: /macular|glaucoma|myopia|cataract|retin/i, notes: /eye|vision/i,
    history: (c) => [c.noteFor(/eye|vision|glasses/i) || 'No eye complaints recorded'],
    advice: () => 'Have a dilated eye check every 1–2 years from 40 (sooner if vision changes); wear sunglasses outdoors and eat leafy greens and colourful vegetables.',
  },
  {
    key: 'thyroid', title: 'Thyroid', pri: 2, tests: ['360', 'cardiac'], match: (r) => /thyroid|hashimoto|graves/i.test(r.name) && !/cancer|carcinoma/i.test(r.name), notes: /thyroid/i,
    history: (c) => [c.condLine(['thyroid']), c.famLine(['thyroid']), c.investLine(/tsh|thyroid|t3|t4/i)],
    concern: (c) => c.cond('thyroid'),
    advice: (c) => (c.cond('thyroid') ? 'Already known — keep TSH reviews as your doctor advises and take thyroid medicine on an empty stomach.' : 'Add TSH to the next blood draw and repeat every year; report unexplained weight change, tiredness or hair fall.'),
  },
  {
    key: 'cancer', title: 'Cancer Risk & Screening', pri: 1, tests: ['360'], match: /cancer|carcinoma|melanoma|lymphoma|leuk|myeloma|tumou?r/i, notes: /cancer|screen/i,
    history: (c) => [c.famLine(['colorectal', 'cancer']), c.tobaccoLine(true), c.alcoholLine(true)],
    advice: (c, a) => `A raised genetic risk is not a diagnosis — it means screening at the right age matters more. Follow the screening listed under Section 2${c.life.tobacco === 'Current' ? ', and stopping tobacco is the biggest single step' : ''}.`,
  },
  {
    key: 'carrier', title: 'Carrier Status (family planning)', pri: 0, tests: ['360'], match: (r) => r.section === 'carrier', notes: /carrier|pregnan|family planning/i,
    history: (c) => [c.f.familyNote ? `Family: ${c.f.familyNote}` : 'Relevant before planning a family'],
    advice: () => 'This does not affect your own health. Before planning a pregnancy, the partner should be tested for the same condition; a genetic counsellor can explain the chances for children.',
  },
  {
    key: 'drugs', title: 'Medicines (for your doctor)', pri: 0, tests: ['360', 'cardiac'], match: (r) => r.section === 'drug', notes: /medicine|drug|medication/i,
    history: (c) => [c.medsLine() || 'No regular medicines reported'],
    advice: () => 'Show this row to your doctor before any of these medicines is started or changed. Do not stop or change a medicine on your own.',
  },

  // ---------- Skin Health test ----------
  {
    key: 'skinAgeing', title: 'Skin Ageing & Firmness', pri: 2, tests: ['skin'], match: /collagen|elastic|wrinkle|glycation|stretch|cellulite|hydration|ageing|aging|firm/i, notes: /wrinkle|ageing|aging|dry|firm/i,
    history: (c) => [c.condLine(['skin']), c.sunLine(), c.sleepLine(), c.tobaccoLine(true)],
    advice: (c, a) => `Daily SPF 30+, a moisturiser with ceramides or hyaluronic acid, and a retinoid at night if the dermatologist agrees. ${a.has(/glycation/) ? 'Cut sugar and sweet drinks — sugar stiffens collagen. ' : ''}Protein at every meal and vitamin C foods (amla, guava, citrus) support collagen.`,
  },
  {
    key: 'sun', title: 'Sun Damage & Pigmentation', pri: 2, tests: ['skin'], match: /sun ?burn|tanning|freckl|pigment|melasma|antioxid|detox|uv/i, notes: /sun|tan|pigment|spot/i,
    history: (c) => [c.sunLine()],
    advice: (c, a) => `${a.lvl >= 2 ? 'High priority — b' : 'B'}road-spectrum SPF 30+ every morning, reapplied every 2–3 hours outdoors, plus a cap or umbrella between 11 am and 3 pm. Antioxidant foods (berries, tomatoes, green tea, nuts) add protection from inside.`,
  },
  {
    key: 'skinInflam', title: 'Acne, Sensitivity & Skin Conditions', pri: 2, tests: ['skin'], match: /acne|rosacea|dermatitis|eczema|psoria|vitiligo|sensitiv|inflamm/i, notes: /acne|rash|itch|sensitiv|eczema/i,
    history: (c) => [c.condLine(['skin']), c.noteFor(/acne|rash|itch|product/i)],
    advice: (c, a) => `Use a gentle, fragrance-free cleanser and non-comedogenic products; patch-test anything new on the inner arm for 48 hours.${a.has(/acne/) ? ' Keep high-sugar and very milky foods moderate if breakouts flare.' : ''} See a dermatologist for anything persistent.`,
  },
  {
    key: 'hair', title: 'Hair & Scalp', pri: 2, tests: ['skin'], match: /hair|bald|greying|graying|dandruff|alopecia|scalp/i, notes: /hair|scalp|dandruff/i,
    history: (c) => [c.noteFor(/hair|scalp/i) || 'No hair complaints recorded', c.dietLine()],
    advice: (c, a) => `${a.has(/loss|bald|alopecia/) ? 'Check ferritin, Vitamin D, B12 and thyroid if hair fall increases; protein at every meal helps. ' : ''}${a.has(/dandruff/) ? 'An anti-dandruff shampoo twice a week keeps the scalp calm. ' : ''}${a.has(/grey|gray/) ? 'Early greying is mostly genetic; B12 and copper-rich foods help keep levels normal. ' : ''}`.trim() || 'Gentle hair care and a protein-rich diet are enough for now.',
  },
  {
    key: 'skinNutrition', title: 'Skin Nutrition', pri: 5, tests: ['skin'], match: /vitamin|zinc|biotin|omega|pufa|healthy fat|selenium|copper|iron/i, notes: /diet|vitamin|food/i,
    title2: (names) => nutrientTitle(names, 'Skin Nutrition'),
    history: (c) => [c.dietLine(true)],
    advice: (c, a) => `Food first — ${c.foodsFor(a.flaggedNames)}. Supplements only after a blood test and the doctor's advice.`,
  },
  {
    key: 'other', title: 'Other Findings', pri: 99, tests: T_ALL, match: () => true, notes: /.*/,
    history: (c) => [],
    advice: () => 'Discuss these with your counsellor at the follow-up; no action is needed before then unless symptoms appear.',
  },
];

// ---------- Section 2: checks, blood tests and assessments ----------
// when(c) returns the reasons ("why") or nothing. guidance may use c.
const BASELINE = [
  {
    name: 'Blood pressure check (3 readings, correct cuff size)', tests: T_BODY,
    when: (c) => [c.lvl(/blood pressure|hypertens|stroke/) && `${c.lvl(/blood pressure|hypertens/) >= 2 ? 'Very likely' : 'Raised genetic'} hypertension/stroke risk`, c.fam('hypertension') && 'family history of BP', c.bpHigh && `${c.f.bp} at counselling`, !c.f.bp && 'no recent BP reading'],
    guidance: (c) => (c.bpHigh ? 'Repeat in clinic; see a physician if it stays above 130/80' : 'Establish a baseline now; repeat at home if the first reading is raised'),
  },
  {
    name: 'Resting 12-lead ECG', tests: T_BODY,
    when: (c) => {
      const heart = c.lvl(/stroke|blood pressure|hypertens|diabet|coronary|atrial|long qt|cardiomyopathy|sudden cardiac/);
      if (c.test === 'fitness') return ['Standard pre-participation baseline', heart && 'given the heart/BP/sugar genetic flags', c.fam('heart') && 'family cardiac history'];
      if (c.test === 'cardiac') return ['Baseline for a heart-focused test', heart && 'heart genetic flags'];
      return [c.lvl(/coronary|atrial|long qt|cardiomyopathy|sudden cardiac/) && 'Heart genetic flags', c.fam('heart') && 'family history of heart disease', c.age >= 40 && heart && 'age 40+'];
    },
    guidance: (c) => (c.test === 'fitness' ? 'Interpret with athlete-specific ECG criteria' : 'Keep as a baseline to compare against later'),
  },
  {
    name: 'Fasting lipid profile / HbA1c', tests: T_BODY,
    when: (c) => [c.lvl(/diabet|insulin/) && 'Raised genetic risk for insulin resistance / Type 2 Diabetes', c.lvl(/ldl|hdl|cholesterol|triglycer|coronary/) && 'cholesterol/heart genetic flags', c.fam('diabetes') && 'family history of diabetes', c.fam('heart') && 'family history of heart disease', c.bmi >= 25 && `BMI ${c.bmi}`],
    guidance: (c) => (c.lvl(/ldl|hdl|cholesterol|triglycer/) ? 'Fasting sample; repeat every year' : 'Baseline fasting glucose or HbA1c; repeat every year'),
  },
  {
    name: 'Echocardiogram (baseline)', tests: T_BODY,
    when: (c) => {
      if (c.test === 'fitness') {
        const why = [c.lvl(/stroke|blood pressure|hypertens/) && 'stroke/BP genetic flags', c.lvl(/cardiomyopathy|sudden cardiac/) && 'heart-muscle genetic flags', c.fam('heart') && 'a family history of cardiac risk'].filter(Boolean);
        return why.length ? [`No prior cardiac imaging on file; ${join(why)}`] : [];
      }
      return [c.lvl(/cardiomyopathy|sudden cardiac/) && 'Heart-muscle genetic flags', c.test === 'cardiac' && c.lvl(/coronary|atrial/) >= 2 && 'high coronary/rhythm risk'];
    },
    guidance: (c) => (c.test === 'fitness' ? 'Standard baseline for a competitive athlete.' : 'If the cardiologist advises it after the ECG'),
  },
  {
    name: 'Treadmill stress test (TMT)', tests: ['cardiac', '360'],
    when: (c) => (c.lvl(/coronary/) >= 2 && c.age >= 35 ? ['High genetic risk for coronary heart disease', `age ${c.age}`] : []),
    guidance: () => 'Only after the physician has seen the ECG and BP',
  },
  {
    name: '24-hour Holter monitor', tests: ['cardiac'],
    when: (c) => (c.lvl(/atrial|long qt/) >= 2 || c.symptom(/palpit|faint|dizz/i) ? [c.lvl(/atrial|long qt/) && 'Rhythm genetic flags', c.symptom(/palpit|faint|dizz/i) && 'palpitations or dizziness reported'] : []),
    guidance: () => 'If the ECG or symptoms suggest a rhythm problem',
  },
];

const BLOOD = [
  {
    name: 'CBC + Ferritin', tests: T_BODY,
    when: (c) => [c.lvl(/\biron\b/, /overload/) && `${c.lvl(/\biron\b/, /overload/) >= 2 ? 'Very likely' : 'Likely'} needs a higher iron intake (genetic)`, c.tired && 'reported tiredness/early fatigue', c.life.diet === 'Vegan' && 'vegan diet'],
    guidance: (c) => 'Confirm iron status before any supplement',
  },
  {
    name: 'Ferritin + transferrin saturation', tests: T_BODY,
    when: (c) => [c.lvl(/overload|haemochromat|hemochromat/) && 'Genetic tendency to store extra iron'],
    guidance: () => 'Rules out iron overload; no iron supplements until reviewed',
  },
  {
    name: 'Vitamin B12 / Folate', tests: T_BODY,
    when: (c) => [c.lvl(/b12|cobalamin/) && `${c.lvl(/b12/) >= 2 ? 'Very likely' : 'Likely'} needs a higher Vitamin B12 intake (genetic)`, c.lvl(/b9|folate|folic/) && 'folate need flagged', c.lowDairy && 'dairy intake reduced', ['Vegetarian', 'Vegan'].includes(c.life.diet) && `${c.life.diet.toLowerCase()} diet`],
    guidance: () => 'Diet or supplement decisions follow the result',
  },
  {
    name: 'Vitamin D / Calcium / Magnesium', tests: T_BODY,
    when: (c) => [c.lvl(/bone|osteo/) && 'Likely low Bone Mineral Density (genetic)', c.lvl(/vitamin d\b/) && 'Vitamin D need flagged', c.lvl(/calcium/) && 'calcium need flagged', c.lvl(/magnesium/) && 'likely needs more Magnesium', c.lowDairy && 'reduced dairy intake', c.life.sun === 'Minimal' && 'minimal sun exposure'],
    guidance: () => 'Sets the starting point for diet, sun and any supplement',
  },
  {
    name: 'Fasting lipid profile / HbA1c', tests: T_BODY,
    when: (c) => [c.lvl(/diabet|insulin/) && 'Raised genetic risk for insulin resistance/Type 2 Diabetes', c.lvl(/ldl|hdl|cholesterol|triglycer/) && 'cholesterol genes flagged', (c.fam('hypertension') || c.fam('diabetes')) && `family history of ${join([c.fam('hypertension') && 'BP', c.fam('diabetes') && 'diabetes'])}`],
    guidance: () => 'One fasting sample covers both',
  },
  {
    name: 'Homocysteine', tests: ['360', 'cardiac'],
    when: (c) => [c.lvl(/homocysteine/) && 'Homocysteine genes flagged', c.lvl(/b9|folate|folic/) >= 2 && 'high folate need'],
    guidance: () => 'Add to the same sample; B-vitamins bring it down if raised',
  },
  {
    name: 'CRP / inflammatory markers', tests: ['fitness', '360'],
    when: (c) => [c.lvl(/disc|inflamm|interleukin|rheumat|ankylos|autoimm/) && 'Raised inflammation/disc-degeneration risk (genetic)', c.f.injuries && 'significant injury history'],
    guidance: (c) => (c.test === 'fitness' ? 'Useful baseline alongside the physiotherapy screen' : 'Baseline for joint or inflammatory complaints'),
  },
  {
    name: 'Thyroid (TSH)', tests: ['360', 'cardiac', 'fitness'],
    when: (c) => [c.lvl((r) => /thyroid|hashimoto|graves/i.test(r.name) && !/cancer|carcinoma/i.test(r.name)) && 'Thyroid genes flagged', c.fam('thyroid') && 'family history of thyroid disease'],
    guidance: () => 'Repeat every year if normal',
  },
  {
    name: 'Liver function test', tests: ['360', 'fitness', 'cardiac'],
    when: (c) => [c.lvl(/liver|cirrhos|hepat|gallstone|biliary/) && 'Liver/gallbladder genes flagged', c.life.alcohol === 'Regular' && 'regular alcohol', c.cond('liver') && 'known fatty liver'],
    guidance: () => 'Add to the same sample',
  },
  {
    name: 'Creatinine + urine routine (kidneys)', tests: ['360', 'fitness', 'cardiac'],
    when: (c) => [c.lvl(/kidney|renal(?! cell)/) && 'Kidney genes flagged'],
    guidance: () => 'Repeat every year',
  },
  {
    name: 'Vitamin D / Ferritin / Zinc', tests: ['skin'],
    when: (c) => [c.lvl(/vitamin d\b/) && 'Vitamin D need flagged', c.lvl(/hair|bald|alopecia/) && 'hair-fall tendency', c.lvl(/zinc/) && 'zinc need flagged'],
    guidance: () => 'Rules out a deficiency before any skin or hair supplement',
  },
];

const ASSESS = [
  // Fitness: bone, body and musculoskeletal
  { name: 'DEXA — whole body + spine/hip', tests: ['fitness'], when: (c) => [c.lvl(/bone|osteo/) && `Likely low Bone Mineral Density (genetic, ${c.lvl(/bone|osteo/) >= 2 ? 'high' : 'medium'} risk)`, c.lowDairy && 'reduced dairy intake'], guidance: (c) => `Use Z-score (age-matched) for a ${c.age || 'young'}-year-old` },
  { name: 'Sports physiotherapy screen', tests: ['fitness'], when: (c) => [c.f.injuries && `${c.f.injuries.replace(/\.$/, '')} — flagged in history`, c.lvl(/disc|acl|cruciate|tendon|achilles|injur/) >= 2 && 'injury genes flagged'], guidance: () => 'Strength and flexibility of the posterior chain, sport-specific load assessment, single-leg hop test, core and lower-limb strength-symmetry check' },
  { name: 'Technique & biomechanics assessment', tests: ['fitness'], when: (c) => (c.lvl(/fatigue|exercise time/) && (c.tired || c.f.injuries) ? [c.tired && 'Early fatigue reported', c.f.injuries && 'injury history', 'point to a load/technique component worth reviewing'] : []), guidance: () => 'Ideally alongside the S&C/physio team; review footwear and training surfaces too' },
  { name: 'Gait & footwear assessment', tests: ['fitness'], when: (c) => [/shin|ankle|knee|foot|plantar|achilles|heel/i.test(c.f.injuries || '') && 'Lower-limb injury history', c.lvl(/acl|cruciate|achilles/) >= 2 && 'ligament/tendon genes flagged'], guidance: () => 'Check training/match footwear; orthotics only if indicated' },
  { name: 'Blood pressure home monitoring', tests: ['fitness', 'cardiac', '360'], when: (c) => [c.lvl(/blood pressure|hypertens/) && 'Raised genetic hypertension risk', c.fam('hypertension') && 'family history of BP', c.bpHigh && 'raised reading at counselling'], guidance: () => 'Weekly home BP readings alongside the clinic reading' },
  // 360: screening and specialist checks
  { name: 'DEXA bone density scan', tests: ['360'], when: (c) => [c.lvl(/bone|osteo/) && 'Bone density genes flagged', c.sex === 'F' && c.age >= 50 && 'woman over 50'], guidance: () => 'T-score; repeat every 2 years if low' },
  { name: 'Colorectal screening', tests: ['360'], when: (c) => [c.lvl(/colorectal|colon|bowel cancer/) && 'Colorectal cancer genes flagged', c.fam('colorectal') && 'family history of bowel cancer'], guidance: (c) => (c.age >= 45 || c.fam('colorectal') ? 'Stool occult blood test yearly; colonoscopy as the doctor advises' : 'Stool occult blood test from 45, or earlier if the doctor advises') },
  { name: 'Breast screening', tests: ['360'], when: (c) => (c.sex === 'F' ? [c.lvl(/breast/) && 'Breast cancer genes flagged', c.fam('cancer') && c.lvl(/breast/) && 'family history of cancer'] : []), guidance: (c) => (c.age >= 40 ? 'Clinical breast exam and mammogram as advised' : 'Monthly self-exam; mammogram from 40 or as advised') },
  { name: 'Prostate check (PSA)', tests: ['360'], when: (c) => (c.sex === 'M' ? [c.lvl(/prostate/) && 'Prostate cancer genes flagged'] : []), guidance: (c) => (c.age >= 45 ? 'Discuss PSA with the physician' : 'From 45, discuss PSA with the physician') },
  { name: 'Thyroid examination / neck ultrasound', tests: ['360'], when: (c) => [c.lvl(/thyroid cancer/) && 'Thyroid cancer genes flagged'], guidance: () => 'Neck examination yearly; ultrasound only if the doctor feels a lump' },
  { name: 'Skin check', tests: ['360'], when: (c) => [c.lvl(/melanoma|basal cell|squamous/) && 'Skin cancer genes flagged'], guidance: () => 'Yearly skin check by a dermatologist; show any changing mole early' },
  { name: 'Low-dose CT chest', tests: ['360'], when: (c) => (c.lvl(/lung cancer/) && c.life.tobacco !== 'Never' && c.age >= 50 ? ['Lung cancer genes flagged', 'tobacco history'] : []), guidance: () => 'Only if the physician advises it' },
  { name: 'Abdominal ultrasound', tests: ['360'], when: (c) => [c.lvl(/gallstone|liver|cirrhos|biliary|fatty/) && 'Liver/gallbladder genes flagged', c.cond('gallstones') && 'gallbladder history', c.cond('liver') && 'fatty liver history'], guidance: () => 'Baseline for liver and gallbladder' },
  { name: 'Eye examination', tests: ['360'], when: (c) => [c.lvl(/macular|glaucoma|retin/) && 'Eye genes flagged'], guidance: () => 'Dilated eye check every 1–2 years from 40' },
  { name: 'Partner carrier screening', tests: ['360'], when: (c) => [c.lvl((r) => r.section === 'carrier') && 'Carrier variant found'], guidance: () => 'Before planning a pregnancy' },
  // Cardiac: heart checks and monitoring
  { name: 'Carotid Doppler', tests: ['cardiac'], when: (c) => (c.lvl(/stroke/) >= 2 && c.age >= 40 ? ['High genetic stroke risk', `age ${c.age}`] : []), guidance: () => 'If the cardiologist advises it' },
  { name: 'Weight and waist tracking', tests: ['cardiac'], when: (c) => [c.lvl(/obes|weight/) && 'Weight genes flagged', c.bmi >= 23 && `BMI ${c.bmi}`, c.waistHigh && 'waist above the healthy limit'], guidance: () => 'Monthly; waist under 90 cm (men) / 80 cm (women)' },
  // Skin: skin and hair assessments
  { name: 'Dermatologist skin assessment', tests: ['skin'], when: (c) => [c.lvl(/collagen|elastic|wrinkle|pigment|acne|rosacea|dermatitis|psoria|vitiligo|sensitiv/) && 'Skin genes flagged', c.cond('skin') && 'skin condition reported'], guidance: () => 'Sets a personal routine and treatment, if any' },
  { name: 'Sun-protection review', tests: ['skin'], when: (c) => [c.lvl(/sun ?burn|tanning|freckl|pigment/) && 'Sun-damage genes flagged', c.life.sunscreen === 'No' && 'no sunscreen use', c.life.sun === 'High' && 'high sun exposure'], guidance: () => 'Right SPF, texture and reapplication plan for your day' },
  { name: 'Scalp and hair review', tests: ['skin'], when: (c) => [c.lvl(/hair|bald|alopecia|dandruff/) && 'Hair genes flagged'], guidance: () => 'Trichology review if hair fall continues after blood tests' },
  { name: 'Patch test', tests: ['skin'], when: (c) => [c.lvl(/sensitiv|dermatitis|eczema/) >= 2 && 'Skin sensitivity genes flagged'], guidance: () => 'Before starting active products (retinoids, acids)' },
];

const CONSULTS = { physician: 'Physician (post-tests)', dietitian: 'Clinical Nutritionist', cardiologist: 'Cardiologist', dermatologist: 'Dermatologist', gastro: 'Gastroenterologist' };

// Food examples by diet for the nutrients we name.
const FOODS = {
  iron: { Vegetarian: 'leafy greens, rajma, chana, dates', Vegan: 'leafy greens, rajma, chana, tofu, seeds', Eggetarian: 'eggs, leafy greens, rajma, chana', 'Non-veg': 'chicken, fish, eggs, leafy greens', any: 'leafy greens, rajma, chana, eggs or lean meat' },
  b12: { Vegetarian: 'curd, paneer, buttermilk, fortified cereals', Vegan: 'fortified soy milk and cereals', Eggetarian: 'eggs, curd, paneer', 'Non-veg': 'fish, chicken, eggs, curd', any: 'curd, paneer, eggs or fish' },
  calcium: { Vegetarian: 'curd, paneer, ragi, sesame', Vegan: 'ragi, sesame, tofu, fortified soy milk', Eggetarian: 'curd, paneer, ragi, sesame', 'Non-veg': 'curd, paneer, small fish, ragi', any: 'curd, paneer, ragi, sesame' },
};
const NUTRIENT_FOODS = [
  [/vitamin a\b/i, 'more colourful vegetables and fruit (carrot, pumpkin, papaya)'],
  [/vitamin c\b/i, 'amla, guava and citrus'],
  [/vitamin e\b/i, 'almonds and sunflower seeds'],
  [/vitamin b6|b6\b/i, 'chickpeas and bananas'],
  [/vitamin k/i, 'leafy greens'],
  [/magnesium/i, 'nuts, seeds and leafy greens'],
  [/zinc/i, 'pumpkin seeds, chana and cashews'],
  [/biotin/i, 'nuts, seeds and sweet potato'],
  [/selenium/i, 'a couple of Brazil nuts or sunflower seeds'],
  [/omega|pufa|healthy fat/i, 'walnuts, flaxseed and chia (or fatty fish twice a week)'],
  [/vitamin d\b/i, 'morning sun and fortified foods'],
];

module.exports = { TESTS, AREAS, BASELINE, BLOOD, ASSESS, CONSULTS, FOODS, NUTRIENT_FOODS, testOf, join };
