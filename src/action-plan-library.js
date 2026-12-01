// What goes into the action summary, test by test. The layout follows the
// team's "Summarised MDP Report" (Nov 2026): a dashboard of ACT / WATCH /
// MAINTAIN results, the first actions agreed at counselling, what to change
// from now on, the ACT and WATCH tables, strengths and good genes, population
// figures and the long-term checks.
//
// Every word here is ours and rule-based. Nothing is sent to any outside
// service, and no partner lab is named.
//
// An area groups results for the ACT and WATCH tables:
//   key, label       the Parameter cell (labelFor(a) may refine it); the result
//                    names follow it in small type
//   tests            tests that use it
//   pri              matching order: a result goes to the first area (lowest pri)
//                    whose `match` fits its name, among the test's areas
//   match            RegExp on the result name, or (row) => bool
//   fam              family-history keys that add "+ family history" to the risk
//   confirm(c)       true when the counselling history already shows it ("– confirmed")
//   impl(c, a)       Implication: what it means for this client, a few words
//   act(c, a)        Action: short steps joined with " • "
// a = { rows, lvl, has(re) } for the results of one tier (ACT or WATCH).

const T_ALL = ['fitness', '360', 'cardiac', 'skin'];
const T_BODY = ['fitness', '360', 'cardiac'];

const TESTS = {
  fitness: {
    product: 'MDP Fitness', title: 'Summarised Actionable Fitness Report', roleLabel: 'Sport',
    areas: ['heart', 'sugar', 'lipids', 'weight', 'nutrients', 'bone', 'fatigue', 'injury', 'habits', 'prostate', 'lactose', 'allergy', 'gut', 'detox', 'mind', 'sleep', 'other'],
    consults: ['Sports nutritionist'],
  },
  '360': {
    product: 'MDP 360 Premium', title: 'MDP 360 Premium Summarised Actionable Report', roleLabel: 'Occupation',
    areas: ['heart', 'sugar', 'lipids', 'rhythm', 'weight', 'nutrients', 'bone', 'thyroid', 'gut', 'cancer', 'prostate', 'habits', 'lactose', 'allergy', 'fatigue', 'injury', 'immune', 'brain', 'mind', 'sleep', 'detox', 'skin', 'eyes', 'carrier', 'drugs', 'other'],
    consults: ['Clinical nutritionist'],
  },
  cardiac: {
    product: 'MDP Cardiac Health', title: 'MDP Cardiac Health Summarised Actionable Report', roleLabel: 'Occupation',
    areas: ['heart', 'rhythm', 'lipids', 'sugar', 'weight', 'nutrients', 'thyroid', 'habits', 'fatigue', 'mind', 'sleep', 'drugs', 'other'],
    consults: ['Cardiologist', 'Clinical nutritionist'],
  },
  skin: {
    product: 'MDP Skin Health', title: 'MDP Skin Health Summarised Actionable Report', roleLabel: 'Occupation',
    areas: ['skinAgeing', 'sun', 'skinInflam', 'hair', 'skinNutrition', 'other'],
    consults: ['Dermatologist', 'Clinical nutritionist'],
  },
};

function testOf(name) {
  const t = String(name || '');
  if (/skin/i.test(t)) return 'skin';
  if (/cardiac|heart/i.test(t)) return 'cardiac';
  if (/fitness|sport|fit\b/i.test(t)) return 'fitness';
  return '360';
}

