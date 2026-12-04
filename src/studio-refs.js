// Every converted report must end with a References section that cites the
// research behind its genetic markers (user's decision, 3 Dec 2026).
//
// Before serving the Report Centre tool, the LIMS changes it so that:
//  1. the Methodology pages are always printed in our own type (the tool's
//     "keep" or "leave out" choices for that page no longer apply), and are
//     added before the Legal pages when the partner's report has no
//     Methodology page;
//  2. a "# References" section is built for each report and added to the end
//     of the Methodology text. It lists the general sources, then the papers
//     for each trait, disease or drug that the report mentions, grouped by
//     section and numbered. A References section typed into the tool's
//     settings is replaced, so it is never printed twice;
//  3. Methodology text longer than a page is laid out properly: pages after
//     the first start below the logo (as the Legal pages do), a heading that
//     would start low on a page moves to the next page, and a bold subheading
//     is never left alone at the bottom of a page.
// The release check (reports.js) blocks a report without the section.
//
// Every citation below was looked up on PubMed (or the publisher, for a DOI)
// on 3 Dec 2026. Add only papers you have looked up yourself. Never invent a
// citation, and never name the partner lab here.
//
// The tool is minified, so the pieces are found by shape, in both copies (main
// and Skin Health). If any piece is missing, nothing is changed and the
// release check will say the References section is missing.

