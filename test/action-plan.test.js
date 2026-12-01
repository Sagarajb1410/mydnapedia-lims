const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ap = require('../src/action-plan');
const { readDocument } = require('../src/reports');

const FIX = path.join(__dirname, 'fixtures', 'action-plan');
const load = (name) => JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
const areas = (plan) => plan.rows.map((r) => r.key);

test('Fitness plan: sports layout, fitness areas only, checks fitted to the athlete', () => {
  const { plan, pdf, name } = ap.make(load('fitness'), { planDate: new Date('2026-12-01') });
  assert.equal(plan.product, 'MDP FITNESS');
  assert.equal(plan.who, 'ATHLETE DETAILS');
  assert.equal(name, 'MDP00020269911_RD_Action_Plan.pdf');
  assert.deepEqual(plan.details.map((d) => d[0]), ['Name Age Sex', 'Sport / role', 'Measured (counselling)', 'Plan date']);
  assert.equal(plan.details[3][1], '1st Dec 2026');
  // Areas in the template's order; no medicines, carrier or cancer rows in a Fitness plan.
  assert.deepEqual(areas(plan), ['heart', 'iron', 'b12', 'vitamins', 'bone', 'weight', 'lactose', 'fatigue', 'injury', 'habits', 'mind', 'sleep', 'detox']);
  const heart = plan.rows[0];
  assert.match(heart.genetic, /^Very likely to have hypertension — high risk; increased risk for Stroke/);
  assert.match(heart.genetic, /LDL, HDL, coronary heart disease/);
  assert.match(heart.history, /Family history of high blood pressure and diabetes/);
  assert.match(heart.advice, /3 consecutive readings exceed 120\/80/);
  // The counsellor's note lands in its area.
  assert.match(plan.rows.find((r) => r.key === 'iron').history, /drained after back-to-back match days/);
  assert.match(plan.rows.find((r) => r.key === 'fatigue').advice, /^High priority/);
  assert.match(plan.rows.find((r) => r.key === 'injury').advice, /^High priority/);
  assert.deepEqual(plan.baseline.map((r) => r.name), ['Blood pressure check (3 readings, correct cuff size)', 'Resting 12-lead ECG', 'Fasting lipid profile / HbA1c', 'Echocardiogram (baseline)']);
  assert.ok(plan.blood.some((r) => r.name === 'CBC + Ferritin' && /already advised/.test(r.guidance)));
  assert.ok(!plan.blood.some((r) => r.name === 'Vitamin B12 / Folate' && /already advised/.test(r.guidance)));
  assert.equal(plan.assessTitle, 'Bone, body and musculoskeletal');
  assert.ok(plan.assess.some((r) => r.name === 'Sports physiotherapy screen'));
  assert.ok(plan.assess.some((r) => r.name === 'Gait & footwear assessment'));
  assert.match(plan.consults, /Sports Nutritionist/);
  assert.doesNotMatch(plan.consults, /Clinical Nutritionist/);
  assert.match(plan.disclaimer, /high-intensity training/);

  // The LIMS's own reader can check it: our sample ID is there, it is all text.
  const doc = readDocument(pdf);
  const text = doc.pages.map((p) => p.text).join('\n');
  assert.ok(doc.pages.length >= 3 && doc.pages.length <= 6, `pages: ${doc.pages.length}`);
  for (const t of ['BASELINE HEALTH CHECK', 'MDP FITNESS', 'MDP00020269911', 'Recommended Consultations', 'Blood tests (fasting, one sample)']) assert.ok(text.replace(/\s+/g, ' ').includes(t), t);
  assert.ok(pdf.length < 400000, `size ${pdf.length}`);
});

test('360 Premium plan keeps its own areas: medicines, carrier, cancer screening', () => {
  const { plan } = ap.make(load('360'));
  assert.equal(plan.product, 'MDP 360 PREMIUM');
  assert.equal(plan.who, 'CLIENT DETAILS');
  for (const k of ['heart', 'sugar', 'lipids', 'weight', 'cancer', 'carrier', 'drugs']) assert.ok(areas(plan).includes(k), k);
  assert.ok(!areas(plan).includes('fatigue') || plan.rows.find((r) => r.key === 'fatigue').genetic.includes('motivation'));
  assert.match(plan.rows.find((r) => r.key === 'heart').advice, /^High priority — BP 134\/86/);
  assert.match(plan.rows.find((r) => r.key === 'drugs').genetic, /^Omeprazole: rapid metabolizer/);
  assert.ok(plan.assess.some((r) => r.name === 'Breast screening'));
  assert.ok(plan.assess.some((r) => r.name === 'Partner carrier screening'));
  assert.equal(plan.assessTitle, 'Screening and specialist checks');
  assert.match(plan.consults, /Psychologist/);
  assert.doesNotMatch(plan.consults, /Sports/);
  assert.doesNotMatch(plan.disclaimer, /high-intensity/);
});

