#!/usr/bin/env node
/**
 * ForgePrep Zero-Dependency Build Script
 * Assembles index.html from clean CSS, HTML partial, and JS modules under src/.
 *
 * Usage:
 *   node scripts/build.mjs          # Syntax-checks all src/ modules and writes index.html
 *   node scripts/build.mjs --check  # Verifies index.html matches src/ without writing
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const OUT_FILE = path.join(ROOT, 'index.html');
const TEMPLATE_FILE = path.join(SRC_DIR, 'index.template.html');

const MAIN_JS_MODULES = [
  'src/js/db.js',
  'src/js/utils.js',
  'src/js/backup_zip.js',
  'src/js/tests_hub.js',
  'src/js/bank_hierarchy.js',
  'src/js/staged_queue_ui.js',
  'src/js/error_report.js',
  'src/js/ocr_companion.js',
  'src/js/parser_answerkey.js',
  'src/js/parser_pdf.js',
  'src/js/ai_vision.js',
  'src/js/practice_bank.js',
  'src/js/practice_mode.js',
  'src/js/cbt_builder.js',
  'src/js/ui_wiring.js',
  'src/js/cbt_engine.js',
  'src/js/theme_settings.js',
  'src/js/p2p_sync.js',
  'src/js/batch_queue.js',
  'src/js/ai_repair.js',
  'src/js/phase4_retention.js',
];

const V32_JS_MODULES = [
  'src/js/v32_features.js',
  'src/js/v32_scorecard.js',
  'src/js/v32_inline_cropper.js',
  'src/js/v32_bootstrap.js',
];

function readSrc(relPath) {
  const fullPath = path.join(ROOT, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing source module: ${relPath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

function loadAndCheckJsModules(relPaths, eol) {
  const chunks = [];
  for (const relPath of relPaths) {
    const code = readSrc(relPath);
    new vm.Script(code, { filename: relPath });
    chunks.push(code);
  }
  return chunks.join(eol);
}

function replaceExact(haystack, token, value) {
  if (!haystack.includes(token)) {
    throw new Error(`Missing template placeholder: ${token}`);
  }
  return haystack.replace(token, () => value);
}

function maybeCompileTailwindCss() {
  const inputCss = path.join(ROOT, 'src/tailwind.input.css');
  const outCss = path.join(ROOT, 'src/tailwind.generated.css');
  const twCli = path.join(ROOT, 'node_modules/tailwindcss/lib/cli.js');
  if (!fs.existsSync(twCli) || !fs.existsSync(inputCss)) {
    return;
  }
  execFileSync(process.execPath, [twCli, '-i', inputCss, '-o', outCss, '--minify'], {
    cwd: ROOT,
    stdio: 'pipe'
  });
}

function assembleHtml(isCheck = false) {
  if (!isCheck) maybeCompileTailwindCss();
  const template = readSrc('src/index.template.html');
  const eol = template.includes('\r\n') ? '\r\n' : '\n';

  const tailwindCss = readSrc('src/tailwind.generated.css');
  const inlineStyles = readSrc('src/styles.css');
  const sidebarAndHeader = readSrc('src/html/sidebar_and_header.html');
  const views = readSrc('src/html/views.html');
  const ntaCbt = readSrc('src/html/nta_cbt.html');
  const modals = readSrc('src/html/modals.html');
  const v32Modals = readSrc('src/html/v32_modals.html');

  const mainScript = loadAndCheckJsModules(MAIN_JS_MODULES, eol);
  const v32ModuleScript = loadAndCheckJsModules(V32_JS_MODULES, eol);

  let html = template;
  html = replaceExact(html, '{{TAILWIND_CSS}}', tailwindCss);
  html = replaceExact(html, '{{INLINE_STYLES}}', inlineStyles);
  html = replaceExact(html, '{{HTML_SIDEBAR_AND_HEADER}}', sidebarAndHeader);
  html = replaceExact(html, '{{HTML_VIEWS}}', views);
  html = replaceExact(html, '{{HTML_NTA_CBT}}', ntaCbt);
  html = replaceExact(html, '{{HTML_MODALS}}', modals);
  html = replaceExact(html, '{{MAIN_SCRIPT}}', mainScript);
  html = replaceExact(html, '{{HTML_V32_MODALS}}', v32Modals);
  html = replaceExact(html, '{{V32_MODULE_SCRIPT}}', v32ModuleScript);

  // Verify every inline <script> block in the assembled HTML compiles cleanly
  const scriptMatches = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
  scriptMatches.forEach((m, idx) => {
    const typeMatch = m[0].match(/type=["']([^"']+)["']/i);
    if (typeMatch && /ld\+json/i.test(typeMatch[1])) {
      JSON.parse(m[1]);
      return;
    }
    new vm.Script(m[1], { filename: `assembled-inline-script-${idx + 1}.js` });
  });

  return html;
}

function main() {
  const isCheck = process.argv.includes('--check');
  const assembled = assembleHtml(isCheck);
  const assembledBuf = Buffer.from(assembled, 'utf8');
  const assembledSha = crypto.createHash('sha256').update(assembledBuf).digest('hex');

  if (isCheck) {
    if (!fs.existsSync(OUT_FILE)) {
      console.error('[build --check] index.html does not exist.');
      process.exit(1);
    }
    const currentBuf = fs.readFileSync(OUT_FILE);
    const currentSha = crypto.createHash('sha256').update(currentBuf).digest('hex');
    if (!assembledBuf.equals(currentBuf)) {
      console.error(`[build --check] index.html is out of sync with src/ (disk=${currentSha.slice(0, 12)}, src=${assembledSha.slice(0, 12)}). Run: node scripts/build.mjs`);
      process.exit(1);
    }
    console.log(`[build --check] OK: index.html matches src/ (${assembledBuf.length} bytes, sha256:${assembledSha.slice(0, 12)})`);
    return;
  }

  fs.writeFileSync(OUT_FILE, assembledBuf);
  const lineCount = assembled.split(/\r?\n/).length;
  const totalModules = 2 + 5 + MAIN_JS_MODULES.length + V32_JS_MODULES.length;
  console.log(`Built index.html from ${totalModules} src/ files (${lineCount} lines, ${assembledBuf.length} bytes, sha256:${assembledSha.slice(0, 12)})`);
}

main();