// [section, what in the report brings it in (regular expression, case is
// ignored), citation]. A null pattern means always.
const REFS = [
  ['Genetic databases and guidelines used across the report', null, 'Buniello A, et al. The NHGRI-EBI GWAS Catalog of published genome-wide association studies, targeted arrays and summary statistics 2019. Nucleic Acids Res. 2019. PMID: 30445434'],
  ['Genetic databases and guidelines used across the report', null, 'Whirl-Carrillo M, et al. Pharmacogenomics knowledge for personalized medicine. Clin Pharmacol Ther. 2012. PMID: 22992668'],

  ['Longevity essentials', 'telomere', 'Codd V, et al. Identification of seven loci affecting mean telomere length and their association with disease. Nat Genet. 2013. DOI: 10.1038/ng.2528'],
  ['Longevity essentials', 'osteoporosis|\\besr1\\b', 'Ioannidis JPA, et al. Differential genetic effects of ESR1 gene polymorphisms on osteoporosis outcomes. JAMA. 2004. PMID: 15523071'],

  ['Nutrition and micronutrients', 'vitamin d\\b|\\bvdbp\\b', 'Ahn J, et al. Genome-wide association study of circulating vitamin D levels. Hum Mol Genet. 2010. PMID: 20418485'],
  ['Nutrition and micronutrients', 'vitamin a\\b|bcmo1|beta-carotene', 'Leung WC, et al. Two common single nucleotide polymorphisms in the gene encoding beta-carotene 15,15\'-monoxygenase alter beta-carotene metabolism in female volunteers. FASEB J. 2009. PMID: 19103647'],
  ['Nutrition and micronutrients', 'vitamin b6|vitamin b9|folate|homocysteine', 'Tanaka T, et al. Genome-wide association study of vitamin B6, vitamin B12, folate, and homocysteine blood concentrations. Am J Hum Genet. 2009. PMID: 19303062'],
  ['Nutrition and micronutrients', 'vitamin b12|\\bfut2\\b', 'Hazra A, et al. Common variants of FUT2 are associated with plasma vitamin B12 levels. Nat Genet. 2008. PMID: 18776911'],
  ['Nutrition and micronutrients', '\\biron\\b|tmprss6', 'Benyamin B, et al. Common variants in TMPRSS6 are associated with iron status and erythrocyte volume. Nat Genet. 2009. PMID: 19820699'],
  ['Nutrition and micronutrients', 'magnesium', 'Meyer TE, et al. Genome-wide association studies of serum magnesium, potassium, and sodium concentrations identify six loci influencing serum magnesium levels. PLoS Genet. 2010. PMID: 20700443'],
  ['Nutrition and micronutrients', 'calcium|\\bcasr\\b', 'O\'Seaghdha CM, et al. Common variants in the calcium-sensing receptor gene are associated with total serum calcium levels. Hum Mol Genet. 2010. PMID: 20705733'],
  ['Nutrition and micronutrients', '\\bzinc\\b', 'Evans DM, et al. Genome-wide association study identifies loci affecting blood copper, selenium and zinc. Hum Mol Genet. 2013. PMID: 23720494'],
  ['Nutrition and micronutrients', 'lactose|\\bmcm6\\b', 'Enattah NS, et al. Identification of a variant associated with adult-type hypolactasia. Nat Genet. 2002. DOI: 10.1038/ng826'],

  ['Skin and hair', 'sun ?burn|tanning|freckl|pigment|hair colou?r', 'Han J, et al. A genome-wide association study identifies novel alleles associated with hair color and skin pigmentation. PLoS Genet. 2008. PMID: 18483556'],

  ['Fitness, injury and recovery', 'muscle performance|sprint|power athlet|\\bactn3\\b', 'MacArthur DG, North KN. ACTN3: a genetic influence on muscle function and athletic performance. Exerc Sport Sci Rev. 2007. PMID: 17211191'],
  ['Fitness, injury and recovery', 'cruciate|\\bacl\\b|col5a1', 'Posthumus M, et al. The COL5A1 gene is associated with increased risk of anterior cruciate ligament ruptures in female participants. Am J Sports Med. 2009. PMID: 19654427'],
  ['Fitness, injury and recovery', 'disc degeneration|intervertebral|\\bil-?6\\b', 'Genetic variations in IL6 associate with intervertebral disc disease characterized by sciatica. PMID: 15733644'],
  ['Fitness, injury and recovery', 'detox|\\bsod2\\b|superoxide', 'The Ala16Val MnSOD gene polymorphism modulates oxidative response to exercise. PMID: 23219743'],

  ['Lifestyle and behaviour', 'caffeine|cyp1a2', 'Cornelis MC, et al. Genome-wide meta-analysis identifies regions on 7p21 (AHR) and 15q24 (CYP1A2) as determinants of habitual caffeine consumption. PLoS Genet. 2011. PMID: 21490707'],
  ['Lifestyle and behaviour', 'appetite|eating behaviou?r|satiety|\\bfto\\b', 'Frayling TM, et al. A common variant in the FTO gene is associated with body mass index and predisposes to childhood and adult obesity. Science. 2007. PMID: 17434869'],
  ['Lifestyle and behaviour', 'obesity|\\bmc4r\\b', 'Loos RJF, et al. Common variants near MC4R are associated with fat mass, weight and risk of obesity. Nat Genet. 2008. PMID: 18454148'],
  ['Lifestyle and behaviour', 'focus|planning|\\bcomt\\b', 'Egan MF, et al. Effect of COMT Val108/158 Met genotype on frontal lobe function and risk for schizophrenia. Proc Natl Acad Sci USA. 2001. PMID: 11381111'],
  ['Lifestyle and behaviour', 'anxiety|memory|\\bbdnf\\b', 'Hariri AR, et al. Brain-derived neurotrophic factor val66met polymorphism affects human memory-related hippocampal activity and predicts memory performance. J Neurosci. 2003. PMID: 12890761'],
  ['Lifestyle and behaviour', 'emotion awareness|cacna1c', 'Bigos KL, et al. Genetic variation in CACNA1C affects brain circuitries related to mental illness. Arch Gen Psychiatry. 2010. PMID: 20819988'],
  ['Lifestyle and behaviour', 'learning from errors|feedback-based learning|error learning|\\bdrd2\\b|ankk1', 'Dopamine DRD2 polymorphism alters reversal learning and associated neural activity. PMID: 19321766'],
  ['Lifestyle and behaviour', 'alcohol|\\boprm1\\b', 'Ethnic-specific meta-analyses of association between the OPRM1 A118G polymorphism and alcohol dependence among Asians and Caucasians. PMID: 22071118'],

  ['Health markers', '\\bpsa\\b|prostate|\\bmsmb\\b', 'Eeles RA, et al. Multiple newly identified loci associated with prostate cancer susceptibility. Nat Genet. 2008. PMID: 18264097'],
  ['Health markers', 'cholesterol|triglyceride|\\bldl\\b|\\bhdl\\b|lipid', 'Willer CJ, et al. Discovery and refinement of loci associated with lipid levels. Nat Genet. 2013. PMID: 24097068'],
  ['Health markers', 'blood pressure|hypertension|\\bfgf5\\b', 'International Consortium for Blood Pressure Genome-Wide Association Studies. Genetic variants in novel pathways influence blood pressure and cardiovascular disease risk. Nature. 2011. PMID: 21909115'],

  ['Allergies and sensitivities', 'peanut', 'Hong X, et al. Genome-wide association study identifies peanut allergy-specific loci and evidence of epigenetic mediation in US children. Nat Commun. 2015. PMID: 25710614'],

  ['Heart and circulation', 'atrial fibrillation', 'Ellinor PT, et al. Meta-analysis identifies six new susceptibility loci for atrial fibrillation. Nat Genet. 2012. PMID: 22544366'],
  ['Heart and circulation', 'coronary', 'Samani NJ, et al. Genomewide association analysis of coronary artery disease. N Engl J Med. 2007. PMID: 17634449'],
  ['Heart and circulation', '\\bstroke\\b', 'Ikram MA, et al. Genomewide association studies of stroke. N Engl J Med. 2009. PMID: 19369658'],
  ['Heart and circulation', 'long qt|\\bqt interval|nos1ap', 'Arking DE, et al. A common genetic variant in the NOS1 regulator NOS1AP modulates cardiac repolarization. Nat Genet. 2006. PMID: 16648850'],

  ['Metabolic health', 'type 2 diabetes|\\bt2d\\b|insulin resistance|tcf7l2', 'Grant SFA, et al. Variant of transcription factor 7-like 2 (TCF7L2) gene confers risk of type 2 diabetes. Nat Genet. 2006. PMID: 16415884'],

  ['Cancer', 'pancreatic cancer', 'Petersen GM, et al. A genome-wide association study identifies pancreatic cancer susceptibility loci on chromosomes 13q22.1, 1q32.1 and 5p15.33. Nat Genet. 2010. PMID: 20101243'],
  ['Cancer', 'bladder cancer', 'Rothman N, et al. A multi-stage genome-wide association study of bladder cancer identifies multiple susceptibility loci. Nat Genet. 2010. PMID: 20972438'],
  ['Cancer', 'lymphocytic leuka?emia', 'Berndt SI, et al. Genome-wide association study identifies multiple risk loci for chronic lymphocytic leukemia. Nat Genet. 2013. PMID: 23770605'],
  ['Cancer', 'testicular', 'Kanetsky PA, et al. A genome-wide association study of testicular germ cell tumor. Nat Genet. 2009. PMID: 19483681'],
  ['Cancer', 'testicular', 'Rapley EA, et al. Common variation in KITLG and at 5q31.3 predisposes to testicular germ cell cancer. Nat Genet. 2009. PMID: 19483682'],

  ['Brain and nervous system', 'parkinson', 'Simón-Sánchez J, et al. Genome-wide association study reveals genetic risk underlying Parkinson\'s disease. Nat Genet. 2009. PMID: 19915575'],
  ['Brain and nervous system', 'schizophrenia', 'Schizophrenia Working Group of the Psychiatric Genomics Consortium. Biological insights from 108 schizophrenia-associated genetic loci. Nature. 2014. PMID: 25056061'],
  ['Brain and nervous system', 'alzheimer', 'Jansen IE, et al. Genome-wide meta-analysis identifies new loci and functional pathways influencing Alzheimer\'s disease risk. Nat Genet. 2019. PMID: 30617256'],
  ['Brain and nervous system', 'migraine', 'Anttila V, et al. Genome-wide meta-analysis identifies new susceptibility loci for migraine. Nat Genet. 2013. PMID: 23793025'],

  ['Immune system, joints and skin conditions', 'ankylosing spondylitis', 'Evans DM, et al. Interaction between ERAP1 and HLA-B27 in ankylosing spondylitis implicates peptide handling in the mechanism for HLA-B27 in disease susceptibility. Nat Genet. 2011. PMID: 21743469'],
  ['Immune system, joints and skin conditions', 'rheumatoid arthritis', 'Eyre S, et al. High-density genetic mapping identifies new susceptibility loci for rheumatoid arthritis. Nat Genet. 2012. PMID: 23143596'],
  ['Immune system, joints and skin conditions', 'atopic dermatitis|eczema', 'Paternoster L, et al. Multi-ancestry genome-wide association study of 21,000 cases and 95,000 controls identifies new risk loci for atopic dermatitis. Nat Genet. 2015. PMID: 26482879'],
  ['Immune system, joints and skin conditions', 'psoriasis', 'Tsoi LC, et al. Identification of 15 new psoriasis susceptibility loci highlights the role of innate immunity. Nat Genet. 2012. PMID: 23143594'],

  ['Carrier status', '\\bg6pd\\b', 'Gammal RS, et al. Expanded Clinical Pharmacogenetics Implementation Consortium guideline for medication use in the context of G6PD genotype. Clin Pharmacol Ther. 2023. PMID: 36049896'],

  ['Drug response', 'clopidogrel|prasugrel|ticagrelor', 'Lee CR, et al. Clinical Pharmacogenetics Implementation Consortium guideline for CYP2C19 genotype and clopidogrel therapy: 2022 update. Clin Pharmacol Ther. 2022. PMID: 35034351'],
  ['Drug response', 'omeprazole|pantoprazole|lansoprazole|proton pump', 'Lima JJ, et al. Clinical Pharmacogenetics Implementation Consortium (CPIC) guideline for CYP2C19 and proton pump inhibitor dosing. Clin Pharmacol Ther. 2021. PMID: 32770672'],
  ['Drug response', 'thiopurine|azathioprine|mercaptopurine|\\btpmt\\b|nudt15', 'Relling MV, et al. Clinical Pharmacogenetics Implementation Consortium guideline for thiopurine dosing based on TPMT and NUDT15 genotypes: 2018 update. Clin Pharmacol Ther. 2019. PMID: 30447069'],
  ['Drug response', 'metformin', 'GoDARTS and UKPDS Diabetes Pharmacogenetics Study Group, et al. Common variants near ATM are associated with glycemic response to metformin in type 2 diabetes. Nat Genet. 2011. PMID: 21186350'],
  ['Drug response', 'voriconazole', 'Moriyama B, et al. Clinical Pharmacogenetics Implementation Consortium (CPIC) guidelines for CYP2C19 and voriconazole therapy. Clin Pharmacol Ther. 2017. PMID: 27981572'],
  ['Drug response', 'flucloxacillin', 'Daly AK, et al. HLA-B*5701 genotype is a major determinant of drug-induced liver injury due to flucloxacillin. Nat Genet. 2009. DOI: 10.1038/ng.379'],
];

