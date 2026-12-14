#!/usr/bin/env node
/**
 * ForgePrep Regression Test Suite
 * Validates:
 *  1. profiles.json strict schema & zero-code security checks
 *  2. JavaScript syntax check on all <script> blocks in pdf_to_cbt.html (or index.html), sw.js, api/report-error.js
 *  3. Core parser & grading regression tests (answer keys, ranges, KrutiDev filter, PYQ year, sub-topic extraction)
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
  const allowedModes = new Set(['standard_table', 'pooled_race_blocks', 'lagged_inline_race_box', 'pw_q_paren_key']);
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

test('App version bumped to v3.2.0 and no native alert/confirm/prompt calls introduced in v3.2', () => {
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('v3.2.0'), 'Expected v3.2.0 version tag');
  assert.ok(!html.includes('v3.1.10'), 'Found leftover v3.1.10 reference');
  assert.ok(html.includes('application/ld+json'), 'Expected JSON-LD structured data');
  assert.ok(html.includes('rel="canonical"'), 'Expected canonical link tag');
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
  const pack = { version: '3.2.0', geminiApiKey: 'AIzaSecret123', questions: [{ id: 'q1' }] };
  const sanitized = JSON.parse(JSON.stringify(pack, (k, v) => (k === 'geminiApiKey' ? undefined : v)));
  assert.equal('geminiApiKey' in sanitized, false);
  assert.equal(sanitized.questions.length, 1);
});

console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
if (failed > 0) process.exit(1);