const join = (xs, last = 'and') => {
  const a = xs.filter(Boolean);
  return a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} ${last} ${a[a.length - 1]}`;
};
const dots = (xs) => xs.filter(Boolean).join(' • ');
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// Food examples by diet.
const FOODS = {
  iron: { Vegetarian: 'greens, rajma, chana', Vegan: 'greens, rajma, chana, tofu', Eggetarian: 'eggs, greens, rajma', 'Non-veg': 'fish, chicken, eggs, greens', any: 'greens, rajma, eggs or fish' },
  b12: { Vegetarian: 'curd, paneer, fortified milk', Vegan: 'fortified soy milk', Eggetarian: 'eggs, curd, paneer', 'Non-veg': 'fish twice a week, eggs', any: 'curd, eggs or fish' },
  calcium: { Vegetarian: 'curd, paneer, ragi, sesame', Vegan: 'ragi, sesame, tofu, fortified soy milk', Eggetarian: 'curd, paneer, ragi', 'Non-veg': 'curd, paneer, small fish, ragi', any: 'curd, paneer, ragi, sesame' },
};
const NUTRIENT_FOODS = [
  [/vitamin a\b/i, 'carrot, papaya, pumpkin'], [/vitamin c\b/i, 'amla, guava, citrus'], [/vitamin e\b/i, 'almonds, sunflower seeds'],
  [/vitamin b6|\bb6\b/i, 'chickpeas, banana'], [/magnesium/i, 'nuts, seeds'], [/zinc/i, 'pumpkin seeds, chana'], [/biotin/i, 'nuts, seeds'],
  [/omega|pufa|healthy fat/i, 'walnuts, flaxseed or fish'], [/vitamin d\b/i, 'morning sun'], [/folate|b9/i, 'leafy greens, dals'],
];
// Short test names for the Action column.
const NUTRIENT_TESTS = [[/\biron\b/i, 'CBC, ferritin'], [/b12/i, 'B12'], [/folate|b9/i, 'folate'], [/vitamin d\b/i, 'Vitamin D'], [/magnesium/i, 'magnesium'], [/calcium/i, 'calcium']];
const plain = (n) => n.replace(/\s*\(.*?\)/g, '').replace(/ levels?$/i, '').trim();

const AREAS = [
  {
    key: 'heart', label: 'Heart & BP', pri: 8, tests: T_BODY, fam: ['hypertension', 'heart'],
    match: /blood pressure|hypertens|stroke|coronary|heart|cardi|atrial|long qt|thrombo|cholesterol|ldl|hdl|triglycer|homocysteine/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Heart & BP'),
    impl: (c, a) => dots([a.has(/blood pressure|hypertens/) && 'Strain on heart, kidneys, brain', a.has(/stroke/) && 'Linked to BP and smoking', a.has(/coronary/) && 'Plaque builds silently', a.has(/ldl|hdl|cholesterol|triglycer/) && 'Arteries narrow over time']) || 'Silent until late',
    act: (c, a) => (a.has(/blood pressure|hypertens/) || !a.has(/stroke|coronary/) ? dots([c.bpHigh ? `See a physician (BP ${c.f.bp})` : c.f.bp ? 'Check BP every 3 months' : 'Check BP now', 'Low salt, DASH diet']) : dots(['Control BP', 'No tobacco'])),
  },
  {
    key: 'sugar', label: 'Blood Sugar', pri: 2, tests: T_BODY, fam: ['diabetes'], match: /diabet|insulin|glucose|hba1c|carbohydrate/i,
    impl: () => 'Insulin resistance', act: (c) => dots(['Low-GI carbs', c.test === 'fitness' ? 'Yearly HbA1c' : 'HbA1c now, then yearly']),
  },
  {
    key: 'lipids', label: 'Cholesterol', pri: 2, tests: ['360', 'cardiac'], fam: ['heart'], match: /cholesterol|ldl|hdl|triglycer|homocysteine|lipoprotein/i,
    impl: () => 'Arteries narrow over time', act: () => dots(['Less ghee, fried and bakery food', 'Oats, dals, nuts', 'Yearly lipid profile']),
  },
  {
    key: 'rhythm', label: 'Heart Rhythm', pri: 1, tests: ['360', 'cardiac'], fam: ['heart'], match: /atrial|long qt|cardiomyopathy|sudden cardiac|arrhythm|brugada/i,
    impl: () => 'Palpitations, fainting', act: () => dots(['ECG now', 'Report palpitations early', 'Limit caffeine']),
  },
  {
    key: 'weight', label: 'Weight', pri: 6, tests: T_BODY, match: /obes|weight|fat sensitiv|bmi|waist/i,
    impl: (c) => (!c.bmi ? 'Gains weight easily' : c.bmi < 23 ? `Healthy now (BMI ${c.bmi}), but gains easily` : `BMI ${c.bmi}, above the healthy range`),
    act: (c) => dots(['Low oil, no crash or keto diets', `Monthly weigh-in${c.sporty ? ', especially off-season' : ''}`, c.bmi >= 23 && 'Lose 0.5 kg a week']),
  },
  {
    key: 'nutrients', label: 'Nutrients', pri: 6, tests: T_BODY, match: /vitamin|\biron\b|magnesium|zinc|biotin|selenium|folate|folic|b12|omega|pufa|healthy fat|iodine|copper/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Nutrients'),
    impl: (c, a) => (a.has(/\biron\b|b12/) ? (c.sporty ? 'Fatigue, slow recovery' : 'Tiredness, low energy') : a.has(/b6|magnesium/) ? 'Cramps, low energy' : 'Gap is likely on a normal diet'),
    act: (c, a) => {
      const foods = [...new Set([a.has(/\biron\b/) && c.food('iron'), a.has(/b12/) && c.food('b12'), ...a.rows.map((r) => (NUTRIENT_FOODS.find(([re]) => re.test(r.name)) || [])[1])].filter(Boolean))].slice(0, 2);
      const tests = [...new Set(a.rows.map((r) => (NUTRIENT_TESTS.find(([re]) => re.test(r.name)) || [])[1]).filter(Boolean))];
      return dots([cap(foods.join(', ')), tests.length && `${c.f.investigations ? 'Repeat' : 'Test'} ${join(tests)}`]);
    },
  },
  {
    key: 'bone', label: 'Bones', pri: 4, tests: T_BODY, match: /bone mineral|bone density|osteopor|osteopen|vitamin d\b|calcium|disc|ankylos|spine/i,
    labelFor: (a) => (a.has(/disc|ankylos|spine/) ? 'Bones & Spine' : 'Bones'),
    impl: (c) => (c.sporty ? 'Training load falls on bones and spine' : 'Thinner bones later in life'),
    act: (c, a) => dots([a.has(/disc|ankylos/) && 'Core strength', 'Check Vitamin D, calcium and magnesium', a.lvl >= 2 && a.has(/bone|osteo/) && 'DEXA scan']),
  },
  {
    key: 'fatigue', label: 'Recovery', pri: 4, tests: T_BODY, match: /fatigue|exercise time|vo2|muscle perform|motivation|endurance|power|recovery|lactate/i,
    impl: (c) => (c.tired ? c.tiredNote || 'Tires early in training' : 'Slower recovery between sessions'),
    act: (c) => (c.sporty ? dots(['Carbs before play, electrolytes during', 'Warm-up and cool-down']) : dots(['Build activity gradually', 'Rest days and sleep'])),
  },
  {
    key: 'injury', label: 'Injury', pri: 4, tests: T_BODY, match: /injur|acl|cruciate|tendon|tendin|achilles|ligament|inflammation|osteoarth|joint|interleukin/i,
    confirm: (c) => Boolean(c.f.injuries),
    impl: (c) => c.injuryShort || 'More strain on tendons and joints',
    act: (c) => (c.f.injuries ? dots(['Physio rehab', 'Strength work before every season']) : dots(['Warm-up', 'Hip and hamstring strength twice a week'])),
  },
  {
    key: 'habits', label: 'Habits', pri: 3, tests: T_BODY, match: /nicotine|alcohol|caffeine|smok|tobacco|addict/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : a.rows.map((r) => plain(r.name).replace(/ addiction/i, '')).join(' & ')),
    impl: (c, a) => (a.has(/nicotine/) ? (c.life.tobacco === 'Current' ? 'Already using tobacco' : 'Quick dependence') : a.has(/caffeine/) && ['3-4', '5 or more'].includes(c.life.caffeine) ? `${c.life.caffeine} cups a day now` : c.life.caffeine === '0' ? 'No caffeine now' : 'Habits creep up'),
    act: (c, a) => (a.has(/nicotine/) ? (c.life.tobacco === 'Current' ? 'Quit plan with your doctor' : 'Avoid all tobacco and vaping')
      : a.has(/caffeine/) && ['3-4', '5 or more'].includes(c.life.caffeine) ? dots(['Cut to 1–2 cups', 'None after 2 pm']) : dots(['Keep it that way', 'Minimal alcohol'])),
  },
  {
    key: 'prostate', label: 'PSA Levels', pri: 0, tests: ['fitness', '360'], match: /\bpsa\b|prostate/i,
    impl: () => 'Prostate marker in later life', act: () => dots(['Cooked tomatoes', 'Ask your doctor when to start PSA tests']),
  },
  {
    key: 'lactose', label: 'Lactose Intolerance', pri: 1, tests: T_BODY, match: /lactose/i,
    confirm: (c) => c.life.dairyBloat === 'Yes',
    impl: (c) => (c.life.dairyBloat === 'Yes' ? 'Bloating with milk' : 'Bloating or loose motions with milk'),
    act: () => dots(['Curd and paneer are fine', 'Fortified dairy-free milk']),
  },
  {
    key: 'allergy', label: 'Food Allergy', pri: 3, tests: T_BODY, match: /allerg|gluten|celiac|coeliac/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Food Allergy'),
    impl: (c) => c.noteFor(/allerg|peanut|gluten|reaction/i) || 'No clear reaction so far',
    act: (c, a) => dots([a.has(/peanut/) && 'Peanut IgE test before eating peanuts regularly', a.has(/gluten|celiac|coeliac/) && 'tTG-IgA test if wheat causes symptoms']) || 'Avoid the food until tested',
  },
  {
    key: 'gut', label: 'Liver, Gut & Kidney', pri: 3, tests: T_BODY, match: /liver|cirrhos|hepat|gallstone|gall bladder|gallbladder|crohn|colitis|bowel(?! cancer)|kidney|renal(?! cell)|biliary|gastr|pancreatitis/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Liver, Gut & Kidney'),
    impl: () => 'Silent until late', act: (c, a) => dots([a.has(/kidney|renal/) && 'Yearly kidney test', a.has(/liver|cirrhos|gall|biliary|hepat/) && 'Yearly LFT', 'Minimal alcohol']),
  },
  {
    key: 'thyroid', label: 'Thyroid', pri: 2, tests: ['360', 'cardiac'], fam: ['thyroid'], match: (r) => /thyroid|hashimoto|graves/i.test(r.name) && !/cancer|carcinoma/i.test(r.name),
    impl: () => 'Tiredness, weight change', act: () => 'Yearly TSH',
  },
  {
    key: 'cancer', label: 'Cancer Risk', pri: 1, tests: ['360'], fam: ['cancer', 'colorectal'], match: /cancer|carcinoma|melanoma|lymphoma|leuk|myeloma/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Cancer Risk'),
    impl: () => 'Screening at the right age matters',
    act: (c, a) => dots([a.has(/breast/) && 'Self-exam monthly • Mammogram as advised', a.has(/colorectal|colon|bowel/) && 'Stool test from 45', a.has(/melanoma|basal|skin/) && 'Yearly skin check', a.has(/thyroid/) && 'Neck check yearly', a.has(/lung/) && 'No tobacco']) || 'Age-based screening',
  },
  {
    key: 'immune', label: 'Immunity', pri: 4, tests: ['360'], fam: ['autoimmune'], match: /asthma|lupus|rheumatoid|autoimm|multiple sclerosis|psoriatic|type 1 diabetes/i,
    impl: () => 'Joint, skin or breathing flares', act: () => 'Report stiffness, rashes or wheeze early',
  },
  {
    key: 'brain', label: 'Brain & Nerves', pri: 3, tests: ['360'], fam: ['neuro'], match: /alzheim|parkinson|dementia|migraine|restless|amyotrophic|epilep/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Brain & Nerves'),
    impl: (c, a) => (a.has(/migraine/) ? (c.cond('migraine') ? 'Headaches already reported' : 'Recurring headaches') : 'Memory or movement changes later'),
    act: (c, a) => dots([a.has(/migraine/) && 'Headache diary', 'Keep BP and sugar in range', 'Stay active']),
  },
  {
    key: 'mind', label: 'Learning & Stress', pri: 6, tests: T_BODY, match: /memory|learning|resilien|stress|anxiety|depress|personality|bipolar|schizo|cognit|mood|neurotic/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Learning & Stress'),
    impl: (c, a) => (a.has(/learning/) ? c.noteFor(/learn|video|dismiss|coach/i) || 'Learns better by watching than by correction' : c.life.stress === 'High' ? 'Stress already high' : 'Pressure affects sleep and focus'),
    act: (c, a) => dots([a.has(/learning/) && (c.sporty ? 'Video review • Notes after each match' : 'Learn by demonstration • Take notes'), a.has(/resilien|stress|anxiety|mood/) && (c.sporty ? 'Talk to your coach' : 'Daily 10-minute wind-down')]),
  },
  {
    key: 'sleep', label: 'Sleep', pri: 3, tests: T_BODY, match: /sleep|circadian|chronotype|insomnia|body clock/i,
    impl: (c) => (c.poorSleep ? 'Short or poor sleep now' : 'Lighter, later sleep'), act: () => dots(['Same bed and wake times', 'Morning light']),
  },
  {
    key: 'detox', label: 'Detox Capacity', pri: 7, tests: T_BODY, match: /detox|antioxid|oxidative|glutathione/i,
    impl: () => 'Oxidative stress, skin ageing', act: (c) => dots(['More fruit', c.sporty ? 'Sunscreen during play' : 'Sunscreen outdoors']),
  },
  {
    key: 'skin', label: 'Skin & Hair', pri: 6, tests: ['360'], match: /sun ?burn|tanning|freckl|pigment|acne|wrinkle|collagen|hair|bald|greying|dandruff|psoria|dermatitis|eczema|vitiligo|rosacea|eyebrow|skin/i,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Skin & Hair'),
    impl: (c, a) => (a.has(/sun|tann|pigment|freckl/) ? 'Sun damage, pigmentation' : 'Skin or hair concerns'),
    act: (c, a) => dots([a.has(/sun|tann|pigment|freckl/) && 'Daily SPF 30+', a.has(/hair|bald/) && 'Check ferritin and thyroid if hair falls', a.has(/psoria|dermatitis|eczema|vitiligo|acne/) && 'See a dermatologist early']) || 'Gentle skin care',
  },
  {
    key: 'eyes', label: 'Eyes', pri: 3, tests: ['360'], match: /macular|glaucoma|myopia|cataract|retin/i,
    impl: () => 'Vision changes after 40', act: () => 'Eye check every 1–2 years from 40',
  },
  {
    key: 'carrier', label: 'Carrier Status', pri: -1, tests: ['360'], match: (r) => r.section === 'carrier',
    impl: () => 'No effect on your own health', act: () => 'Partner test before planning a family',
  },
  {
    key: 'drugs', label: 'Medicines', pri: -1, tests: ['360', 'cardiac'], match: (r) => r.section === 'drug',
    impl: () => 'May work differently for you', act: () => 'Show your doctor before starting or changing them',
  },
  // Skin Health test
  {
    key: 'skinAgeing', label: 'Skin Ageing', pri: 2, tests: ['skin'], match: /collagen|elastic|wrinkle|glycation|stretch|cellulite|hydration|ageing|aging|firm/i,
    impl: () => 'Earlier fine lines, less firmness', act: (c, a) => dots(['SPF daily', 'Retinoid at night if advised', a.has(/glycation/) ? 'Cut sugar' : 'Vitamin C foods']),
  },
  {
    key: 'sun', label: 'Sun Damage', pri: 2, tests: ['skin'], match: /sun ?burn|tanning|freckl|pigment|melasma|antioxid|detox|uv/i,
    impl: () => 'Burns, tanning, dark spots', act: () => dots(['SPF 30+ every morning', 'Reapply outdoors']),
  },
  {
    key: 'skinInflam', label: 'Skin Sensitivity', pri: 2, tests: ['skin'], match: /acne|rosacea|dermatitis|eczema|psoria|vitiligo|sensitiv|inflamm/i,
    impl: () => 'Breakouts or irritation', act: () => dots(['Gentle, fragrance-free products', 'Patch-test anything new']),
  },
  {
    key: 'hair', label: 'Hair', pri: 2, tests: ['skin'], match: /hair|bald|greying|graying|dandruff|alopecia|scalp/i,
    impl: () => 'Hair fall or early greying', act: () => dots(['Check ferritin, Vitamin D, thyroid', 'Protein daily']),
  },
  {
    key: 'skinNutrition', label: 'Skin Nutrition', pri: 5, tests: ['skin'], match: /vitamin|zinc|biotin|omega|pufa|healthy fat|selenium|copper|iron/i,
    impl: () => 'Skin repairs more slowly', act: (c, a) => cap([...new Set(a.rows.map((r) => (NUTRIENT_FOODS.find(([re]) => re.test(r.name)) || [])[1]).filter(Boolean))].slice(0, 2).join(', ')) || 'Colourful fruit and vegetables',
  },
  {
    key: 'other', label: 'Other', pri: 99, tests: T_ALL, match: () => true,
    labelFor: (a) => (a.rows.length === 1 ? plain(a.rows[0].name) : 'Other'),
    impl: () => 'See your full report', act: () => 'Discuss at your follow-up',
  },
];

// Mild (WATCH-level) findings listed under "Worth knowing" instead of a table row.
const SOFT = [
  [/sleep depth/i, 'lighter sleep'], [/circadian|body clock|chronotype/i, 'slightly late body clock'], [/sleep duration/i, 'shorter natural sleep'],
  [/satiety|appetite|meal freq/i, 'frequent hunger'], [/pain sensitiv/i, 'higher pain sensitivity'], [/protein/i, 'higher protein need'], [/dietary fib/i, 'weight responds less to fibre'],
];

// Favourable results to build on ("Know Your Strengths").
const STRENGTHS = [
  { match: /muscle perform/i, label: 'Muscle Performance', genes: (r) => (/endurance|slow/i.test(r.result) ? 'Endurance type' : /power|fast/i.test(r.result) ? 'Power type' : 'Balanced type'),
    use: (c, r) => (/endurance|slow/i.test(r.result) ? (c.sporty ? 'Long spells and stamina; add power work for pace' : 'Suits walking, cycling, swimming') : /power|fast/i.test(r.result) ? 'Suits sprints and strength training' : 'Mix endurance and power work') },
  { match: /vo2/i, label: 'VO2 Max', genes: () => 'Normal; handles intensity', use: (c) => (c.sporty ? 'Interval conditioning, built up gradually' : 'Brisk walks and intervals suit you') },
  { match: /^memory/i, label: 'Memory', genes: (r) => (/exceptional/i.test(r.result) ? 'Exceptional' : 'Good'), use: (c) => (c.sporty ? 'Remember opponents and match plans' : 'Learn new skills with ease') },
  { match: /motivation/i, label: 'Motivation', genes: () => 'Normal', use: (c) => (c.sporty ? 'Keep your fixed training routine' : 'Fixed exercise times work for you') },
  { match: /resilien/i, label: 'Resilience', genes: () => 'Handles stress well', use: () => 'Lean on it in pressure moments' },
  { match: /learning/i, label: 'Learning', genes: () => 'Learns well from feedback', use: () => 'Ask for corrections early' },
  { match: /healthy ag|longevity/i, label: 'Healthy Ageing', genes: () => 'Favourable', use: () => 'Protect it with yearly checks' },
  { match: /antioxid/i, label: 'Antioxidant Capacity', genes: () => 'Good', use: () => 'Skin recovers well from daily stress' },
  { match: /collagen/i, label: 'Collagen', genes: () => 'Good quality', use: () => 'Keep it with SPF and protein' },
];

// Normal results grouped for "Your Good Genes".
const GOOD = [
  ['Heart', /coronary|cardiomyopathy|cardiac arrest|atrial|long qt|ldl|hdl|triglycer|homocysteine|stroke|blood pressure|hypertens/i],
  ['Sugar & weight', /diabet|insulin|obes|weight|fat sensitiv|carbohydrate/i],
  ['Organs', /kidney|renal(?! cell)|liver|cirrhos|hypothyroid|thyroid(?! cancer)|thrombo|migraine|gallstone|biliary/i],
  ['Immunity & gut', /autoimm|rheumat|lupus|ankylos|celiac|coeliac|gluten|crohn|colitis|asthma|psoria|multiple scler/i],
  ['Cancer', /cancer|carcinoma|melanoma|lymphoma|leuk/i],
  ['Brain', /alzheim|parkinson|dementia|schizo|bipolar|restless|amyotrophic/i],
  ['Nutrients', /vitamin|\biron\b|magnesium|zinc|biotin|calcium|folate|b12|omega|pufa|healthy fat|selenium/i],
  ['Skin & hair', /sun ?burn|tanning|freckl|pigment|acne|wrinkle|collagen|hair|bald|greying|dandruff|dermatitis|vitiligo|rosacea|elastic|hydration/i],
];

// "Long-term Health" checks; when(c) says whether to list it.
const NOW = [
  { name: 'BP', tests: T_BODY, when: (c) => c.lvl(/blood pressure|hypertens|stroke/) || c.fam('hypertension') || c.bpHigh || !c.f.bp },
  { name: 'ECG', tests: T_BODY, when: (c) => c.test !== '360' || c.lvl(/coronary|atrial|long qt|cardiomyopathy|sudden cardiac/) || c.fam('heart') || c.lvl(/blood pressure|stroke/) >= 2 },
  { name: 'echocardiogram', tests: T_BODY, when: (c) => c.lvl(/cardiomyopathy|sudden cardiac/) || (c.test === 'cardiac' && c.lvl(/coronary|atrial/) >= 2) },
  { name: 'treadmill test (TMT)', tests: ['360', 'cardiac'], when: (c) => c.lvl(/coronary/) >= 2 && c.age >= 35 },
  { name: '24-hour Holter', tests: ['cardiac'], when: (c) => c.lvl(/atrial|long qt/) >= 2 },
];
const BLOOD = [
  { name: 'CBC', when: (c) => c.lvl(/\biron\b/) || c.tired },
  { name: 'ferritin', when: (c) => c.lvl(/\biron\b|hair|bald/) || c.tired },
  { name: 'B12', when: (c) => c.lvl(/b12/) || c.life.diet === 'Vegan' },
  { name: 'folate', when: (c) => c.lvl(/folate|b9|homocysteine/) },
  { name: 'Vitamin D', when: (c) => c.lvl(/vitamin d\b|bone|osteo|disc|ankylos/) || c.lowDairy },
  { name: 'calcium', when: (c) => c.lvl(/calcium|bone|osteo/) || c.lowDairy },
  { name: 'magnesium', when: (c) => c.lvl(/magnesium|bone|osteo/) },
  { name: 'zinc', when: (c) => c.test === 'skin' && c.lvl(/zinc|acne|hair/) },
  { name: 'lipids', when: (c) => c.test !== 'skin' && (c.lvl(/ldl|hdl|cholesterol|triglycer|coronary|diabet|stroke|blood pressure/) || c.fam('heart') || c.fam('diabetes')) },
  { name: 'HbA1c', when: (c) => c.test !== 'skin' && (c.lvl(/diabet|insulin|obes/) || c.fam('diabetes') || c.bmi >= 25) },
  { name: 'homocysteine', when: (c) => c.lvl(/homocysteine/) },
  { name: 'TSH', when: (c) => c.lvl((r) => /thyroid|hashimoto|graves/i.test(r.name) && !/cancer/i.test(r.name)) || c.fam('thyroid') || c.lvl(/hair|bald/) },
  { name: 'LFT', when: (c) => c.lvl(/liver|cirrhos|gallstone|biliary|hepat/) || c.life.alcohol === 'Regular' },
  { name: 'kidney function', when: (c) => c.lvl(/kidney|renal(?! cell)/) || /creatine/i.test(c.f.medications || ''), note: (c) => (/creatine/i.test(c.f.medications || '') ? ' (on creatine)' : '') },
  { name: 'CRP', when: (c) => c.lvl(/inflamm|interleukin|rheumat|autoimm/) >= 2 },
];
const SCANS = [
  { name: 'DEXA', when: (c) => c.lvl(/bone|osteo/) >= 2 || (c.sex === 'F' && c.age >= 50 && c.lvl(/bone|osteo/)) },
  { name: 'Mammogram as advised', when: (c) => c.sex === 'F' && c.lvl(/breast/) },
  { name: 'Stool occult blood test', when: (c) => c.lvl(/colorectal|colon|bowel cancer/) || c.fam('colorectal') },
  { name: 'Abdominal ultrasound', when: (c) => c.lvl(/gallstone|liver|cirrhos|biliary/) >= 2 },
  { name: 'Eye check', when: (c) => c.lvl(/macular|glaucoma|retin/) },
  { name: 'Partner carrier test', when: (c) => c.lvl((r) => r.section === 'carrier') },
  { name: 'Gait and footwear check', when: (c) => c.test === 'fitness' && /shin|ankle|knee|foot|achilles|heel/i.test(c.f.injuries || '') },
];
const CONSULTS = { physician: 'Physician', dietitian: 'Clinical nutritionist', cardiologist: 'Cardiologist', dermatologist: 'Dermatologist', gastro: 'Gastroenterologist' };

module.exports = { TESTS, AREAS, SOFT, STRENGTHS, GOOD, NOW, BLOOD, SCANS, CONSULTS, FOODS, NUTRIENT_FOODS, testOf, join, dots, cap };