const INTRO = 'The results in this report are interpreted from published, peer-reviewed research. The sources below are grouped by the sections of your report. Each can be looked up on PubMed (pubmed.ncbi.nlm.nih.gov) by its PMID, or online by its DOI.';

// Builds the section from the report's own text. Also used by the tests.
// Only short lines that read like a name (a trait, a disease, a drug, a
// heading or a table cell) count, so a word in a sentence ("ask about
// eczema") does not bring in a paper.
const isName = (line) => line.length > 0 && line.length <= 60 && !/[.:;,]$/.test(line);

function buildReferences(reportText) {
  const text = String(reportText || '').split('\n').map((l) => l.trim()).filter(isName).join('\n').toLowerCase();
  const sections = new Map();
  const seen = new Set();
  for (const [section, pattern, cite] of REFS) {
    if (seen.has(cite)) continue;
    if (pattern && !new RegExp(pattern, 'i').test(text)) continue;
    seen.add(cite);
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push(cite);
  }
  let n = 0;
  const parts = ['# References', INTRO];
  for (const [section, cites] of sections) {
    parts.push(`**${section}**`);
    parts.push(cites.map((c) => `${++n}. ${c}`).join('\n'));
  }
  return parts.join('\n\n');
}

// The section as plain lines, for dummy PDFs (seed data and tests).
function refLines(reportText) {
  return buildReferences(reportText).split('\n').filter(Boolean).map((l) => l.replace(/^# /, '').replace(/\*\*/g, ''));
}

// A "# References" section already in the text, up to the next "# " heading.
function withoutReferences(text) {
  return String(text || '').replace(/(^|\n)# References[^\n]*\n[\s\S]*?(?=\n# |$)/, '').replace(/\s+$/, '');
}

// Runs in the browser, inside the tool. Kept to plain ES2020.
const BROWSER = String.raw`var mdpRefs=__REFS__,mdpRefsIntro=__INTRO__;
function mdpBuildRefs(text){text=String(text||"").split("\n").map(function(l){return l.trim()}).filter(function(l){return l.length>0&&l.length<=60&&!/[.:;,]$/.test(l)}).join("\n").toLowerCase();var secs=[],by={},seen={};
 for(var i=0;i<mdpRefs.length;i++){var r=mdpRefs[i];if(seen[r[2]])continue;if(r[1]&&!new RegExp(r[1],"i").test(text))continue;seen[r[2]]=1;if(!by[r[0]]){by[r[0]]=[];secs.push(r[0])}by[r[0]].push(r[2])}
 var n=0,out=["# References",mdpRefsIntro];secs.forEach(function(s){out.push("**"+s+"**");out.push(by[s].map(function(c){return (++n)+". "+c}).join("\n"))});return out.join("\n\n")}
function mdpWithRefs(t,pages){var txt=(pages||[]).map(function(p){return (p.body||[]).map(function(g){return String(g&&g.text||"").replace(/\s+/g," ")}).join("\n")}).join("\n");
 var m=String(t.methodology&&t.methodology.text||"").replace(/(^|\n)# References[^\n]*\n[\s\S]*?(?=\n# |$)/,"").replace(/\s+$/,"");
 return Object.assign({},t,{methodology:Object.assign({},t.methodology,{text:m+"\n\n"+mdpBuildRefs(txt)})})}
`;

// 1. Methodology layout: later pages start below the logo.
const LAYOUT_RE = /\{pages:([\w$]+),opt:([\w$]+)\}=([\w$]+)\(e,([\w$]+)\(t\.methodology\.text,t,r\),n,([\w$]+)\.top-46-16\);return \1\.map\(s=>\{let o=new ([\w$]+)\(e\);return ([\w$]+)\(o,s,\2,46\),o\}\)/;
// 2. Page breaks: headings and bold subheadings are not left at a page's foot.
const BREAK_RE = /for\(let h of s\.items\)h\.y-l>n&&\(l=h\.y-\(h\.kind==="h1"\?a\.h1Size:a\.leading\),o\.push\(\[\]\)\)/;
// 3. The partner's Methodology page is always replaced by ours.
const KIND_RE = /([\w$]+)==="methodology"\?t\.pages\.methodology==="retype"\?"methodology":t\.pages\.methodology==="keep"\?"keep":"drop"/;
// 4. Our Methodology pages carry the References. Needs the pages' name (5).
const PLAN_RE = /methodology:t\.pages\.methodology==="retype"\?([\w$]+)\(d,t,([\w$]+)\):\[\]/;
const LOOP_RE = /for\(let z of ([\w$]+)\)\{let D=[\w$]+\(z\);D==="keep"\?([\w$]+)\.push\(\{orig:z\}\):D==="methodology"\?\(([\w$]+)\|\|([\w$]+)\.methodology\.forEach/;
// 6. No Methodology page in the partner's report: ours goes before the Legal pages added at the end.
const TAIL_RE = /\}([\w$]+)\|\|([\w$]+)\.legal\.forEach\(z=>([\w$]+)\.push\(\{gen:"legal",cv:z\}\)\)/;

// Where the browser code goes: just before the Methodology layout function.
const METH_FN_RE = /function [\w$]+\(e,t,r\)\{let n=\{x:44,width:507,/;

const js = (v) => JSON.stringify(v).replace(/</g, '\\u003c');

function patchRefs(text) {
  const loop = LOOP_RE.exec(text);
  if (!loop || ![METH_FN_RE, LAYOUT_RE, BREAK_RE, KIND_RE, PLAN_RE, TAIL_RE].every((re) => re.test(text))) return text;
  const [, pagesVar, , placed, plan] = loop;
  const code = BROWSER.replace('__REFS__', () => js(REFS)).replace('__INTRO__', () => js(INTRO));
  return text
    .replace(LAYOUT_RE, (m, pages, opt, fit, md, box, Page, draw) => `{pages:${pages},opt:${opt}}=${fit}(e,${md}(t.methodology.text,t,r),n,${box}.top-76-16);return ${pages}.map((s,k)=>{let o=new ${Page}(e);return ${draw}(o,s,${opt},k?76:46),o})`)
    .replace(BREAK_RE, () => 'for(let h of s.items)(h.y-l>n||h.kind==="h1"&&o[o.length-1].length&&h.y-l>n*.6||h.kind==="line"&&!h.marker&&h.words.length&&h.words.every(w=>w.font==="B")&&o[o.length-1].length&&h.y-l>n-3*a.leading)&&(l=h.y-(h.kind==="h1"?a.h1Size:a.leading),o.push([]))')
    .replace(KIND_RE, (m, k) => `${k}==="methodology"?"methodology"`)
    .replace(PLAN_RE, (m, fn, extra) => `methodology:${fn}(d,mdpWithRefs(t,${pagesVar}),${extra})`)
    .replace(TAIL_RE, (m, legalPlaced, p, v) => `}${placed}||${plan}.methodology.forEach(z=>${v}.push({gen:"methodology",cv:z})),${legalPlaced}||${p}.legal.forEach(z=>${v}.push({gen:"legal",cv:z}))`)
    .replace(METH_FN_RE, (m) => code + m);
}

// The release check: at least this many citations with a PMID or DOI.
const MIN_CITATIONS = 3;
function hasReferences(text) {
  const t = String(text || '');
  return /References/i.test(t) && (t.match(/\b(PMID|DOI)\s*:/gi) || []).length >= MIN_CITATIONS;
}

module.exports = { patchRefs, buildReferences, refLines, withoutReferences, hasReferences, REFS, MIN_CITATIONS };
