#!/usr/bin/env node
/**
 * ForgePrep Regression Test Suite
 * Validates:
 *  1. profiles.json strict schema & zero-code security checks
 *  2. JavaScript syntax check on all <script> blocks in pdf_to_cbt.html (or index.html), sw.js, api/report-error.js
 *  3. Core parser & grading regression tests (answer keys, ranges, KrutiDev filter, PYQ year, gap recovery, universal keys)
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

console.log('\n=== ForgePrep v3.2 Regression Test Suite ===\n');

// 1. Validate profiles.json
const profilesPath = fs.existsSync(path.join(ROOT, 'profiles.json'))
  ? path.join(ROOT, 'profiles.json')
  : path.resolve('artifacts/file_generation/ttl=63d/output/profiles.json');

test('profiles.json parses and passes strict schema + security gates', () => {
  const raw = fs.readFileSync(profilesPath, 'utf8');
  assert.doesNotMatch(raw, /<script|javascript:|eval\(|Function\(|__proto__/i);
  const data = JSON.parse(raw);
  assert.equal(data.schemaVersion, 1);
  assert.ok(Array.isArray(data.profiles) && data.profiles.length >= 5);
  const allowedModes = new Set([
    'standard_table',
    'pooled_race_blocks',
    'lagged_inline_race_box',
    'pw_q_paren_key',
    'vertical_column_pairs',
    'inline_numbered_parens',
    'universal_fallback'
  ]);
  const ids = new Set();
  for (const p of data.profiles) {
    assert.match(p.id, /^[a-z0-9-]{3,60}$/);
    assert.ok(!ids.has(p.id), `Duplicate profile id: ${p.id}`);
    ids.add(p.id);
    assert.ok([1, 2].includes(p.layout.columns));
    assert.ok(allowedModes.has(p.layout.answerKeyMode), `Bad key mode: ${p.layout.answerKeyMode}`);
    for (const pat of [...p.match.filenamePatterns, ...p.match.textPatterns]) {
      new RegExp(pat, 'i');
    }
    new RegExp(p.layout.questionAnchorPattern);
  }
});

// 2. Validate HTML inline scripts & companion JS syntax
const htmlCandidates = [
  path.join(ROOT, 'index.html'),
  path.join(ROOT, 'pdf_to_cbt.html'),
  path.resolve('artifacts/file_generation/ttl=63d/output/pdf_to_cbt.html')
];
const htmlPath = htmlCandidates.find((p) => fs.existsSync(p));

test('Main app HTML inline <script> blocks compile cleanly with zero syntax errors', () => {
  assert.ok(htmlPath, 'Could not locate index.html or pdf_to_cbt.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const matches = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(matches.length >= 1, 'Expected at least 1 inline script block');
  matches.forEach((m, idx) => {
    const typeMatch = m[0].match(/type=["']([^"']+)["']/i);
    if (typeMatch && /ld\+json/i.test(typeMatch[1])) {
      JSON.parse(m[1]); // Validate JSON-LD too!
      return;
    }
    new vm.Script(m[1], { filename: `inline-script-${idx + 1}.js` });
  });
});

test('App version bumped to v3.2.x and offline profile + gap-recovery hooks are wired', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.match(html, /v3\.[23]\.\d+/, 'Expected v3.2.x or v3.3.x version tag');
  assert.ok(!html.includes('v3.1.10'), 'Found leftover v3.1.10 reference');
  assert.ok(html.includes('application/ld+json'), 'Expected JSON-LD structured data');
  assert.ok(html.includes('rel="canonical"'), 'Expected canonical link tag');
  assert.ok(html.includes('profile_matched'), 'Expected profiles.json wired into offline extractor');
  assert.ok(html.includes('gap_recovered'), 'Expected offline skipped-question gap recovery pass');
});

// 3. Core Parser & Grading Regression Unit Tests
test('PW Top-100 Q-paren answer key regex parses Q1 (2), Q15 (3), Q100 (1)', () => {
  const sample = 'Q1 (2) Q2 (4) Q15 (3) Q100 (1)';
  const out = {};
  for (const m of sample.matchAll(/Q(\d{1,3})\s*\(\s*([1-4A-D])\s*\)/gi)) {
    out[Number(m[1])] = m[2];
  }
  assert.equal(out[1], '2');
  assert.equal(out[15], '3');
  assert.equal(out[100], '1');
});

test('Universal inline answer key regex parses mixed coaching formats', () => {
  const sample = '1. (A)  2) (B,C)  Q3: 42.5  4 - BONUS  5 -> (3)';
  const re = /(?:^|\s)(?:Q\.?\s*)?(\d{1,3})\s*(?:(?:->|[\.\)\:\-–—>→])\s*(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)|(?:->|[\.\)\:\-–—>→])\s+(?:Ans\.?\s*)?([A-D](?:\s*,\s*[A-D])*|BONUS|DROP)(?=\s|$)|(?:->|[:\-–—>→])\s*(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$))/gi;
  const out = {};
  for (const m of sample.matchAll(re)) {
    out[Number(m[1])] = m[2] || m[3] || m[4];
  }
  assert.equal(out[1], 'A');
  assert.equal(out[2], 'B,C');
  assert.equal(out[3], '42.5');
  assert.equal(out[4], 'BONUS');
  assert.equal(out[5], '3');
});

test('Allen asterisk multi-correct & zero-padded integer normalization', () => {
  const normInt = (s) => String(s).replace(/^0+(?=\d)/, '');
  assert.equal(normInt('003'), '3');
  assert.equal(normInt('000'), '0');
  assert.match('*4. Find all correct options', /^\*?\s*(\d{1,3})\s*\./);
});

test('Inclusive numerical range grading accepts values inside [min, max]', () => {
  const checkRange = (key, resp) => {
    const m = key.match(/^(-?\d+(?:\.\d+)?)\s*(?:to|-)\s*(-?\d+(?:\.\d+)?)$/i);
    if (!m) return false;
    const v = parseFloat(resp);
    return Number.isFinite(v) && v >= parseFloat(m[1]) && v <= parseFloat(m[2]);
  };
  assert.equal(checkRange('0.33 to 0.34', '0.335'), true);
  assert.equal(checkRange('0.33 to 0.34', '0.35'), false);
});

test('KrutiDev Hindi watermark/rough-work detector catches jQ dk;Z', () => {
  const re = /(?:space\s+for\s+rough\s+work|jQ\s+dk;Z)/i;
  assert.equal(re.test('jQ dk;Z ds fy, LFkku'), true);
  assert.equal(re.test('Find the electric field at point P'), false);
});

test('PYQ year extractor detects JEE Main & JEE Advanced tags', () => {
  const extractPyq = (txt) => {
    const m = txt.match(/\b(JEE\s*(?:Main|Adv(?:anced)?)\s*\d{4}|(?:20[0-2]\d)\s*(?:JEE\s*(?:Main|Adv)))\b/i);
    return m ? m[1].replace(/\s+/g, ' ').trim() : '';
  };
  assert.equal(extractPyq('A block slides down [JEE Main 2024]'), 'JEE Main 2024');
  assert.equal(extractPyq('(JEE Adv 2022) Calculate the integral'), 'JEE Adv 2022');
});

test('Export sanitizer strictly strips geminiApiKey from .forgeprep packs', () => {
  const pack = { version: '3.2.8', geminiApiKey: 'AIzaSecret123', questions: [{ id: 'q1' }] };
  const sanitized = JSON.parse(JSON.stringify(pack, (k, v) => (k === 'geminiApiKey' ? undefined : v)));
  assert.equal('geminiApiKey' in sanitized, false);
  assert.equal(sanitized.questions.length, 1);
});

test('Bare degree symbol "o" (cos15°) does NOT trigger EXERCISE-O in normalizeSectionName', () => {
  const shortRe = /^(?:(?:EXERCISE\s*(?:#|:|-|\()?\s*)(O|S)\b|(?:EXERCISE\s*(?:#|:|-|\()?\s*)?(O[-\s]*(?:\d+|[IVX]+)|S[-\s]*(?:\d+|[IVX]+)|E[-\s]*(?:\d+|[IVX]+)|L[-\s]*(?:\d+|[IVX]+)|JM(?:[-\s]*(?:\d+|[IVX]+))?|JA(?:[-\s]*(?:\d+|[IVX]+))?|J(?:EE)?[\s-]*MAINS?|J(?:EE)?[\s-]*ADV(?:ANCED)?))\)?$/i;
  assert.equal(shortRe.test('o'), false);
  assert.equal(shortRe.test('s'), false);
  assert.equal(shortRe.test('O-1'), true);
  assert.equal(shortRe.test('EXERCISE O'), true);
  assert.equal(shortRe.test('EXERCISE # S-1'), true);
});

test('Pooled Answer Key header matches GUIDED REVISION # 07 and GR # 07', () => {
  const raceHdrLineRe = /^\s*(?:ANSWER[\s\-]*KEY\s+)?(RACE|DPP|GRP|GUIDED\s+REVISION|GR)\s*(?:#|No\.?|[-–—:])\s*0*(\d{1,3})\b/i;
  const m1 = 'GUIDED REVISION # 07 (CONIC SECTION) MATHEMATICS'.match(raceHdrLineRe);
  const m2 = 'GR # 07 (Conic section)'.match(raceHdrLineRe);
  assert.ok(m1 && m1[2] === '7');
  assert.ok(m2 && m2[2] === '7');
});

test('RCT # 1E-2/5 matches RCT # 01 and excludes RCT # 01 to 14 range footer', () => {
  const re = /\b(RACE|DPP|GRP|RCT|GUIDED\s*REVISION)\s*(?:#|No\.?|[-–—:])?\s*(\d{1,3})(?=(?:\b|E-\d))(?!\s*(?:to|-)\s*\d)/i;
  const m1 = 'INORGANIC CHEMISTRY/ RCT # 1E-2/5'.match(re);
  const m2 = 'IOC / RCT # 01 to 14 E-1/4'.match(re);
  assert.ok(m1 && m1[1].toUpperCase() === 'RCT' && m1[2] === '1');
  assert.equal(m2, null);
});

test('ExamGOAL cover line "Answer key at the end" is ignored & compact keys "84.8 85.2000 95.15 or 75" parse', () => {
  const tocGuard = /\b(?:at\s+the\s+end|is\s+on\s+the|on\s+the\s+last|given\s+at|inside\s+this\s+pdf)\b/i;
  assert.equal(tocGuard.test('Answer key at the end'), true);
  assert.equal(tocGuard.test('Answer Key'), false);
  const body = '1.A 2.B 3.4.50 4.2000 5.15 or 75';
  const mkRe = /(?:^|\s|(?<=\))|(?<=[A-Za-z]))\*?(\d{1,3})(?:\.(?=\s|$|\(|[A-D]|-?\d|Scan\s*QR)|\s+(?=(?:Ans\.?\s*)?\([A-D0-9]))/gi;
  const markers = [];
  let mm;
  while ((mm = mkRe.exec(body)) !== null) {
    const qn = parseInt(mm[1], 10);
    const exp = markers.length === 0 ? 1 : markers[markers.length - 1].qNum + 1;
    const nextChar = body[mm.index + mm[0].length] || '';
    const isNoSpaceDigit = mm[0].endsWith('.') && /[-\d]/.test(nextChar);
    if (markers.length === 0 ? qn === 1 : (isNoSpaceDigit ? qn === exp : (qn >= exp && qn <= exp + 2))) {
      markers.push({ qNum: qn, start: mm.index, end: mm.index + mm[0].length });
    }
  }
  assert.deepEqual(markers.map((m) => m.qNum), [1, 2, 3, 4, 5]);
  const vals = markers.map((m, i) => body.slice(m.end, i + 1 < markers.length ? markers[i + 1].start : body.length).trim());
  assert.deepEqual(vals, ['A', 'B', '4.50', '2000', '15 or 75']);
});

test('v3.3.44 Google Search WebSite JSON-LD, static favicon, 3-theme scorecard & inline cropper present', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('"@type": "WebSite"'), 'Expected WebSite JSON-LD for ForgePrep site name');
  assert.ok(html.includes('https://forgeprep.vercel.app/forgeprep-icon-512.png'), 'Expected crawlable HTTPS favicon link');
  assert.ok(html.includes('OFFICIAL SCORECARD'), 'Expected 3-theme Shareable Scorecard PNG renderer');
  assert.ok(html.includes('attachInlineEdgeCropperToImg'), 'Expected inline 4-edge drag cropper in Practice View');
  assert.ok(html.includes('profileSkipPageRes'), 'Expected declarative skipPagePatterns knob');
});

test('v3.3.44 zero-flash pre-paint restores accent & collapsed sidebar and defers heavy libs', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("localStorage.getItem('examforge_accent')"), 'Pre-paint script must restore examforge_accent');
  assert.ok(html.includes('fp-sidebar-init-collapsed'), 'Pre-paint CSS/JS must lock collapsed sidebar before first paint');
  assert.ok(html.includes('<script defer src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/'), 'pdf.js should be deferred');
  assert.ok(html.includes('<script defer src="https://cdn.jsdelivr.net/npm/chart.js@'), 'chart.js should be deferred');
});

test('v3.3.44 eye-saver dark parity, invert XOR override, always-on handles & IndexedDB PDF crop expansion', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('fp-per-img-uninvert'), 'Invert button must support un-inverting when Eye-Saver is ON');
  assert.ok(html.includes('invert(0.95) hue-rotate(180deg) contrast(1.08)'), 'Eye-Saver and Invert must share deep dark filter');
  assert.ok(html.includes('loadAttachedPdfDocForQuestion'), 'Outward drag must load attached PDF from IndexedDB');
  assert.ok(!html.includes('data-act="crop"'), 'Edge handles should be always available without a Crop toggle button');
});

test('v3.3.44 mobile responsiveness guardrails (overflow clip, wrapping toolbars, touch crop dock)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('overflow-x: clip;'), 'Global horizontal overflow guard must be present');
  assert.ok(html.includes('.fp-icrop-wrap.fp-icrop-touch-reveal .fp-icrop-dock'), 'Crop dock must reveal on mobile touch');
  assert.ok(html.includes('flex flex-wrap items-center gap-2 self-start w-full sm:w-auto'), 'Scorecard action bar must wrap on mobile');
  assert.ok(html.includes('inline-block max-w-full overflow-x-auto border border-slate-300'), 'Matrix match grid must scroll horizontally on narrow phones');
});

test('v3.3.44 Tests Hub .forgeprep importer + reload persistence for Practice Qs & Test Scorecards', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="tests-import-pack-btn"'), 'Tests Hub must have Import .forgeprep button');
  assert.ok(html.includes('window.importForgePrepTestPack'), 'Shared .forgeprep importer must create a Saved Test');
  assert.ok(html.includes('forgeprep_active_practice_v1'), 'Active practice question must persist across reload');
  assert.ok(html.includes('forgeprep_active_result_id'), 'Active test scorecard must persist across reload');
});

test('v3.3.44 9-palette Theme × Accent scorecards, prominent domain pills & exact forgeprep-icon Path2D', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const ACCENT_TOKENS = {'), 'Expected 9-variant Theme x Accent scorecard palettes');
  assert.ok(html.includes('Free Offline JEE CBT'), 'Expected centered bottom domain CTA pill');
  assert.ok(html.includes('M60 19 L67 19 L74 71 L67 71 Z'), 'Expected exact upright hammer-beside-anvil Path2D icon');
});

test('v3.3.44 PDF2CBT multi-file selection + folder picker (toolbar, dropzone, Batch Queue)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(/id="pdf-file-input"[^>]*multiple/.test(html), 'pdf-file-input must allow multiple file selection');
  assert.ok(/id="pdf-folder-input"[^>]*webkitdirectory/.test(html), 'pdf-folder-input must support webkitdirectory folder selection');
  assert.ok(/id="bq-add-folder-input"[^>]*webkitdirectory/.test(html), 'bq-add-folder-input must support webkitdirectory folder selection');
  assert.ok(html.includes('id="trigger-folder-btn"'), 'Dropzone empty state must include Choose Folder button');
});

test('v3.3.44 Batch Queue & AI Auto segregate Practice Bank questions into exercises (O-1, S-1, JM, etc.)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.resolveExerciseLabelForBank = function'), 'Missing shared resolveExerciseLabelForBank helper');
  assert.ok(html.includes('exercise: resolvedEx,'), 'saveStagedDirectlyFromQueue must assign resolvedEx instead of empty string');
  assert.ok(html.includes('registerCategoryPath(recObj.subject, recObj.topic, recObj.module, recObj.exercise)'), 'Batch Queue bank save must register exercise category paths');
  assert.ok(!html.includes("exercise: defs.exercise || (/^(?:O-\\d+"), 'AI Auto must prioritize detected section exercise over default defs.exercise');
});

test('v3.3.44 Gemini rate-limit cooldown + circuit breaker + attached solution image reading in AI Fix', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('state._modelCooldownUntil'), 'Missing per-model rate-limit cooldown map');
  assert.ok(html.includes('consecutiveQuotaFails >= 2'), 'Missing quota circuit breaker in solveMissingAnswerKeysOnlyWithAi');
  assert.ok(html.includes('it.solutionImageDataUrl && it.solutionImageDataUrl.includes'), 'AI key solver must read attached solutionImageDataUrl');
  assert.ok(html.includes('extractGeminiResponseText(data)'), 'AI key solver must skip thought parts via extractGeminiResponseText');
});

test('v3.3.44 AI Fix prevents duplicate question inflation & skips fake Q# gaps on multi-PDF Batch Faults', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isBatchFaultView = distinctPdfs.size > 1'), 'auditStagedIssues must detect multi-PDF Batch Fault view');
  assert.ok(html.includes('const isSurgicalRepairPass = Array.isArray(overridePages)'), 'Surgical AI repair must dedupe by (pageNum, origQNum) regardless of section label');
  assert.ok(html.includes('if (batchGroups.size === 1 && itemsWithoutAttachedSol.length > 0)'), 'Multi-PDF Batch Faults must go straight to direct key solving instead of re-scanning 16 PDFs');
});

test('v3.3.44 Eduniti layouts (2-col image-body, HCV, 16:9 dark slides), Batch auto-book & Dual-Axis Books filter', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectEdunitiMeta = function'), 'Missing detectEdunitiMeta helper');
  assert.ok(html.includes('window.parseEdunitiIndexFromDoc = async function'), 'Missing parseEdunitiIndexFromDoc helper');
  assert.ok(html.includes('window.ensureBookFolderInDB = async function'), 'Missing ensureBookFolderInDB helper');
  assert.ok(html.includes('window.mountBookDualAxisFilterUI = function'), 'Missing Dual-Axis Book Filter UI');
  assert.ok(html.includes('isEdunitiDarkSlides'), 'Missing 16:9 dark-slide extraction mode');
  assert.ok(html.includes('folderId: autoBookFolderId'), 'Batch Queue must auto-link detected Books via folderId');
});


test('v3.3.44 Allen Kota Modules: multi-chapter .p65 margin detection, section-scoped keys, watermark strip & AK variants', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectAllenMarginChapter = function'), 'Missing detectAllenMarginChapter helper');
  assert.ok(html.includes("currentSectionName = 'DO-YOURSELF'"), 'Missing Do yourself AK isolation');
  assert.ok(html.includes('if (entNormSec === \'DO-YOURSELF\') continue;'), 'applyParsedAnswerKeysToStaged must ignore DO-YOURSELF keys');
  assert.ok(html.includes('const groupHasSections = groupCands.some'), 'Multi-chapter testGroup matching must isolate sections (O-1 vs O-2 vs JM vs JA)');
  assert.ok(html.includes('const groupChanged = pageTestGroup !== lastDetectedAkGroup'), 'Multi-page same-chapter AK must preserve active section across pages');
  assert.ok(html.includes('skippedAnswerKeyPageNums.push(pNum)'), 'Scanned/outlined multi-chapter AK pages must be cached for findAnswerKeyPagesInDoc');
  assert.ok(html.includes('ADV(?:ANCE[D]?)?'), 'normalizeSectionName must support J-ADVANCE / JEE ADVANCE without trailing D');
  assert.ok(html.includes('ANSWERS?[\\s\\-–—]*KEY') || html.includes('ANSWERS?[\s\-–—]*KEY'), 'Must detect plural ANSWERS KEY header');
  assert.ok(html.includes('u0370') && html.includes('u2200'), 'tryRecoverGap must handle Greek/math-leading missing-dot questions like "3 ΔfG°"');
});


test('v3.3.44 Vector-outlined PDFs auto-route to AI Scan + multi-chapter AI categorization + Allen-only chapters', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isHugeScannedPdf = isScannedImageOnly && qPageCountNow > 450'), 'Batch Queue must route up to 450p vector-outlined PDFs to AI Scan instead of skipping');
  assert.ok(html.includes('hasInlineAnswerKey: { type: \'BOOLEAN\' }'), 'AI Vision schema must detect inline Answer Keys on question pages');
  assert.ok(html.includes('const canonAiChap = matchCanonicalJeeChapter'), 'AI Vision must canonicalize detected chapters');
  assert.ok(html.includes("chapter: 'Oxidation'"), 'Allen-only chapter Oxidation must exist individually');
  assert.ok(html.includes("chapter: 'Reduction'"), 'Allen-only chapter Reduction must exist individually');
  assert.ok(html.includes("chapter: 'Heating Effect'"), 'Allen-only chapter Heating Effect must exist individually');
  assert.ok(html.includes("chapter: 'Named Reactions'"), 'Allen-only chapter Named Reactions must exist individually');
  assert.ok(html.includes("chapter: 'Acid Base (Organic)'"), 'Allen-only chapter Acid Base (Organic) must exist individually');
  assert.ok(html.includes("chapter: 'Fundamentals of Algebra'"), 'Allen-only chapter Fundamentals of Algebra must exist individually');
});


test('v3.3.44 Chemistry Consolidates: dedicated book, Block-N Dual-Axis, independent chapter auto-segregation, inline Ans/Sol split & mixed-PDF hybrid routing', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.detectChemConsolidateMeta = function'), 'Missing detectChemConsolidateMeta helper');
  assert.ok(html.includes('window.parseConsolidateBlockHeader = function'), 'Missing parseConsolidateBlockHeader helper');
  assert.ok(html.includes('window.classifyConsolidateChapter = function'), 'Missing classifyConsolidateChapter helper');
  assert.ok(html.includes('window.extractConsolidateInlineAnswer = function'), 'Missing extractConsolidateInlineAnswer helper');
  assert.ok(html.includes('window.inspectPdfTextCoverage = async function'), 'Missing inspectPdfTextCoverage helper');
  assert.ok(html.includes("bookName: 'Chemistry Consolidates'"), 'Chemistry Consolidates must route to dedicated book');
  assert.ok(html.includes("const ab = /^Block-(\\d+)$/i.exec(a);"), 'Dual-Axis Book Filter must sort Block-N numerically');
  assert.ok(html.includes('CHEMISTRY CONSOLIDATES MODE (CRITICAL):'), 'AI Vision prompt must include Chemistry Consolidates inline Ans/Sol + Block/Chapter rules');
  assert.ok(html.includes('if (isMixedVectorPdf && coverage.zeroTextPages.length > 0)'), 'Batch Queue must handle mixed text + vector-outlined PDFs cleanly');
});


test('v3.3.44 Allen Kota module error fixes: no S1/S2/L1/E0 section hijack, no false 2-col flip, wide EXERCISE-S tolerance & SECTION-I->O-1 fallback', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("if (/^SELECTED\\s+PROBLEMS\\s+FROM\\s+JEE[\\s-]*MAINS?/i.test(str)) return 'EXERCISE-JM';"), 'Must normalize SELECTED PROBLEMS FROM JEE-MAINS ONLINE PAPERS to EXERCISE-JM');
  assert.ok(html.includes('const isAllenSingleColPage ='), 'autoDetectedTwoColEnglish must guard against flipping 1-column Allen modules');
  assert.ok(html.includes('rightColQStarts >= 2 && gutterSpanningItems <= 2'), 'autoDetectedTwoColEnglish must require >=2 right-column Q starts');
  assert.ok(html.includes('qn <= expectedNext + 18'), 'parseInlineSubjectiveRows must tolerate gaps up to 18 in EXERCISE-S');
  assert.ok(html.includes("normalizeSectionName(s.section) === 'SECTION-I'"), 'applyParsedAnswerKeysToStaged must map default SECTION-I to EXERCISE-O-1');
});


test('v3.3.44 Chemistry Consolidates AI Vision fixes: no 1-char vector page skip, required inlineAnswer/solutionBox_2d, zero-overlap crop clamp & 250-Q key fallback', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('if (rawTxt.length >= 25 && txt.length < 25) return true;'), 'isSkippableNonQuestionPage must NOT skip 1-char vector-outlined pages');
  assert.ok(html.includes('if (!aiChemConsMeta && await isSkippableNonQuestionPage(qSlot, pNum))'), 'Chemistry Consolidates must bypass isSkippableNonQuestionPage');
  assert.ok(html.includes("'inlineAnswer', 'solutionBox_2d', 'blockNum', 'consolidateChapter'"), 'questionSchema must require inlineAnswer, solutionBox_2d, blockNum & consolidateChapter for Consolidates');
  assert.ok(html.includes('q._normRect.b = Math.max(q._normRect.t + 0.035, sRect.t - 0.004)'), 'Question crop must clamp strictly above solutionBox_2d to prevent Ans. spoilers');
  assert.ok(html.includes('if (unkeyed.length > 0 && unkeyed.length <= 250)'), 'Unkeyed fallback cap must be raised to 250');
  assert.ok(html.includes('const BATCH_SIZE = 8;') && html.includes('batchAnsSchema'), 'v3.3.44 8-question batched AI key solver must be present');
  assert.ok(html.includes('function refineAiCropsWithInkSnap('), 'v3.3.44 pixel-projection ink crop refiner must be present');
  assert.ok(html.includes('const autoContinuation = Boolean('), 'v3.3.44 deterministic cross-page continuation stitching must be present');
  assert.ok(html.includes('GAP RECOVERY: A previous scan missed question number(s)'), 'v3.3.44 targeted Consolidate gap recovery must be present');
  assert.ok(html.includes("paragraphRange: { type: 'STRING' }") && html.includes("isParagraphOnly: { type: 'BOOLEAN' }"), 'v3.3.44 cross-page paragraph range & paragraph-only carry-over must be present');
  assert.ok(html.includes('folderIds: targetBookFolderId') && html.includes('bookOnly: Boolean(targetBookFolderId'), 'v3.3.44 Save-as-Book must write plural folderIds[] & bookOnly');
  assert.ok(html.includes('const isDedicatedBookQ = (q) =>'), 'v3.3.44 Subjects tab must keep dedicated Book questions inside Books & Folders');
  assert.ok(!html.includes('\x08'), 'pdf_to_cbt.html must contain zero literal backspace characters in regexes');
  assert.ok(html.includes('if (edunitiIndexData && pNum <= edunitiIndexData.indexPage) continue;'), 'v3.3.44 Eduniti parser must skip cover + index pages');
  assert.ok(html.includes('folderIds: autoBookFolderId ? [autoBookFolderId] : []'), 'v3.3.44 Batch Queue must write plural folderIds[] for Books');
  assert.ok(html.includes('const isSelectedNonContigPdf = Boolean('), 'v3.3.44 auditStagedIssues must skip fake Q# gap re-crops on Eduniti/HCV selected PDFs');
});

test('v3.3.44: Exact PDF.js embedded-image box extractor wired & broken darkPx Col-2 expansion removed', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.extractEmbeddedImageBoxes = async function extractEmbeddedImageBoxes'), 'extractEmbeddedImageBoxes helper must exist');
  assert.ok(html.includes('OPS.paintImageXObject'), 'Must read OPS.paintImageXObject from PDF.js operator list');
  assert.ok(html.includes('isPureEmbeddedImgPage'), 'Must route pure image-body Eduniti pages through embedded-image box mode');
  assert.ok(!html.includes('if (darkPx >= 18) cropR = 0.98;'), 'Broken rightColAnchors/darkPx Col-2 swallowing heuristic must be removed');
  assert.ok(html.includes('const spanningImg = pageEmbeddedImgs.find'), 'Must only expand Col 1 -> full-width when a real embedded image crosses the gutter');
  assert.ok(html.includes('const isSamePageNextCol = numCols === 2 && col === colBounds[1]'), 'Same-page Col-1 -> Col-2 continuation stitching must run in Question Mode too');
});

test('v3.3.44: Trailing Eduniti Answer Key parser handles bare numeric answers (4. 4, 8. 150) and per-chapter Q# resets', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const simpleKeyPairLines = lineTexts.filter'), 'findAnswerKeyPagesInDoc must detect vertical/2-col simple key pair pages');
  assert.ok(html.includes('if (qNum === 1 && lastFbQNum >= 3) fbBlockIdx++;'), 'Universal fallback must increment fbBlockIdx on per-chapter Q# resets');
  const explicitPairRe = /(?:^|\s)(?:Q\.?\s*)?(\d{1,3})\s*(?:(?:->|[\.\)\:\-–—>→])\s*(?:Ans\.?\s*)?\(\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)\s*\)|(?:->|[\.\)\:\-–—>→])\s+(?:Ans\.?\s*)?([A-D](?:\s*,\s*[A-D])*|BONUS|DROP)(?=\s|$)|(?:->|[\.\)\:\-–—>→])\s+(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$)|(?:->|[:\-–—>→])\s*(-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?)(?=\s|$))/gi;
  const sample = '1. c  2. d  4. 4  8. 150  13. B  19. 32  20. (2)';
  const got = [];
  let m;
  while ((m = explicitPairRe.exec(sample)) !== null) got.push([Number(m[1]), m[2] || m[3] || m[4] || m[5]]);
  assert.deepStrictEqual(got, [[1, 'c'], [2, 'd'], [4, '4'], [8, '150'], [13, 'B'], [19, '32'], [20, '2']]);
});

test('v3.3.44: Auto-restore missing Book folders, force Books to Bank in Batch Queue & block Circle/Physics hijack', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const inferBookNameForQ = (q) =>'), 'finalizeQuestionsLoaded must auto-restore missing Book folders for orphaned book questions');
  assert.ok(html.includes("const _earlyBookMeta = window.detectChemConsolidateMeta?.(pdfName, '')"), 'Batch Queue must route dedicated Eduniti/Consolidates books to Bank instead of Tests tab');
  assert.ok(html.includes("function detectPageTestGroup(allLines, pageH, subjectHint = '')"), 'detectPageTestGroup must accept subjectHint');
  assert.ok(html.includes('const looksLikeQuestionSentence ='), 'detectPageTestGroup must reject question body sentences from chapter heading matching');
});

test('v3.3.44: MCQ numeric option key (1-4 -> A-D), inline Solution PDF fallback & Solution drag-cropper', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("const dMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };"), 'normalizeMultiCorrect must map numeric option keys 1-4 -> A-D');
  assert.ok(html.includes("if (role === 'solutions' && q?.sourcePdfId)"), 'getStoredPdfRecordForQuestion must fall back to sourcePdfId for inline-solution PDFs instead of unrelated Solutions PDF');
  assert.ok(html.includes('function isSolutionImgEl(imgEl, qObj, origSrc)'), 'Inline 4-edge drag cropper must detect and commit Worked Solution images to solutionImageDataUrl + solutionCropRect');
});

test('v3.3.44: Auto-select Eduniti/Consolidates Book on PDF load & parse "<Chapter> – JEE Main YYYY" headers', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const autoBookMeta = window.detectChemConsolidateMeta?.(fileName, sampleHdr) || window.detectEdunitiMeta?.(fileName, sampleHdr)'), 'loadPdfBytesIntoSlot must auto-detect Eduniti/Consolidates book metadata and check Save PDF as Book');
  assert.ok(html.includes('const edPyqM = t.match(/^([A-Za-z][A-Za-z0-9\\s&\\/,\\-]{2,55}?)\\s*[–\\-—]\\s*JEE\\s*(?:Main|Adv'), 'detectPageTestGroup must extract chapter names from "<Chapter> – JEE Main YYYY" Eduniti headers');
});

test('v3.3.44: Primary file-picker PDF loader & Pattern Auto-Crop both auto-check Save PDF as Book for Eduniti/Consolidates', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("const autoBookMeta = window.detectChemConsolidateMeta?.(fileName || '', sampleHdr) || window.detectEdunitiMeta?.(fileName || '', sampleHdr)"), 'Primary file-picker PDF loader must auto-check Save PDF as Book for Eduniti/Consolidates');
  assert.ok(html.includes("const cropBookMeta = window.detectChemConsolidateMeta?.(doc.name || '', sampleHeaderText) || window.detectEdunitiMeta?.(doc.name || '', sampleHeaderText)"), 'runPatternQuestionCrop must also sync Save PDF as Book UI for Eduniti/Consolidates');
});

test('v3.3.44: Batch Queue displays Book badges + Auto-Split Chapters & preserves multi-chapter topics', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('Book: ${escapeHtml(bMeta.bookName)}'), 'Batch Queue rows must display Book categorization badge for Eduniti/Consolidates PDFs');
  assert.ok(html.includes('value="__auto_chapters__"'), 'Batch Queue must offer Auto-Split Chapters for multi-chapter Book PDFs');
  assert.ok(html.includes('const isMultiChapAutoBook = Boolean(_earlyBookMeta && !_earlyBookMeta.chapter)'), 'Batch Queue save must not overwrite auto-detected chapter topics with raw Challenge filename');
});


test('v3.3.44: Rejects INDEX/TOC & FILL YOUR ANSWER pages, parses vertical Q ANS tables & unsectioned SECTION-I keys', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('isTocOrIndexPage'), 'findAnswerKeyPagesInDoc must reject INDEX/TOC pages');
  assert.ok(html.includes('isFillYourAnswerPage'), 'findAnswerKeyPagesInDoc must reject blank FILL YOUR ANSWER sheets');
  assert.ok(html.includes('Fast-path 0 (v3.3.44): Column-First Vertical Multi-Column'), 'parseAnswerKeyGridFromDoc must include vertical Q ANS multi-column fast-path');
  assert.ok(html.includes('stagedHasAnyNamedSection'), 'applyParsedAnswerKeysToStaged must allow default SECTION-I keys when staged questions have no named sections');
});

test('v3.3.44: Column-first vertical Q ANS parser handles multi-line notes, BONUS/Dropped, ranges, fractions, multi-numeric & typo normalization', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('parseAnnotatedVerticalAnsCell'), 'Fast-path 0 must parse annotated multi-line vertical cells (Dropped, NTA gave X, parenthetical notes, G/20)');
  assert.ok(html.includes('const noWmItems = items.filter((it) => !/^EDUNITI$/i.test'), 'Fast-path 0 must strip EDUNITI watermarks inside tables');
  assert.ok(html.includes('parseNumOrFrac'), 'isAnswerCorrect must support fractional numerical keys like 5/6');
  assert.ok(html.includes("if (/^(?:BONUS|DROP|DROPPED)$/i.test(String(q.correctAnswer || '').trim())) return true;"), 'isAnswerCorrect must award BONUS/DROP keys');
  assert.ok(html.includes("replace(/thermodynbamics/g, 'thermodynamics')"), 'normalizeChapterMatchText must fix THERMODYNBAMICS typo');
  assert.ok(html.includes('isCoverBlurPage'), 'findAnswerKeyPagesInDoc must ignore cover blurb pages on p.1');
});

test('v3.3.44: Eduniti image-box cropper merges small centered/side diagrams & stitches cross-column/cross-page continuations', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('if (w < 0.06 || h < 0.022) continue;'), 'extractEmbeddedImageBoxes must retain small companion diagrams (w>=0.06)');
  assert.ok(html.includes('if (t > 0.85 && l > 0.74 && w < 0.20 && h < 0.12) continue;'), 'extractEmbeddedImageBoxes must filter bottom-right QR/solution badges');
  assert.ok(html.includes('Pass 2: Cross-column continuation at TOP of Column 2'), 'Eduniti fast-path must stitch Col-2 top continuations onto last Col-1 question');
  assert.ok(html.includes('Pass 3: Cross-page continuation at TOP of Column 1'), 'Eduniti fast-path must stitch Col-1 top continuations onto last question of previous page');
  assert.ok(html.includes('prevPageLastRes.dataUrl = await stitchImagesVertically(prevPageLastRes.dataUrl, contUrl);'), 'Cross-page continuations must stitch vertically onto previous question crop');
});

test('v3.3.44: Question cropper skips FILL YOUR ANSWER sheets, vertical Q ANS tables & INDEX/TOC pages', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const isFillYourAnswerSheet = allLines.some'), 'runPatternQuestionCrop must skip FILL YOUR ANSWER self-check sheets');
  assert.ok(html.includes('const isVerticalQAnsTablePage = pageMcqOptCount === 0'), 'runPatternQuestionCrop must skip vertical Q ANS tables');
  assert.ok(html.includes('const isIndexTocSheet = allLines.some'), 'runPatternQuestionCrop must skip INDEX/TOC pages');
});

test('v3.3.44: Video-solution-only PDFs (Rank Booster 260) & scanned-key slide decks (Top 100 Graphs) save cleanly offline without burning AI calls', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("detectedKey: edunitiHandwrittenKeyUrl ? 'See Handwritten Key' : ''"), 'Challenge 13 dark slides with scanned last-page AK must set See Handwritten Key');
  assert.ok(html.includes("? 'See Video Solution' : ''"), 'Challenge 11 Rank Booster (260) must set See Video Solution when videoSolutionUrl is present');
  assert.ok(html.includes('Video-Solution-Only PDF safeguard'), 'Batch Queue must guard video-solution-only PDFs from burning 30+ Gemini calls');
  assert.ok(html.includes("!/^Video\\s+Solution\\s*:\\s*https?:\\/\\//i.test(it.solution.trim())"), 'AI Repair allHaveSol must not treat bare YouTube URLs as readable text solutions');
});

test('v3.3.44: Batch Queue supports immediate Abort Now and closing/minimizing to PDF2CBT Studio while running', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="bq-abort-btn"'), 'Batch Queue footer must include Abort Now button');
  assert.ok(html.includes('id="bq-floating-pill"'), 'Minimized running Batch Queue must show floating status pill');
  assert.ok(html.includes('function closeOrMinimizeBatchModal()'), 'Batch Queue close button must allow minimizing while running');
  assert.ok(html.includes('function triggerImmediateAbort()'), 'Batch Queue must support immediate abort via window._efAbortBatchNow');
  assert.ok(html.includes('if (window._efAbortBatchNow) break;'), 'AI Repair loop must exit immediately on batch abort');
});

test('v3.3.44: No undefined state.stagedQuestions reference anywhere (Batch Queue uses state.staged)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(!html.includes('state.stagedQuestions'), 'Must never reference undefined state.stagedQuestions — use state.staged');
  assert.ok(html.includes('if (Array.isArray(state.staged) && state.staged.length >= 10)'), 'Batch Queue video-solution-only safeguard must guard and read state.staged');
});

test('v3.3.44: Fast-track direct AI solve skips multi-page Answer Key Vision scan when <= 4 keys are missing', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('const skipAkPageScanForFewMissing = missingObjBeforeB1.length > 0 && missingObjBeforeB1.length <= 4;'), 'runSurgicalAiRepair must bypass full Answer Key page scan when <= 4 keys are missing');
  assert.ok(html.includes('if (targets.length >= 2) {'), 'solveMissingAnswerKeysOnlyWithAi must batch 2+ missing questions into a single API call');
});


test('v3.3.45: idbPut preserves light-stub images & chapter rename/merge/split flushes questions_light_index_v1', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("if (storeName === 'questions' && item && item._isLightStub && item.id)"), 'idbPut must atomically preserve full question images when saving a light stub');
  assert.ok(html.includes("if (storeName === 'questions' && typeof scheduleSaveQuestionsLightIndex === 'function')"), 'idbPut must schedule questions_light_index_v1 refresh on question writes');
  assert.ok(html.includes('async function flushQuestionsLightIndexNow()'), 'flushQuestionsLightIndexNow must exist for immediate reload-safe index commits');
  const flushMatches = html.match(/await flushQuestionsLightIndexNow\(\);/g) || [];
  assert.ok(flushMatches.length >= 3, `Expected >= 3 immediate flushQuestionsLightIndexNow() calls (move/merge/split), got ${flushMatches.length}`);
});

test('v3.3.55 Lockstep version bump across index.html and sw.js', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(html.includes('>v3.3.55</span>'), 'Sidebar version badge must be v3.3.55');
  assert.ok(html.includes("const CURRENT_APP_VERSION = 'v3.3.55';"), 'CURRENT_APP_VERSION must be v3.3.55');
  assert.ok(html.includes("appVersion: 'v3.3.55'"), 'appVersion fields must be v3.3.55');
  assert.ok(html.includes('Using cached v3.3.55.'), 'Offline fallback toast must be v3.3.55');
  assert.ok(sw.includes("const CACHE_NAME = 'examforge-offline-v3.3.55';"), 'sw.js CACHE_NAME must match v3.3.55 in lockstep');
});

test('v3.3.45 Item 12: Edit Q/Sol Crop switches to view-import (never blank pdf2cbt) and returns to active Practice question', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(!html.includes("switchTab('pdf2cbt')"), 'Must never call switchTab("pdf2cbt") which hides all views to a blank white screen');
  assert.ok(html.includes("switchTab('import');"), 'openPracticeRecropInPdf2Cbt must call switchTab("import")');
  assert.ok(html.includes('async function returnFromPracticeRecrop('), 'Must restore active Practice solver view & index after recrop or cancel');
  assert.ok(html.includes("setSnipTarget(isQ ? 'question' : 'solution')"), 'Must set valid snipTarget ("question" or "solution")');
});

test('v3.3.45 Item 13: Inline solution drag-cropper resolves solution PDF/rect and saves solutionImageDataUrl + solutionCropRect', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('async function loadAttachedPdfDocForQuestion(qObj, isSolTarget = false)'), 'Must accept isSolTarget for solution PDF resolution');
  assert.ok(html.includes('async function getRenderedPdfPageCanvasForQuestion(qObj, isSolTarget = false)'), 'Must resolve solutionPageNum / inline sourcePdfId for solution previews');
  assert.ok(html.includes('pdfPreviewUnavailableMsg'), 'Must clear "Loading PDF preview" badge cleanly when PDF or crop rect is unavailable');
  assert.ok(html.includes('qObj.solutionCropRect = nextCr;'), 'Outward drag Case B must persist solutionCropRect & solutionImageDataUrl for solutions');
  assert.ok(html.includes('solutionCropRect: consSolRect || null'), 'Parser must persist solutionCropRect for inline Consolidate solutions');
});

test('v3.3.45 Item 14: Lazy image hydration protects practiceList, guards idbPutBatch, hydrates Practice Hub grids & provides PDF recovery', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(!html.includes('state.practiceSession?.questions'), 'Must protect state.practiceList instead of non-existent state.practiceSession.questions');
  assert.ok(html.includes('if (Array.isArray(state.practiceList))'), 'Eviction guard must protect active state.practiceList');
  assert.ok(html.includes("if (storeName === 'questions' && rec._isLightStub && rec.id)"), 'idbPutBatch must preserve full DB images when given light stubs');
  assert.ok(html.includes('window.diagnoseQuestionImageHealth = function'), 'Must expose missing-image diagnostic helper');
  assert.ok(html.includes('window.recoverMissingQuestionImagesFromStoredPdfs = async function'), 'Must expose 1-click PDF crop recovery helper');
  assert.ok(html.includes('data-lazy-qimg='), 'Practice Hub and Bank grids must use lazy image hydration');
});

test('v3.3.45 Item 10: Instant Abort Now wires shared AbortController into Gemini fetches and PDF page loops', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window._efBatchAbortController = typeof AbortController'), 'Batch Queue must create shared _efBatchAbortController');
  assert.ok(html.includes("window._efBatchAbortController?.abort('User clicked Abort Now')"), 'triggerImmediateAbort must abort in-flight fetch requests immediately');
  assert.ok(html.includes('function sleepAbortable(ms, signal)'), 'Gemini pacing & retry delays must be abortable');
  assert.ok(html.includes("batchSignal.addEventListener('abort', onBatchAbort"), 'callGeminiWithRetryAndFallback must wire batch AbortSignal into fetch');
  assert.ok(html.includes("if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;"), 'PDF and AI page loops must break immediately on abort');
});

test('v3.3.45 Item 16: Irreversible delete confirmation modals warn explicitly with item name and question counts', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const irrevMatches = html.match(/This action is irreversible\./g) || [];
  assert.ok(irrevMatches.length >= 5, `Expected >= 5 irreversible delete confirmation modals (Category, Chapter, Book, Sub-folder, Test Folder), got ${irrevMatches.length}`);
  assert.ok(html.includes('affected question(s)'), 'Folder delete modal must display affected question count');
});

test('v3.3.45 Item 17: AI-mode exercise sub-folder normalization (O-1, S-1, JM, JA) and 1-click Auto-Categorize Sub-Folders', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.autoCategorizeExerciseSubfolders = async function'), 'Must provide autoCategorizeExerciseSubfolders helper');
  assert.ok(html.includes('data-autocat-chap=') && html.includes('data-autocat-mod='), 'Practice Bank must show Auto-Categorize Sub-Folders button');
  assert.ok(html.includes('data-fcm-act="autocat"'), 'Folder context menu must include Auto-Categorize Sub-Folders');
  assert.ok(html.includes('Run Low-Token AI Mapper'), 'Must offer optional low-token header mapper for vector-outlined PDFs');
});

test('v3.3.45 Item 18: P2P Sync fixes loadChapterSectionsStore crash, prevents echo/OOM, strips geminiApiKey & flushes light index', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(!html.includes('loadChapterSectionsStore()'), 'Must not call undefined loadChapterSectionsStore()');
  assert.ok(html.includes('getChapterSectionOverrides'), 'P2P meta batch must use getChapterSectionOverrides()');
  assert.ok(html.includes('function stripGeminiApiKeyDeep('), 'P2P Sync must strip geminiApiKey deeply from payloads');
  assert.ok(html.includes('function buildDeltaTransferPlan(') && html.includes('async function materializeDeltaStep('), 'P2P Sync must hydrate & stream 4-question micro-batches on demand without OOM');
  assert.ok(html.includes('rxState.receivedQIds'), 'Responder must track received IDs so it never echoes incoming items back');
  assert.ok(html.includes('await flushQuestionsLightIndexNow();'), 'P2P Sync refreshUIAfterSync must flush questions_light_index_v1');
});

test('v3.3.46 Item 1 & Item 4: Practice Mode centers question image inside wider max-w-5xl workspace', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('<div id="practice-container" class="max-w-5xl mx-auto"></div>'), 'Practice container must be widened to max-w-5xl');
  assert.ok(html.includes('<div class="flex justify-center w-full"><img src="${q.imageDataUrl}"'), 'Practice question image must be wrapped in a full-width flex centering container');
  assert.ok(html.includes('#practice-container .fp-icrop-wrap'), 'Inline cropper wrapper inside Practice Mode must stay centered');
});

test('v3.3.46 Item 2: SVG sharpen filter across themes + HD 2.2x WebP default & Settings quality toggle', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('<filter id="fp-sharpen-filter"') && html.includes('<feConvolveMatrix'), 'SVG sharpen unsharp-mask filter must be embedded');
  assert.ok(html.includes('filter: url(#fp-sharpen-filter) contrast(1.06);'), 'Light theme crops must apply SVG sharpen filter');
  assert.ok(html.includes('filter: url(#fp-sharpen-filter) brightness(0.96) contrast(1.08);'), 'Soft Grey theme crops must apply SVG sharpen filter');
  assert.ok(html.includes('filter: url(#fp-sharpen-filter) invert(0.95) hue-rotate(180deg) contrast(1.08) !important;'), 'Dark/Eye-Saver crops must apply SVG sharpen filter');
  assert.ok(html.includes('function getPdfRenderScale()') && html.includes("return getPdfRenderQualityMode() === 'standard' ? 1.6 : 2.2;"), 'PDF render scale must default to 2.2x HD with 1.6x Standard toggle');
  assert.ok(html.includes("mimeType = opts.mimeType || (isStd ? 'image/jpeg' : 'image/webp')"), 'HD crop encoding must default to image/webp (0.92)');
  assert.ok(html.includes('id="ps-pdf-quality-std"') && html.includes('id="ps-pdf-quality-hd"'), 'Settings modal must expose Standard 1.6x vs HD 2.2x toggle');
});

test('v3.3.46 Item 3: Auto-enable Eye-Saver Crops in Dark Mode while respecting manual OFF override & NTA Light Mode', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes("EYE_SAVER_MANUAL_DARK_OFF_KEY = 'fp_eye_saver_dark_manual_off'"), 'Must track manual Eye-Saver OFF override in Dark Mode');
  assert.ok(html.includes("EYE_SAVER_AUTO_DARK_KEY = 'fp_eye_saver_auto_dark'"), 'Must track auto-enabled Dark Mode Eye-Saver state');
  assert.ok(html.includes("isDarkInit && localStorage.getItem('fp_eye_saver_dark_manual_off') !== '1'"), 'Pre-paint boot must auto-apply Eye-Saver in Dark Mode unless manually turned off');
  assert.ok(html.includes("if (localStorage.getItem('fp_eye_saver_auto_dark') === '1') {\n          document.documentElement.classList.remove('fp-eye-saver-crops');\n        }") || html.includes("localStorage.getItem('fp_eye_saver_auto_dark') === '1'"), 'NTA Light Mode must suspend auto-dark Eye-Saver');
});

test('v3.3.46 Item 5: Persistent per-question Practice timer (elapsedByQId), freeze on Check, reset on Re-attempt & reset icon button', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('elapsedByQId: {}'), 'App state must initialize elapsedByQId map');
  assert.ok(html.includes('state.elapsedByQId[q.id] = state.practiceTimerSec;'), 'Practice timer must persist elapsed seconds per question ID');
  assert.ok(html.includes('id="practice-reset-timer-btn"') && html.includes('data-lucide="rotate-ccw"'), 'Practice header must include subtle rotate-ccw Reset Timer icon button');
  assert.ok(html.includes('if (state.practiceForceFresh && q?.id) {\n        state.elapsedByQId[q.id] = 0;\n      }') || html.includes('state.elapsedByQId[q.id] = 0;'), 'Re-attempt must reset elapsedByQId[q.id] to 0');
});

test('v3.3.46 Item 11 & Item 15: Decluttered Sidebar footer tray and Practice Bank Manage & Data / Smart Drills menus', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="fp-sidebar-footer-tray"'), 'Sidebar utilities must be grouped into compact #fp-sidebar-footer-tray');
  assert.ok(html.includes('id="bank-tools-menu-btn"') && html.includes('id="bank-tools-dropdown"'), 'Practice Bank header must group secondary tools inside Manage & Data dropdown');
  assert.ok(html.includes('id="bank-smart-drills-toggle"'), 'Practice Bank header must provide collapsible Smart Drills toggle');
  assert.ok(html.includes('id="bank-chap-new-btn"') && html.includes('id="bank-chap-new-menu"'), 'Chapter toolbar must group + Add Chapter and + Add Category cleanly');
});

test('v3.3.47 Item 6: Compact vs Full Backup modal, binary WebP images/ in ZIP, backward-compat import, Settings optimizer & geminiApiKey stripping', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="export-backup-modal"') && html.includes('value="compact"') && html.includes('value="full"'), 'Export Backup modal must toggle Compact (No Source PDFs) vs Full Archive');
  assert.ok(html.includes("format: 'forgeprep-chunked-v4'") && html.includes('qClone.imageZipPath = resImg.zipPath'), 'Backup ZIP export must store raw binary WebP images in images/ instead of Base64 in chunk JSON');
  assert.ok(html.includes('if (!q.imageDataUrl && q.imageZipPath)') && html.includes("zipIndex['database.json']"), 'Backup importer must hydrate binary images/ and stay backward compatible with older backups');
  assert.ok(html.includes('stripGeminiApiKeyFromBackupObj(manifestPayload') || html.includes('const manifestPayload = stripGeminiApiKeyFromBackupObj('), 'Backup export/import must strictly strip geminiApiKey');
  assert.ok(html.includes('id="ps-optimize-webp-btn"') && html.includes('id="ps-clear-pdfs-btn"') && html.includes('id="ps-storage-q-size"'), 'Settings modal must expose live storage breakdown, 50-Q WebP optimizer, and Clear Stored Source PDFs');
  assert.ok(html.includes('const BATCH_SIZE = 50;') && html.includes('window.optimizeExistingCropsToWebp'), 'WebP optimizer must run in RAM-safe 50-Q batches');
  assert.ok(!/relink.*pdf|on-demand.*pdf.*re-?link/i.test(html), 'On-demand PDF re-linking must NOT be added');
});

test('v3.3.47 Item 7: 1-Click Re-Render Crops in HD (2.2x WebP) preserving all progress with per-chapter & global triggers', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.rerenderQuestionCropsInHd = async function'), 'Must expose RAM-safe rerenderQuestionCropsInHd helper');
  assert.ok(html.includes('const HD_SCALE = 2.2;') && html.includes("mimeType: 'image/webp', quality: 0.92"), 'HD re-render must explicitly render at 2.2x WebP (0.92)');
  assert.ok(html.includes('id="bank-rerender-hd-btn"') && html.includes('id="ps-rerender-hd-btn"'), 'Global HD re-render triggers must exist in Bank Manage & Data and Settings');
  assert.ok(html.includes('data-rerender-hd-chap=') && html.includes('data-fcm-act="rerender-hd"'), 'Per-chapter and Folder Context Menu HD re-render triggers must exist');
});

test('v3.3.47 Item 8: In-Place Re-Parse Stored PDF carrying over bookmarked, stats, and notes by Q#', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('window.reparseStoredPdfInPlace = async function'), 'Must expose reparseStoredPdfInPlace helper');
  assert.ok(html.includes('bookmarked: Boolean(ex.bookmarked)') && html.includes('stats: ex.stats ? { ...ex.stats }') && html.includes("notes: ex.notes || ''"), 'In-place re-parse must carry over bookmarked, stats, and notes by matching Q#');
  assert.ok(html.includes('data-reparse-pdf-chap=') && html.includes('data-fcm-act="reparse-pdf"'), 'Chapter header and Folder Context Menu must expose Re-Parse Stored PDF');
});

test('v3.3.47 Item 9: continuationRect/continuationPage blue overlay, text-layer 2-col orphan stitching, opt-in handwritten key OCR & symbolic grading', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('.saved-overlay.cont-overlay'), 'CSS must style secondary blue .cont-overlay preview box');
  assert.ok(html.includes('continuationRect:') && html.includes('continuationPage:'), 'Saved question records must persist continuationRect & continuationPage');
  assert.ok(html.includes('colBounds.length === 2 && col === colBounds[1]'), 'Text-layer cross-column orphan stitching must check colBounds.length === 2 (including auto-detected 2-col PDFs)');
  assert.ok(html.includes('window.ocrHandwrittenKeyPageWithAi = async function') && html.includes('id="run-ocr-hw-key-btn"'), 'Opt-in OCR Handwritten Key Page button must be wired for 1 Gemini Vision call');

  // Execute extracted symbolic-equivalence grading normalizer & isAnswerCorrect directly
  const utilsCode = fs.readFileSync(path.join(ROOT, 'src/js/utils.js'), 'utf8');
  const startIdx = utilsCode.indexOf('function normalizeSymbolicAnswerExpr(');
  const endIdx = utilsCode.indexOf('function parsePageRange(');
  assert.ok(startIdx > 0 && endIdx > startIdx, 'Symbolic grading block must exist in src/js/utils.js');
  const sandbox = {};
  const snippet = utilsCode.slice(startIdx, endIdx)
    + '\nfunction isMultipleCorrectQuestion() { return false; }\nfunction parseMatrixAnswer() { return {}; }\nfunction normalizeMultiCorrect(v) { return String(v || ""); }';
  vm.runInNewContext(snippet + '\nthis.__exports = { isAnswerCorrect, areSymbolicallyEquivalentAnswers };', sandbox);
  const { isAnswerCorrect, areSymbolicallyEquivalentAnswers } = sandbox.__exports;

  assert.strictEqual(areSymbolicallyEquivalentAnswers('0.05G', 'G/20'), true, '0.05G must equal G/20');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('g / 20', 'G/20'), true, 'g / 20 must equal G/20');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('G/10', 'G/20'), false, 'G/10 must NOT equal G/20');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('√3', 'sqrt(3)'), true, '√3 must equal sqrt(3)');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('\\sqrt{3}', 'sqrt(3)'), true, '\\sqrt{3} must equal sqrt(3)');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('3^(1/2)', 'sqrt(3)'), true, '3^(1/2) must equal sqrt(3)');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('1.732', 'sqrt(3)'), true, '1.732 must equal sqrt(3) within 0.01');
  assert.strictEqual(areSymbolicallyEquivalentAnswers('0.5*m*g*R', 'mgR/2'), true, '0.5*m*g*R must equal mgR/2');
  assert.strictEqual(isAnswerCorrect({ type: 'Numerical', correctAnswer: 'G/20' }, '0.05*G'), true, 'isAnswerCorrect must accept symbolically equivalent Numerical answers');
  assert.strictEqual(isAnswerCorrect({ type: 'Numerical', correctAnswer: 'sqrt(3)' }, '√3'), true, 'isAnswerCorrect must accept √3 for sqrt(3)');
  assert.strictEqual(isAnswerCorrect({ type: 'Subjective', correctAnswer: 'G/20' }, 'G/20'), false, 'Subjective questions must remain self-evaluated');
});

function loadPhase4Sandbox(extraState = {}) {
  const phase4Code = fs.readFileSync(path.join(ROOT, 'src/js/phase4_retention.js'), 'utf8');
  const lsStore = new Map();
  const sandbox = {
    state: { questions: [], tests: [], ...extraState },
    storageMode: 'memory',
    localStorage: {
      getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
      setItem: (k, v) => { lsStore.set(k, String(v)); },
      removeItem: (k) => { lsStore.delete(k); }
    },
    document: { querySelectorAll: () => [], getElementById: () => null },
    window: {},
    isOptionBasedType: (t) => ['MCQ', 'Multiple Correct', 'Paragraph (Single Correct)', 'Paragraph (Multiple Correct)'].includes(t),
    normalizeMultiCorrect: (v) => {
      const raw = String(v || '').toUpperCase().trim();
      const letters = raw.match(/[A-D]/g) || [];
      if (letters.length > 0) return Array.from(new Set(letters)).sort().join(',');
      const cleaned = raw.replace(/[\(\)\[\]\s]/g, '');
      if (/^[1-4](?:,[1-4])*$/.test(cleaned)) {
        const dMap = { '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
        return Array.from(new Set(cleaned.split(',').map((d) => dMap[d]).filter(Boolean))).sort().join(',');
      }
      return '';
    },
    escapeHtml: (s) => String(s || '')
  };
  sandbox.window = sandbox;
  vm.runInNewContext(phase4Code, sandbox);
  return sandbox;
}

test('v3.3.48 Item 19: Spaced-Repetition 1d -> 3d -> 7d -> 21d cycle, Due Today queue & Dashboard card', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="home-srs-card"'), 'Dashboard must render #home-srs-card');
  assert.ok(html.includes('id="home-srs-start-btn"'), 'Dashboard SRS card must expose Review Due Today action');

  const sb = loadPhase4Sandbox();
  const t0 = new Date(2026, 11, 18, 10, 0, 0).getTime();
  const s0 = sb.computeNextSrsState(null, 'wrong', t0);
  assert.equal(s0.stage, 0);
  assert.equal(s0.intervalDays, 1);

  const s1 = sb.computeNextSrsState(s0, 'correct', t0 + 86400000);
  assert.equal(s1.stage, 1);
  assert.equal(s1.intervalDays, 3);

  const s2 = sb.computeNextSrsState(s1, 'correct', t0 + 4 * 86400000);
  assert.equal(s2.stage, 2);
  assert.equal(s2.intervalDays, 7);

  const s3 = sb.computeNextSrsState(s2, 'correct', t0 + 11 * 86400000);
  assert.equal(s3.stage, 3);
  assert.equal(s3.intervalDays, 21);

  const s4 = sb.computeNextSrsState(s3, 'correct', t0 + 32 * 86400000);
  assert.equal(s4.stage, 3);
  assert.equal(s4.intervalDays, 21);

  const lapse = sb.computeNextSrsState(s3, 'wrong', t0 + 33 * 86400000);
  assert.equal(lapse.stage, 0);
  assert.equal(lapse.intervalDays, 1);
  assert.equal(lapse.lapses, 2);

  // Easy/untracked question answered right on first try stays untracked
  assert.equal(sb.computeNextSrsState(null, 'correct', t0), null);
  // Hard/Bookmarked schedule starts at 1d
  const sched = sb.computeNextSrsState(null, 'schedule', t0);
  assert.equal(sched.intervalDays, 1);

  const dueQs = sb.getSrsDueQuestions([
    { id: 'q_due_old', srs: { stage: 0, intervalDays: 1, dueAt: t0 - 1000, lapses: 1 } },
    { id: 'q_due_today', srs: { stage: 1, intervalDays: 3, dueAt: t0 + 3600000, lapses: 2 } },
    { id: 'q_future', srs: { stage: 2, intervalDays: 7, dueAt: t0 + 3 * 86400000, lapses: 0 } }
  ], t0);
  assert.deepEqual(Array.from(dueQs, (q) => q.id), ['q_due_old', 'q_due_today']);
});

test('v3.3.48 Item 20: 1-Tap Error-Reason Tags & Per-Chapter Post-Mortem Analytics', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="analytics-error-reasons-wrap"'), 'Analytics view must expose #analytics-error-reasons-wrap');
  assert.ok(html.includes('data-err-tag=') && html.includes('data-cbt-rev-err-tag='), 'Practice Mode & CBT Review must expose 1-tap error-reason pills');

  const sb = loadPhase4Sandbox();
  const q1 = { id: 'q1', subject: 'Physics', topic: 'Electrostatics', errorReasons: {} };
  const q2 = { id: 'q2', subject: 'Physics', topic: 'Electrostatics', errorReasons: {} };
  const q3 = { id: 'q3', subject: 'Chemistry', topic: 'Thermodynamics', errorReasons: {} };

  // Tag then switch tag on same attempt without double-counting
  const t1 = sb.applyErrorReasonTagToQuestion(q1, 'concept_gap', '');
  assert.equal(t1, 'concept_gap');
  const t2 = sb.applyErrorReasonTagToQuestion(q1, 'formula_forgot', t1);
  assert.equal(t2, 'formula_forgot');
  assert.equal(q1.errorReasons.concept_gap || 0, 0);
  assert.equal(q1.errorReasons.formula_forgot, 1);

  sb.applyErrorReasonTagToQuestion(q2, 'silly_calc', '');
  sb.applyErrorReasonTagToQuestion(q3, 'misread', '');

  const analytics = sb.buildErrorReasonAnalytics([q1, q2, q3], []);
  assert.equal(analytics.totalTagged, 3);
  assert.equal(analytics.totalsByReason.formula_forgot, 1);
  assert.equal(analytics.totalsByReason.silly_calc, 1);
  assert.equal(analytics.totalsByReason.misread, 1);
  assert.equal(analytics.chapterRows.length, 2);
  assert.equal(analytics.chapterRows[0].key, 'Physics › Electrostatics');
  assert.equal(analytics.chapterRows[0].total, 2);
});

test('v3.3.48 Item 21: 1-Line Takeaway Notes & Auto Chapter Revision Sheet compiler', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="prac-takeaway-input"') && html.includes('id="prac-takeaway-save-btn"'), 'Practice Mode must include 1-line takeaway note bar');
  assert.ok(html.includes('id="fp-revision-sheet-modal"') && html.includes('id="fp-rev-export-md-btn"'), 'Chapter Revision Sheet modal & .md export must exist');

  const sb = loadPhase4Sandbox();
  const qs = [
    { id: '1', subject: 'Physics', topic: 'Optics', notes: 'Check sign convention for virtual object', subtopic: 'Lenses' },
    { id: '2', subject: 'Physics', topic: 'Optics', notes: '  ' },
    { id: '3', subject: 'Mathematics', topic: 'Calculus', notes: 'Apply King property when limits are symmetric' }
  ];
  const allSheet = sb.compileChapterRevisionSheet(qs);
  assert.equal(allSheet.totalNotes, 2);
  assert.equal(allSheet.groups.length, 2);
  const filtered = sb.compileChapterRevisionSheet(qs, { subject: 'Physics', query: 'virtual' });
  assert.equal(filtered.totalNotes, 1);
  assert.equal(filtered.groups[0].topic, 'Optics');
});

test('v3.3.48 Item 22: Full Keyboard-First Practice Mode (A-D/1-4, Enter, Arrows, B, S, R)', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="practice-kb-legend"'), 'Practice solver must display keyboard shortcut legend');
  assert.ok(html.includes('window.togglePracticeQuestionBookmark = async function'), 'Must expose togglePracticeQuestionBookmark helper');
  assert.ok(html.includes("if (keyUpper === 'B' && (e.shiftKey || state.practiceChecked || !isOptionBasedType(q.type)))"), 'B / Shift+B must toggle bookmark without breaking Option B selection');
  assert.ok(html.includes("if (keyUpper === 'S')"), 'S shortcut must toggle solution');
  assert.ok(html.includes("if (keyUpper === 'R')"), 'R shortcut must reset timer');
  assert.ok(html.includes('id="prac-toggle-sol-btn"') && html.includes('id="prac-sol-body"'), 'Worked solution body must be collapsible via toggle button / S shortcut');
});

test('v3.3.48 Item 23: 1-Click Weak-Spot Timed Sprint presets never include Subjective questions', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="home-weak-sprint-card"') && html.includes('id="home-sprint-15-btn"') && html.includes('id="home-sprint-25-btn"'), 'Dashboard must expose 15 Qs/30m and 25 Qs/60m Weak-Spot Timed Sprint presets');

  const sb = loadPhase4Sandbox();
  const qs = [
    // Weak chapter (0% accuracy) — includes a Subjective Q that MUST NEVER be picked!
    { id: 'subj_bad', subject: 'Physics', topic: 'Rotational Motion', type: 'Subjective', correctAnswer: 'Prove it', stats: { attempts: 3, correct: 0 } },
    { id: 'weak_obj_1', subject: 'Physics', topic: 'Rotational Motion', type: 'MCQ', correctAnswer: 'A', stats: { attempts: 2, correct: 0 } },
    // Strong chapter (100% accuracy)
    { id: 'strong_obj_1', subject: 'Physics', topic: 'Units & Measurements', type: 'MCQ', correctAnswer: 'B', stats: { attempts: 5, correct: 5 } },
    // Unattempted chapter
    { id: 'unatt_obj_1', subject: 'Physics', topic: 'Gravitation', type: 'Numerical', correctAnswer: '42', stats: { attempts: 0, correct: 0 } },
    // Another Subjective in unattempted chapter
    { id: 'subj_unatt', subject: 'Chemistry', topic: 'Thermodynamics', type: 'Subjective', correctAnswer: 'Derive', stats: { attempts: 0, correct: 0 } }
  ];

  const sprint = sb.selectWeakSpotSprintQuestions(qs, 15, 'ALL');
  assert.ok(sprint.every((q) => q.type !== 'Subjective'), 'Timed Sprint MUST NEVER include Subjective questions');
  assert.equal(sprint.length, 3);
  assert.equal(sprint[0].id, 'weak_obj_1', 'Weakest chapter objective question must be picked first');
  assert.equal(sprint[1].id, 'unatt_obj_1', 'Unattempted chapter objective question must rank ahead of 100%-accuracy chapter');
  assert.equal(sprint[2].id, 'strong_obj_1');

  const chemOnly = sb.selectWeakSpotSprintQuestions(qs, 15, 'Chemistry');
  assert.equal(chemOnly.length, 0, 'Chemistry has only Subjective Qs so sprint pool must be empty');
});

test('v3.3.48 Item 24: Cross-Book Duplicate PYQ Detector (PYQ year + chapter + key + pHash) & Hide Solved toggle', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="fp-dup-pyq-modal"') && html.includes('data-hide-solved-dups-toggle="1"'), 'Cross-Book Duplicate PYQ modal & Hide Solved toggle must exist');

  const sb = loadPhase4Sandbox();
  assert.equal(sb.hammingDistanceHex64('ffffffffffffffff', 'ffffffffffffffff'), 0);
  assert.equal(sb.hammingDistanceHex64('0000000000000000', '000000000000000f'), 4);

  const qEdunitiSolved = {
    id: 'ed_1',
    subject: 'Physics',
    topic: 'Current Electricity',
    bookName: 'Eduniti Physics PYQs',
    pyqYear: 'JEE Main 2023',
    type: 'MCQ',
    correctAnswer: 'B',
    pHash: 'a5a5a5a5a5a5a5a5',
    stats: { attempts: 1, correct: 1 }
  };
  const qAllenDupUnsolved = {
    id: 'al_1',
    subject: 'Physics',
    topic: 'Current Electricity',
    bookName: 'Allen Kota Modules',
    exercise: 'EXERCISE-JM',
    pyqYear: '2023',
    type: 'MCQ',
    correctAnswer: '2',
    pHash: 'a5a5a5a5a5a5a5a4', // Hamming distance = 1 (visual twin!)
    stats: { attempts: 0, correct: 0 }
  };
  const qDifferentQuestionSameYearKey = {
    id: 'co_diff',
    subject: 'Physics',
    topic: 'Current Electricity',
    bookName: 'Physics Consolidates',
    pyqYear: '2023',
    type: 'MCQ',
    correctAnswer: 'B',
    pHash: '0f0f0f0f0f0f0f0f', // Hamming distance > 18 -> must NOT false-match!
    stats: { attempts: 0, correct: 0 }
  };

  sb.state.questions = [qEdunitiSolved, qAllenDupUnsolved, qDifferentQuestionSameYearKey];
  const res = sb.findCrossBookPyqDuplicates(sb.state.questions);
  assert.equal(res.clusters.length, 1, 'Only true visual + metadata twins should cluster');
  assert.deepEqual(Array.from(res.clusters[0].members, (m) => m.id).sort(), ['al_1', 'ed_1']);
  assert.equal(res.clusters[0].hasSolved, true);

  sb.setHideSolvedDuplicatesEnabled(true);
  const hidden = sb.getHiddenSolvedDuplicateIdSet();
  assert.equal(hidden.has('al_1'), true, 'Unsolved Allen duplicate must be hidden when solved Eduniti twin exists');
  assert.equal(hidden.has('ed_1'), false, 'Primary solved question must stay visible');
  assert.equal(hidden.has('co_diff'), false, 'Different question with divergent pHash must NOT be hidden');
});

test('v3.3.49 Repo cleanup & precompiled Tailwind CSS + PWA 512px icon + offline QR assets', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(!html.includes('cdn.tailwindcss.com'), 'Runtime Tailwind Play CDN should be replaced by pre-compiled inline CSS');
  assert.ok(html.includes('<style id="fp-tailwind-css">'), 'Pre-compiled Tailwind CSS must be inlined in index.html');
  assert.ok(fs.existsSync(path.join(ROOT, 'forgeprep-icon-512.png')), 'forgeprep-icon-512.png must exist in repo root');
  assert.ok(!fs.existsSync(path.join(ROOT, 'report-error.js')), 'Stale root report-error.js duplicate must be removed');
  assert.ok(!fs.existsSync(path.join(ROOT, 'api/report_error.js')), 'Stale api/report_error.js duplicate must be removed');
  assert.ok(sw.includes('./forgeprep-icon-512.png') && sw.includes('qrcode.min.js') && sw.includes('html5-qrcode.min.js'), 'sw.js must pre-cache icon & QR P2P libraries');
});

test('v3.3.49 JEE Adv mock pattern, marking presets, Fix Wrong+Skipped, Revision Flashcards & Dashboard balance/streak', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('id="ctb-pat-jeeadv"') && html.includes('id="ctb-preset-jeemain-full"') && html.includes('id="ctb-preset-jeeadv-full"'), 'Custom Test Builder must expose JEE Adv pattern & 1-click PCM Mock buttons');
  assert.ok(html.includes('data-ctb-mark-preset="jeeadv"') && html.includes('function applyCtbMarkingPreset('), 'Custom Test Builder must expose JEE Marking Scheme Presets');
  assert.ok(html.includes('id="res-practice-missed-btn"') && html.includes('id="res-potential-score-pill"'), 'Scorecard must expose Fix Wrong + Skipped and <30s potential score');
  assert.ok(html.includes('id="fp-rev-flashcard-btn"') && html.includes('function compileRevisionFlashcards('), 'Revision Sheet must include Flashcard Drill mode');
  assert.ok(html.includes('id="home-streak-badge"') && html.includes('id="home-subject-balance-wrap"') && html.includes('function computeActivityStreakDays('), 'Dashboard must render study streak and PCM subject balance bar');

  // Verify Flashcard compiler & streak calculation directly
  const sb = loadPhase4Sandbox({
    questions: [
      { id: 'f1', subject: 'Physics', topic: 'Optics', notes: '1/f = (n-1)(1/R1 - 1/R2)', qNum: 4 },
      { id: 'f2', subject: 'Physics', topic: 'Optics', notes: '   ', qNum: 5 }
    ]
  });
  const cards = sb.compileRevisionFlashcards(sb.state.questions, { subject: 'Physics' });
  assert.equal(cards.length, 1);
  assert.equal(cards[0].note, '1/f = (n-1)(1/R1 - 1/R2)');
});

test('v3.3.50 Allen OC offline parser: exercise/topic normalization, matrix arrows, Q. dot guard, mixed rows, sparse AK continuation & OCR word-box cleanup', () => {
  const ocrCompSrc = fs.readFileSync(path.join(ROOT, 'src/js/ocr_companion.js'), 'utf8');
  const akSrc = fs.readFileSync(path.join(ROOT, 'src/js/parser_answerkey.js'), 'utf8');
  const html = fs.readFileSync(htmlPath, 'utf8');

  // Execute normalizeSectionName directly
  const normSecMatch = ocrCompSrc.match(/function normalizeSectionName\(raw\) \{[\s\S]*?\n    \}/);
  assert.ok(normSecMatch, 'normalizeSectionName function must exist in ocr_companion.js');
  const secSandbox = {};
  vm.runInNewContext(`${normSecMatch[0]}\nthis.normalizeSectionName = normalizeSectionName;`, secSandbox);
  assert.equal(secSandbox.normalizeSectionName('TOPIC-1'), 'TOPIC-1');
  assert.equal(secSandbox.normalizeSectionName('topic-7'), 'TOPIC-7');
  assert.equal(secSandbox.normalizeSectionName('EXERCISE # J-ADVANCED_(OBJECTIVE)'), 'EXERCISE-JA');
  assert.equal(secSandbox.normalizeSectionName('EXERCISE # J-ADVANCE_(SUBJECTIVE)'), 'EXERCISE-JA (Subjective)');
  assert.equal(secSandbox.normalizeSectionName("EXERCISE # JEE MAIN'S"), 'EXERCISE-JM');

  // Execute normalizeMatrixArrows directly
  const matArrowMatch = akSrc.match(/const normalizeMatrixArrows = [\s\S]*?;\r?\n/);
  assert.ok(matArrowMatch, 'normalizeMatrixArrows helper must exist in parser_answerkey.js');
  const matSandbox = {};
  vm.runInNewContext(`${matArrowMatch[0]}\nthis.normalizeMatrixArrows = normalizeMatrixArrows;`, matSandbox);
  assert.equal(
    matSandbox.normalizeMatrixArrows('(A) ® P,Q ; (B) ↑ R,S ; (C) → T,U'),
    '(A) -> P,Q ; (B) -> R,S ; (C) -> T,U'
  );
  assert.equal(matSandbox.normalizeMatrixArrows('A ® P ® ii'), 'A -> P -> ii');

  // Structural parser guards in assembled index.html
  assert.ok(html.includes('const hasQueGridRow = rows.some((r) => r.items.some((it) => /^(?:Q\\.|Que\\.?|Q\\s*No\\.?)$/i.test(it.str.trim())));'), 'hasQueGridRow must require dot after Q so matrix target "Q" never hijacks row parsing');
  assert.ok(html.includes('const hasTopicBannerOnPage ='), 'TOPIC-N banners must bypass inline fast-path');
  assert.ok(html.includes('const isPartialMixedRow ='), 'Mixed objective/subjective rows must fall through to the splitter');
  assert.ok(html.includes('const hasCenteredExerciseHdr =') && html.includes('!hasCenteredExerciseHdr && horizontalInlineKeyRows < 2'), 'Centered exercise headers and inline key rows must disable vertical 2-col splitting');
  assert.ok(html.includes('const isInsideExerciseModule = /^EXERCISE-/i.test(activeSectionName || \'\');'), 'Sparse pages inside exercise modules must not trigger visual Test #01 detection');
  assert.ok(html.includes('const isGenuineGroupSwitch = Boolean(activeTestGroup) || isExplicitBanner;'), 'Empty-to-chapter header detection must not wipe active exercise sections');
  assert.ok(html.includes('const isSparseImgAk =') && html.includes('const isPostSparseAkCont ='), 'findAnswerKeyPagesInDoc must capture trailing rasterized AK pages and post-sparse text continuations');
  assert.ok(html.includes('const startsUpper = /^[A-Z]/.test(t);'), 'detectPageTestGroup must ignore lowercase arrow labels');
  assert.ok(html.includes('const mergedQAns = cleanW.match(/^(\\d{1,3})([A-D1-4])\\)$/);'), 'OCR word-box path must split merged question-answer tokens like 12D)');
  assert.ok(html.includes('if (ent.isOcrPage && ent.isSubjectiveKey && !isExplicitSubj && target.hasMcqOptions'), 'OCR subjective-key guard must read ent.isOcrPage (no ReferenceError)');
});

test('v3.3.51 Mobile UI fixes: semantic bank selectors, left-aligned mobile dropdowns, wrapping chapter actions & spotlight cleanup', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  assert.ok(!css.includes('#view-bank > div:nth-child(2)'), 'Fragile #view-bank > div:nth-child(2) CSS selectors must be replaced with semantic IDs/classes');
  assert.ok(html.includes('id="bank-header-row"') && html.includes('id="bank-subtab-bar"') && html.includes('bank-subtab-strip'), 'Practice Bank must expose semantic mobile layout IDs/classes');
  assert.ok(html.includes('id="bank-tools-dropdown" class="hidden absolute right-0 top-full'), 'Manage & Data dropdown must align right inside the single-row mobile toolbar so it opens inward');
  assert.ok(html.includes('id="bank-chap-new-menu" class="hidden absolute left-0 sm:left-auto sm:right-0'), '+ Add chapter/category dropdown must align left on mobile');
  assert.ok(html.includes('id="bank-chap-tools-menu" class="hier-mod-actions hidden sm:flex sm:flex-wrap sm:items-center sm:gap-1.5"'), 'Chapter detail action strip must collapse into a Tools dropdown on mobile and stay inline on desktop');
  assert.ok(html.includes('window.closeSpotlightGuide = closeSpotlight;'), 'Switching tabs must close any active Spotlight tour overlay');
  assert.ok(html.includes("headerRow.insertAdjacentElement('afterend', bar);"), 'Smart Drills bar must anchor after #bank-header-row instead of fragile children[1]');
});

test('v3.3.52 Mobile declutter: Tools dropdown, hidden keyboard shortcuts, wrapping solution bar & clean takeaway header', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  assert.ok(html.includes('id="bank-chap-tools-btn"') && html.includes('id="bank-chap-tools-menu"'), 'Chapter Detail must expose mobile Tools dropdown button and menu');
  assert.ok(html.includes('id="practice-kb-legend" class="hidden sm:flex'), 'Practice keyboard shortcuts legend must be hidden on mobile');
  assert.ok(css.includes('#practice-kb-legend {') && css.includes('display: none !important;'), 'CSS media query must enforce hiding keyboard legend on mobile');
  assert.ok(html.includes('id="prac-sol-toggle-label"'), 'Solution toggle badge must have explicit ID so inner hidden (S) span is not overwritten');
  assert.ok(html.includes('<span class="hidden sm:inline"> (S)</span>'), 'Keyboard hint (S) on solution toggle must be hidden on mobile');
  assert.ok(html.includes('hidden sm:block rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-[11px] text-slate-600 space-y-1'), 'Settings Keyboard Shortcuts card must be hidden on mobile');
  assert.ok(html.includes('hidden sm:inline text-[11px] text-slate-400">or press <kbd'), 'Report modal Ctrl+V hint must be hidden on mobile');
  assert.ok(css.includes('flex-wrap: wrap !important;') && css.includes('#fb-sol-actions-row'), 'Solution actions row must wrap on mobile instead of clipping Question PDF');
  assert.ok(html.includes('<span class="hidden sm:inline text-[10px] font-normal text-slate-400">(auto-added to Chapter Revision Sheet)</span>'), 'Takeaway note helper text must hide on mobile to prevent vertical squishing');
});

test('v3.3.53 Sleek mobile UX: top toast clears footer, collapsible Edit/PDFs menu, single-row bank bar & subtabs', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  assert.ok(css.includes('#toast-container {') && css.includes('top: 64px !important;') && css.includes('bottom: auto !important;'), 'Mobile toasts must render below the sticky header so they never cover Practice footer buttons');
  assert.ok(html.includes('id="fb-sol-actions-toggle-btn"') && html.includes('id="prac-sol-toggle-mobile-btn"'), 'Worked Solution header must collapse Edit/PDF actions behind a single mobile dropdown row');
  assert.ok(css.includes('#fb-sol-actions-row.hidden {') && css.includes('#fb-sol-actions-row:not(.hidden) {'), 'Mobile Edit/PDFs dropdown must cleanly hide when closed and open as an anchored popover');
  assert.ok(html.includes('id="bank-header-actions" class="flex flex-nowrap sm:flex-wrap items-center gap-1.5 sm:gap-2 shrink-0"'), 'Practice Bank header actions must stay on a single sleek row on mobile');
  assert.ok(html.includes('class="bank-subtab-strip inline-flex flex-nowrap sm:flex-wrap w-full sm:w-auto'), 'Practice Bank sub-tabs must fit cleanly on one mobile row without clipping Custom Practice');
  assert.ok(html.includes('id="prac-takeaway-bar" class="rounded-xl bg-white/95 border border-slate-200/90 p-2.5 sm:p-3'), 'Takeaway Note bar must use compact mobile padding');
  assert.ok(html.includes('<span class="hidden sm:inline">Recategorize </span>Difficulty:'), 'Difficulty bar must use concise single-row label on mobile');
  assert.ok(html.includes('Collections in ${escapeHtml(chap)}<span class="hidden sm:inline"> (Module / GRP / SQB / RACE)</span>'), 'Collections heading must stay concise on mobile');
});

test('v3.3.54 Auto Extract has no undeclared syncFloatingPill/title ReferenceError and reports errors', () => {
  const parser = fs.readFileSync(path.join(ROOT, 'src/js/parser_pdf.js'), 'utf8');
  const fnStart = parser.indexOf('async function runOneClickOfflineProcess()');
  const fnEnd = parser.indexOf('async function runAutoMatchSolutions()', fnStart);
  assert.ok(fnStart >= 0 && fnEnd > fnStart, 'runOneClickOfflineProcess must exist');
  const fnBody = parser.slice(fnStart, fnEnd);
  assert.ok(!fnBody.includes('syncFloatingPill('), 'runOneClickOfflineProcess must never call batch-scoped syncFloatingPill or undeclared title');
  assert.ok(fnBody.includes('catch (err)'), 'runOneClickOfflineProcess must catch and surface errors via toast');
});

test('v3.3.54 Daily goal bar and heatmap follow all 3 accent themes across light/soft/dark', () => {
  const views = fs.readFileSync(path.join(ROOT, 'src/html/views.html'), 'utf8');
  const cbt = fs.readFileSync(path.join(ROOT, 'src/js/cbt_engine.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  assert.ok(views.includes('id="home-goal-bar" class="h-full fp-goal-bar'), 'Daily goal bar must use accent-aware .fp-goal-bar');
  assert.ok(!views.includes('id="home-goal-bar" class="h-full bg-gradient-to-r from-blue-600 to-emerald-500'), 'Daily goal bar must not hardcode blue-to-emerald gradient');
  assert.ok(views.includes('fp-hm-cell fp-hm-0') && views.includes('fp-hm-cell fp-hm-3'), 'Heatmap legend must use accent CSS variable classes');
  assert.ok(cbt.includes("const cls = cnt === 0 ? 'fp-hm-0' : cnt < 10 ? 'fp-hm-1' : cnt < 25 ? 'fp-hm-2' : 'fp-hm-3';"), 'Heatmap grid cells must use accent classes instead of hardcoded emerald');
  assert.ok(css.includes('--fp-hm-1:') && css.includes('--fp-hm-2:') && css.includes('--fp-hm-3:') && css.includes('.fp-goal-bar'), 'styles.css must define accent heatmap tokens and .fp-goal-bar');
  assert.ok(css.includes('html.dark-mode[data-accent="charcoal"]') && css.includes('--fp-grad-from: #d97706'), 'Dark Charcoal & Amber must define its own gradient and heatmap tokens');
});

test('v3.3.54 Orphan PDF deduplication, auto-prune, strict PDF lookup & cleanup UI', () => {
  const db = fs.readFileSync(path.join(ROOT, 'src/js/db.js'), 'utf8');
  const wiring = fs.readFileSync(path.join(ROOT, 'src/js/ui_wiring.js'), 'utf8');
  const theme = fs.readFileSync(path.join(ROOT, 'src/js/theme_settings.js'), 'utf8');
  const bank = fs.readFileSync(path.join(ROOT, 'src/js/practice_bank.js'), 'utf8');
  const modals = fs.readFileSync(path.join(ROOT, 'src/html/modals.html'), 'utf8');
  assert.ok(db.includes('function computePdfFingerprint('), 'savePdfToDB must fingerprint PDFs to avoid duplicate storage');
  assert.ok(db.includes('function getReferencedPdfIdsSet('), 'Must expose getReferencedPdfIdsSet');
  assert.ok(db.includes('async function pruneOrphanedPdfs('), 'Must expose pruneOrphanedPdfs');
  assert.ok(!db.includes('const latest = state.storedPdfs.find((p) => p.role === role);'), 'Must never fall back to an unrelated latest PDF (e.g. old Motion answer key)');
  assert.ok(bank.includes("getStoredPdfRecordForQuestion(q, 'questions')") && bank.includes("getStoredPdfRecordForQuestion(q, 'solutions')"), 'Practice bank Q/Sol PDF buttons must only appear for matching PDFs');
  assert.ok(wiring.includes('pdfKeys = allPdfKeys.filter((id) => refSet.has(id));'), 'Full Archive export must exclude orphaned/unreferenced PDFs');
  assert.ok(wiring.includes('await pruneOrphanedPdfs()'), 'Practice Bank reset must prune orphaned PDFs');
  assert.ok(modals.includes('id="ps-prune-orphans-btn"') && modals.includes('id="ebm-prune-orphans-btn"'), 'Both Settings and Export Backup modal must offer unused PDF cleanup');
  assert.ok(theme.includes('window.pruneOrphanedPdfsWithConfirm = async function'), 'Must provide safe custom-modal confirmation for pruning orphaned PDFs');
});

test('v3.3.55 Subject Balance follows accent themes & confirm/toast stack above Settings/Export modals', () => {
  const cbt = fs.readFileSync(path.join(ROOT, 'src/js/cbt_engine.js'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles.css'), 'utf8');
  const modals = fs.readFileSync(path.join(ROOT, 'src/html/modals.html'), 'utf8');
  const theme = fs.readFileSync(path.join(ROOT, 'src/js/theme_settings.js'), 'utf8');
  assert.ok(cbt.includes('fp-pcm-bar-1') && cbt.includes('fp-pcm-bar-2') && cbt.includes('fp-pcm-bar-3'), 'Subject Balance bars must use accent CSS variable classes');
  assert.ok(cbt.includes('fp-pcm-txt-1') && cbt.includes('fp-pcm-txt-2') && cbt.includes('fp-pcm-txt-3'), 'Subject Balance labels must use accent CSS variable classes');
  assert.ok(css.includes('--fp-pcm-1: #27272a;') && css.includes('--fp-pcm-2: #d97706;'), 'Charcoal & Amber must define matching Subject Balance colors');
  assert.ok(modals.includes('id="modal-backdrop" class="hidden fixed inset-0 z-[100]'), 'Confirmation modal backdrop must render above Settings (z-50) and Export Backup (z-[76])');
  assert.ok(modals.includes('id="toast-container" class="fixed bottom-4 right-4 z-[110]'), 'Toast container must render above open modals');
  assert.ok(theme.includes('window.computeOrphanPdfStatsOnly = async function'), 'Unused PDF button must use fast orphan-only stats scan');
  assert.ok(theme.includes("'Scanning unused PDFs...'") && theme.includes('Removing ${st.orphanPdfCount} unused PDFs...'), 'Unused PDF cleanup must give immediate scanning and deletion progress feedback');
  assert.ok(theme.includes('refreshStorageBreakdownUI({ force: true })'), 'Post-prune refresh must force past any in-flight scan');
});

test('v3.3.54 Deleting saved tests removes exclusive test-only Qs, detaches shared Qs, trusts IDB & avoids resurrection', () => {
  const db = fs.readFileSync(path.join(ROOT, 'src/js/db.js'), 'utf8');
  const hub = fs.readFileSync(path.join(ROOT, 'src/js/tests_hub.js'), 'utf8');
  const bank = fs.readFileSync(path.join(ROOT, 'src/js/practice_bank.js'), 'utf8');
  const wiring = fs.readFileSync(path.join(ROOT, 'src/js/ui_wiring.js'), 'utf8');
  assert.ok(db.includes('async function deleteSavedTestsByIds(testIds)'), 'Must provide shared deleteSavedTestsByIds helper');
  assert.ok(db.includes('state.savedTests = Array.isArray(idbSavedTests) ? idbSavedTests : lsT;'), 'IndexedDB saved_tests must be authoritative so stale localStorage cannot resurrect deleted tests');
  assert.ok(!db.includes('state.savedTests = (idbSavedTests && idbSavedTests.length >= lsT.length)'), 'Must not prefer longer stale localStorage array over IndexedDB');
  const hubCalls = (hub.match(/await deleteSavedTestsByIds\(/g) || []).length;
  assert.ok(hubCalls >= 2, `Tests hub single & bulk delete must both use deleteSavedTestsByIds (got ${hubCalls})`);
  assert.ok(bank.includes('await deleteSavedTestsByIds([t.id]);'), 'Practice bank test delete must use deleteSavedTestsByIds');
  assert.ok(wiring.includes('await deleteSavedTestsByIds(delTestIds);'), 'Tests reset modal must use deleteSavedTestsByIds');
});

async function runBehavioralChecks() {
  const name = 'v3.3.54 Behavioral check: computePdfFingerprint, getReferencedPdfIdsSet, strict PDF lookup & deleteSavedTestsByIds';
  try {
    const db = fs.readFileSync(path.join(ROOT, 'src/js/db.js'), 'utf8');
    const fpMatch = db.match(/function computePdfFingerprint\(bytesOrDataUrl\) \{[\s\S]*?\n    \}/);
    const refMatch = db.match(/function getReferencedPdfIdsSet\(\{ includeActiveSlots = true \} = \{\}\) \{[\s\S]*?\n    \}/);
    const lookupMatch = db.match(/function getStoredPdfRecordForQuestion\(q, role = 'solutions'\) \{[\s\S]*?\n    \}/);
    const delTestsMatch = db.match(/async function deleteSavedTestsByIds\(testIds\) \{[\s\S]*?\n    \}/);
    assert.ok(fpMatch && refMatch && lookupMatch && delTestsMatch, 'Helpers must be extractable for behavioral verification');
    const calls = { idbDeleted: [], idbPut: [], persisted: 0, flushed: 0, pruned: 0 };
    const sandbox = {
      Uint8Array, ArrayBuffer, Math, Set, Map, String, Boolean, Array,
      storageMode: 'indexeddb',
      state: {
        questions: [
          { id: 'q1', sourcePdfId: 'pdf_live_q', solutionPdfId: 'pdf_live_s', sourcePdfName: 'a.pdf' },
          { id: 'q2', sourcePdfName: 'legacy.pdf' },
        ],
        savedTests: [{ id: 't1', sourcePdfId: 'pdf_test_q', syllabusAttachment: { pdfId: 'pdf_syl' } }],
        storedPdfs: [
          { id: 'pdf_live_q', name: 'a.pdf', role: 'questions' },
          { id: 'pdf_legacy', name: 'legacy.pdf', role: 'questions' },
          { id: 'pdf_orphan', name: 'motion_key.pdf', role: 'solutions' },
        ],
        docs: { questions: { dbPdfId: 'pdf_active' }, solutions: { dbPdfId: '' } },
        staged: [],
      },
      idbDeleteBatch: async (_store, ids) => { calls.idbDeleted.push(...ids); },
      idbDelete: async (_store, id) => { calls.idbDeleted.push(id); },
      idbPut: async (_store, rec) => { calls.idbPut.push(rec); },
      persistSavedTests: async () => { calls.persisted++; },
      flushQuestionsLightIndexNow: async () => { calls.flushed++; },
      pruneOrphanedPdfs: async () => { calls.pruned++; return { removedCount: 1 }; },
      syncFallbackStorage: () => {},
      refreshGlobalCountsAndSelects: () => {},
    };
    vm.runInNewContext(`${fpMatch[0]}\n${refMatch[0]}\n${lookupMatch[0]}\n${delTestsMatch[0]}`, sandbox);
    const a1 = sandbox.computePdfFingerprint(new Uint8Array([1, 2, 3, 4]));
    const a2 = sandbox.computePdfFingerprint(new Uint8Array([1, 2, 3, 4]));
    const b1 = sandbox.computePdfFingerprint(new Uint8Array([1, 2, 3, 5]));
    assert.strictEqual(a1.fingerprint, a2.fingerprint, 'Identical bytes must share fingerprint');
    assert.notStrictEqual(a1.fingerprint, b1.fingerprint, 'Different bytes must have distinct fingerprints');
    const refWithActive = sandbox.getReferencedPdfIdsSet({ includeActiveSlots: true });
    assert.ok(refWithActive.has('pdf_live_q') && refWithActive.has('pdf_live_s') && refWithActive.has('pdf_legacy') && refWithActive.has('pdf_test_q') && refWithActive.has('pdf_syl') && refWithActive.has('pdf_active'));
    assert.ok(!refWithActive.has('pdf_orphan'), 'Unreferenced PDF must NOT be in referenced set');
    const refNoActive = sandbox.getReferencedPdfIdsSet({ includeActiveSlots: false });
    assert.ok(!refNoActive.has('pdf_active'), 'Active slot PDF must be excluded when includeActiveSlots=false');

    // Strict PDF lookup must NOT grab unrelated Motion answer key
    const noMatch = sandbox.getStoredPdfRecordForQuestion({ id: 'q_manual', sourcePdf: 'Manual' }, 'solutions');
    assert.strictEqual(noMatch, null, 'Question with no linked/matching PDF must return null, never unrelated latest PDF');

    // deleteSavedTestsByIds behavioral test
    sandbox.state.savedTests = [
      { id: 't_del', questionIds: ['q_excl', 'q_shared', 'q_prac'] },
      { id: 't_keep', questionIds: ['q_shared'] },
    ];
    sandbox.state.questions = [
      { id: 'q_excl', isTestOnly: true, savedTestId: 't_del' },
      { id: 'q_shared', isTestOnly: true, savedTestId: 't_del', sourceTestId: 't_del' },
      { id: 'q_prac', isTestOnly: false, savedTestId: 't_del', sourceTestId: 't_del' },
    ];
    const delRes = await sandbox.deleteSavedTestsByIds(['t_del']);
    assert.strictEqual(delRes.deletedTests, 1);
    assert.strictEqual(delRes.deletedQs, 1);
    assert.strictEqual(delRes.detachedQs, 2);
    assert.deepStrictEqual(calls.idbDeleted, ['q_excl'], 'Only exclusive test-only Q must be deleted');
    assert.deepStrictEqual(sandbox.state.savedTests.map((t) => t.id), ['t_keep']);
    const sharedAfter = sandbox.state.questions.find((q) => q.id === 'q_shared');
    const pracAfter = sandbox.state.questions.find((q) => q.id === 'q_prac');
    assert.strictEqual(sharedAfter.savedTestId, 't_keep', 'Shared Q must be reassigned to surviving test');
    assert.strictEqual(sharedAfter.sourceTestId, 't_keep', 'Shared Q sourceTestId must be reassigned');
    assert.strictEqual(pracAfter.savedTestId, '', 'Practice Q must have deleted savedTestId cleared');
    assert.strictEqual(pracAfter.sourceTestId, '', 'Practice Q must have deleted sourceTestId cleared');
    assert.ok(calls.persisted === 1 && calls.flushed === 1 && calls.pruned === 1, 'Must persist tests, flush light index, and prune orphan PDFs');
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    failed++;
  }
}

await runBehavioralChecks();

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
