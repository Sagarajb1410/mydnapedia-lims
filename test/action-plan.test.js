const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ap = require('../src/action-plan');
const { readDocument } = require('../src/reports');

const FIX = path.join(__dirname, 'fixtures', 'action-plan');
const load = (name) => JSON.parse(fs.readFileSync(path.join(FIX, `${name}.json`), 'utf8'));
const keys = (rows) => rows.map((r) => r.key);

test('Fitness summary: the Word layout, fitness areas only, fitted to the athlete', () => {
  const { plan, pdf, name } = ap.make(load('fitness'), { test: 'MDP Fitness', planDate: new Date('2026-12-01') });
  assert.equal(plan.title, 'Summarised Actionable Fitness Report');
  assert.equal(name, 'MDP00020269911_RD_Action_Summary.pdf');
  assert.deepEqual(plan.details.map((d) => [d[0], d[2]]), [['Name', 'MDP No.'], ['Age / Gender', 'Report'], ['Sport', 'Height / Weight'], ['Report Date', 'Summary Prepared'], ['Prepared By', 'Contact No.']]);
  assert.equal(plan.details[3][1], '18 Nov 2026');
  assert.equal(plan.details[3][3], '01 Dec 2026');
  assert.equal(plan.details[4][3], '', 'dummy has no contact number');
  // Dashboard counts every result once.
  assert.equal(plan.counts.act + plan.counts.watch + plan.counts.maintain, plan.total);
  // The counsellor's three priorities, with their labels.
  assert.deepEqual(plan.firstActions.map((a) => a.label), ['Iron & B12', 'Knees & ankles', 'BP']);
  assert.match(plan.urgent, /^get your BP checked now/);
  // The counsellor's own change line comes first, the rest from the form.
  assert.deepEqual(plan.changes[0], ['Match-day food', 'Skips breakfast on match days', 'Banana, curd and poha 2-3 hours before kick-off']);
  assert.ok(plan.changes.some((r) => r[0] === 'Milk & dairy' && /soy milk/.test(r[1])));
  assert.ok(plan.changes.some((r) => r[0] === 'Training fatigue' && /drained/.test(r[1])));
  // No medicines, carrier or cancer areas in a Fitness summary.
  for (const k of ['drugs', 'carrier', 'cancer']) assert.ok(!keys([...plan.act, ...plan.watch]).includes(k), k);
  assert.ok(keys(plan.act).includes('heart'));
  assert.match(plan.act.find((r) => r.key === 'heart').risk, /family history/);
  assert.match(plan.act.find((r) => r.key === 'lactose').risk, /confirmed/);
  assert.equal(plan.watch.find((r) => r.key === 'heart').risk, '1.22× population + family history');
  assert.deepEqual(plan.population.map((r) => [r.name, r.pop, r.you]), [['Stroke', '3 in 100', '1.22×'], ['Type 2 Diabetes', '8 in 100', '1.12×']]);
  assert.ok(plan.strengths.length >= 2);
  const refs = plan.longTerm.find((r) => r[0] === 'Referrals')[1];
  assert.match(refs, /Sports nutritionist/);
  assert.match(refs, /Physio \(right ankle sprain\)/);
  assert.doesNotMatch(refs, /Clinical nutritionist/);

  // The LIMS's own reader can check it: our sample ID is there, it is all text.
  const doc = readDocument(pdf);
  const text = doc.pages.map((p) => p.text).join('\n').replace(/\s+/g, ' ');
  assert.ok(doc.pages.length >= 3 && doc.pages.length <= 5, `pages: ${doc.pages.length}`);
  for (const t of ['Summarised Actionable Fitness Report', 'MDP00020269911', 'Dashboard', 'Your Agreed First 3 Actions', 'What Should You Change From Here Onwards?', 'ACT NOW', 'Know Your Strengths', 'Population Insights', 'Long-term Health']) assert.ok(text.includes(t), t);
  assert.ok(pdf.length < 400000, `size ${pdf.length}`);
});

