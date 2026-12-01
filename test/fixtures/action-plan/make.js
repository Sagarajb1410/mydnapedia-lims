// Dummy cases for the action plan (made-up people, results and answers).
// Row: [section, group, name, level 0/1/2, result text].
// Run: node test/fixtures/action-plan/make.js
const fs = require('node:fs');
const path = require('node:path');

const R = (section, group, list) => list.map(([name, level, result]) => ({ section, group, name, level, result: result || '' }));
const kase = (patient, form, rows, tier) => ({ app: 'mdp-report-studio-case', version: 1, patient, clinical: { rows, details: {} }, form, plan: { tier } });

// ---------- Fitness: a dummy footballer ----------
const fitness = kase(
  { name: 'Rohan Dummy', sampleId: 'MDP00020269911', gender: 'Male', age: 24, reportDate: '18-Nov-2026 11:20', contact: '90000 00011' },
  {
    heightCm: '178', weightKg: '72', waist: '81', bp: '', hr: '58',
    sport: 'Football — central midfielder; right-footed, plays for a district club',
    life: {
      diet: 'Eggetarian', dietNotes: 'About 8 eggs a week, paneer and dal daily; fruit once a day; switched to soy milk', dairy: 'Occasional', dairyBloat: 'Yes', fat: 'Low',
      actType: 'Sports', actFreq: '5-6', actIntensity: 'High', sleepHours: '7-8', sleepQuality: 'Good', chronotype: 'Evening person', sun: 'High', sunscreen: 'No',
      tobacco: 'Never', alcohol: 'Never', caffeine: '1-2', caffeineSymptoms: 'None', stress: 'Moderate', coping: 'Social support',
    },
    symptoms: 'Legs feel heavy in the last 20 minutes of a match. No chest pain, fainting or palpitations.',
    injuries: 'Right ankle sprain (Grade 2, March 2026, 4 weeks out); recurring left knee pain after long sessions',
    conditions: [], family: ['hypertension', 'diabetes'], familyNote: 'Father on BP tablets since 45',
    medications: 'Whey protein after training',
    investigations: '',
    areaNotes: 'Iron: feels drained after back-to-back match days\nMind: learns set pieces best from match video; gets nervous before big games but talks to the coach',
    priorities: 'Iron & B12: CBC, ferritin and B12 this week; eggs and greens daily\nKnees & ankles: Physio-led strength work 3 times a week before the season\nBP: Home readings twice a week for a month, then show your doctor',
    changes: 'Match-day food | Skips breakfast on match days | Banana, curd and poha 2-3 hours before kick-off',
    healthChecks: 'CBC + ferritin\nVitamin D',
    consults: ['physician', 'dietitian'],
  },
  [
    ...R('trait', 'Sports, Exercise and Recovery', [
      ['Muscle Performance', 0, 'Greater proportion of slow-twitch muscle fibers. Enhanced performance in endurance-based sports.'],
      ['VO2 Max', 0, 'You may have a normal VO2 max potential.'],
      ['Muscle Fatigue', 2, 'Susceptible to early muscle fatigue'],
      ['Exercise time', 1, 'You maybe slightly susceptible to higher muscle fatigue, morning exercise may reduce strain.'],
      ['Motivation to Exercise', 0, 'Normal motivation to exercise'],
      ['Sleep Duration', 0, 'Likely to have normal sleep duration'], ['Sleep Depth', 1, 'Less likely to have deep sleep'],
      ['Detox Capacity', 2, 'Very likely to have reduced detox capacity'],
    ]),
    ...R('trait', 'Injury risk and Inflammation', [
      ['Sports Injury - Anterior Cruciate Ligament (ACL) rupture', 1, 'Slightly increased likelihood for ACL injury'],
      ['Disc Degeneration', 0, 'Typical risk for disc degeneration'],
      ['Achilles Tendinopathy', 0, 'Typical risk'],
    ]),
    ...R('trait', 'Micro Nutrients', [['Iron', 2, 'Very likely needs a higher intake of Iron'], ['Vitamin B12', 1, 'Likely needs a higher intake of Vitamin B12'], ['Vitamin B9', 0], ['Vitamin D', 1, 'Likely needs a higher intake of Vitamin D'], ['Vitamin C', 0], ['Vitamin A', 0], ['Magnesium', 1, 'Likely needs more Magnesium'], ['Calcium', 0]]),
    ...R('trait', 'Weight Management', [['Obesity', 0, 'Typical tendency to gain weight'], ['Weight Loss', 1, 'Slightly increased risk for rebound weight gain'], ['Protein Requirement', 0, 'Very likely to have higher protein requirement'], ['Dietary Fat Sensitivity', 0], ['Carbohydrate Sensitivity', 1, 'Slightly increased carbohydrate sensitivity']]),
    ...R('trait', 'Mental Fitness', [['Memory', 0, 'Likely to have good memory'], ['Learning Capacity', 1, 'Likely to be slightly less effective at feedback-based learning'], ['Resilience', 1, 'Increased vulnerability to stress'], ['Caffeine Addiction', 0], ['Nicotine Addiction', 1, 'Likely to be addicted to nicotine'], ['Alcohol Addiction', 0], ['Circadian rhythm', 1, 'Slight tendency toward a delayed circadian rhythm']]),
    ...R('trait', 'Health Monitor', [['Bone Mineral Density', 1, 'Likely to have low Bone Mineral Density'], ['Low Density Cholesterol Levels (LDL)', 0], ['High Density Cholesterol Levels (HDL)', 0], ['Blood Pressure', 2, 'Very likely to have hypertension']]),
    ...R('trait', 'Allergies and Sensitivities', [['Peanut Allergy', 0], ['Lactose Intolerance', 2, 'Very likely to be intolerant to lactose-containing foods like dairy products']]),
    ...R('disease', 'Cardiac Health', [['Coronary Heart Disease', 0], ['Hypertrophic Cardiomyopathy', 0], ['Sudden Cardiac Arrest', 0], ['Atrial Fibrillation', 0], ['Long QT Interval', 0], ['Stroke', 1, 'Increased risk for Stroke (1.22x population risk; population 3 in 100)'], ['Type 2 Diabetes', 1, 'Slightly increased risk for insulin resistance / Type 2 Diabetes (1.12x population risk; population 8 in 100)']]),
  ],
  'Fitness',
);

