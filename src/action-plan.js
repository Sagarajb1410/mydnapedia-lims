// The action plan ("Baseline Health Check & Personalised Plan"), made by the
// LIMS itself in the layout of the team's sports plan (Nov 2026):
//   - header with our logo and the test's name, title and focus line
//   - client (or athlete) details: initials, age, sex, sport or work, what was
//     measured at counselling, plan date
//   - 1. What we know: one row per area with the genetic result, the history
//     from the counselling form and our recommendation
//   - 2. Baseline Health Check Recommendation: checks, blood tests (one
//     fasting sample) and the test's own assessments
//   - recommended consultations and the disclaimer
// Each test gets its own areas and checks (see action-plan-library.js), so a
// Fitness plan is about fitness and a Skin plan about skin.
//
// It is made from the case Report Centre saves (results read from the
// white-labelled report) and the LIMS counselling form. Everything runs inside
// the LIMS: no client data goes to an outside service.
const fs = require('node:fs');
const path = require('node:path');
const { Doc } = require('./pdfdoc');
const lib = require('./action-plan-library');
const { bmi: bmiOf, bmiLabel, FIELDS } = require('./counselling-form');

const FONTS = path.join(__dirname, 'assets', 'fonts');
const LOGO = path.join(__dirname, 'web', 'static', 'logo-sm.png');
const C = { ink: '#1a1a1a', muted: '#555555', gold: '#F5A623', brown: '#B07A0E', band: '#F0EDE8', soft: '#FAF8F4', line: '#DDDDDD', italic: '#393938' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const optionLabels = (key) => Object.fromEntries((FIELDS.find((f) => f.key === key) || { options: [] }).options);
const FAMILY = optionLabels('family');
const CONDITIONS = optionLabels('conditions');

const ci = (re) => (re instanceof RegExp && !re.flags.includes('i') ? new RegExp(re.source, `${re.flags}i`) : re);
const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const stripDot = (s) => clean(s).replace(/[.;,\s]+$/, '');

function initials(name) {
  const parts = clean(name).split(' ').filter((w) => /^[A-Za-z]/.test(w));
  return parts.length ? `${parts.map((w) => w[0].toUpperCase()).join('.')}.` : '';
}
const firstName = (name) => (clean(name).split(' ').find((w) => /^[A-Za-z]{2,}/.test(w)) || 'you').replace(/^./, (c) => c.toUpperCase());

function ordinalDate(d) {
  const n = d.getUTCDate();
  const suf = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th';
  return `${n}${suf} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
// "20-Aug-2026 10:30", "2026-08-20", "20 Aug 2026" -> "20 Aug 2026".
function shortDate(s) {
  const t = clean(s);
  let m = /^(\d{1,2})[-\s/]([A-Za-z]{3})[A-Za-z]*[-\s/](\d{4})/.exec(t);
  if (m) return `${m[1].padStart(2, '0')} ${cap(m[2].toLowerCase())} ${m[3]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return t;
}
const ftIn = (cm) => { const i = Math.round(cm / 2.54); return `${Math.floor(i / 12)}'${i % 12}"`; };

// ---------- What the client told us (the counselling form) ----------
function context(kase, test) {
  const p = kase.patient || {};
  const f = { life: {}, ...(kase.form || {}) };
  const life = f.life || {};
  const rows = ((kase.clinical || {}).rows || []).filter((r) => r && r.name);
  const bmi = bmiOf(f);
  const bp = /^(\d{2,3})\/(\d{2,3})$/.exec(String(f.bp || '').replace(/\s+/g, ''));
  const sex = /^f/i.test(p.gender || '') ? 'F' : /^m/i.test(p.gender || '') ? 'M' : '';
  const waist = parseFloat(f.waist);
  const notes = String(f.areaNotes || '').split('\n').map((l) => clean(l.replace(/^\s*[-•*]\s*/, ''))).filter(Boolean)
    .map((l) => { const m = /^([^:]{2,40}):\s*(.+)$/.exec(l); return m ? { label: m[1], text: m[2] } : { label: '', text: l }; });
  const allText = [f.symptoms, f.injuries, f.conditionsNote, f.reconciliation, ...notes.map((n) => n.text)].map(clean).join(' ');
  const has = (arr, k) => Array.isArray(arr) && arr.includes(k);
  const sentences = (s) => clean(s).split(/(?<=[.;])\s+|\n/).map(stripDot).filter(Boolean);
  const pick = (s, re) => sentences(s).filter((x) => !re || re.test(x));

  const c = {
    test, f, life, rows, notes, sex,
    name: clean(p.name), first: firstName(p.name), initials: initials(p.name),
    age: Number(p.age) || null,
    bmi,
    bpHigh: Boolean(bp && (Number(bp[1]) >= 130 || Number(bp[2]) >= 80)),
    waistHigh: Boolean(waist && waist >= (sex === 'F' ? 80 : 90)),
    lowDairy: ['Avoids', 'Occasional'].includes(life.dairy) || life.dairyBloat === 'Yes' || /almond|soy milk|oat milk|lactose/i.test(life.dietNotes || ''),
    tired: /tire|tiring|fatigu|exhaust|low energy|stamina|drained|heavy legs|legs feel heavy|run out of energy/i.test(allText),
    sporty: test === 'fitness' || life.actType === 'Sports',
    poorSleep: ['Less than 5', '5-6'].includes(life.sleepHours) || life.sleepQuality === 'Poor',
    fam: (k) => has(f.family, k),
    cond: (k) => has(f.conditions, k),
    symptom: (re) => re.test(clean(f.symptoms)),
    // Highest level among results whose name matches (or a function of the row).
    lvl: (m, not) => rows.reduce((mx, r) => ((typeof m === 'function' ? m(r) : ci(m).test(r.name)) && !(not && ci(not).test(r.name)) ? Math.max(mx, Number(r.level) || 0) : mx), 0),
    food: (kind) => (lib.FOODS[kind] || {})[life.diet] || (lib.FOODS[kind] || {}).any || '',
    foodsFor: (names) => {
      const list = [];
      for (const n of names) { const hit = lib.NUTRIENT_FOODS.find(([re]) => re.test(n)); if (hit && !list.includes(hit[1])) list.push(hit[1]); }
      return list.length ? `${lib.join(list)} most days` : 'more vegetables, fruit, dals, nuts and seeds';
    },
    noteFor: (re) => { const n = notes.find((x) => re.test(`${x.label} ${x.text}`)); return n ? n.text : ''; },

    // Lines for the History column. Each returns '' when there is nothing to say.
    symptomLine: (re) => (clean(f.symptoms) ? (pick(f.symptoms, re).join('; ') || (re.source.includes('chest') ? 'No chest pain, fainting, palpitations or unusual breathlessness reported' : '')) : ''),
    famLine: (keys) => {
      const yes = keys.filter((k) => has(f.family, k)).map((k) => FAMILY[k].replace(/ \/ .*/, '').toLowerCase());
      const note = keys.includes('heart') && clean(f.familyNote) ? ` (${stripDot(f.familyNote)})` : '';
      if (yes.length) return `Family history of ${lib.join(yes)}${note}`;
      return Array.isArray(f.family) ? `No family history of ${lib.join(keys.map((k) => FAMILY[k].replace(/ \/ .*/, '').toLowerCase()), 'or')} recorded${note}` : '';
    },
    condLine: (keys) => { const yes = keys.filter((k) => has(f.conditions, k)).map((k) => CONDITIONS[k]); return yes.length ? `Known ${lib.join(yes).toLowerCase()}` : ''; },
    bpLine: () => (f.bp ? `BP ${f.bp} mmHg at counselling` : 'BP has not been checked recently'),
    hrLine: () => (f.hr ? `resting heart rate ${f.hr} bpm` : ''),
    investLine: (re) => { const x = pick(f.investigations, re); return x.length ? `Recent tests: ${x.join('; ')}` : ''; },
    medsLine: (re) => { const m = clean(f.medications); if (!m || /^(nil|none|no)$/i.test(m)) return ''; if (re && !re.test(m)) return ''; return `Currently on ${stripDot(m)}`; },
    tobaccoLine: (onlyUse) => (life.tobacco === 'Current' ? `Currently uses tobacco${life.tobaccoAmount && life.tobaccoAmount !== 'Not applicable' ? ` (${life.tobaccoAmount})` : ''}` : life.tobacco === 'Ex-user' ? 'Ex-tobacco user' : onlyUse ? '' : life.tobacco === 'Never' ? 'Not using tobacco or vaping' : ''),
    alcoholLine: (onlyUse) => (life.alcohol === 'Regular' ? `Drinks alcohol regularly${life.alcoholUnits ? ` (${life.alcoholUnits} units/week${life.binge && life.binge !== 'No' ? `, binge ${life.binge.toLowerCase()}` : ''})` : ''}` : life.alcohol === 'Occasional' ? 'Occasional alcohol' : onlyUse ? '' : life.alcohol === 'Never' ? 'no alcohol' : ''),
    caffeineLine: (onlyHigh) => { const n = life.caffeine; if (!n || (onlyHigh && !['3-4', '5 or more'].includes(n))) return ''; return n === '0' ? 'no caffeine intake reported' : `${n} cups of tea/coffee a day${life.caffeineSymptoms && life.caffeineSymptoms !== 'None' ? ` (${life.caffeineSymptoms.toLowerCase()})` : ''}`; },
    dietLine: (withNotes) => (life.diet ? `${life.diet} diet${(withNotes !== false) && clean(life.dietNotes) ? ` — ${stripDot(life.dietNotes)}` : ''}` : ''),
    dairyLine: (withBloat) => {
      const d = { Daily: 'Dairy daily', Occasional: 'Dairy only occasionally', Avoids: 'Avoids milk and dairy' }[life.dairy] || '';
      const b = withBloat && life.dairyBloat === 'Yes' ? 'bloating / gas after dairy' : withBloat && life.dairyBloat === 'No' ? 'no bloating after dairy' : '';
      const alt = /almond|soy milk|oat milk|lactose[- ]free/i.exec(life.dietNotes || '');
      return [d, b, alt ? `uses ${alt[0].toLowerCase()}` : ''].filter(Boolean).join('; ');
    },
    fatLine: () => (life.fat ? `fried / processed food ${life.fat.toLowerCase()}` : ''),
    mealLine: () => '',
    sunLine: () => [life.sun && `${life.sun} sun exposure`, life.sunscreen === 'Yes' ? 'uses sunscreen' : life.sunscreen === 'No' ? 'no sunscreen' : ''].filter(Boolean).join('; '),
    injuryLine: (re) => { const x = clean(f.injuries); if (!x || (re && !re.test(x))) return ''; return `Injury history: ${stripDot(x)}`; },
    sportLine: (short) => (f.sport ? (short ? (test === 'fitness' ? `${stripDot(f.sport).split(/[;—-]/)[0].trim()} training` : '') : `${test === 'fitness' ? 'Sport / role' : 'Work'}: ${stripDot(f.sport)}`) : ''),
    activityLine: () => {
      if (!life.actType) return '';
      if (life.actType === 'None / sedentary') return 'Mostly sedentary';
      return `${life.actType}${life.actFreq ? `, ${life.actFreq} times a week` : ''}${life.actIntensity ? `, ${life.actIntensity.toLowerCase()} intensity` : ''}`;
    },
    chronoLine: () => (life.chronotype && life.chronotype !== 'Neither' ? life.chronotype : ''),
    sleepLine: () => [life.sleepHours && `Sleeps ${life.sleepHours.replace('Less than', 'under').replace('More than', 'over')} hours`, life.sleepQuality && `${life.sleepQuality.toLowerCase()} sleep quality`].filter(Boolean).join(', '),
    stressLine: () => [life.stress && `${life.stress} stress (self-rated)`, life.coping && life.coping !== 'None' ? `copes through ${life.coping.toLowerCase()}` : life.coping === 'None' ? 'no coping routine' : ''].filter(Boolean).join('; '),
    bmiLine: (full) => {
      if (!bmi) return '';
      const parts = [full && f.heightCm && f.weightKg ? `${f.weightKg} kg at ${f.heightCm} cm` : '', `BMI ${bmi} (${bmiLabel(bmi)})`, waist ? `waist ${waist} cm` : ''];
      return parts.filter(Boolean).join(', ');
    },
  };
  return c;
}

// ---------- The genetic column ----------
const LEAD = /^(you|your body)\s+(?:may|might|maybe|are|is|have|has|will|could)?\s*(?:be|have)?\s*(?:a|an)?\s*/i;
function phrase(r) {
  const lvl = Number(r.level) || 0;
  let t = clean(r.result).replace(/\s*\.\s*$/, '');
  const known = t && t.length <= 170 && !/^(normal|low|medium|high|typical)( risk)?$/i.test(t);
  if (known) t = cap(t.replace(LEAD, '').replace(/\.\s+([A-Z])(?=[a-z])/g, (m, a) => `; ${a.toLowerCase()}`).replace(/\.\s+/g, '; '));
  else if (r.section === 'disease') t = `${lvl >= 2 ? 'Increased' : 'Slightly increased'} risk for ${r.name}`;
  else if (r.section === 'drug') t = `${r.name}: ${lvl >= 2 ? 'high' : 'some'} genetic risk of a changed response`;
  else if (r.section === 'carrier') t = `Carrier of ${r.name}`;
  else if (/vitamin|iron|magnesium|zinc|calcium|biotin|folate|b12|omega|pufa|healthy fat|selenium|protein/i.test(r.name)) t = `${lvl >= 2 ? 'Very likely needs a higher' : 'Likely needs a higher'} intake of ${r.name}`;
  else t = `${r.name}`;
  if (r.section === 'drug' && known && !t.toLowerCase().startsWith(r.name.toLowerCase())) t = `${r.name}: ${t[0].toLowerCase()}${t.slice(1)}`;
  if (!/risk|carrier|metaboli[sz]er/i.test(t)) t += lvl >= 2 ? ' — high risk' : ' — medium risk';
  return t;
}
// Short names for the "all normal" list, as a counsellor would write them.
const SHORT = [
  [/low density.*ldl|^ldl/i, 'LDL'], [/high density.*hdl|^hdl/i, 'HDL'], [/hypertrophic cardiomyopathy/i, 'HCM'], [/atrial fibrillation/i, 'AF'],
  [/long qt/i, 'long QT'], [/anterior cruciate|\bacl\b/i, 'ACL injury'], [/venous thromboembolism/i, 'VTE'], [/glucose-6-phosphate|g6pd/i, 'G6PD deficiency'],
  [/age related macular/i, 'macular degeneration'], [/systemic lupus/i, 'lupus'],
];
const KEEP_CASE = /^(Vitamin|Type|Crohn|Parkinson|Alzheimer|VO2|B12|HbA1c|Achilles|Hodgkin)/;
const KEEP_WORD = /^(Vitamin|Type|Crohn's|Parkinson's|Alzheimer's|Hodgkin's|Achilles|QT|VO2|B\d+|[A-Z0-9]{2,}.*)$/;
function shortName(n, first) {
  const hit = SHORT.find(([re]) => re.test(n));
  let t = hit ? hit[1] : n.replace(/\s*\([^)]*\)/g, '').replace(/\s+levels?$/i, '').trim();
  t = t.split(' ').map((w) => (/^[A-Z][a-z'’-]+$/.test(w) && !KEEP_WORD.test(w) ? w.toLowerCase() : w)).join(' ');
  return first ? cap(t) : t;
}
const SOFT_START = /^(Very|Likely|Slightly|Slight|Increased|Susceptible|Less|More|Higher|Lower|Normal|Typical|Reduced|High|Low|Greater|Proportionate|May|Better|Good|Increase|Decreased|Carrier|Enhanced|Equal)\b/;
function geneticText(rows) {
  const flagged = rows.filter((r) => Number(r.level) > 0).sort((a, b) => b.level - a.level);
  const normal = rows.filter((r) => !(Number(r.level) > 0));
  const drugs = rows.every((r) => r.section === 'drug');
  const out = flagged.map(phrase).map((t, i) => (i && !drugs && SOFT_START.test(t) ? t[0].toLowerCase() + t.slice(1) : t));
  let text = out.join(drugs ? '. ' : '; ');
  text = text ? `${text}.` : '';
  if (normal.length) {
    const names = [...new Set(normal.map((r, i) => shortName(r.name, i === 0)))];
    const list = names.length > 6 ? `${names.slice(0, 5).join(', ')} and ${names.length - 5} other results` : lib.join(names);
    text += `${text ? ' ' : ''}${list} ${names.length > 1 ? 'all ' : ''}normal.`;
  }
  return text;
}

// ---------- Building the plan ----------
function build(kase, { test: testName, planDate = new Date() } = {}) {
  const test = lib.testOf(testName || (kase.plan || {}).tier);
  const T = lib.TESTS[test];
  const c = context(kase, test);
  if (!c.rows.length) throw new Error('The case has no results. Convert the partner report in Report Centre first.');

  // Each result goes to the first matching area of this test, by matching order.
  const areas = T.areas.map((k) => lib.AREAS.find((a) => a.key === k)).filter(Boolean);
  const byPri = [...areas].sort((a, b) => a.pri - b.pri);
  const got = new Map(areas.map((a) => [a.key, []]));
  for (const r of c.rows) {
    const a = byPri.find((x) => (typeof x.match === 'function' ? x.match(r) : x.match.test(r.name)));
    if (a) got.get(a.key).push(r);
  }
  // Counsellor notes ("Iron: tires after 4 overs") go to the area their label names.
  const notesFor = new Map(areas.map((a) => [a.key, []]));
  for (const n of c.notes) {
    const a = areas.find((x) => x.key !== 'other' && x.notes && x.notes.test(n.label || n.text)) || areas.find((x) => x.key === 'other');
    if (a) notesFor.get(a.key).push(n.text);
  }

  const rows = [];
  const quiet = [];
  for (const a of areas) {
    const rs = got.get(a.key);
    const flagged = rs.filter((r) => Number(r.level) > 0);
    const noted = notesFor.get(a.key);
    const concern = a.concern ? Boolean(a.concern(c)) : false;
    if (!flagged.length && !concern && !(noted.length && rs.length) && !(a.key === 'other' && noted.length)) {
      if (rs.length && a.key !== 'other') quiet.push(a.title);
      continue;
    }
    const names = rs.map((r) => r.name);
    const flaggedNames = flagged.map((r) => r.name);
    const info = { rows: rs, flagged, flaggedNames, lvl: Math.max(0, ...rs.map((r) => Number(r.level) || 0)), has: (re) => flagged.some((r) => ci(re).test(r.name)) };
    const hist = [...a.history(c), ...noted].map(stripDot).filter(Boolean);
    // Keep each note once even when a history line already quotes it.
    const history = hist.filter((h, i) => hist.findIndex((x) => x.toLowerCase().includes(h.toLowerCase())) === i);
    rows.push({
      key: a.key,
      area: a.title2 ? a.title2(flaggedNames.length ? flaggedNames : names) : a.title,
      genetic: rs.length ? geneticText(rs) : 'Not covered by this test.',
      history: history.length ? `${history.map(cap).join('. ')}.` : 'Nothing specific reported at counselling.',
      advice: a.advice(c, info),
      lvl: info.lvl,
    });
  }

  const advised = clean(c.f.healthChecks).toLowerCase();
  const STOP = new Set(['test', 'check', 'with', 'and', 'the', 'baseline', 'profile', 'monitor', 'screen', 'assessment', 'scan', 'whole', 'body', 'blood', 'home', 'monitoring', 'review', 'markers', 'routine', 'vitamin', 'fasting']);
  const already = (name) => name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)).some((w) => advised.includes(w));
  const table = (list) => list.filter((x) => !x.tests || x.tests.includes(test)).map((x) => {
    const why = [].concat(x.when(c) || []).filter(Boolean);
    if (!why.length) return null;
    return { name: x.name, why: cap(why.join('; ')), guidance: `${x.guidance(c)}${already(x.name) ? ' (already advised at counselling)' : ''}` };
  }).filter(Boolean);
  const baseline = table(lib.BASELINE);
  const blood = table(lib.BLOOD);
  const assess = table(lib.ASSESS);
  // Checks the counsellor typed that our rules did not cover.
  const covered = [...baseline, ...blood, ...assess].map((x) => x.name.toLowerCase()).join(' ');
  for (const line of String(c.f.healthChecks || '').split('\n').map(stripDot).filter(Boolean)) {
    const words = line.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w));
    if (words.length && !words.some((w) => covered.includes(w))) baseline.push({ name: cap(line), why: 'Advised at counselling', guidance: 'As agreed with the counsellor' });
  }

  const consults = [...T.consults];
  const role = (x) => x.toLowerCase().replace(/\(.*?\)/g, '').trim().split(' ').pop();
  const add = (x) => { if (x && !consults.some((y) => role(y) === role(x))) consults.push(x); };
  for (const k of c.f.consults || []) add(lib.CONSULTS[k]);
  if (c.f.consultOther) add(stripDot(c.f.consultOther));
  if (c.f.injuries && test !== 'skin') add(test === 'fitness' ? 'Sports Physiotherapist' : 'Physiotherapist');
  if (c.life.stress === 'High' || c.cond('mood')) add(test === 'fitness' ? 'Sports Psychologist' : 'Psychologist');
  if (test === '360' && (c.lvl(/coronary|cardiomyopathy|sudden cardiac|atrial|long qt/) >= 2 || c.bpHigh)) add('Cardiologist');
  if (test === '360' && c.lvl(/sun ?burn|pigment|psoria|dermatitis|vitiligo|melanoma/) >= 2) add('Dermatologist');
  if (rows.some((r) => r.key === 'carrier')) add('Genetic Counsellor (before planning a family)');

  const blood0 = !clean(c.f.investigations);
  const measured = [];
  if (c.f.heightCm) measured.push(`Height ${c.f.heightCm} cm (${ftIn(Number(c.f.heightCm))})`);
  if (c.f.weightKg) measured.push(`Weight ${c.f.weightKg} kg`);
  if (c.bmi) measured.push(`BMI ${c.bmi} (${bmiLabel(c.bmi)}${c.bmi >= 18.5 && c.bmi < 23 && test === 'fitness' ? ', athletic build' : ''})`);
  if (c.f.waist) measured.push(`Waist ${c.f.waist} cm (${Math.round(Number(c.f.waist) / 2.54)} in)`);
  if (c.f.bp) measured.push(`BP ${c.f.bp} mmHg`);
  const p = kase.patient || {};
  const details = [
    ['Name Age Sex', [c.initials, c.age ? `${c.age} years` : '', p.gender].filter(Boolean).join('  ')],
    ...(c.f.sport || test === 'fitness' ? [[T.roleLabel, c.f.sport ? stripDot(c.f.sport) : 'Not recorded']] : []),
    ['Measured (counselling)', measured.join(' • ') || 'Not recorded'],
    ['Plan date', ordinalDate(planDate instanceof Date ? planDate : new Date(planDate))],
  ];

  return {
    test, product: T.product, label: T.label, focus: T.focus, who: T.who,
    first: c.first, initials: c.initials, gender: p.gender || '', age: c.age, sampleId: p.sampleId || '', reportDate: shortDate(p.reportDate),
    details,
    intro: `This plan follows our usual process: first your genetic test, then your blood report findings — for ${c.first}, ${blood0 ? 'no blood report has been uploaded yet, so this will be refined once results are available' : `the recent results noted at counselling (${stripDot(c.f.investigations).slice(0, 160)}) are taken into account`} — and finally our counsellor and domain expert combined both with your counselling history to create the plan below.`,
    rows,
    quiet,
    baseline, blood, assess, assessTitle: T.assessTitle,
    consults: `${lib.join(consults)}.`,
    disclaimer: `This plan combines a genetic wellness report with self-reported counselling history to guide professional decisions.${blood0 ? ` No blood report is currently on file for ${c.first}; the plan will be updated once test results are available.` : ''} It is not a diagnosis or prescription. All supplements, medicines${test === 'fitness' ? ' and clearance for high-intensity training' : ' and changes to treatment'} must be decided by the treating doctor. Genetic results show probabilities and should be discussed with a genetic counsellor.`,
  };
}