test('360 Premium summary keeps its own areas: medicines, carrier, cancer screening', () => {
  const { plan } = ap.make(load('360'), { test: 'MDP 360 Premium' });
  assert.equal(plan.title, 'MDP 360 Premium Summarised Actionable Report');
  assert.equal(plan.details[2][0], 'Occupation');
  for (const k of ['sugar', 'lipids', 'weight', 'drugs']) assert.ok(keys(plan.act).includes(k), k);
  for (const k of ['cancer', 'carrier']) assert.ok(keys(plan.watch).includes(k), k);
  assert.equal(plan.act.find((r) => r.key === 'sugar').risk, '1.64× population + family history');
  assert.match(plan.urgent, /134\/86/);
  const lt = Object.fromEntries(plan.longTerm);
  assert.match(lt['Scans & screening'], /Mammogram/);
  assert.match(lt['Scans & screening'], /Partner carrier test/);
  assert.match(lt.Referrals, /Psychologist/);
  assert.doesNotMatch(lt.Referrals, /Sports/);
});

test('Skin and Cardiac summaries stay on their own subject', () => {
  const kase = (rows, tier) => ({ patient: { name: 'Test Dummy', sampleId: 'MDP00020269990', gender: 'Female', age: 30 }, clinical: { rows }, form: { life: { diet: 'Vegan', sun: 'High', sunscreen: 'No' } }, plan: { tier } });
  const skin = ap.build(kase([
    { section: 'trait', name: 'Collagen Quality', level: 2 }, { section: 'trait', name: 'Sun burns', level: 2 }, { section: 'trait', name: 'Teenage Acne', level: 1 },
    { section: 'trait', name: 'Hair Loss', level: 1 }, { section: 'trait', name: 'Vitamin C', level: 1 }, { section: 'trait', name: 'Blood Pressure', level: 2 },
  ], 'Skin Health'));
  assert.equal(skin.title, 'MDP Skin Health Summarised Actionable Report');
  assert.ok(!keys([...skin.act, ...skin.watch]).includes('heart'), 'no heart area in a skin summary');
  assert.ok(!skin.longTerm.some((r) => r[0] === 'Now'), 'no heart checks in a skin summary');
  assert.ok(skin.changes.some((r) => r[0] === 'Sun protection'));
  assert.equal(skin.urgent, '');

  const cardiac = ap.build(kase([
    { section: 'trait', name: 'Blood Pressure', level: 2 }, { section: 'disease', name: 'Atrial Fibrillation', level: 2 }, { section: 'trait', name: 'Low Density Cholesterol Levels (LDL)', level: 1 },
    { section: 'drug', name: 'Clopidogrel', level: 1, result: 'Intermediate metabolizer. Alternate therapy may be required.' }, { section: 'trait', name: 'Sun burns', level: 2 },
  ], 'Cardiac Health'), { test: 'MDP Cardiac Health' });
  assert.equal(cardiac.product, 'MDP Cardiac Health');
  assert.deepEqual(keys(cardiac.act), ['heart', 'rhythm', 'other']);
  assert.match(Object.fromEntries(cardiac.longTerm).Now, /Holter/);
  assert.match(Object.fromEntries(cardiac.longTerm).Referrals, /Cardiologist/);
});

test('No results: the summary asks for the report to be converted first', () => {
  assert.throws(() => ap.build({ patient: { name: 'A B' }, clinical: null, form: {} }), /Convert the partner report/);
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
  assert.ok(r.plan.changes.some((x) => x[0] === 'Training fatigue' && /tired after long rallies/i.test(x[1])), JSON.stringify(r.plan.changes));
  assert.equal(r.plan.firstActions[0].text, 'Iron check');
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
    assert.match(plan.file_name, /_Action_Summary\.pdf$/);
  } finally { server.close(); }
});

test('Blank counselling form: one per test, same questions as the LIMS form', () => {
  const fp = require('../src/counselling-form-print');
  const { FIELDS } = require('../src/counselling-form');
  const text = (pdf) => readDocument(pdf).pages.map((p) => p.text).join('\n').replace(/\s+/g, ' ');
  const fit = text(fp.render('MDP Fitness'));
  const p360 = text(fp.render('MDP 360 Premium', { name: 'Meera Dummy', sampleId: 'MDP00020269903' }));
  assert.ok(/Counselling Form\W+MDP Fitness/.test(fit) && fit.includes('Sport, position and level') && fit.includes('Off-season'));
  assert.ok(/Counselling Form\W+MDP 360 Premium/.test(p360) && p360.includes('Occupation and work pattern') && !p360.includes('Off-season'));
  assert.ok(p360.includes('MDP00020269903') && p360.includes('Meera Dummy'));
  for (const f of FIELDS.filter((x) => x.type === 'select')) assert.ok(fit.includes(f.label), f.label);
});