test('Skin and Cardiac plans stay on their own subject', () => {
  const kase = (rows, tier) => ({ patient: { name: 'Test Dummy', sampleId: 'MDP00020269990', gender: 'Female', age: 30 }, clinical: { rows }, form: { life: { diet: 'Vegan', sun: 'High', sunscreen: 'No' } }, plan: { tier } });
  const skinRows = [
    { section: 'trait', name: 'Collagen Quality', level: 2 }, { section: 'trait', name: 'Sun burns', level: 2 }, { section: 'trait', name: 'Teenage Acne', level: 1 },
    { section: 'trait', name: 'Hair Loss', level: 1 }, { section: 'trait', name: 'Vitamin C', level: 1 }, { section: 'trait', name: 'Blood Pressure', level: 2 },
  ];
  const skin = ap.build(kase(skinRows, 'Skin Health'));
  assert.equal(skin.product, 'MDP SKIN HEALTH');
  assert.deepEqual(areas(skin), ['skinAgeing', 'sun', 'skinInflam', 'hair', 'skinNutrition', 'other']);
  assert.ok(!skin.baseline.length, 'no heart checks in a skin plan');
  assert.ok(skin.assess.some((r) => r.name === 'Sun-protection review'));

  const cardiac = ap.build(kase([
    { section: 'trait', name: 'Blood Pressure', level: 2 }, { section: 'disease', name: 'Atrial Fibrillation', level: 2 }, { section: 'trait', name: 'Low Density Cholesterol Levels (LDL)', level: 1 },
    { section: 'drug', name: 'Clopidogrel', level: 1, result: 'Intermediate metabolizer. Alternate therapy may be required.' }, { section: 'trait', name: 'Sun burns', level: 2 },
  ], 'Cardiac Health'), { test: 'MDP Cardiac Health' });
  assert.equal(cardiac.product, 'MDP CARDIAC HEALTH');
  assert.deepEqual(areas(cardiac), ['heart', 'rhythm', 'lipids', 'drugs', 'other']);
  assert.ok(cardiac.baseline.some((r) => r.name === '24-hour Holter monitor'));
  assert.equal(cardiac.assessTitle, 'Heart checks and monitoring');
});

test('No results: the plan asks for the report to be converted first', () => {
  assert.throws(() => ap.build({ patient: { name: 'A B' }, clinical: null, form: {} }), /Convert the partner report/);
});

test('Genetic column: flagged results first, normal ones listed briefly', () => {
  const t = ap.geneticText([
    { name: 'Coronary Heart Disease', level: 0 }, { name: 'Stroke', level: 2, section: 'disease', result: 'Increased risk for Stroke (1.41x population risk)' },
    { name: 'Blood Pressure', level: 2, result: 'Very likely to have hypertension' }, { name: 'Hypertrophic Cardiomyopathy', level: 0 }, { name: 'Long QT Interval', level: 0 },
  ]);
  assert.equal(t, 'Increased risk for Stroke (1.41x population risk); very likely to have hypertension — high risk. Coronary heart disease, HCM and long QT all normal.');
});

test('Made in the LIMS: from the converted case and the counselling form, then checked and stored', () => {
  const db_ = require('../src/db');
  const seed = require('../src/seed');
  const counselling = require('../src/counselling');
  const studio = require('../src/studio');
  const files = new Map();
  const store = { put(k, b) { files.set(k, Buffer.from(b)); return { key: k, sha256: require('node:crypto').createHash('sha256').update(b).digest('hex') }; }, get: (k) => files.get(k), exists: (k) => files.has(k) };
  const db = db_.open(':memory:');
  seed.demo(db, store);
  const user = (email) => db.get('SELECT u.*, a.type AS account_type FROM users u LEFT JOIN accounts a ON a.id = u.account_id WHERE u.email = ?', email);
  const counsellor = user('counsellor@demo.example');
  const s = db.get("SELECT * FROM samples WHERE status = 'REPORT_RELEASED' ORDER BY id LIMIT 1");
  db.run("UPDATE samples SET test_id = (SELECT id FROM tests WHERE code = 'MDPFIT') WHERE id = ?", s.id);
  const when = `${new Date(Date.now() + 2 * 86400000 + 5.5 * 3600000).toISOString().slice(0, 10)}T10:30`;
  counselling.schedule(db, counsellor, s.sample_id, { when, mode: 'Video call' });
  counselling.sessionOutcome(db, counsellor, s.sample_id, { outcome: 'done' });
  counselling.saveForm(db, counsellor, s.sample_id, {
    heightCm: '170', weightKg: '70', bp: '118/76', 'life.diet': 'Vegetarian', 'life.actType': 'Sports', 'life.sleepHours': '7-8', 'life.tobacco': 'Never', 'life.alcohol': 'Never',
    sport: 'Badminton — singles', injuries: 'Left shoulder strain, 2025', areaNotes: 'Iron: tired after long rallies', priorities: 'Iron check',
  }, { complete: true });
  // The case Report Centre saves when it converts the report (results only, no answers yet).
  const fit = load('fitness');
  const kase = { ...fit, patient: { name: '', sampleId: s.sample_id, gender: '', age: '' }, form: {} };
  const key = `studio/${s.sample_id}/case-1.json`;
  store.put(key, Buffer.from(JSON.stringify(kase)));
  db.run("INSERT INTO studio_docs (sample_pk, kind, file_key, file_name, mime, size, uploaded_by, uploaded_at) VALUES (?, 'case', ?, 'case.json', 'application/json', 10, ?, ?)", s.id, key, counsellor.id, new Date(Date.now() - 60000).toISOString());
  const merged = JSON.parse(studio.caseFor(db, store, counsellor, db.get('SELECT * FROM samples WHERE id = ?', s.id)));
  assert.equal(merged.form.sport, 'Badminton — singles');
  const t = db.get("SELECT * FROM tests WHERE code = 'MDPFIT'");
  const r = ap.make(merged, { test: t.name });
  assert.match(r.plan.rows.find((x) => x.key === 'iron').history, /tired after long rallies/i);
  const up = counselling.uploadPlan(db, store, counsellor, s.sample_id, { filename: r.name, type: 'application/pdf', data: r.pdf });
  assert.equal(up.check.ok, true, JSON.stringify(up.check));
  assert.equal(db.get('SELECT status FROM samples WHERE id = ?', s.id).status, 'ACTION_PLAN_DRAFTED');
});