// ---------- Drawing ----------
const M = { l: 56.6, r: 538.7, top: 92, bottom: 752 };
const W = M.r - M.l;

function render(plan) {
  const doc = new Doc({
    title: `${plan.initials} — Baseline Health Check & Personalised Plan`,
    author: 'MyDNAPedia Genetic Counselling Team',
    subject: `${plan.product} action plan`,
    fonts: { regular: path.join(FONTS, 'carlito-400.ttf'), bold: path.join(FONTS, 'carlito-700.ttf'), italic: path.join(FONTS, 'carlito-400i.ttf'), serif: path.join(FONTS, 'caladea-700.ttf') },
  });
  const logo = fs.existsSync(LOGO) ? doc.png(fs.readFileSync(LOGO)) : null;
  let y = 0;

  const header = (first) => {
    doc.addPage();
    if (first) {
      if (logo) doc.image(logo, doc.W / 2 - 70, 30, 140, 37.1);
      doc.text(doc.W / 2, 82, spaced(plan.product), { size: 8.5, bold: true, color: C.gold, align: 'center' });
      doc.text(doc.W / 2, 102, 'MyDNAPedia Genetic Counselling Team', { size: 10.5, bold: true, color: C.ink, align: 'center' });
      doc.text(doc.W / 2, 116, 'Wellness Genomics   |   info@mydnapedia.org   |   9311954311   |   mydnapedia.org', { size: 7.2, color: C.muted, align: 'center' });
      y = 140;
    } else {
      if (logo) doc.image(logo, M.r - 82, 22, 82, 21.7);
      doc.text(M.r, 54, spaced(plan.product), { size: 6.8, bold: true, color: C.gold, align: 'right' });
      y = 72;
    }
  };
  const newPage = () => header(false);
  const room = (h) => { if (y + h > M.bottom) newPage(); };

  const sectionHead = (text) => {
    const lines = doc.wrap(text, W, 15.5, 'serif');
    room(lines.length * 18 + 40);
    y += 6;
    lines.forEach((l) => { doc.text(M.l, y + 15, l, { size: 15.5, bold: 'serif', color: C.ink }); y += 18.5; });
    y += 4;
    doc.line(M.l, y, M.r, y, { color: C.gold, lineWidth: 0.8 });
    y += 10;
  };
  const subHead = (text) => {
    room(60);
    y += 6;
    doc.text(M.l, y + 12, text, { size: 11.5, bold: 'serif', color: C.brown });
    y += 20;
  };
  const para = (text, { size = 9.5, font = 'regular', color = C.ink, lead = 1.52 } = {}) => {
    for (const l of doc.wrap(text, W, size, font)) { room(size * lead); doc.text(M.l, y + size, l, { size, bold: font, color }); y += size * lead; }
  };

  // A table whose rows may break across pages; the header repeats on each page.
  const TS = 8.4;
  const LH = 12.1;
  const PAD = 5;
  const tableDraw = (cols, head, body, { firstBold = true, fills } = {}) => {
    const xs = [];
    let x = M.l;
    for (const w of cols) { xs.push(x); x += w * W; }
    const widths = cols.map((w) => w * W);
    const drawHead = () => {
      const lines = head.map((h, i) => doc.wrap(h, widths[i] - 2 * PAD, TS, 'bold'));
      const h = Math.max(...lines.map((l) => l.length)) * LH + 2 * PAD;
      doc.rect(M.l, y, W, h, { fill: C.gold });
      lines.forEach((ls, i) => ls.forEach((l, k) => doc.text(xs[i] + PAD, y + PAD + 8.6 + k * LH, l, { size: TS, bold: true, color: C.ink })));
      y += h;
    };
    room(LH * 4 + 2 * PAD + 20);
    drawHead();
    body.forEach((cells) => {
      let parts = cells.map((t, i) => doc.wrap(t, widths[i] - 2 * PAD, TS, firstBold && i === 0 ? 'bold' : 'regular'));
      while (parts.some((p) => p.length)) {
        const need = Math.max(1, ...parts.map((p) => p.length));
        let fit = Math.floor((M.bottom - y - 2 * PAD) / LH);
        // Move the whole row when only a little of it would fit, or only a line or two would spill over.
        if (fit < Math.min(need, 3) || (need > fit && need - fit <= 3)) { newPage(); drawHead(); fit = Math.floor((M.bottom - y - 2 * PAD) / LH); }
        const take = Math.min(need, fit);
        const h = take * LH + 2 * PAD;
        widths.forEach((w, i) => doc.rect(xs[i], y, w, h, { fill: (fills || [C.band, C.soft, C.soft, '#FFFFFF'])[i] || '#FFFFFF', stroke: C.line, lineWidth: 0.5 }));
        parts.forEach((p, i) => p.slice(0, take).forEach((l, k) => doc.text(xs[i] + PAD, y + PAD + 8.6 + k * LH, l, { size: TS, bold: firstBold && i === 0 ? 'bold' : 'regular', color: C.ink })));
        y += h;
        parts = parts.map((p) => p.slice(take));
        if (parts.some((p) => p.length)) { newPage(); drawHead(); }
      }
    });
    y += 10;
  };

  // ---- Page 1 head ----
  header(true);
  y += 18;
  for (const l of doc.wrap('BASELINE HEALTH CHECK & PERSONALISED PLAN', W - 60, 20.5, 'serif')) { doc.text(doc.W / 2, y + 20, l, { size: 20.5, bold: 'serif', color: C.ink, align: 'center' }); y += 24; }
  y += 8;
  doc.text(doc.W / 2, y + 11, plan.focus.join('  •  '), { size: 11.5, color: C.muted, align: 'center' });
  y += 34;

  // ---- Details ----
  const dh = 17;
  doc.rect(M.l, y, W, dh + 2, { fill: C.gold });
  doc.text(M.l + PAD, y + 12.5, spaced(plan.who), { size: 8.6, bold: true, color: C.ink });
  y += dh + 2;
  for (const [k, v] of plan.details) {
    const lines = doc.wrap(v, W * 0.74 - 2 * PAD, 8.6);
    const h = Math.max(dh, lines.length * LH + 6);
    doc.rect(M.l, y, W * 0.26, h, { fill: C.band, stroke: C.line, lineWidth: 0.5 });
    doc.rect(M.l + W * 0.26, y, W * 0.74, h, { fill: '#FFFFFF', stroke: C.line, lineWidth: 0.5 });
    doc.text(M.l + PAD, y + 11.8, k, { size: 8.6, bold: true, color: C.ink });
    lines.forEach((l, i) => doc.text(M.l + W * 0.26 + PAD, y + 11.8 + i * LH, l, { size: 8.6, color: C.ink }));
    y += h;
  }
  y += 8;

  // ---- 1. What we know ----
  sectionHead('1. What we know — genetics, history and blood tests together');
  para(plan.intro);
  y += 6;
  tableDraw([0.155, 0.245, 0.3, 0.3], ['Area', 'Genetic report', 'History (questionnaire)', 'Recommendation/Advice'], plan.rows.map((r) => [r.area, r.genetic, r.history, r.advice]));
  if (plan.quiet.length) { para(`Also covered by the report and normal for ${plan.first}: ${lib.join(plan.quiet.map((q) => q.toLowerCase()))}. No action is needed for these.`, { size: 8.6, color: C.muted, lead: 1.45 }); y += 4; }

  // ---- 2. Baseline checks ----
  const fills3 = [C.band, C.soft, '#FFFFFF'];
  if (plan.baseline.length || plan.blood.length || plan.assess.length) {
    sectionHead('2. Baseline Health Check Recommendation');
    if (plan.baseline.length) tableDraw([0.3, 0.36, 0.34], ['Test / step', `Why for ${plan.first}`, 'Guidance'], plan.baseline.map((r) => [r.name, r.why, r.guidance]), { fills: fills3 });
    if (plan.blood.length) { subHead('Blood tests (fasting, one sample)'); tableDraw([0.3, 0.38, 0.32], ['Test', 'Why', 'What we expect to do'], plan.blood.map((r) => [r.name, r.why, r.guidance]), { fills: fills3 }); }
    if (plan.assess.length) { subHead(cap(plan.assessTitle)); tableDraw([0.26, 0.37, 0.37], ['Assessment', 'Why', 'Guidance'], plan.assess.map((r) => [r.name, r.why, r.guidance]), { fills: fills3 }); }
  }

  // ---- Consultations ----
  const cl = doc.wrap(plan.consults, W - 24, 8.8);
  const ch = 30 + cl.length * 12.5;
  room(ch + 10);
  y += 10;
  doc.rect(M.l - 2, y, W * 0.86, ch, { fill: C.band });
  doc.rect(M.l - 2, y, 3, ch, { fill: C.gold });
  doc.text(M.l + 10, y + 17, 'Recommended Consultations', { size: 11.5, bold: 'serif', color: C.brown });
  cl.forEach((l, i) => doc.text(M.l + 10, y + 31 + i * 12.5, l, { size: 8.8, color: C.ink }));
  y += ch + 20;

  // ---- Disclaimer ----
  const dl = doc.wrap(`Disclaimer: ${plan.disclaimer}`, W, 8.2, 'italic');
  room(dl.length * 12 + 10);
  dl.forEach((l, i) => {
    if (i === 0) {
      doc.text(M.l, y + 8.2, 'Disclaimer:', { size: 8.2, bold: true, color: C.italic });
      doc.text(M.l + doc.width('Disclaimer: ', 8.2, 'bold'), y + 8.2, l.replace(/^Disclaimer:\s*/, ''), { size: 8.2, bold: 'italic', color: C.italic });
    } else doc.text(M.l, y + 8.2, l, { size: 8.2, bold: 'italic', color: C.italic });
    y += 12;
  });

  // ---- Footers, once the page count is known ----
  const n = doc.pages.length;
  doc.pages.forEach((pg, i) => {
    doc.page = pg;
    const top = 771;
    doc.rect(M.l, top, W, 44, { fill: C.band });
    const L = [['Name', plan.initials], ['Gender', plan.gender], ['Age', plan.age == null ? '' : String(plan.age)]];
    const R = [['Sample ID', plan.sampleId], ['Report Date', plan.reportDate]];
    L.forEach(([k, v], j) => doc.text(M.l + 10, top + 12 + j * 11, `${k}: ${v}`, { size: 7, color: C.ink }));
    R.forEach(([k, v], j) => doc.text(M.l + 250, top + 12 + j * 11, `${k}: ${v}`, { size: 7, color: C.ink }));
    const pre = 'Page No: ';
    doc.text(M.l + 250, top + 34, pre, { size: 7, color: C.ink });
    let px = M.l + 250 + doc.width(pre, 7);
    doc.text(px, top + 34, String(i + 1), { size: 7, bold: true, color: C.ink });
    px += doc.width(String(i + 1), 7, true);
    doc.text(px, top + 34, ' of ', { size: 7, color: C.ink });
    px += doc.width(' of ', 7);
    doc.text(px, top + 34, String(n), { size: 7, bold: true, color: C.ink });
  });
  return doc.save();
}
// Small capital labels (kept as plain text so they stay searchable).
function spaced(s) { return String(s); }

function fileName(plan) {
  return `${plan.sampleId || 'plan'}_${plan.initials.replace(/\./g, '') || 'client'}_Action_Plan.pdf`;
}

// Case (object or JSON text) -> { pdf, plan, name }.
function make(kase, opts = {}) {
  const k = typeof kase === 'string' ? JSON.parse(kase) : kase;
  const plan = build(k, opts);
  return { plan, pdf: render(plan), name: fileName(plan) };
}

module.exports = { build, render, make, geneticText, phrase, fileName };