// ---------- 360 Premium: a dummy office worker ----------
const p360 = kase(
  { name: 'Meera Dummy', sampleId: 'MDP00020269903', gender: 'Female', age: 41, reportDate: '05-Nov-2026 16:05', contact: '90000 00003' },
  {
    heightCm: '160', weightKg: '68', waist: '86', bp: '134/86', hr: '78',
    sport: 'Software team lead; desk-based, long screen hours',
    life: {
      diet: 'Eggetarian', dietNotes: 'Rice twice a day; sweets 3-4 times a week; little fruit', dairy: 'Daily', dairyBloat: 'No', fat: 'Moderate',
      actType: 'Walking', actFreq: '1-2', actIntensity: 'Low', sleepHours: '5-6', sleepQuality: 'Fair', chronotype: 'Evening person', sun: 'Minimal', sunscreen: 'No',
      tobacco: 'Never', alcohol: 'Occasional', alcoholUnits: '1-3', binge: 'No', caffeine: '3-4', caffeineSymptoms: 'Acid reflux', stress: 'High', coping: 'None',
    },
    symptoms: 'Tired by mid-afternoon; occasional headaches at work',
    injuries: '',
    conditions: ['gastric', 'migraine'], family: ['diabetes', 'heart', 'thyroid'], familyNote: 'Mother has Type 2 diabetes; father had a heart attack at 58',
    medications: 'Pantoprazole when needed',
    investigations: '',
    areaNotes: 'Sleep: works late on calls with the US team, often in bed after 1 am',
    priorities: 'Sugar & lipids: HbA1c and fasting lipid profile this month\nWeight: Lose 4 kg in 6 months; waist under 80 cm\nSleep: In bed by 11:30 pm on 5 nights a week',
    healthChecks: 'HbA1c and lipid profile\nThyroid',
    consults: ['physician', 'dietitian'],
  },
  [
    ...R('trait', 'Longevity Essentials', [['Healthy Aging', 0, 'Very likely to have better health, leading to a longer life span'], ['Osteoporosis', 1, 'Slightly increased risk for osteoporosis']]),
    ...R('trait', 'Nutrition', [['Vitamin D', 2, 'Very likely needs a higher intake of Vitamin D'], ['Vitamin C', 0], ['Vitamin B6', 0], ['Vitamin B9', 1], ['Vitamin B12', 1], ['Healthy Fats (PUFA)', 1, 'Likely to need more omega-3 healthy fats']]),
    ...R('trait', 'Skin and Hair', [['Eyebrow Thickness', 0], ['Teenage Acne', 0], ['Sun burns', 1, 'Slightly increased tendency to sunburn'], ['Tanning', 0], ['Freckling', 0]]),
    ...R('trait', 'Lifestyle', [['Sleep Duration', 0], ['Sleep Depth', 1, 'Less likely to have deep sleep'], ['Nicotine Addiction', 0], ['Alcohol Addiction', 0], ['Caffeine Addiction', 1, 'Likely to be addicted to caffeine'], ['Obesity', 2, 'Very likely to become obese'], ['Detox Capacity', 0], ['Dietary Fat Sensitivity', 1, 'Likely to gain weight quickly on a high-fat diet']]),
    ...R('trait', 'Behavioural', [['Resilience (Personality)', 1, 'Increased vulnerability to stress'], ['Learning Capacity', 0], ['Memory', 0]]),
    ...R('trait', 'Cardiovascular', [['Low Density Cholesterol (LDL)', 2, 'Very likely to have high LDL cholesterol'], ['High Density Cholesterol (HDL)', 1, 'Likely to have low HDL cholesterol'], ['Homocysteine levels', 0], ['Blood Pressure', 1, 'Likely to have high blood pressure'], ['Triglycerides', 1, 'Likely to have raised triglycerides']]),
    ...R('trait', 'Food Allergies', [['Peanut Allergy', 0], ['Lactose Intolerance', 0]]),
    ...R('trait', 'Micro Nutrients', [['Zinc levels', 0], ['Magnesium', 0], ['Iron', 2, 'Very likely needs a higher intake of Iron'], ['Iron Overload', 0]]),
    ...R('trait', 'Sports', [['Motivation to Exercise', 1, 'Slightly lower motivation to exercise'], ['VO2 Max', 0], ['Muscle Performance', 0], ['Bone Mineral Density', 0]]),
    ...R('disease', 'Cardiovascular Diseases', [['Atrial Fibrillation', 0], ['Coronary Heart Disease', 1], ['Stroke', 0], ['Long QT', 0], ['Hypertrophic Cardiomyopathy', 0], ['Venous Thromboembolism', 0], ['Sudden Cardiac Arrest', 0]]),
    ...R('disease', 'Endocrine', [['Type 1 Diabetes', 0], ['Type 2 Diabetes', 2, 'Increased risk for Type 2 Diabetes (1.64x population risk; population 8 in 100)'], ['Hypothyroidism', 1]]),
    ...R('disease', 'Cancer', [['Colorectal cancer', 0], ['Lung Cancer', 0], ['Breast Cancer', 1, 'Slightly increased risk for breast cancer (1.18x population risk; population 1 in 28 women)'], ['Melanoma', 0], ['Thyroid Cancer', 0], ['Pancreatic Cancer', 0]]),
    ...R('disease', 'Liver, Gastro and Renal', [['Celiac Disease', 0], ['Chronic Kidney Disease', 0], ["Crohn's Disease", 0], ['Gallstones', 1, 'Slightly increased risk for gallstones']]),
    ...R('disease', 'Neuro and Psychiatry', [["Parkinson's", 0], ["Alzheimer's", 0], ['Migraine', 1, 'Slightly increased risk for migraine'], ['Restless Legs Syndrome', 0]]),
    ...R('disease', 'Inflammatory', [['Rheumatoid Arthritis', 0], ['Asthma', 0], ['Systemic Lupus Erythematosus', 0]]),
    ...R('disease', 'Eyes, Skin and Hair', [['Age Related Macular Degeneration', 0], ['Psoriasis', 0], ['Vitiligo', 0]]),
    ...R('carrier', 'Carrier Status', [['Glucose-6-Phosphate (G6PD) Deficiency', 0], ['Beta Thalassemia', 1, 'Carrier of one beta thalassemia variant'], ['Cystic Fibrosis', 0]]),
    ...R('drug', '', [['Clopidogrel', 0, 'Normal metabolizer'], ['Warfarin', 1, 'Increased risk for drug-induced bleeding. Lower dose may be required.'], ['Simvastatin', 1, 'Increased risk of statin-related muscle pain'], ['Omeprazole', 2, 'Rapid metabolizer. Reduced response at standard doses.'], ['Codeine', 0], ['Metformin', 0]]),
  ],
  '360 Premium',
);

const out = __dirname;
for (const [name, c] of [['fitness', fitness], ['360', p360]]) fs.writeFileSync(path.join(out, `${name}.json`), `${JSON.stringify(c, null, 1)}\n`);