test('Sample page: preview and make the plan from the Counselling card', async () => {
  const os = require('node:os');
  const db_ = require('../src/db');
  const storage = require('../src/storage');
  const seed = require('../src/seed');
  const counselling = require('../src/counselling');
  const { createApp } = require('../src/web/app');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lims-plan-'));
  const db = db_.open(':memory:');
  const store = storage.localAdapter(dir);
  seed.demo(db, store);
  const counsellor = db.get('SELECT * FROM users WHERE email = ?', 'counsellor@demo.example');
  const s = db.get("SELECT * FROM samples WHERE status = 'REPORT_RELEASED' ORDER BY id LIMIT 1");
  db.run("UPDATE samples SET test_id = (SELECT id FROM tests WHERE code = 'MDP360P') WHERE id = ?", s.id);
  counselling.schedule(db, counsellor, s.sample_id, { when: `${new Date(Date.now() + 2 * 86400000 + 5.5 * 3600000).toISOString().slice(0, 10)}T11:00`, mode: 'Video call' });
  counselling.sessionOutcome(db, counsellor, s.sample_id, { outcome: 'done' });
  counselling.saveForm(db, counsellor, s.sample_id, { heightCm: '160', weightKg: '68', bp: '134/86', 'life.diet': 'Eggetarian', 'life.actType': 'Walking', 'life.sleepHours': '5-6', 'life.tobacco': 'Never', 'life.alcohol': 'Occasional', priorities: 'Sugar check' }, { complete: true });
  const server = createApp({ db, storage: store }).server();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const res = await fetch(`${base}/login`, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'email=counsellor%40demo.example&password=test1234' });
    const cookie = res.headers.get('set-cookie').split(';')[0];
    const page = await (await fetch(`${base}/samples/${s.sample_id}`, { headers: { cookie } })).text();
    assert.match(page, /Preview the action plan/);
    assert.match(page, /action="\/samples\/[^"]+\/plan\/make"/);
    // No converted results yet: a clear message, not a broken file.
    const early = await fetch(`${base}/samples/${s.sample_id}/plan/preview`, { headers: { cookie }, redirect: 'manual' });
    assert.notEqual(early.headers.get('content-type'), 'application/pdf');
    // Report Centre saves the converted case.
    const key = `studio/${s.sample_id}/case-1.json`;
    store.put(key, Buffer.from(JSON.stringify({ ...load('360'), patient: { name: '', sampleId: s.sample_id }, form: {} })));
    db.run("INSERT INTO studio_docs (sample_pk, kind, file_key, file_name, mime, size, uploaded_by, uploaded_at) VALUES (?, 'case', ?, 'case.json', 'application/json', 10, ?, ?)", s.id, key, counsellor.id, new Date(Date.now() - 60000).toISOString());
    const pv = await fetch(`${base}/samples/${s.sample_id}/plan/preview`, { headers: { cookie } });
    assert.equal(pv.status, 200);
    assert.equal(pv.headers.get('content-type'), 'application/pdf');
    assert.equal((await pv.arrayBuffer()).byteLength > 20000, true);
    const made = await fetch(`${base}/samples/${s.sample_id}/plan/make`, { method: 'POST', headers: { cookie, 'Content-Type': 'application/x-www-form-urlencoded' }, body: '', redirect: 'manual' });
    assert.equal(made.status, 303);
    const plan = db.get('SELECT * FROM action_plans WHERE sample_pk = ?', s.id);
    assert.equal(plan.status, 'pending', plan.check_json);
    assert.match(plan.file_name, /_Action_Plan\.pdf$/);
  } finally { server.close(); }
});
