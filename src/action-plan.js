// The client's action summary ("Summarised MDP Report"), made by the LIMS
// itself in the layout of the team's Word summary (Nov 2026):
//   page 1  details, dashboard (ACT / WATCH / MAINTAIN counts), the first three
//           actions agreed at counselling, how to read the report
//   page 2  what to change from now on, Priority I: ACT NOW
//   page 3  Priority II: WATCH, strengths, good genes, population insights
//   page 4  long-term health checks, disclaimer, counsellor sign-off
// Each test gets its own areas and checks (action-plan-library.js), so a
// Fitness summary is about fitness and a Skin summary about skin.
//
// Made from the case Report Centre saves (results read from the
// white-labelled report) and the LIMS counselling form. Everything runs inside
// the LIMS: no client data goes to an outside service.
const fs = require('node:fs');
const path = require('node:path');
const { Doc } = require('./pdfdoc');
const lib = require('./action-plan-library');
const { bmi: bmiOf } = require('./counselling-form');

const ASSETS = path.join(__dirname, 'assets');
const LOGO = path.join(__dirname, 'web', 'static', 'logo-sm.png');
const C = {
  ink: '#1a1a1a', muted: '#555555', grey: '#666666', gold: '#F5A623', band: '#F0EDE8', soft: '#FAF8F4', line: '#DDDDDD', head: '#EEEEEE',
  red: '#C62828', redTint: '#FDECEC', amber: '#B7791F', amberTint: '#FFF4DC', green: '#2E7D4F', greenTint: '#E7F5EC',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const { join, cap } = lib;

const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
const stripDot = (s) => clean(s).replace(/[.;,\s]+$/, '');
const ci = (re) => (re instanceof RegExp && !re.flags.includes('i') ? new RegExp(re.source, `${re.flags}i`) : re);
const plain = (n) => String(n).replace(/\s*\(.*?\)/g, '').replace(/ levels?$/i, '').trim();
const short = (s, n = 70) => { const t = stripDot(s); return t.length > n ? `${t.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : t; };
const fmtDate = (d) => `${String(d.getUTCDate()).padStart(2, '0')} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
function shortDate(s) {
  const t = clean(s);
  let m = /^(\d{1,2})[-\s/]([A-Za-z]{3})[A-Za-z]*[-\s/](\d{4})/.exec(t);
  if (m) return `${m[1].padStart(2, '0')} ${cap(m[2].toLowerCase())} ${m[3]}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[3]} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return t;
}
const MULT = /(\d+(?:\.\d+)?)\s*(?:x|×|times)\s*(?:the\s+)?population/i;

// ---------- The client, from the case and the counselling form ----------
function context(kase, test) {
  const p = kase.patient || {};
  const f = { life: {}, ...(kase.form || {}) };
  const life = f.life || {};
  const rows = ((kase.clinical || {}).rows || []).filter((r) => r && r.name).map((r) => ({ ...r, level: Number(r.level) || 0, result: clean(r.result) }));
  const bp = /^(\d{2,3})\/(\d{2,3})$/.exec(String(f.bp || '').replace(/\s+/g, ''));
  const sex = /^f/i.test(p.gender || '') ? 'F' : /^m/i.test(p.gender || '') ? 'M' : '';
  const notes = String(f.areaNotes || '').split('\n').map((l) => clean(l.replace(/^\s*[-•*]\s*/, ''))).filter(Boolean)
    .map((l) => { const m = /^([^:]{2,40}):\s*(.+)$/.exec(l); return m ? { label: m[1], text: m[2] } : { label: '', text: l }; });
  const allText = [f.symptoms, f.injuries, f.conditionsNote, f.reconciliation, ...notes.map((n) => `${n.label} ${n.text}`)].map(clean).join(' ');
  const has = (arr, k) => Array.isArray(arr) && arr.includes(k);
  const noteFor = (re) => { const n = notes.find((x) => re.test(`${x.label} ${x.text}`)); return n ? stripDot(n.text) : ''; };
  const TIRED = /tire|tiring|fatigu|exhaust|low energy|stamina|drained|heavy|run out of energy/i;
  return {
    test, f, life, rows, sex, notes, noteFor,
    name: clean(p.name), age: Number(p.age) || null,
    bmi: bmiOf(f),
    bpHigh: Boolean(bp && (Number(bp[1]) >= 130 || Number(bp[2]) >= 80)),
    lowDairy: ['Avoids', 'Occasional'].includes(life.dairy) || life.dairyBloat === 'Yes' || /almond|soy milk|oat milk|lactose[- ]free/i.test(life.dietNotes || ''),
    tired: TIRED.test(allText),
    tiredNote: noteFor(TIRED) || short((clean(f.symptoms).split(/(?<=[.;])\s+/).find((x) => TIRED.test(x)) || ''), 60),
    injuryShort: f.injuries ? short(clean(f.injuries).split(/;|\.\s/).slice(0, 2).join(';'), 60) : '',
    sporty: test === 'fitness' || life.actType === 'Sports',
    poorSleep: ['Less than 5', '5-6'].includes(life.sleepHours) || life.sleepQuality === 'Poor',
    fam: (k) => has(f.family, k),
    cond: (k) => has(f.conditions, k),
    lvl: (m) => rows.reduce((mx, r) => ((typeof m === 'function' ? m(r) : ci(m).test(r.name)) ? Math.max(mx, r.level) : mx), 0),
    food: (kind) => (lib.FOODS[kind] || {})[life.diet] || (lib.FOODS[kind] || {}).any || '',
  };
}

// ---------- What to change from here onwards ----------
// The counsellor's own lines ("Area | From | To") come first; the rest is
// filled from the form where the genes and the answers point the same way.
function changes(c) {
  const out = [];
  for (const line of String(c.f.changes || '').split('\n')) {
    const parts = line.split('|').map(stripDot);
    if (parts.length >= 3 && parts[0]) out.push([cap(parts[0]), parts[1], parts[2]]);
  }
  const L = c.life;
  const key = (a) => a.toLowerCase().split(/[\s&]/)[0];
  const add = (area, from, to) => { if (from && to && !out.some((r) => key(r[0]) === key(area))) out.push([area, from, to]); };
  const fruitNote = (L.dietNotes || '').split(/[;.]/).map((x) => x.trim()).find((x) => /fruit/i.test(x));
  if (c.test !== 'skin') {
    if (c.lvl(/blood pressure|hypertens|stroke/) || c.fam('hypertension') || c.bpHigh) {
      const fh = c.fam('hypertension') ? '; family history of BP' : '';
      add('Blood pressure', c.f.bp ? `BP ${c.f.bp} at counselling${fh}` : `Not checked recently${fh}`,
        c.bpHigh ? 'See a physician; home readings twice a week' : 'Check now, then every 3 months; less salt');
    }
    if (L.dairyBloat === 'Yes' || (c.lvl(/lactose/) >= 2 && L.dairy === 'Daily')) {
      const alt = /almond|soy|oat/i.exec(L.dietNotes || '');
      add('Milk & dairy', [L.dairyBloat === 'Yes' && 'Bloating with milk', alt && `switched to ${alt[0].toLowerCase()} milk`].filter(Boolean).join('; ') || 'Milk daily',
        `Keep curd and paneer; choose calcium-fortified ${alt ? `${alt[0].toLowerCase()} ` : 'dairy-free '}milk`);
    }
    if (fruitNote && /little|low|once|rare|no fruit|less/i.test(fruitNote)) add('Fruit', cap(fruitNote), '2–3 servings a day: orange, papaya, guava');
    if (c.lvl(/b12|omega|pufa|healthy fat/) && ['Non-veg', 'Eggetarian'].includes(L.diet)) add('Protein', cap(short((L.dietNotes || `${L.diet} diet`).split(/[;.]/)[0], 50)), L.diet === 'Non-veg' ? 'Fish twice a week for B12 and omega-3' : 'Eggs daily; curd or paneer at two meals');
    if (['Moderate', 'High'].includes(L.fat) && c.lvl(/obes|weight|fat sensitiv|ldl|cholesterol|triglycer/)) add('Cooking oil', `Fried / processed food ${L.fat.toLowerCase()}`, '3–4 teaspoons of oil a day; fried and bakery food once a week');
    if (c.sporty && c.lvl(/fatigue|exercise time/) && c.tired) add('Training fatigue', cap(c.tiredNote || 'Tires early'), 'Carbs before play, electrolytes during, interval conditioning');
    if (!c.sporty && (L.actType === 'None / sedentary' || ['0', '1-2'].includes(L.actFreq))) add('Activity', L.actType === 'None / sedentary' ? 'Mostly sedentary' : `${L.actType || 'Exercise'}, ${L.actFreq} times a week`, '30 minutes of brisk walking 5 days a week; strength work twice');
    if (c.f.injuries) add('Injury', cap(c.injuryShort), c.sporty ? 'Strength work with your physio before every season' : 'Physiotherapy-guided strength work');
    if (c.sporty && clean(c.f.medications) && !/^(nil|none|no)$/i.test(clean(c.f.medications))) add('Supplements', cap(short(c.f.medications, 50)), 'Review the doses with a sports physician');
  }
  if (c.poorSleep || (c.lvl(/sleep|circadian/) && L.chronotype === 'Evening person' && c.noteFor(/sleep|bed|wake/i))) {
    add('Sleep', cap(c.noteFor(/sleep|bed|wake/i) || [L.sleepHours && `${L.sleepHours} hours`, L.sleepQuality && `${L.sleepQuality.toLowerCase()} quality`].filter(Boolean).join(', ') || 'Irregular'), 'Same times every day; 7–8 hours; screens off an hour before bed');
  }
  if (['3-4', '5 or more'].includes(L.caffeine)) add('Caffeine', `${L.caffeine} cups a day${L.caffeineSymptoms && L.caffeineSymptoms !== 'None' ? ` (${L.caffeineSymptoms.toLowerCase()})` : ''}`, '1–2 cups, none after 2 pm');
  if (L.tobacco === 'Current') add('Tobacco', `Uses tobacco${L.tobaccoAmount && L.tobaccoAmount !== 'Not applicable' ? ` (${L.tobaccoAmount})` : ''}`, 'Quit plan with your doctor this month');
  if (L.alcohol === 'Regular') add('Alcohol', `Regular${L.alcoholUnits ? `, ${L.alcoholUnits} units a week` : ''}`, 'Under 7 units a week; 3 alcohol-free days');
  if (L.stress === 'High') add('Stress', `High stress${L.coping === 'None' ? '; no coping routine' : ''}`, '10 minutes of breathing or a walk every day');
  if (c.lvl(/learning/) && c.sporty) add('Learning', cap(short((c.noteFor(/learn|video|coach|notes/i) || 'Learns by watching').split(/;/)[0], 55)), 'Video review after every match; keep a notebook');
  if ((c.test === 'skin' || c.lvl(/sun ?burn|pigment|tanning/)) && L.sunscreen === 'No') add('Sun protection', `${L.sun || 'Some'} sun; no sunscreen`, 'SPF 30+ every morning; reapply outdoors');
  return out.slice(0, 13);
}

function doingWell(c) {
  const L = c.life;
  return [
    L.fat === 'Low' && 'rarely eats fried or processed food', L.tobacco === 'Never' && 'no tobacco', L.alcohol === 'Never' && 'no alcohol',
    L.caffeine === '0' && 'no caffeine', L.sleepQuality === 'Good' && 'sleeps well', ['Moderate', 'High'].includes(L.sun) && 'good sun exposure',
    L.sunscreen === 'Yes' && 'uses sunscreen', ['5-6', 'Daily'].includes(L.actFreq) && `active ${L.actFreq === 'Daily' ? 'every day' : '5–6 days a week'}`,
    L.stress === 'Low' && 'low stress',
  ].filter(Boolean);
}

// ---------- Building the summary ----------
function build(kase, { test: testName, planDate = new Date() } = {}) {
  const test = lib.testOf(testName || (kase.plan || {}).tier);
  const T = lib.TESTS[test];
  const c = context(kase, test);
  if (!c.rows.length) throw new Error('The case has no results. Convert the partner report in Report Centre first.');
  const p = kase.patient || {};

  // Mild findings that only need a mention.
  const softRe = (r) => lib.SOFT.find(([re]) => re.test(r.name));
  const soft = new Set(c.rows.filter((r) => r.level === 1 && softRe(r)));
  const worth = [...new Set([...soft].map((r) => softRe(r)[1]))];

  // Each flagged result goes to the first matching area of this test.
  const areas = T.areas.map((k) => lib.AREAS.find((a) => a.key === k)).filter(Boolean);
  const byPri = [...areas].sort((a, b) => a.pri - b.pri);
  const got = new Map(areas.map((a) => [a.key, []]));
  for (const r of c.rows) {
    if (r.level === 0 || soft.has(r)) continue;
    const a = byPri.find((x) => (typeof x.match === 'function' ? x.match(r) : x.match.test(r.name)));
    if (a) got.get(a.key).push(r);
  }
  const tier = (level) => areas.map((a) => {
    const rs = got.get(a.key).filter((r) => r.level === level);
    if (!rs.length) return null;
    const info = { rows: rs, lvl: level, has: (re) => rs.some((r) => ci(re).test(r.name)) };
    const label = a.labelFor ? a.labelFor(info) : a.label;
    const subs = rs.length > 1 || plain(rs[0].name).toLowerCase() !== label.toLowerCase() ? [...new Set(rs.map((r) => shortName(r.name)))] : [];
    const mult = rs.length === 1 && MULT.exec(rs[0].result);
    let risk = mult ? `${mult[1]}× population`
      : ['nutrients', 'skinNutrition'].includes(a.key) ? (level === 2 ? 'Higher need' : 'Slightly higher need')
        : a.key === 'detox' ? 'Reduced' : level === 2 ? 'High' : 'Moderate';
    if (a.fam && a.fam.some((k) => c.fam(k))) risk += ' + family history';
    if (a.confirm && a.confirm(c)) risk += ' – confirmed';
    return { key: a.key, label, subs, risk, impl: cap(a.impl(c, info)), act: cap(a.act(c, info)) };
  }).filter(Boolean);
  const act = tier(2);
  const watch = tier(1);

  const counts = { act: c.rows.filter((r) => r.level === 2).length, watch: c.rows.filter((r) => r.level === 1).length, maintain: c.rows.filter((r) => r.level === 0).length };

  // First three actions: the counsellor's priorities, else our top ACT rows.
  const typed = String(c.f.priorities || '').split('\n').map((x) => stripDot(x.replace(/^\s*(\d+[.)]|[-•*])\s*/, ''))).filter(Boolean);
  const firstActions = (typed.length ? typed : [...act, ...watch].map((r) => `${r.label}: ${r.act}`)).slice(0, 3).map((t) => {
    const m = /^([^:]{2,30}):\s*(.+)$/.exec(t);
    return m ? { label: m[1], text: m[2] } : { label: '', text: t };
  });
  let urgent = '';
  if (test !== 'skin' && c.bpHigh) urgent = `see a physician about your BP (${c.f.bp} at counselling) within the next few weeks.`;
  else if (test !== 'skin' && c.lvl(/blood pressure|hypertens/) >= 2 && !c.f.bp) {
    const fh = [c.fam('hypertension') && 'BP', c.fam('diabetes') && 'diabetes'].filter(Boolean);
    urgent = `get your BP checked now. You have a high genetic risk${fh.length ? `, a family history of ${join(fh)},` : ''} and no recent reading.`;
  } else if (c.life.tobacco === 'Current') urgent = 'start a quit-tobacco plan with your doctor this month.';

  // Strengths and good genes.
  const strengths = [];
  for (const s of lib.STRENGTHS) {
    const r = c.rows.find((x) => x.level === 0 && s.match.test(x.name));
    if (r && strengths.length < 5) strengths.push({ label: s.label, genes: s.genes(r), use: s.use(c, r) });
  }
  const good = lib.GOOD.map(([label, re]) => {
    const names = [...new Set(c.rows.filter((r) => r.level === 0 && re.test(r.name) && !lib.STRENGTHS.some((s) => s.match.test(r.name))).map((r) => shortName(r.name)))];
    return names.length ? { label, text: `${names.length > 8 ? `${names.slice(0, 7).join(', ')} and ${names.length - 7} more` : names.join(', ')} – normal` } : null;
  }).filter(Boolean);

  // Population figures, where the report gives a multiple.
  const population = c.rows.filter((r) => r.level > 0 && MULT.test(r.result)).map((r) => ({
    name: plain(r.name), pop: clean(r.population || (/\b(\d+\s+in\s+[\d,]+)\b/i.exec(r.result) || [])[1] || 'See full report'), you: `${MULT.exec(r.result)[1]}×`, level: r.level,
  })).sort((a, b) => b.level - a.level || parseFloat(b.you) - parseFloat(a.you)).slice(0, 6);

  // Long-term health.
  const pick = (list) => list.filter((x) => (!x.tests || x.tests.includes(test)) && x.when(c));
  const now = pick(lib.NOW).map((x) => x.name);
  const nowWhy = [c.fam('hypertension') && 'family history of BP', !c.f.bp && 'no recent reading', c.bpHigh && `${c.f.bp} at counselling`].filter(Boolean);
  const bloodTests = pick(lib.BLOOD).map((x) => `${x.name}${x.note ? x.note(c) : ''}`);
  const allergy = [c.lvl(/peanut/) && 'Peanut IgE test', c.lvl(/gluten|celiac|coeliac/) && 'tTG-IgA test (only if wheat causes symptoms)'].filter(Boolean);
  const scans = pick(lib.SCANS).map((x) => x.name);
  const consults = [];
  const addC = (x) => { if (x && !consults.some((y) => y.toLowerCase().split(' ').pop() === x.toLowerCase().split(' ').pop())) consults.push(x); };
  if (c.f.injuries && test !== 'skin') addC(`Physio (${short(c.f.injuries.replace(/\s*\([^)]*\)/g, '').split(/;|\.\s/)[0], 40).toLowerCase()})`);
  T.consults.forEach(addC);
  for (const k of c.f.consults || []) addC(lib.CONSULTS[k]);
  if (c.f.consultOther) addC(stripDot(c.f.consultOther));
  if (c.sporty && /creatine|protein|bcaa|collagen|supplement/i.test(c.f.medications || '')) addC('Sports physician (supplements)');
  if (c.life.stress === 'High' || c.cond('mood')) addC(c.sporty ? 'Sports psychologist' : 'Psychologist');
  if (c.lvl((r) => r.section === 'carrier')) addC('Genetic counsellor (before planning a family)');
  const longTerm = [
    now.length && ['Now', `${cap(join(now))}${nowWhy.length && now.includes('BP') ? ` (${nowWhy.join('; ')})` : ''}`],
    bloodTests.length && ['Blood tests', bloodTests.join(', ')],
    allergy.length && ['Allergy', allergy.join(' • ')],
    scans.length && ['Scans & screening', scans.join(' • ')],
    consults.length && ['Referrals', consults.join(' • ')],
  ].filter(Boolean);

  const f = c.f;
  return {
    test, title: T.title, product: T.product, name: c.name, sampleId: p.sampleId || '',
    details: [
      ['Name', c.name, 'MDP No.', p.sampleId || ''],
      ['Age / Gender', [c.age, p.gender].filter(Boolean).join(' / '), 'Report', T.product],
      [T.roleLabel, f.sport ? stripDot(f.sport) : '—', 'Height / Weight', f.heightCm && f.weightKg ? `${f.heightCm} cm / ${f.weightKg} kg${c.bmi ? ` (BMI ${c.bmi})` : ''}` : '—'],
      ['Report Date', shortDate(p.reportDate) || '—', 'Summary Prepared', fmtDate(planDate instanceof Date ? planDate : new Date(planDate))],
      ['Prepared By', 'Team MYDNAPEDIA', 'Contact No.', clean(p.contact) || '—'],
    ],
    counts, total: c.rows.length, firstActions, urgent,
    changes: changes(c), doingWell: doingWell(c),
    act, watch, strengths, good, worth, population, longTerm,
  };
}

// Short names for lists, as a counsellor would write them.
const SHORT = [
  [/low density.*ldl|^ldl/i, 'LDL'], [/high density.*hdl|^hdl/i, 'HDL'], [/hypertrophic cardiomyopathy/i, 'cardiomyopathy'], [/atrial fibrillation/i, 'AF'],
  [/coronary heart/i, 'CHD'], [/long qt/i, 'long QT'], [/sudden cardiac/i, 'cardiac arrest'], [/anterior cruciate|\bacl\b/i, 'ACL injury'], [/venous thrombo/i, 'clotting (VTE)'],
  [/glucose-6-phosphate|g6pd/i, 'G6PD'], [/age related macular/i, 'macular degeneration'], [/systemic lupus/i, 'lupus'], [/ankylosing/i, 'AS'], [/disc degeneration/i, 'Disc'],
  [/bone mineral density/i, 'BMD'], [/^vitamin\s+(\w+)$/i, (m) => `Vit ${m[1].toUpperCase()}`],
];
const KEEP_WORD = /^(Vitamin|Vit|Type|Crohn's|Parkinson's|Alzheimer's|Hodgkin's|Achilles|QT|VO2|B\d+|[A-Z0-9]{2,}.*)$/;
function shortName(n) {
  for (const [re, v] of SHORT) { const m = re.exec(n); if (m) return typeof v === 'function' ? v(m) : v; }
  const t = plain(n);
  return t.split(' ').map((w, i) => (i && /^[A-Z][a-z'’-]+$/.test(w) && !KEEP_WORD.test(w) ? w.toLowerCase() : w)).join(' ');
}

// ---------- Drawing ----------
const M = { l: 45, r: 550, top: 40, bottom: 790 };
const W = M.r - M.l;
const spaced = (t) => t.toUpperCase().split('').join(' ');

function render(s) {
  const doc = new Doc({
    title: `${s.name} — ${s.title}`,
    author: 'MyDNAPedia Genetic Counselling Team',
    subject: `${s.product} action summary`,
    fonts: { regular: path.join(ASSETS, 'fonts', 'carlito-400.ttf'), bold: path.join(ASSETS, 'fonts', 'carlito-700.ttf'), italic: path.join(ASSETS, 'fonts', 'carlito-400i.ttf'), serif: path.join(ASSETS, 'fonts', 'caladea-700.ttf') },
  });
  const img = (f) => (fs.existsSync(f) ? doc.png(fs.readFileSync(f)) : null);
  const logo = img(LOGO);
  const icon = { act: img(path.join(ASSETS, 'icons', 'act.png')), watch: img(path.join(ASSETS, 'icons', 'watch.png')), maintain: img(path.join(ASSETS, 'icons', 'maintain.png')) };
  let y = 0;
  const newPage = () => { doc.addPage(); y = M.top + 8; };
  const room = (h) => { if (y + h > M.bottom) newPage(); };

  // Rich text: runs of { t, f, s, col } wrapped together into lines of runs.
  const layout = (runs, maxW) => {
    const lines = [[]];
    let w = 0;
    for (const r of runs) {
      for (const part of String(r.t).split(/(\s+)/).filter((x) => x !== '')) {
        const pw = doc.width(part, r.s, r.f);
        const cur = lines[lines.length - 1];
        if (/^\s+$/.test(part)) { if (cur.length) { cur.push({ ...r, t: part.includes('  ') ? '  ' : ' ' }); w += pw; } continue; }
        if (w + pw > maxW && cur.length) {
          while (cur.length && !cur[cur.length - 1].t.trim()) cur.pop();
          lines.push([]); w = 0;
        }
        lines[lines.length - 1].push({ ...r, t: part });
        w += pw;
      }
    }
    return lines;
  };
  const drawLines = (lines, x, top, lead, size) => {
    lines.forEach((ln, i) => {
      let px = x;
      for (const r of ln) { doc.text(px, top + size + i * lead, r.t, { size: r.s, bold: r.f, color: r.col || C.ink }); px += doc.width(r.t, r.s, r.f); }
    });
    return lines.length * lead;
  };
  const R = (t, f = 'regular', sz = 8.2, col = C.ink) => ({ t, f, s: sz, col });

  const kicker = (t) => { room(80); doc.text(M.l, y + 6, spaced(t), { size: 5.6, bold: true, color: C.gold }); y += 10; };
  const heading = (t, { color = C.ink, iconId = null, rule = false, arrow = null } = {}) => {
    room(70);
    let x = M.l;
    if (iconId) { doc.image(iconId, x, y - 1, 17, 17); x += 23; }
    if (arrow) {
      doc.text(x, y + 13.5, arrow[0], { size: 14, bold: 'serif', color });
      x += doc.width(arrow[0], 14, 'serif') + 8;
      doc.line(x, y + 9, x + 14, y + 9, { color, lineWidth: 1.1 });
      doc.line(x + 10, y + 6, x + 14, y + 9, { color, lineWidth: 1.1 });
      doc.line(x + 10, y + 12, x + 14, y + 9, { color, lineWidth: 1.1 });
      x += 22;
      doc.text(x, y + 13.5, arrow[1], { size: 14, bold: 'serif', color });
    } else doc.text(x, y + 13.5, t, { size: 14, bold: 'serif', color });
    y += 20;
    if (rule) { doc.line(M.l, y, M.r, y, { color: C.gold, lineWidth: 0.8 }); y += 7; } else y += 3;
  };

  // A table; cells are strings or run arrays. Rows move whole to the next page.
  const PAD = 4.5;
  const LH = 10.6;
  const TS = 8.2;
  const table = (cols, head, rows, { fills = [], headFill = C.gold, boldFirst = true, after = null } = {}) => {
    const xs = []; let x = M.l;
    for (const w of cols) { xs.push(x); x += w * W; }
    const ws = cols.map((w) => w * W);
    const cellLines = (cell, i) => layout(Array.isArray(cell) ? cell : [R(String(cell ?? ''), boldFirst && i === 0 ? 'bold' : 'regular')], ws[i] - 2 * PAD);
    const drawHead = () => {
      if (!head) return;
      const h = LH + 2 * PAD;
      doc.rect(M.l, y, W, h, { fill: headFill, stroke: C.line, lineWidth: 0.4 });
      head.forEach((t, i) => doc.text(xs[i] + PAD, y + PAD + 8, t, { size: TS, bold: true, color: C.ink }));
      y += h;
    };
    room(LH * 3 + 30);
    drawHead();
    rows.forEach((row, ri) => {
      const ls = row.map((cell, i) => cellLines(cell, i));
      const h = Math.max(...ls.map((l) => l.length)) * LH + 2 * PAD;
      if (y + h > M.bottom) { newPage(); drawHead(); }
      ws.forEach((w, i) => doc.rect(xs[i], y, w, h, { fill: fills[i] || '#FFFFFF', stroke: C.line, lineWidth: 0.4 }));
      ls.forEach((l, i) => drawLines(l, xs[i] + PAD, y + PAD - 0.5, LH, TS));
      if (after) after(ri, xs, y, h);
      y += h;
    });
    y += 6;
  };
  const para = (runs, { lead = 11 } = {}) => {
    const lines = layout(runs, W);
    room(lines.length * lead);
    y += drawLines(lines, M.l, y, lead, runs[0].s);
  };
  const bullet = (runs) => {
    const lines = layout(runs, W - 18);
    room(lines.length * 11);
    doc.circle(M.l + 6, y + 6, 1.5, { fill: C.gold });
    y += drawLines(lines, M.l + 16, y, 11, 8.2) + 2;
  };

  // ======== Page 1 ========
  newPage();
  if (logo) doc.image(logo, M.l, M.top, 126, 33.4);
  doc.text(M.l, M.top + 47, 'Know Your DNA – Make Better Choices – Live Healthier', { size: 7, bold: 'italic', color: C.muted });
  doc.line(M.l, M.top + 55, M.r, M.top + 55, { color: C.gold, lineWidth: 0.8 });
  y = M.top + 64;
  doc.text(M.l, y + 18, s.title, { size: 20, bold: 'serif', color: C.ink });
  y += 24;
  doc.text(M.l, y + 7, 'Y O U R   A C T I O N   S U M M A R Y   •   A C T   •   W A T C H   •   M A I N T A I N', { size: 5.6, bold: true, color: C.gold });
  y += 14;
  table([0.15, 0.35, 0.17, 0.33], null, s.details.map((r) => [r[0], r[1], [R(r[2], 'bold')], r[3]]), { fills: [C.band, '#FFFFFF', C.band, '#FFFFFF'] });

  // Dashboard
  y += 4;
  kicker('Your report at a glance');
  heading('Dashboard');
  const bw = W / 4;
  const bh = 100;
  [
    ['ACT', s.counts.act, 'High priority', C.red, C.redTint, icon.act],
    ['WATCH', s.counts.watch, 'Monitor', C.amber, C.amberTint, icon.watch],
    ['MAINTAIN', s.counts.maintain, 'Optimal', C.green, C.greenTint, icon.maintain],
    ['TOTAL', s.total, 'Parameters analysed', C.ink, C.soft, null],
  ].forEach(([label, n, caption, col, tint, ic], i) => {
    const x = M.l + i * bw;
    doc.rect(x, y, bw, bh, { fill: tint, stroke: C.line, lineWidth: 0.4 });
    doc.rect(x, y, bw, 2.6, { fill: col });
    const cx = x + bw / 2;
    const o = ic ? 0 : -16;
    if (ic) doc.image(ic, cx - 14, y + 9, 28, 28);
    doc.text(cx, y + 50 + o, spaced(label), { size: 7.6, bold: true, color: col, align: 'center' });
    doc.text(cx, y + 78 + o, String(n), { size: 26, bold: 'serif', color: col, align: 'center' });
    doc.text(cx, y + 92 + o, caption, { size: 6.6, color: C.grey, align: 'center' });
  });
  y += bh + 16;

  // Agreed first actions
  kicker('From your counselling session');
  heading('Your Agreed First 3 Actions', { rule: true });
  s.firstActions.forEach((a, i) => {
    const lines = layout([...(a.label ? [R(`${a.label}:  `, 'bold')] : []), R(a.text)], W - 20);
    room(lines.length * 11 + 4);
    doc.text(M.l, y + 10, String(i + 1), { size: 12, bold: 'serif', color: C.gold });
    y += drawLines(lines, M.l + 18, y + 1, 11, 8.2) + 4;
  });
  if (s.urgent) {
    const lines = layout([R('Also urgent: ', 'regular', 8.2, C.red), R(s.urgent)], W - 14);
    const h = lines.length * 11 + 5;
    room(h);
    doc.rect(M.l, y, W, h, { fill: C.redTint });
    doc.rect(M.l, y, 2.4, h, { fill: C.red });
    drawLines(lines, M.l + 8, y + 2, 11, 8.2);
    y += h + 6;
  }

  // Understanding the report
  y += 6;
  heading('Understanding Your Report', { rule: true });
  bullet([R('Once in a lifetime: ', 'bold'), R('A genomic test based on population studies. Your DNA never changes.')]);
  bullet([R('Purpose: ', 'bold'), R(`${s.total} parameters to help you AVOID – DELAY – REDUCE genetic risks.`)]);
  for (const [ic, lab, col, text] of [
    [icon.act, 'Act Now:', C.red, 'Higher genetic risk than the population. Act now.'],
    [icon.watch, 'Watch:', C.amber, 'Moderate genetic risk. Monitor and reduce.'],
    [icon.maintain, 'Maintain:', C.green, 'Normal or favourable genes. Keep them that way.'],
  ]) {
    room(15);
    if (ic) doc.image(ic, M.l + 16, y, 10, 10);
    doc.text(M.l + 31, y + 8, lab, { size: 8.2, color: col });
    doc.text(M.l + 31 + doc.width(`${lab} `, 8.2), y + 8, text, { size: 8.2, color: C.ink });
    y += 13;
  }
  bullet([R('Personalised: ', 'bold'), R('Combines your genetic report with your counselling questionnaire. A higher genetic risk is not a diagnosis.')]);
  y += 8;
  table([0.28, 0.36, 0.36], ['', 'Genetic Test', 'Blood Test'], [
    ['Shows', 'Lifelong tendency (DNA)', 'Current status'], ['Done', 'Once in a lifetime', 'Repeated regularly'], ['Purpose', 'Prevention', 'Monitoring'],
  ], { headFill: C.head, fills: [C.soft] });
  para([R('Genes show where to look; blood tests show where you stand today.', 'italic', 7.6, C.muted)]);

  // ======== Page 2: changes and ACT ========
  newPage();
  kicker('Action summary');
  heading('What Should You Change From Here Onwards?', { rule: true });
  if (s.changes.length) table([0.2, 0.36, 0.44], ['Area', 'From (now)', 'To (from here onwards)'], s.changes, { fills: [C.soft] });
  if (s.doingWell.length) { para([R('Already doing well: ', 'bold', 8.2, C.green), R(`${cap(s.doingWell.join(' • '))}.`)]); y += 4; }

  const priority = (rows, kind) => {
    const [col, tint, ic, a, b] = kind === 'act' ? [C.red, C.redTint, icon.act, 'Priority I', 'ACT NOW'] : [C.amber, C.amberTint, icon.watch, 'Priority II', 'WATCH'];
    y += 10;
    heading('', { color: col, iconId: ic, rule: true, arrow: [a, b] });
    table([0.25, 0.17, 0.28, 0.3], ['Parameter', 'Risk', 'Implication', 'Action'],
      rows.map((r) => [[R(r.label, 'bold'), ...(r.subs.length ? [R(`  ${r.subs.join(' • ')}`, 'regular', 6.6, C.grey)] : [])], r.risk, r.impl, r.act]), { fills: [tint] });
  };
  if (s.act.length) priority(s.act, 'act');

  // ======== WATCH, strengths, good genes, population ========
  if (s.watch.length) { if (y > M.bottom - 180) newPage(); priority(s.watch, 'watch'); }
  if (s.strengths.length) {
    y += 10;
    heading('Know Your Strengths', { color: C.green, iconId: icon.maintain, rule: true });
    table([0.26, 0.26, 0.48], ['Strength', 'Your Genes', 'Use It'], s.strengths.map((r) => [r.label, r.genes, r.use]), { fills: [C.greenTint] });
  }
  if (s.good.length) {
    y += 10;
    heading('Your Good Genes', { color: C.green, iconId: icon.maintain, rule: true });
    for (const g of s.good) bullet([R(`${g.label}: `, 'bold'), R(g.text)]);
    y += 2;
    para([R('Good genes still need a good lifestyle. Protect them.', 'italic', 8.2)]);
    if (s.worth.length) { y += 2; para([R(`Worth knowing: ${cap(join(s.worth))}.`, 'regular', 7.2, C.grey)]); }
  }
  if (s.population.length) {
    y += 12;
    heading('Population Insights', { rule: true });
    table([0.36, 0.22, 0.16, 0.26], ['Condition', 'Population', 'You', 'Category'],
      s.population.map((r) => [r.name, r.pop, [R(r.you, 'bold')], '']),
      { fills: [C.soft], after: (ri, xs, top) => { const ic = s.population[ri].level === 2 ? icon.act : icon.watch; const lv = s.population[ri].level; if (ic) doc.image(ic, xs[3] + PAD, top + PAD + 0.5, 9.5, 9.5); doc.text(xs[3] + PAD + 14, top + PAD + 7.7, lv === 2 ? 'Act' : 'Watch', { size: 8.2, bold: true, color: lv === 2 ? C.red : C.amber }); } });
    const ex = s.population[0];
    const pct = Math.round((parseFloat(ex.you) - 1) * 100);
    para([R(`${ex.you} = ${pct}% above average risk. It does not mean you will get the condition.`, 'italic', 7.2, C.muted)]);
  }

  // ======== Long-term health and sign-off ========
  y += 12;
  if (y > M.bottom - 240) newPage();
  heading('Long-term Health', { rule: true });
  table([0.2, 0.8], ['Check', 'Discuss with your physician'], s.longTerm, { fills: [C.soft] });
  room(24);
  doc.rect(M.l, y, W, 16, { fill: C.soft });
  doc.rect(M.l, y, 2.4, 16, { fill: C.gold });
  doc.text(M.l + 8, y + 11, 'Annual health check, every year:', { size: 8.2, color: C.ink });
  doc.text(M.l + 8 + doc.width('Annual health check, every year:  ', 8.2), y + 11, 'AVOID – DELAY – REDUCE', { size: 8.2, bold: true, color: C.gold });
  y += 28;
  room(170);
  heading('Disclaimer', { rule: true });
  const dl = layout([R('For wellness guidance only, not a medical diagnosis. Consult your physician before changing medication, supplements or exercise. See your full MyDNAPedia report for details.', 'regular', 7.6)], W - 14);
  room(dl.length * 10 + 100);
  const dh = dl.length * 10 + 7;
  doc.rect(M.l, y, W, dh, { fill: C.soft });
  doc.rect(M.l, y, 2.4, dh, { fill: C.gold });
  drawLines(dl, M.l + 8, y + 2.5, 10, 7.6);
  y += dh + 20;
  doc.text(M.l + 6, y, 'Genetic Counsellor:', { size: 8.2, bold: true, color: C.ink });
  doc.text(M.l + W / 2, y, 'Signature & Date:', { size: 8.2, bold: true, color: C.ink });
  y += 24;
  doc.line(M.l + 6, y, M.l + 160, y, { color: C.grey, lineWidth: 0.5 });
  doc.line(M.l + W / 2, y, M.l + W / 2 + 154, y, { color: C.grey, lineWidth: 0.5 });
  y += 26;
  doc.text(M.l, y, 'MyDNAPedia Genetic Counselling Team', { size: 10, bold: 'serif', color: C.ink });
  doc.text(M.l, y + 12, 'info@mydnapedia.org  •  9311954311  •  mydnapedia.org', { size: 7, color: C.muted });

  // Footers on every page.
  const foot = `${s.name}  •  ${s.sampleId}  •  ${s.title}  •  Confidential`;
  for (const pg of doc.pages) { doc.page = pg; doc.text(doc.W / 2, 818, foot, { size: 6.4, color: '#888888', align: 'center' }); }
  return doc.save();
}

function fileName(s) {
  const who = s.name.split(' ').map((w) => w[0]).join('').replace(/[^A-Za-z]/g, '').toUpperCase() || 'Client';
  return `${s.sampleId || 'summary'}_${who}_Action_Summary.pdf`;
}

// Case (object or JSON text) -> { pdf, plan, name }.
function make(kase, opts = {}) {
  const k = typeof kase === 'string' ? JSON.parse(kase) : kase;
  const plan = build(k, opts);
  return { plan, pdf: render(plan), name: fileName(plan) };
}

module.exports = { build, render, make, shortName, fileName };
