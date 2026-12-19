    // ==================== PATTERN AUTO-CROPPER (FOOTER-SAFE + TIGHT TRIM + AUTO PARAGRAPH BUNDLING) ====================
    function trimRegionBottomPx(canvas, xLeftPx, xRightPx, yTopPx, yBottomPx, minTextBottomPx, skipLeftMarginPct = 0.08) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      const sx = Math.max(0, Math.floor(xLeftPx + (xRightPx - xLeftPx) * skipLeftMarginPct));
      const ex = Math.min(w, Math.ceil(xRightPx - (xRightPx - xLeftPx) * 0.02));
      const sy = Math.max(0, Math.floor(yTopPx));
      const ey = Math.min(h, Math.ceil(yBottomPx));
      const scanW = ex - sx;
      const scanH = ey - sy;
      if (scanW <= 4 || scanH <= 12) return yBottomPx;

      const imgData = ctx.getImageData(sx, sy, scanW, scanH).data;
      const floorRow = Math.max(0, Math.min(scanH - 1, Math.ceil(minTextBottomPx - sy)));
      let lastInkRow = floorRow;
      for (let row = scanH - 1; row >= floorRow; row--) {
        let darkCount = 0;
        const rowOffset = row * scanW * 4;
        for (let col = 0; col < scanW; col += 2) {
          const idx = rowOffset + col * 4;
          if (Math.min(imgData[idx], imgData[idx + 1], imgData[idx + 2]) < 155 && (imgData[idx] + imgData[idx + 1] + imgData[idx + 2]) < 520) {
            darkCount++;
            if (darkCount >= 3) break;
          }
        }
        if (darkCount >= 3) {
          lastInkRow = row;
          break;
        }
      }
      return Math.min(yBottomPx, Math.max(yTopPx + 24, sy + lastInkRow + 14));
    }

    function findCleanCutAboveY(canvas, xLeftPx, xRightPx, minSearchY, rawYTop, skipLeftMarginPct = 0.08) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width, h = canvas.height;
      const sx = Math.max(0, Math.floor(xLeftPx + (xRightPx - xLeftPx) * skipLeftMarginPct));
      const ex = Math.min(w, Math.ceil(xRightPx - (xRightPx - xLeftPx) * 0.02));
      const sy = Math.max(0, Math.floor(minSearchY));
      const ey = Math.min(h - 1, Math.ceil(rawYTop + 2));
      const scanW = ex - sx;
      const scanH = ey - sy + 1;
      if (scanW <= 4 || scanH <= 4) return rawYTop;

      const imgData = ctx.getImageData(sx, sy, scanW, scanH).data;
      const isRowWhite = new Uint8Array(scanH);
      for (let r = 0; r < scanH; r++) {
        let darkCount = 0;
        const off = r * scanW * 4;
        for (let c = 0; c < scanW; c += 2) {
          const i = off + c * 4;
          if (Math.min(imgData[i], imgData[i + 1], imgData[i + 2]) < 155 && (imgData[i] + imgData[i + 1] + imgData[i + 2]) < 520) {
            darkCount++;
            if (darkCount >= 2) break;
          }
        }
        isRowWhite[r] = darkCount < 2 ? 1 : 0;
      }

      // Collect contiguous white horizontal bands walking UPWARD from rawYTop
      const gaps = [];
      let r = scanH - 1;
      while (r >= 0) {
        if (isRowWhite[r]) {
          const endR = r;
          while (r >= 0 && isRowWhite[r]) r--;
          const startR = r + 1;
          gaps.push({ startY: sy + startR, endY: sy + endR, height: endR - startR + 1 });
        } else {
          r--;
        }
      }

      // 1. Check whether an upward-protruding inline diagram/reaction actually CROSSES or touches rawYTop.
      //    (rawYTop is already ~6px above the question text line. If there is a clean horizontal white gap
      //    of >= 4px above rawYTop, any diagram above that gap belongs to the PREVIOUS question — never steal it!)
      const rawIdx = Math.max(0, Math.min(scanH - 1, Math.round(rawYTop) - sy));
      let inkRowsAbove = 0;
      let firstInkAboveRaw = -1;
      for (let r = rawIdx; r >= 0; r--) {
        if (!isRowWhite[r]) {
          inkRowsAbove++;
          if (firstInkAboveRaw === -1) firstInkAboveRaw = r;
        }
      }
      const gapImmediatelyAboveRaw = firstInkAboveRaw === -1 ? scanH : (rawIdx - firstInkAboveRaw);

      // Stay at rawYTop whenever there is a clean white separation (>= 4px) above rawYTop
      if (inkRowsAbove < 4 || gapImmediatelyAboveRaw >= 4) {
        const localGap = gaps.find((g) => rawYTop >= g.startY - 3 && rawYTop <= g.endY + 3 && g.height >= 2);
        if (localGap) return Math.max(localGap.startY + 2, localGap.endY - 4);
        return rawYTop;
      }

      // 2. Ink genuinely crosses rawYTop (e.g. an inline benzene ring/reaction arrow aligned with "9)" or "14)").
      //    Walk upward ONLY to the NEAREST clean whitespace valley (>= 6px) strictly above the touching ink
      //    so we capture the protruding structure without leaping over a separate diagram from the previous question!
      const majorGapsAboveInk = gaps.filter((g) => g.height >= 6 && g.endY < sy + firstInkAboveRaw);
      if (majorGapsAboveInk.length > 0) {
        const nearestMajor = majorGapsAboveInk[0];
        return Math.round((nearestMajor.startY + nearestMajor.endY) / 2);
      }

      // 3. Fallback: pick the tallest white gap (>= 3px) strictly inside [minSearchY, rawYTop], or minSearchY if diagram reaches top
      let bestGap = null;
      for (const g of gaps) {
        if (g.height >= 3 && (!bestGap || g.height > bestGap.height)) bestGap = g;
      }
      return bestGap ? Math.round((bestGap.startY + bestGap.endY) / 2) : Math.max(sy, Math.round(minSearchY));
    }

    function detectFooterCutY(canvas, allLines, pageW, pageH, bottomLimit, bottomMarginPct = 6) {
      const footerRegex = /(?:^|\s)(?:(?:E|HS|S)-\d+\/(?:\d+|ADI)|ADI\/E-\d+|Page\s*\d+|PHYSICS\/|CHEMISTRY\/|MATHEMATICS\/|MATHS\s*\/\s*R\s*#|BIOLOGY\/|GUIDED\s+REVISION|ALL\s+RIGHTS\s+RESERVED|ALLEN\s+CAREER|RESONANCE|FIITJEE|www\.|Join-\s*https?:\/\/|For\s+More\s+Material\s+Join|Rankers\s+Academy|Space\s+for\s+Rough\s+Work|Enthusiast\s+Course|Score-I|@[A-Za-z0-9_]{4,}|JOIN\s*[-–—:]?\s*@|रफ\s*कार्य|jQ\s+dk;Z)/i;
      const pageNumOnlyRegex = /^(?:\(?\d{1,3}\)?|\d{1,3}\s*\/\s*\d{1,3}|-\s*\d{1,3}\s*-)$/;
      let cutY = bottomLimit;
      let foundFooter = false;
      // Cut strictly above bottom-of-page inline lagged Answer Key boxes (e.g. Maths Race 01-55: "RACE # 14 MATHEMATICS | Q. 1 2 3 ... | A. C A B ...")
      for (let li = 0; li < allLines.length; li++) {
        const ln = allLines[li];
        if (ln.y >= pageH * 0.58 && /^(?:Q\.?|Que\.?)\s+1\s+2\b/i.test(ln.text.trim())) {
          const hasAnsBelow = allLines.slice(li + 1, li + 4).some((nxt) => /^(?:A\.?|Ans\.?)\s+[A-D0-9]/i.test(nxt.text.trim()));
          if (hasAnsBelow) {
            let boxTopY = ln.minY - 8;
            // Also exclude the preceding "RACE # XX" or "ANSWER KEY" title line immediately above the Q./A. box
            if (li > 0 && (ln.y - allLines[li - 1].y) <= 36 && /(?:RACE\s*[#\-]|ANSWER\s*KEY|DPP\s*#)/i.test(allLines[li - 1].text)) {
              boxTopY = allLines[li - 1].minY - 10;
            }
            cutY = Math.min(cutY, boxTopY);
            foundFooter = true;
            break;
          }
        }
      }
      for (const ln of allLines) {
        if (ln.y >= pageH * 0.86 && footerRegex.test(ln.text)) {
          cutY = Math.min(cutY, ln.minY - 10);
          foundFooter = true;
          continue;
        }
        // Only treat a standalone number as a page-number footer if it is >= 1, near the very bottom (>= 92.5%),
        // horizontally centered or at the far right (NEVER a superscript/subscript digit like '2' or '0' at the question margin!),
        // and vertically separated from question text lines.
        if (ln.y >= pageH * 0.925 && pageNumOnlyRegex.test(ln.text)) {
          const numVal = parseInt(ln.text.replace(/[^0-9]/g, ''), 10);
          const firstX = ln.items?.[0]?.x ?? 0;
          const isCenteredOrRight = (firstX >= pageW * 0.35 && firstX <= pageW * 0.65) || firstX >= pageW * 0.80;
          const hasAdjacentText = allLines.some((other) => other !== ln && Math.abs(other.y - ln.y) < 18 && other.text.length >= 4);
          if (!Number.isNaN(numVal) && numVal >= 1 && isCenteredOrRight && !hasAdjacentText) {
            cutY = Math.min(cutY, ln.minY - 10);
            foundFooter = true;
          }
        }
      }
      // Detect ONLY a true continuous horizontal footer divider rule (unbroken dark run >= 45% of width),
      // NEVER dense serif question text which has gaps between every letter/word!
      const ctx = canvas.getContext('2d');
      const scanTop = Math.max(0, Math.floor(Math.min(cutY, pageH * 0.95) - pageH * 0.06));
      const scanBot = Math.min(canvas.height - 1, Math.ceil(Math.max(cutY, pageH * 0.96)));
      const sx = Math.floor(pageW * 0.08), ex = Math.floor(pageW * 0.92), sw = ex - sx;
      if (sw > 40 && scanBot > scanTop) {
        const data = ctx.getImageData(sx, scanTop, sw, scanBot - scanTop).data;
        const samples = Math.floor(sw / 2);
        for (let r = scanBot - scanTop - 1; r >= 0; r--) {
          let dark = 0, run = 0, maxRun = 0;
          const off = r * sw * 4;
          for (let c = 0; c < sw; c += 2) {
            const i = off + c * 4;
            if (data[i] < 160 && data[i + 1] < 160 && data[i + 2] < 160) {
              dark++;
              run++;
              if (run > maxRun) maxRun = run;
            } else {
              run = 0;
            }
          }
          if (dark / samples > 0.70 && maxRun >= samples * 0.45) {
            cutY = Math.min(cutY, scanTop + r - 8);
            foundFooter = true;
            break;
          }
        }
      }
      // If NO footer text and NO footer rule exist on this page, relax default 6% bottom margin to 97.5%
      // so questions starting near the bottom of the page (e.g. y=0.93..0.95) are never silently dropped!
      if (!foundFooter && bottomMarginPct <= 6) {
        cutY = Math.max(cutY, pageH * 0.975);
      }
      return Math.max(pageH * 0.50, cutY);
    }

    function parseParagraphTargetQNums(lineText) {
      const mRange = lineText.match(/(?:Paragraph|Passage|Comprehension|Question\s+Stem|Stem|Common\s+(?:Content|Context|Data|Information|Passage))[^0-9]{0,50}(\d{1,3})\s*(?:to|and|&|-|–|—)\s*(\d{1,3})/i);
      if (mRange) {
        const a = parseInt(mRange[1], 10), b = parseInt(mRange[2], 10);
        if (!Number.isNaN(a) && !Number.isNaN(b) && b >= a && (b - a) <= 12) {
          const out = [];
          for (let k = a; k <= b; k++) out.push(k);
          return out;
        }
      }
      const mList = lineText.match(/(?:Paragraph|Passage|Comprehension|Question\s+Stem|Stem|Common\s+(?:Content|Context|Data|Information|Passage))[^0-9]{0,50}(\d{1,3}(?:\s*(?:,|and|&)\s*\d{1,3})+)/i);
      if (mList) {
        return mList[1].split(/\s*(?:,|and|&)\s*/i).map((x) => parseInt(x, 10)).filter((n) => !Number.isNaN(n));
      }
      return [];
    }

    // Visually detects multi-test start pages on 100% scanned image-only PDFs (double-rule header bar)
    function detectVisualTestStartOnCanvas(canvas) {
      const H = canvas.height, W = canvas.width;
      if (H < 200 || W < 200) return { isTestStart: false };
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const yTop = Math.floor(H * 0.06);
      const yBot = Math.ceil(H * 0.22);
      const scanH = yBot - yTop;
      const x0 = Math.floor(W * 0.08);
      const x1 = Math.ceil(W * 0.92);
      const scanW = x1 - x0;
      if (scanH < 20 || scanW < 80) return { isTestStart: false };

      const img = ctx.getImageData(x0, yTop, scanW, scanH).data;
      const rules = [];
      let inRule = false, rStart = 0, rGap = 0;
      for (let y = 0; y < scanH; y++) {
        let darkCount = 0;
        const rowOff = y * scanW * 4;
        for (let x = 0; x < scanW; x++) {
          const idx = rowOff + x * 4;
          if (img[idx] < 125 && img[idx + 1] < 125 && img[idx + 2] < 125) darkCount++;
        }
        const isRuleRow = (darkCount / scanW) >= 0.78;
        if (isRuleRow) {
          if (!inRule) { inRule = true; rStart = y; }
          rGap = 0;
        } else if (inRule) {
          rGap++;
          if (rGap > 3) {
            const rEnd = y - rGap;
            if ((rEnd - rStart + 1) <= Math.max(6, H * 0.006)) {
              rules.push({ yStart: yTop + rStart, yEnd: yTop + rEnd, yCenter: yTop + (rStart + rEnd) / 2 });
            }
            inRule = false;
            rGap = 0;
          }
        }
      }
      if (inRule) {
        const rEnd = scanH - 1 - rGap;
        if ((rEnd - rStart + 1) <= Math.max(6, H * 0.006)) {
          rules.push({ yStart: yTop + rStart, yEnd: yTop + rEnd, yCenter: yTop + (rStart + rEnd) / 2 });
        }
      }
      // A new test start page has 2 full-width horizontal rules framing the "RACE # XX ... PHYSICS" title strip (1.2%–5.5% of page height apart)
      for (let i = 0; i < rules.length; i++) {
        for (let j = i + 1; j < rules.length; j++) {
          const dy = rules[j].yCenter - rules[i].yCenter;
          if (dy >= H * 0.012 && dy <= H * 0.055) {
            return { isTestStart: true, headerBottomY: rules[j].yEnd + 4 };
          }
        }
      }
      return { isTestStart: false };
    }

    function detectVisualQuestionBlocksOnCanvas(canvas, colLeftPx, colRightPx, minYStart = 0) {
      const H = canvas.height, W = canvas.width;
      if (H < 60 || W < 60) return { mode: 'none', blocks: [] };
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      // On single-column pages, trim far-left (< 6.8%) and far-right (> 93.5%) edge strips so vertical rotated margin watermarks never corrupt marginMinX outdent detection!
      const isFullWidthCol = (colRightPx - colLeftPx) > W * 0.70;
      const x0 = Math.max(isFullWidthCol ? Math.floor(W * 0.068) : 0, Math.floor(colLeftPx));
      const x1 = Math.min(isFullWidthCol ? Math.ceil(W * 0.935) : W, Math.ceil(colRightPx));
      const colW = x1 - x0;
      if (colW < 40) return { mode: 'none', blocks: [] };

      // Scan almost full page height (0.5% to 99%) so top-of-page "Question No. X" labels aren't clipped
      const yStart = Math.max(minYStart > 0 ? Math.floor(minYStart) : 0, Math.floor(H * 0.005));
      const yEnd = Math.min(H, Math.ceil(H * 0.99));
      const scanH = yEnd - yStart;
      if (scanH < 40) return { mode: 'none', blocks: [] };

      const img = ctx.getImageData(x0, yStart, colW, scanH).data;
      const active = new Uint8Array(scanH);
      const rowMinX = new Int32Array(scanH).fill(colW);
      const rowMaxX = new Int32Array(scanH).fill(-1);

      // Dark-ink filter (R, G, B < 145) ignores pink/red/light-gray watermarks completely
      for (let y = 0; y < scanH; y++) {
        let darkCount = 0;
        let minX = colW, maxX = -1;
        const rowOff = y * colW * 4;
        for (let x = 0; x < colW; x++) {
          const i = rowOff + x * 4;
          if (img[i] < 145 && img[i + 1] < 145 && img[i + 2] < 145) {
            darkCount++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
          }
        }
        if (darkCount >= 3) {
          active[y] = 1;
          rowMinX[y] = minX;
          rowMaxX[y] = maxX;
        }
      }

      // Build contiguous horizontal ink bands (merging tiny <= 4px vertical gaps)
      const bands = [];
      let inBand = false, bStart = 0, gap = 0;
      const pushBand = (bs, be) => {
        let minX = colW, maxX = -1;
        for (let r = bs; r <= be; r++) {
          if (active[r]) {
            if (rowMinX[r] < minX) minX = rowMinX[r];
            if (rowMaxX[r] > maxX) maxX = rowMaxX[r];
          }
        }
        if (maxX >= minX) {
          bands.push({
            y0: yStart + bs,
            y1: yStart + be,
            h: be - bs + 1,
            leftPct: minX / colW,
            rightPct: maxX / colW
          });
        }
      };

      for (let y = 0; y < scanH; y++) {
        if (active[y]) {
          if (!inBand) { inBand = true; bStart = y; }
          gap = 0;
        } else if (inBand) {
          gap++;
          if (gap > 4) {
            pushBand(bStart, y - gap);
            inBand = false;
            gap = 0;
          }
        }
      }
      if (inBand) pushBand(bStart, scanH - 1 - gap);
      if (bands.length === 0) return { mode: 'none', blocks: [] };

      // Detect blank ruled "Important Notes" / "Rough Work" pages (even if the header is a cursive graphic image!):
      // Ruled pages consist predominantly of thin (<= 10px tall), wide (>= 55% column width) horizontal lines.
      const thinWideRuleBands = bands.filter((b) => b.h <= 10 && (b.rightPct - b.leftPct) >= 0.55);
      if (thinWideRuleBands.length >= 6 && (thinWideRuleBands.length / bands.length) >= 0.55) {
        return { mode: 'notes', blocks: [] };
      }

      // Primary visual splitter: Header-Anchored (ideal for scanned JEE tests)
      // Looks for centered subheader ("Only One Option Correct Type" / "Numerical Type") + left "Question No. X" band above it
      const rawAnchors = [];
      for (let idx = 0; idx < bands.length; idx++) {
        const b = bands[idx];
        const center = (b.leftPct + b.rightPct) / 2;
        const width = b.rightPct - b.leftPct;
        if (b.h >= 10 && b.h <= 34 && b.leftPct >= 0.24 && b.leftPct <= 0.48 && b.rightPct >= 0.52 && b.rightPct <= 0.76 && center >= 0.43 && center <= 0.57 && width >= 0.09 && width <= 0.44) {
          let qLabelIdx = -1;
          for (let pi = idx - 1; pi >= 0; pi--) {
            const prev = bands[pi];
            const dy = b.y0 - prev.y1;
            if (dy < 6) continue;
            if (dy > 72) break;
            if (prev.leftPct <= 0.16 && prev.rightPct <= 0.34 && prev.h <= 28) {
              // Reject wrapped continuation lines sitting directly below a full-width question sentence
              const prevAbove = pi > 0 ? bands[pi - 1] : null;
              const isWrappedCont = prevAbove && (prev.y0 - prevAbove.y1) <= 18 && (prevAbove.rightPct - prevAbove.leftPct) >= 0.45 && prev.leftPct >= prevAbove.leftPct + 0.025;
              if (!isWrappedCont) {
                qLabelIdx = pi;
                break;
              }
            }
          }
          if (qLabelIdx !== -1) {
            rawAnchors.push({ yTop: Math.max(2, bands[qLabelIdx].y0 - 8), labelIdx: qLabelIdx });
          } else if (b.y0 < H * 0.09) {
            rawAnchors.push({ yTop: 2, labelIdx: idx });
          }
        }
      }

      if (rawAnchors.length > 0) {
        const anchors = [];
        for (const a of rawAnchors) {
          if (anchors.length === 0 || a.yTop - anchors[anchors.length - 1].yTop > 40) anchors.push(a);
        }
        const blocks = [];
        for (let i = 0; i < anchors.length; i++) {
          const cur = anchors[i];
          const next = anchors[i + 1] || null;
          let y1Limit = next ? next.yTop - 4 : yEnd;

          // Exclude top-of-page section/subject banner sitting directly above the FIRST "Question No. 1"
          if (i === 0 && cur.labelIdx > 0) {
            const firstPrev = bands[cur.labelIdx - 1];
            const gapToFirst = cur.yTop - firstPrev.y1;
            if (firstPrev.h <= 34 && firstPrev.y0 <= H * 0.14 && gapToFirst <= 45 && cur.yTop > firstPrev.y1) {
              // Keep cur.yTop strictly below the banner
              cur.yTop = Math.max(cur.yTop, firstPrev.y1 + 6);
            }
          }
          // Exclude mid-page section headers sitting right above the next question's "Question No. 1"
          if (next && next.labelIdx > 0) {
            const prevBand = bands[next.labelIdx - 1];
            const gapToNext = next.yTop - prevBand.y1;
            const prevPrevBand = next.labelIdx > 1 ? bands[next.labelIdx - 2] : null;
            const gapAbovePrev = prevPrevBand ? (prevBand.y0 - prevPrevBand.y1) : 999;
            if (prevBand.h <= 28 && prevBand.leftPct <= 0.25 && gapToNext <= 36 && gapAbovePrev >= 42) {
              y1Limit = Math.min(y1Limit, prevBand.y0 - 6);
            }
          }

          // Trim trailing whitespace using the watermark-free dark-ink mask
          const rel0 = Math.max(0, cur.yTop - yStart);
          const rel1 = Math.min(scanH - 1, y1Limit - yStart);
          let lastDarkRel = -1;
          for (let r = rel1; r >= rel0; r--) {
            if (active[r]) { lastDarkRel = r; break; }
          }
          if (lastDarkRel !== -1) {
            const actualY1 = Math.min(H, yStart + lastDarkRel + 10);
            if (actualY1 - cur.yTop >= 35) blocks.push({ yTop: cur.yTop, yBottom: actualY1 });
          }
        }
        if (blocks.length > 0) return { mode: 'anchored', blocks };
      }

      // Detect top header banner rule (in top 21% of page) & bottom footer (bottom 6.5%)
      let headerCutY = Math.floor(H * 0.02);
      const maxHdrScan = Math.min(scanH - 1, Math.floor(H * 0.21) - yStart);
      for (let r = 0; r <= maxHdrScan; r++) {
        if (active[r] && rowMaxX[r] - rowMinX[r] >= colW * 0.65) {
          // Verify genuine solid horizontal rule line (>= 75% dark pixels across span; never dense text)
          let darkRow = 0;
          const rowOff = r * colW * 4;
          for (let x = rowMinX[r]; x <= rowMaxX[r]; x++) {
            const idxPx = rowOff + x * 4;
            if (img[idxPx] < 125 && img[idxPx + 1] < 125 && img[idxPx + 2] < 125) darkRow++;
          }
          if (darkRow >= (rowMaxX[r] - rowMinX[r]) * 0.75) {
            headerCutY = Math.max(headerCutY, yStart + r + 6);
          }
        }
      }
      let footerCutY = Math.floor(H * 0.935);
      // Detect mid-page "Space for Rough Work" divider rule (solid horizontal rule >= 60% colW in lower 55% of page followed by <= 2 short bands and blank space)
      const roughScanStart = Math.max(0, Math.floor(H * 0.42) - yStart);
      const roughScanEnd = Math.min(scanH - 1, footerCutY - yStart);
      for (let r = roughScanStart; r < roughScanEnd; r++) {
        if (active[r] && (rowMaxX[r] - rowMinX[r]) >= colW * 0.60) {
          let darkRow = 0;
          const rowOff = r * colW * 4;
          for (let x = rowMinX[r]; x <= rowMaxX[r]; x++) {
            const idxPx = rowOff + x * 4;
            if (img[idxPx] < 125 && img[idxPx + 1] < 125 && img[idxPx + 2] < 125) darkRow++;
          }
          if (darkRow >= (rowMaxX[r] - rowMinX[r]) * 0.78) {
            const absRuleY = yStart + r;
            const bandsBelow = bands.filter((b) => b.y0 > absRuleY + 2 && b.y1 < footerCutY);
            if (bandsBelow.length <= 2 && bandsBelow.every((b) => b.h <= 26 && (b.rightPct - b.leftPct) <= 0.35)) {
              const lastBelowY = bandsBelow.length > 0 ? bandsBelow[bandsBelow.length - 1].y1 : absRuleY;
              if ((footerCutY - lastBelowY) >= H * 0.14) {
                footerCutY = Math.min(footerCutY, absRuleY - 6);
                break;
              }
            }
          }
        }
      }

      // Rebuild clean body bands strictly between headerCutY and footerCutY (with smaller 8px vertical merge so Q1 separates from header)
      const bodyBands = [];
      let bbIn = false, bbStart = 0, bbMinX = colW;
      const rFrom = Math.max(0, headerCutY - yStart);
      const rTo = Math.min(scanH, footerCutY - yStart);
      for (let r = rFrom; r < rTo; r++) {
        if (active[r]) {
          if (!bbIn) { bbIn = true; bbStart = r; bbMinX = rowMinX[r]; }
          else if (rowMinX[r] < bbMinX) bbMinX = rowMinX[r];
        } else if (bbIn) {
          bbIn = false;
          const y0Abs = yStart + bbStart, y1Abs = yStart + r - 1;
          if (bodyBands.length > 0 && y0Abs - bodyBands[bodyBands.length - 1].y1 <= 3) {
            bodyBands[bodyBands.length - 1].y1 = y1Abs;
            bodyBands[bodyBands.length - 1].minX = Math.min(bodyBands[bodyBands.length - 1].minX, bbMinX);
          } else {
            bodyBands.push({ y0: y0Abs, y1: y1Abs, minX: bbMinX });
          }
        }
      }
      if (bbIn) {
        const y0Abs = yStart + bbStart, y1Abs = yStart + rTo - 1;
        bodyBands.push({ y0: y0Abs, y1: y1Abs, minX: bbMinX });
      }

      // Secondary visual splitter: Left-Margin Outdent Splitter (splits scanned numbered sheets like RACE p.8 where "1.", "2.", "3.", "4." sit at the left margin and options/diagrams are indented right)
      if (bodyBands.length >= 2) {
        const marginMinX = Math.min(...bodyBands.map((b) => b.minX));
        const outdented = bodyBands.filter((b) => b.minX <= marginMinX + 20);
        const indented = bodyBands.filter((b) => b.minX >= marginMinX + 28);
        if (outdented.length >= 2 && indented.length >= 1) {
          const outBlocks = [];
          let curY0 = null, curY1 = null;
          for (const b of bodyBands) {
            const isQStart = b.minX <= marginMinX + 20;
            if (curY0 === null) {
              curY0 = b.y0; curY1 = b.y1;
            } else if (isQStart && (b.y0 - curY0) >= 55) {
              if (curY1 - curY0 >= 30) outBlocks.push({ yTop: Math.max(headerCutY, curY0 - 8), yBottom: Math.min(footerCutY, curY1 + 10) });
              curY0 = b.y0; curY1 = b.y1;
            } else {
              curY1 = Math.max(curY1, b.y1);
            }
          }
          if (curY0 !== null && curY1 - curY0 >= 30) {
            outBlocks.push({ yTop: Math.max(headerCutY, curY0 - 8), yBottom: Math.min(footerCutY, curY1 + 10) });
          }
          if (outBlocks.length >= 2) return { mode: 'outdent', blocks: outBlocks };
        } else if (outdented.length === 1 && indented.length >= 2 && outdented[0].y0 <= headerCutY + Math.max(80, H * 0.14)) {
          // Single-question page (e.g. full-page Matrix Match Q10 or final page Q9): keep entire question intact instead of splitting its indented rows by whitespace gaps
          const singleTop = Math.max(headerCutY, outdented[0].y0 - 8);
          const singleBot = Math.min(footerCutY, bodyBands[bodyBands.length - 1].y1 + 10);
          if (singleBot - singleTop >= 35) {
            return { mode: 'outdent', blocks: [{ yTop: singleTop, yBottom: singleBot }] };
          }
        }
      }

      // Tertiary visual splitter: General Scanned PDF Fallback (large vertical whitespace gaps)
      const useBands = bodyBands.length > 0 ? bodyBands : bands;
      const gapThresh = Math.max(48, Math.floor(H * 0.04));
      const blocks = [];
      let curY0 = null, curY1 = null;
      for (const b of useBands) {
        if (curY0 === null) {
          curY0 = b.y0; curY1 = b.y1;
        } else if (b.y0 - curY1 >= gapThresh) {
          if (curY1 - curY0 >= 35) blocks.push({ yTop: Math.max(headerCutY, curY0 - 8), yBottom: Math.min(footerCutY, curY1 + 10) });
          curY0 = b.y0; curY1 = b.y1;
        } else {
          curY1 = Math.max(curY1, b.y1);
        }
      }
      if (curY0 !== null && curY1 - curY0 >= 35) {
        blocks.push({ yTop: Math.max(headerCutY, curY0 - 8), yBottom: Math.min(footerCutY, curY1 + 10) });
      }
      return { mode: 'gap', blocks };
    }

    function countKrutiDevHindiHits(str) {
      const s = String(str || '');
      // High-precision legacy ASCII KrutiDev Hindi tokens (used in Allen/NTA bilingual PDFs like 2-Score-I FST-1)
      const kdMatches = s.match(/(?:^|\s)(?:fdlh|gSA|gSa|esa|rFkk|iz'u|izR;sd|vf\/kdre|mÙkj|fcUnq|vlfedk|jQ\s+dk;Z|fy¶V|vkSj|gksrk|gksrh|gksrs|dks|bl\s+\[k\.M|\[k\.M|vkorZdky|,d\s+[a-z]{2,}|ljy\s+yksyd|lUrq"V)(?=[\s\.,;:\)\-–—]|$)/g) || [];
      return kdMatches.length;
    }

    function isHindiDominantText(str) {
      const s = String(str || '');
      if (countKrutiDevHindiHits(s) >= 3) return true;
      const dev = (s.match(/[\u0900-\u097F]/g) || []).length;
      if (dev < 6) return false;
      const lat = (s.match(/[A-Za-z]/g) || []).length;
      return dev >= 18 || dev >= lat * 0.45;
    }

    function isHindiLineText(str) {
      const s = String(str || '');
      if (countKrutiDevHindiHits(s) >= 2) return true;
      const dev = (s.match(/[\u0900-\u097F]/g) || []).length;
      if (dev < 4) return false;
      const lat = (s.match(/[A-Za-z]/g) || []).length;
      return dev >= 10 || dev >= lat * 0.45;
    }

    async function runPatternExtractionOnDoc(pdfDoc, pageList, regexStr, numCols, topMarginPct, bottomMarginPct, withMeta = false, isSolutionMode = false, extraOpts = {}) {
      return runWithBackgroundKeepAlive(isSolutionMode ? 'Cropping Solutions' : 'Processing PDF', async () => {
        return await _runPatternExtractionOnDocImpl(pdfDoc, pageList, regexStr, numCols, topMarginPct, bottomMarginPct, withMeta, isSolutionMode, extraOpts);
      });
    }
    async function _runPatternExtractionOnDocImpl(pdfDoc, pageList, regexStr, numCols, topMarginPct, bottomMarginPct, withMeta = false, isSolutionMode = false, extraOpts = {}) {
      let regex;
      try { regex = new RegExp(regexStr, 'i'); }
      catch { showToast('Invalid Regular Expression pattern.', 'error'); return withMeta ? { questions: [], paragraphs: [] } : []; }

      const results = [];
      const paragraphs = [];
      const renderScale = (typeof getPdfRenderScale === 'function') ? getPdfRenderScale() : 2.2;
      const offCanvas = document.createElement('canvas');
      const offCtx = offCanvas.getContext('2d');

      const sectionBreakRegex = /(?:\bEXERCISE\s*(?:[#:\-–—]+\s*)?\(?\s*(?:J(?:EE)?[\s-]*MAINS?|MAINS?|IIT[\s-]*QUESTIONS?|J(?:EE)?[\s-]*ADV(?:ANCE[D]?)?|ADV(?:ANCE[D]?)?|JM|JA|O|S|[IVX]+|\d+)\)?|\b(?:SECTION|PART)\s*[-–—:\s]*(?:[IVX]+|\d+)(?:\s*\([ivx]+\))?(?:\s*[:\(]|$)|\bMaximum\s+Marks\s*:|\b(?:Linked\s+Comprehension|Multiple\s+Correct\s+Answer|Single\s+Correct\s+Answer|Integer\s+Type|Numerical\s+Value\s+Type|Matrix\s+Match\s+Type|Subjective\s+Type|Comprehension\s+Type)\b|^This\s+section\s+contains\b)/i;
      const paraHeaderRegex = /(?:^(?:Paragraph|Passage|Comprehension|Question\s+Stem|Common\s+(?:Content|Context|Data|Information|Passage))\b|\b(?:Paragraph|Passage|Comprehension|Question\s+Stem|Stem|Common\s+(?:Content|Context|Data|Information|Passage))\s+(?:for|based\s+on)\s+Q)/i;
      const answerKeyHeaderRegex = /(?:^(?:(?:OFFICIAL|FINAL|PROVISIONAL|TENTATIVE)\s+)?(?:ANSWER[\s\-–—]*KEY|ANSWERS(?:\s+KEY)?|KEY\s*(?:TO\s*(?:QUESTIONS|EXERCISES?)|(?:&|AND)\s*SOLUTIONS?)|HINTS?\s*(?:&|AND)\s*(?:SOLUTIONS?|ANSWERS?)|HINT\s*[-–—]\s*SHEET|DETAILED\s+SOLUTIONS?)\b|\bANSWER[\s\-–—]*KEY\s*$|^SOLUTIONS?\s*[:\-–—]?$)/i;
      let activeSectionName = '';
      let activePartSubject = '';
      let activeTestGroup = '';
      let seenQNumsInTestGroup = new Set();
      let seenQNumsTestGroupKey = '';
      let hitAnswerKeySection = false;
      let skippedAnswerKeyPages = 0;
      const skippedAnswerKeyPageNums = [];
      let visualFallbackPages = 0;
      let autoDetectedTwoColEnglish = false;
      let ocrQuestionPages = 0;
      let visualSeqQNum = 1;
      let visualTestGroupIdx = 0;
      const docNameForGroup = String(extraOpts.docName || state.docs.questions?.name || '');
      // Declarative JSON Profile Auto-Match (profiles.json — offline-first, zero eval)
      let activeLayoutProfile = null;
      let profileAnchorRegex = null;
      let profileWatermarkRes = [];
      let profileSkipPageRes = [];
      let profileTestGroupRe = null;
      let profileAkHdrRes = [];
      let profileMaxStartXRatio = 0.28;
      let edunitiMeta = null;
      let edunitiIndexData = null;
      let edunitiHandwrittenKeyUrl = '';
      let isEdunitiImageBody = false;
      let isEdunitiDarkSlides = false;
      let chemConsMeta = null;
      let activeConsBlock = '';
      let activeConsBlockChapters = [];
      let activeConsSectionType = 'SCQ';
      window._activeForgePrepProfile = null;
      if (!isSolutionMode && typeof window.matchForgePrepProfile === 'function' && (window.FORGEPREP_PROFILES || []).length > 0) {
        try {
          let sampleTxt = '';
          const probePages = pageList.slice(0, 3);
          for (const pp of probePages) {
            const pObj = await pdfDoc.getPage(pp);
            const tc = await pObj.getTextContent();
            sampleTxt += ' ' + tc.items.map((it) => it.str || '').join(' ').slice(0, 1200);
          }
          activeLayoutProfile = window.matchForgePrepProfile(docNameForGroup, sampleTxt);
          if (activeLayoutProfile && activeLayoutProfile.layout) {
            const lay = activeLayoutProfile.layout;
            if (lay.columns === 2 && numCols === 1) autoDetectedTwoColEnglish = true;
            if (typeof lay.headerCropRatio === 'number' && lay.headerCropRatio > 0 && lay.headerCropRatio < 0.25 && topMarginPct <= 6) {
              topMarginPct = Math.round(lay.headerCropRatio * 100);
            }
            if (typeof lay.footerCropRatio === 'number' && lay.footerCropRatio > 0 && lay.footerCropRatio < 0.25 && bottomMarginPct <= 6) {
              bottomMarginPct = Math.round(lay.footerCropRatio * 100);
            }
            if (typeof lay.questionAnchorPattern === 'string' && lay.questionAnchorPattern.trim()) {
              try { profileAnchorRegex = new RegExp(lay.questionAnchorPattern, 'i'); } catch {}
            }
            if (typeof lay.maxStartXRatio === 'number' && lay.maxStartXRatio >= 0.20 && lay.maxStartXRatio <= 0.48) {
              profileMaxStartXRatio = lay.maxStartXRatio;
            }
            if (Array.isArray(lay.skipWatermarkPatterns)) {
              profileWatermarkRes = lay.skipWatermarkPatterns.map((p) => { try { return new RegExp(p, 'i'); } catch { return null; } }).filter(Boolean);
            }
            if (Array.isArray(lay.skipPagePatterns)) {
              profileSkipPageRes = lay.skipPagePatterns.map((p) => { try { return new RegExp(p, 'i'); } catch { return null; } }).filter(Boolean);
            }
            if (typeof lay.testGroupPattern === 'string' && lay.testGroupPattern.trim()) {
              try { profileTestGroupRe = new RegExp(lay.testGroupPattern, 'i'); } catch {}
            }
            if (Array.isArray(lay.answerKeyHeaderPatterns)) {
              profileAkHdrRes = lay.answerKeyHeaderPatterns.map((p) => { try { return new RegExp(p, 'i'); } catch { return null; } }).filter(Boolean);
            }
            if (lay.edunitiImageBodyMode) isEdunitiImageBody = true;
            if (lay.edunitiDarkSlideMode) isEdunitiDarkSlides = true;
            window._activeForgePrepProfile = activeLayoutProfile;
            window.efPipelineLog?.(docNameForGroup, 'profile_matched', `Applied offline JSON profile: ${activeLayoutProfile.id} (${activeLayoutProfile.name})`, 'info', { profileId: activeLayoutProfile.id });
          }
          chemConsMeta = window.detectChemConsolidateMeta?.(docNameForGroup, sampleTxt) || null;
          if (chemConsMeta) {
            if (chemConsMeta.defaultBlock) activeConsBlock = chemConsMeta.defaultBlock;
            if (chemConsMeta.defaultChapters?.length) activeConsBlockChapters = chemConsMeta.defaultChapters;
            autoDetectedTwoColEnglish = false;
            window.efPipelineLog?.(docNameForGroup, 'chem_consolidate_detected', `Detected Chemistry Consolidates book layout (${activeConsBlock || 'multi-block'})`, 'info');
          }
          edunitiMeta = chemConsMeta ? null : (window.detectEdunitiMeta?.(docNameForGroup, sampleTxt) || null);
          if (edunitiMeta) {
            if (edunitiMeta.isDarkSlides) isEdunitiDarkSlides = true;
            else {
              isEdunitiImageBody = true;
              if (numCols === 1) autoDetectedTwoColEnglish = true;
              if (topMarginPct <= 6) topMarginPct = 7.5;
              if (bottomMarginPct <= 6) bottomMarginPct = 8.5;
            }
            if (!edunitiMeta.isHcv && !edunitiMeta.isDarkSlides) {
              edunitiIndexData = await window.parseEdunitiIndexFromDoc?.(pdfDoc);
            }
            // Pre-render handwritten Answer Key page (Selected HCV last page or Top 100 Graphs last page)
            if ((edunitiMeta.isHcv || edunitiMeta.isDarkSlides) && pdfDoc.numPages >= 2) {
              try {
                const lastPg = await pdfDoc.getPage(pdfDoc.numPages);
                const lastTc = await lastPg.getTextContent();
                const lastTxt = lastTc.items.map((i) => i.str || '').join(' ');
                const lastAnsRows = lastTc.items.filter((i) => /^\d{1,3}\.\s*[a-dA-D0-9]/.test(String(i.str || '').trim())).length;
                if (lastAnsRows < 3 && (edunitiMeta.isDarkSlides || /Answer\s*Key/i.test(lastTxt))) {
                  const kVp = lastPg.getViewport({ scale: 1.5 });
                  const kCan = document.createElement('canvas');
                  kCan.width = kVp.width; kCan.height = kVp.height;
                  const kCtx = kCan.getContext('2d');
                  kCtx.fillStyle = '#ffffff';
                  kCtx.fillRect(0, 0, kCan.width, kCan.height);
                  await lastPg.render({ canvasContext: kCtx, viewport: kVp }).promise;
                  edunitiHandwrittenKeyUrl = kCan.toDataURL('image/jpeg', 0.85);
                }
              } catch {}
            }
          }
        } catch {}
      }
      const visualGroupPrefix = /race/i.test(docNameForGroup) ? 'RACE #' : (/grp|guided[\s_-]*revision/i.test(docNameForGroup) ? 'GRP #' : (/dpp/i.test(docNameForGroup) ? 'DPP #' : (/sheet/i.test(docNameForGroup) ? 'Sheet #' : 'Test #')));
      const onProgress = typeof extraOpts.onProgress === 'function' ? extraOpts.onProgress : null;
      let pageLoopIdx = 0;

      const buildPageLines = (textContent, viewport) => {
        const items = [];
        for (const item of textContent.items) {
          if (!item.str || !item.str.trim()) continue;
          const rawStr = item.str.trim();
          const tx = window.pdfjsLib.Util.transform(viewport.transform, item.transform);
          // Skip 90-degree rotated vertical margin text printed along left/right page edges
          const isVerticalRotated = Math.abs(item.transform[1] || 0) > Math.abs(item.transform[0] || 0) * 1.25;
          if (isVerticalRotated && (tx[4] < viewport.width * 0.10 || tx[4] > viewport.width * 0.90)) continue;
          if (/^node\d+\\/i.test(rawStr) || /\\Kota\\JEE/i.test(rawStr)) continue;
          items.push({ str: item.str, x: tx[4], y: tx[5], w: Math.max(4, Math.abs((item.width || 0) * (viewport.scale || 1)) || (item.str.length * 5.5)), h: Math.min(34, Math.max(8, Math.abs(tx[3]) || 12)) });
        }
        items.sort((a, b) => a.y - b.y || a.x - b.x);
        const grouped = [];
        for (const it of items) {
          const last = grouped[grouped.length - 1];
          if (last && Math.abs(last.y - it.y) <= 8) last.items.push(it);
          else grouped.push({ y: it.y, minY: it.y - it.h, items: [it] });
        }
        for (const ln of grouped) {
          ln.items.sort((a, b) => a.x - b.x);
          ln.text = ln.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
        }
        return { items, lines: grouped };
      };

      for (const pNum of pageList) {
        if (window._efAbortBatchNow || window._efBatchAbortController?.signal?.aborted) break;
        pageLoopIdx++;
        if (onProgress) {
          onProgress(pageLoopIdx, pageList.length, pNum);
          const pctTitle = Math.round((pageLoopIdx / Math.max(1, pageList.length)) * 100);
          setBgProgressTitle(`PDF ${pctTitle}% (p.${pNum})`);
          if (pageLoopIdx === 1 || pageLoopIdx % 2 === 0 || pageLoopIdx === pageList.length) {
            await bgYield();
          }
        }
        const page = await pdfDoc.getPage(pNum);
        const viewport = page.getViewport({ scale: renderScale });
        const textContent = await page.getTextContent();
        const pageW = viewport.width, pageH = viewport.height;
        const topLimit = pageH * (topMarginPct / 100);
        const bottomLimit = pageH * (1 - bottomMarginPct / 100);

        // Gather all page lines BEFORE rendering so we can detect new testGroup & skip Answer Key pages without blocking later tests
        const builtPage = buildPageLines(textContent, viewport);
        let pageAllItems = builtPage.items;
        let allLines = builtPage.lines;
        // v3.3.44 Eduniti 16:9 Dark-Slide Video-Screenshot Mode (e.g. Challenge 13 Top 100 Graphical Questions)
        if (!isSolutionMode && isEdunitiDarkSlides) {
          if (pNum === 1 || pNum === pdfDoc.numPages) {
            if (pNum === pdfDoc.numPages) skippedAnswerKeyPages++;
            continue;
          }
          offCanvas.width = viewport.width;
          offCanvas.height = viewport.height;
          offCtx.fillStyle = '#000000';
          offCtx.fillRect(0, 0, offCanvas.width, offCanvas.height);
          await page.render({ canvasContext: offCtx, viewport }).promise;
          const slideRect = { l: 0.01, r: 0.99, t: 0.055, b: 0.915 };
          const slideUrl = cropCanvasNormalized(offCanvas, slideRect, { isSolution: false });
          if (slideUrl) {
            results.push({
              qNum: pNum - 1,
              qCode: '',
              section: '',
              partSubject: 'Physics',
              testGroup: edunitiMeta?.chapter || 'Graphical Physics (Mixed)',
              pageNum: pNum,
              normRect: slideRect,
              dataUrl: slideUrl,
              text: '',
              detectedKey: edunitiHandwrittenKeyUrl ? 'See Handwritten Key' : '',
              edunitiBookName: edunitiMeta?.bookName || 'Eduniti Physics PYQs',
              edunitiCollection: edunitiMeta?.collection || 'Top 100 Graphs',
              solutionImageDataUrl: edunitiHandwrittenKeyUrl || ''
            });
          }
          continue;
        }

        let pageTestGroup = '';
        if (!isSolutionMode) {
          if (edunitiIndexData && pNum <= edunitiIndexData.indexPage) continue;
          if (isEdunitiImageBody && pNum === 1) {
            const p1Txt = allLines.map((l) => l.text).join(' ').trim();
            const p1QAnchors = allLines.filter((l) => /^(?:Q\.?\s*\d{1,3}|\d{1,3}\s*[\.\)])\s+/i.test(String(l.text || '').trim())).length;
            if (p1QAnchors < 2 && (p1Txt.length < 40 || /(?:ALL\s+PYQ|TOP\s+\d+\s+QUESTION|JAN\s*&\s*APRIL|ATTEMPT|MOHIT\s+GOENKA|EDUNITI|RANK\s+BOOSTER|CHALLENGE\s+\d+)/i.test(p1Txt))) {
              continue;
            }
          }
          if (edunitiIndexData && edunitiIndexData.pageMap.has(pNum)) {
            pageTestGroup = edunitiIndexData.pageMap.get(pNum);
          }
          if (profileSkipPageRes.length > 0) {
            const fullPgTxt = allLines.map((l) => l.text).join(' ');
            if (profileSkipPageRes.some((sre) => sre.test(fullPgTxt))) {
              window.efPipelineLog?.(docNameForGroup, 'profile_skip_page', `Skipped p.${pNum} via profile skipPagePatterns`, 'info', { pageNum: pNum });
              continue;
            }
          }
          if (!pageTestGroup) pageTestGroup = detectPageTestGroup(allLines, pageH, edunitiMeta?.subject || chemConsMeta?.subject || '') || (typeof window.detectAllenMarginChapter === 'function' ? window.detectAllenMarginChapter(textContent) : '');
          if (!pageTestGroup && profileTestGroupRe) {
            const topTxt = allLines.filter((l) => l.y <= pageH * 0.25 || l.y >= pageH * 0.80).map((l) => l.text).join(' ');
            const pm = topTxt.match(profileTestGroupRe);
            if (pm) pageTestGroup = (pm[1] || pm[0] || '').trim();
          }
          // If a page is scanned/image-only (0 selectable text), peek at next page to inherit a new testGroup (e.g. RACE # 06 p.1)
          if (!pageTestGroup && allLines.length === 0 && pNum < pdfDoc.numPages) {
            try {
              const nextPg = await pdfDoc.getPage(pNum + 1);
              const nextVp = nextPg.getViewport({ scale: renderScale });
              const nextTc = await nextPg.getTextContent();
              const nextLines = buildPageLines(nextTc, nextVp).lines;
              const nextTg = detectPageTestGroup(nextLines, nextVp.height);
              if (nextTg && nextTg !== activeTestGroup) pageTestGroup = nextTg;
            } catch { /* ignore */ }
          }
          if (pageTestGroup && pageTestGroup !== activeTestGroup) {
            const isExplicitBanner = /^(?:RACE|DPP|GRP|RCT|GUIDED\s*REVISION|PART\s*TEST|FULL\s*TEST|MAJOR\s*TEST|MINOR\s*TEST|UNIT\s*TEST|MOCK\s*TEST|TEST|PAPER|SET|SHEET)\b/i.test(pageTestGroup);
            const isGenuineGroupSwitch = Boolean(activeTestGroup) || isExplicitBanner;
            activeTestGroup = pageTestGroup;
            if (isGenuineGroupSwitch) {
              activeSectionName = '';
              hitAnswerKeySection = false;
              visualSeqQNum = 1;
            }
          }
          // Skip embedded Bare Horizontal Answer Key Grid pages (e.g. p.281-294) & embedded Solutions sections (e.g. p.295-516)
          const bareIntLinesOnPage = allLines.filter((ln) => isBareConsecutiveIntRow(ln.text) && String(ln.text || '').trim().split(/\s+/).length >= 4).length;
          const pageMcqOptCount = allLines.filter((ln) => /(?:^|\s)\([A-D1-4]\)\s*\S/.test(String(ln.text || ''))).length;
          const pageHasSolMarkers = allLines.some((ln) => /^(?:\d{1,3}\.\s*\([A-D]\)|Sol(?:ution)?\.?\s+|Ans\.?\s*\(?[A-D0-9])/i.test(String(ln.text || '').trim()));
          const isEmbeddedSolBanner = pageMcqOptCount < 2 && allLines.slice(0, 8).some((ln) => {
            const t = String(ln.text || '').trim();
            return /^Solutions?\s*[-–—]\s*(?:Advanced|Problem|Package|Chapter|Exercise|Sheet|Module|Assignment|DPP|RACE)/i.test(t)
              || (/^Solutions?\s*[:\-–—]?$/i.test(t) && pageHasSolMarkers);
          });
          const simpleKeyPairRe = /^(?:Q\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*(?:\(?\s*[A-D1-4](?:\s*,\s*[A-D])*\s*\)?|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)(?:\s+(?:Q\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*(?:\(?\s*[A-D1-4](?:\s*,\s*[A-D])*\s*\)?|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP))*$/i;
          const simpleKeyLinesOnPage = allLines.filter((ln) => {
            const lt = String(ln.text || '').trim();
            return lt.length >= 3 && lt.length <= 80 && simpleKeyPairRe.test(lt);
          }).length;
          // v3.3.44: Skip blank "FILL YOUR ANSWER" self-check sheets, vertical "Q ANS | Q ANS" tables, and INDEX/TOC pages during question cropping
          const isFillYourAnswerSheet = allLines.some((ln) => /\bFILL\s+YOUR\s+ANSWER\b/i.test(String(ln.text || '')));
          const isVerticalQAnsTablePage = pageMcqOptCount === 0 && allLines.some((ln) => /(?:\bQ\.?\s+ANS\.?\s+){2,}/i.test(String(ln.text || '').trim()));
          const isIndexTocSheet = allLines.some((ln) => /^(?:INDEX|TABLE\s+OF\s+CONTENTS)\b/i.test(String(ln.text || '').trim()))
            && allLines.some((ln) => /\b(?:S\.?\s*No\.?|Page\s*No\.?|No\.?\s*of\s*Ques)\b/i.test(String(ln.text || '')));
          if (isFillYourAnswerSheet || isIndexTocSheet) {
            continue;
          }
          if (bareIntLinesOnPage >= 2 || isEmbeddedSolBanner || isVerticalQAnsTablePage || (isEdunitiImageBody && simpleKeyLinesOnPage >= 5 && pageMcqOptCount === 0)) {
            if (!isEdunitiImageBody) hitAnswerKeySection = true;
            skippedAnswerKeyPages++;
            skippedAnswerKeyPageNums.push(pNum);
            continue;
          }
          // v3.3.44: In multi-chapter combined Kota modules, a new chapter can start right after an embedded Answer Key!
          // If this page starts a fresh Exercise (with question/option lines and NO Answer Key header), resume extraction cleanly.
          if (hitAnswerKeySection) {
            const hasFreshExHdr = allLines.some((ln) => /\b(?:EXERCISE\s*(?:[#:\-–—]+\s*)?\(?\s*(?:O[-\s]*(?:1|I)|S[-\s]*(?:1|I)|I\b|1\b)|CHECK\s+YOUR\s+GRASP)\b/i.test(ln.text));
            const hasAkHdrOrGrid = allLines.some((ln) => {
              const t = ln.text.trim();
              return answerKeyHeaderRegex.test(t)
                || /^(?:A\.|Ans\.?|Answer\.?)\s+[A-DP-U0-9]/i.test(t)
                || isInlineAnswerKeyLine(t)
                || /^\d{1,3}\.\s*(?:Ans\.?\s*)?\([A-D1-4](?:\s*,\s*[A-D])*\)/i.test(t)
                || /\(?A\)?\s*(?:®|↑|→|->|[-–—:])\s*[P-U]/i.test(t);
            });
            const hasQCodeOnPage = allLines.some((ln) => /\b[A-Z]{2}\d{4}\b/.test(ln.text));
            const hasMcqOrQ = allLines.some((ln) => /\(A\)[\s\S]{0,120}\(B\)|\([A-D]\)\s+[^®↑→\-\s;]{2,}/.test(ln.text) && !/\(A\)\s*(?:®|↑|→|->|[-–—:])\s*[P-U]/i.test(ln.text));
            if (hasFreshExHdr && !hasAkHdrOrGrid && (hasQCodeOnPage || hasMcqOrQ)) {
              hitAnswerKeySection = false;
              activeSectionName = '';
            } else {
              skippedAnswerKeyPages++;
              skippedAnswerKeyPageNums.push(pNum);
              continue;
            }
          }
        }

        offCanvas.width = viewport.width;
        offCanvas.height = viewport.height;
        offCtx.fillStyle = '#ffffff';
        offCtx.fillRect(0, 0, offCanvas.width, offCanvas.height);
        await page.render({ canvasContext: offCtx, viewport }).promise;

        // v3.3.44 Eduniti Embedded-Image Bounding Box Fast-Path (pixel-exact crops via PDF.js OPS.paintImageXObject)
        let pageEmbeddedImgs = [];
        if (!isSolutionMode && isEdunitiImageBody && typeof window.extractEmbeddedImageBoxes === 'function') {
          pageEmbeddedImgs = await window.extractEmbeddedImageBoxes(page, viewport);
          if (pageEmbeddedImgs.length >= 1) {
            const edAnchors = [];
            for (const it of pageAllItems) {
              const s = String(it.str || '').trim();
              const m = s.match(/^(\d{1,3})\.$/);
              if (!m) continue;
              const ax = it.x / pageW;
              const ay = it.y / pageH;
              if (ay < 0.03 || ay > 0.93) continue;
              edAnchors.push({ qNum: parseInt(m[1], 10), x: ax, y: ay });
            }
            const nonAnchorChars = allLines
              .filter((ln) => ln.y >= pageH * 0.06 && ln.y <= pageH * 0.90)
              .map((ln) => String(ln.text || '').trim())
              .filter((t) => t && !/(?:EDUNITI|Mohit\s+Goenka|Video\s+Solution|CLICK\s+FOR\s+SOLUTION|SOLUTION\s+CLICK|RANK\s+BOOSTER|^INDEX$|REPEATED\s+QUESTIONS|SELECTED\s+HCV)/i.test(t))
              .join(' ')
              .replace(/\b\d{1,3}\./g, '')
              .replace(/\s+/g, '')
              .length;
            const isPureEmbeddedImgPage = edAnchors.length >= 1
              && pageEmbeddedImgs.length >= Math.max(1, Math.floor(edAnchors.length * 0.7))
              && (nonAnchorChars / Math.max(1, edAnchors.length)) < 65;
            if (isPureEmbeddedImgPage) {
              const sortedAnchors = [...edAnchors].sort((a, b) => ((a.x < 0.45 ? 0 : 1) - (b.x < 0.45 ? 0 : 1)) || (a.y - b.y));
              const usedImgIdx = new Set();
              const matchedPairs = [];
              for (const anc of sortedAnchors) {
                let bestI = -1, bestScore = Infinity;
                for (let ii = 0; ii < pageEmbeddedImgs.length; ii++) {
                  if (usedImgIdx.has(ii)) continue;
                  const im = pageEmbeddedImgs[ii];
                  const dx = im.l - anc.x;
                  if (dx < -0.05 || dx > 0.16) continue;
                  if (anc.y < im.t - 0.10 || anc.y > im.b + 0.015) continue;
                  const sc = Math.abs(im.t - anc.y) * 3.0 + Math.abs(dx);
                  if (sc < bestScore) { bestScore = sc; bestI = ii; }
                }
                if (bestI >= 0) {
                  usedImgIdx.add(bestI);
                  const im = pageEmbeddedImgs[bestI];
                  matchedPairs.push({ anc, box: { l: im.l, t: im.t, r: im.r, b: im.b } });
                }
              }
              // v3.3.44: Attach column tags & merge companion diagrams + cross-column/cross-page continuations
              for (const mp of matchedPairs) {
                mp.col = mp.anc.x < 0.45 ? 0 : 1;
                mp.contBoxes = [];
              }
              const remIndices = [];
              for (let ii = 0; ii < pageEmbeddedImgs.length; ii++) {
                if (!usedImgIdx.has(ii)) remIndices.push(ii);
              }
              remIndices.sort((a, b) => pageEmbeddedImgs[a].t - pageEmbeddedImgs[b].t);

              // Pass 1A & 1B: Same-column side-by-side OR stacked companion diagram/options (handles centered diagrams like Q2 octagon!)
              for (const ii of [...remIndices]) {
                const rem = pageEmbeddedImgs[ii];
                const remCx = (rem.l + rem.r) / 2;
                const remCol = remCx < 0.50 ? 0 : 1;
                let parentPair = null;
                let bestScore = Infinity;
                for (const mp of matchedPairs) {
                  if (mp.col !== remCol) continue;
                  // Case 1A: side-by-side / vertically overlapping companion diagram inside same column
                  if (rem.t >= mp.box.t - 0.025 && rem.t <= mp.box.b + 0.02) {
                    const overlapDist = Math.abs(rem.t - mp.box.t);
                    if (overlapDist < bestScore) { bestScore = overlapDist; parentPair = mp; }
                    continue;
                  }
                  // Case 1B: stacked directly below parent in same column (centered or full-width)
                  const gap = rem.t - mp.box.b;
                  if (gap >= -0.025 && gap < 0.12) {
                    const blocked = matchedPairs.some((other) => other !== mp && other.col === remCol && other.box.t > mp.box.b - 0.01 && other.box.t < rem.t + 0.01);
                    if (!blocked && gap < bestScore) { bestScore = gap; parentPair = mp; }
                  }
                }
                if (parentPair) {
                  parentPair.box.l = Math.min(parentPair.box.l, rem.l);
                  parentPair.box.t = Math.min(parentPair.box.t, rem.t);
                  parentPair.box.r = Math.max(parentPair.box.r, rem.r);
                  parentPair.box.b = Math.max(parentPair.box.b, rem.b);
                  usedImgIdx.add(ii);
                }
              }

              // Pass 2: Cross-column continuation at TOP of Column 2 (above first Col 2 Q) -> stitch onto LAST Q of Column 1
              const col1Pairs = matchedPairs.filter((mp) => mp.col === 0);
              const col2Pairs = matchedPairs.filter((mp) => mp.col === 1);
              const firstCol2Top = col2Pairs.length > 0 ? Math.min(...col2Pairs.map((mp) => mp.box.t)) : 1.0;
              const lastCol1Pair = col1Pairs.length > 0 ? col1Pairs[col1Pairs.length - 1] : null;
              for (const ii of remIndices) {
                if (usedImgIdx.has(ii)) continue;
                const rem = pageEmbeddedImgs[ii];
                const remCx = (rem.l + rem.r) / 2;
                if (lastCol1Pair && remCx >= 0.48 && rem.b <= firstCol2Top + 0.025) {
                  lastCol1Pair.contBoxes.push(rem);
                  usedImgIdx.add(ii);
                }
              }

              // Pass 3: Cross-page continuation at TOP of Column 1 (above first Col 1 Q) -> stitch onto LAST Q of previous page
              const firstCol1Top = col1Pairs.length > 0 ? Math.min(...col1Pairs.map((mp) => mp.box.t)) : 1.0;
              const prevPageLastRes = results.length > 0 && results[results.length - 1].pageNum === pNum - 1 ? results[results.length - 1] : null;
              if (prevPageLastRes) {
                for (const ii of remIndices) {
                  if (usedImgIdx.has(ii)) continue;
                  const rem = pageEmbeddedImgs[ii];
                  const remCx = (rem.l + rem.r) / 2;
                  if (remCx < 0.50 && rem.b <= firstCol1Top + 0.025) {
                    const contRect = {
                      l: Math.max(0.005, rem.l - 0.006),
                      r: Math.min(0.995, rem.r + 0.006),
                      t: Math.max(0.01, rem.t - 0.005),
                      b: Math.min(0.985, rem.b + 0.006)
                    };
                    const contUrl = cropCanvasNormalized(offCanvas, contRect, { isSolution: false });
                    if (contUrl) {
                      prevPageLastRes.dataUrl = await stitchImagesVertically(prevPageLastRes.dataUrl, contUrl);
                      prevPageLastRes.continuationOverlay = { page: pNum, ...contRect };
                    }
                    usedImgIdx.add(ii);
                  }
                }
              }

              if (matchedPairs.length >= 1) {
                const pageVidUrl = (allLines.map((l) => l.text).join(' ').match(/https?:\/\/(?:youtu\.be|www\.youtube\.com)\/[A-Za-z0-9_\-?=&]+/i) || [])[0] || '';
                for (const mp of matchedPairs) {
                  const normRect = {
                    l: Math.max(0.005, Math.min(mp.anc.x - 0.008, mp.box.l - 0.006)),
                    r: Math.min(0.995, mp.box.r + 0.006),
                    t: Math.max(0.01, Math.min(mp.anc.y - 0.012, mp.box.t - 0.005)),
                    b: Math.min(0.985, mp.box.b + 0.006)
                  };
                  let dataUrl = cropCanvasNormalized(offCanvas, normRect, { isSolution: false });
                  let contOverlayForPair = null;
                  if (mp.contBoxes && mp.contBoxes.length > 0 && dataUrl) {
                    for (const cb of mp.contBoxes) {
                      const cbRect = {
                        l: Math.max(0.005, cb.l - 0.006),
                        r: Math.min(0.995, cb.r + 0.006),
                        t: Math.max(0.01, cb.t - 0.005),
                        b: Math.min(0.985, cb.b + 0.006)
                      };
                      const cbUrl = cropCanvasNormalized(offCanvas, cbRect, { isSolution: false });
                      if (cbUrl) {
                        dataUrl = await stitchImagesVertically(dataUrl, cbUrl);
                        contOverlayForPair = contOverlayForPair
                          ? {
                              page: pNum,
                              l: Math.min(contOverlayForPair.l, cbRect.l),
                              r: Math.max(contOverlayForPair.r, cbRect.r),
                              t: Math.min(contOverlayForPair.t, cbRect.t),
                              b: Math.max(contOverlayForPair.b, cbRect.b)
                            }
                          : { page: pNum, ...cbRect };
                      }
                    }
                  }
                  results.push({
                    qNum: mp.anc.qNum,
                    qCode: '',
                    section: '',
                    partSubject: activePartSubject || (edunitiMeta ? edunitiMeta.subject : 'Physics'),
                    testGroup: activeTestGroup || (edunitiMeta?.chapter || ''),
                    pageNum: pNum,
                    normRect,
                    continuationOverlay: contOverlayForPair,
                    dataUrl,
                    text: `${mp.anc.qNum}.`,
                    detectedKey: (edunitiMeta?.isHcv && edunitiHandwrittenKeyUrl) ? 'See Handwritten Key' : ((edunitiMeta?.collection === 'Rank Booster (260)' && pageVidUrl) ? 'See Video Solution' : ''),
                    edunitiBookName: edunitiMeta ? edunitiMeta.bookName : 'Eduniti Physics PYQs',
                    edunitiCollection: edunitiMeta ? edunitiMeta.collection : '',
                    edunitiIsHcv: Boolean(edunitiMeta?.isHcv),
                    isChemConsolidate: false,
                    consIndependentChap: '',
                    videoSolutionUrl: pageVidUrl,
                    solutionImageDataUrl: edunitiHandwrittenKeyUrl || ''
                  });
                }
                continue;
              }
            }
          }
        }

        let visualStartHeaderBottomY = 0;
        const nonPageNumChars = allLines.map((l) => l.text).join(' ').replace(/[\(\[\{]?\d{1,3}[\)\]\}]?/g, '').replace(/\s+/g, '').length;
        const isInsideExerciseModule = /^EXERCISE-/i.test(activeSectionName || '');
        if (!isSolutionMode && !pageTestGroup && nonPageNumChars < 20 && !isInsideExerciseModule) {
          const visStart = detectVisualTestStartOnCanvas(offCanvas);
          let hdrOcrGroup = '';
          if (pNum === 1 || visStart.isTestStart || !activeTestGroup) {
            try {
              hdrOcrGroup = await ocrHeaderStripForTestGroup(offCanvas, pageH);
            } catch (hdrErr) {
              console.warn('Header OCR skipped on page', pNum, hdrErr);
            }
          }
          if (hdrOcrGroup) {
            pageTestGroup = hdrOcrGroup;
            if (hdrOcrGroup !== activeTestGroup) {
              activeTestGroup = hdrOcrGroup;
              activeSectionName = '';
              hitAnswerKeySection = false;
              visualSeqQNum = 1;
              if (visStart.isTestStart) visualStartHeaderBottomY = visStart.headerBottomY || 0;
            }
          } else if (visStart.isTestStart) {
            visualTestGroupIdx++;
            activeTestGroup = `${visualGroupPrefix} ${String(visualTestGroupIdx).padStart(2, '0')}`;
            activeSectionName = '';
            hitAnswerKeySection = false;
            visualSeqQNum = 1;
            visualStartHeaderBottomY = visStart.headerBottomY || 0;
          }
        }
        let effectiveBottomLimit = detectFooterCutY(offCanvas, allLines, pageW, pageH, bottomLimit, bottomMarginPct);
        let effectiveTopLimit = topLimit;
        let foundPageHeader = false;
        if (!isSolutionMode) {
          const pageHeaderRe = /^(?:JEE[-–—\s]*(?:\(Main|Physics|Chemistry|Maths|Mathematics)|ALLEN\b|RESONANCE\b|FIITJEE\b|REVISION\s+CLASS\s+TEST|ENTHUSE\s*\+?\s*LEADER\s+COURSE|Page\s*\d+|Rankers\s+Academy|For\s+More\s+Material|Enthusiast\s+Course|Target\s*:\s*JEE)/i;
          for (const ln of allLines) {
            if (ln.y <= pageH * 0.14 && pageHeaderRe.test(ln.text) && !regex.test(ln.text)) {
              effectiveTopLimit = Math.max(effectiveTopLimit, Math.min(pageH * 0.16, ln.y + 8));
              foundPageHeader = true;
            }
          }
          if (!foundPageHeader && topMarginPct <= 6) {
            effectiveTopLimit = Math.min(effectiveTopLimit, pageH * 0.025);
          }
        }

        // v3.3.44 Chemistry Consolidates: parse Block-N, chapter list, section banner, and clip top header cleanly
        if (!isSolutionMode && chemConsMeta) {
          const topLinesText = allLines.slice(0, 12).map((l) => l.text);
          const hdrParsed = window.parseConsolidateBlockHeader?.(topLinesText);
          if (hdrParsed) {
            if (hdrParsed.blockLabel && hdrParsed.blockLabel !== activeConsBlock) {
              activeConsBlock = hdrParsed.blockLabel;
              activeConsBlockChapters = hdrParsed.chapters.length > 0 ? hdrParsed.chapters : (window.CHEM_CONSOLIDATE_BLOCKS?.[activeConsBlock] || []);
              activeTestGroup = activeConsBlock;
            } else if (hdrParsed.chapters.length > 0) {
              activeConsBlockChapters = hdrParsed.chapters;
            }
          }
          let consHdrBotY = effectiveTopLimit;
          for (let hi = 0; hi < Math.min(allLines.length, 10); hi++) {
            const hl = allLines[hi];
            const ht = hl.text.trim();
            if (hl.y > pageH * 0.28) break;
            if (/^\d{1,3}\s*\./.test(ht)) break;
            if (/^(?:CHEMISTRY|Block\s*[-–—]?\s*\d{1,2}|\(|SINGLE\s+CORRECT\s+TYPE|ONE\s+OR\s+MORE\s+THAN\s+ONE|COMPARISON\s+TYPE|PARAGRAPH\s+TYPE|MATCH\s+THE\s+COLUMN|INTEGER\s+TYPE|NUMERICAL\s+TYPE)/i.test(ht)
              || (hi <= 5 && activeConsBlock && /Stoich|Periodic|Bonding|Thermodyn|Equilibrium|Halide|Alcohol|Aldehyde|Carboxylic|Amines|Biomolecules|Kinetics|Transition|Coordination|Qualitative/i.test(ht))) {
              if (/SINGLE\s+CORRECT/i.test(ht)) { activeConsSectionType = 'SCQ'; activeSectionName = 'SCQ'; }
              else if (/ONE\s+OR\s+MORE|MULTIPLE/i.test(ht)) { activeConsSectionType = 'MCQ'; activeSectionName = 'MCQ'; }
              else if (/COMPARISON\s+TYPE|PARAGRAPH\s+TYPE/i.test(ht)) { activeConsSectionType = 'Paragraph'; activeSectionName = 'Paragraph'; }
              else if (/MATCH\s+THE\s+COLUMN|MATRIX\s+MATCH/i.test(ht)) { activeConsSectionType = 'Matrix Match'; activeSectionName = 'Matrix Match'; }
              else if (/INTEGER\s+TYPE|NUMERICAL\s+TYPE/i.test(ht)) { activeConsSectionType = 'Integer'; activeSectionName = 'Integer'; }
              consHdrBotY = Math.max(consHdrBotY, hl.y + 6);
            }
          }
          effectiveTopLimit = Math.max(effectiveTopLimit, Math.min(pageH * 0.28, consHdrBotY));
        }

        // When cropping questions, automatically skip Answer Key / Solutions pages (or stop above mid-page Answer Key headers)
        if (!isSolutionMode && !chemConsMeta) {
          const pageMcqOptLines = allLines.filter((ln) => /(?:^|\s)\([A-D1-4]\)\s*\S/.test(String(ln.text || ''))).length;
          const ansHdrLine = allLines.find((ln) => {
            const t = ln.text.trim();
            if (t.length > 75 || /^[a-z]/.test(t) || (!answerKeyHeaderRegex.test(t) && !profileAkHdrRes.some((r) => r.test(t)))) return false;
            if (/\b(?:at\s+the\s+end|is\s+on\s+the|on\s+the\s+last|given\s+at|inside\s+this\s+pdf)\b/i.test(t)) return false;
            if (/^SOLUTIONS?\s*[:\-–—]?$/i.test(t) && pageMcqOptLines >= 2) return false;
            return true;
          });
          const hasQueGridRow = allLines.some((ln) => /^(?:Q\.?|Que\.?|Q\s*No\.?)\s+\d{1,3}(?:\s+\d{1,3}){1,}/i.test(ln.text));
          const ansGridRow = allLines.find((ln) => /^(?:A\.|Ans\.?|Answer\.?)\s+(?:[A-D](?:\s*,\s*[A-D])*|\([A-D]\)|-?\d+(?:\.\d+)?|[A-D]\s*->)(?:\s+(?:[A-D](?:\s*,\s*[A-D])*|\([A-D]\)|-?\d+(?:\.\d+)?|[A-D]\s*->)){1,}/i.test(ln.text));
          const hasSolLine = allLines.some((ln) => /^Sol(?:ution)?\.?\s+/i.test(ln.text));
          const hasNumberedKeyLine = allLines.some((ln) => /^\d{1,3}\.\s*(?:Ans\.?\s*)?\(\s*(?:[A-D](?:\s*,\s*[A-D])*|\d+)\s*\)/i.test(ln.text));
          const denseAnsRows = allLines.filter((ln) => isInlineAnswerKeyLine(ln.text)).length;
          if (ansHdrLine) {
            // Never let a Cover / TOC page (p.1-2 with 0 extracted questions so far and no answer rows) lock hitAnswerKeySection for the entire PDF!
            const isCoverTocFalseHit = pNum <= 2 && results.length === 0 && !hasQueGridRow && !ansGridRow && denseAnsRows === 0 && !hasNumberedKeyLine;
            if (!isCoverTocFalseHit) {
              if (!isEdunitiImageBody) hitAnswerKeySection = true;
              if (ansHdrLine.y <= pageH * 0.35) {
                skippedAnswerKeyPages++;
                continue;
              }
              effectiveBottomLimit = Math.min(effectiveBottomLimit, ansHdrLine.minY - 10);
            }
          } else if (ansGridRow && (hasQueGridRow || ansGridRow.y <= pageH * 0.35)) {
            hitAnswerKeySection = true;
            skippedAnswerKeyPages++;
            continue;
          } else if (denseAnsRows >= 2 || (denseAnsRows >= 1 && (hasSolLine || ansGridRow)) || (hasSolLine && hasNumberedKeyLine)) {
            hitAnswerKeySection = true;
            skippedAnswerKeyPages++;
            continue;
          }
        }

        // Skip General Instructions / Exam Cover pages (p.1-3) so numbered instructions (1., 2., 3. ...) are NEVER cropped as questions!
        if (!isSolutionMode && pNum <= 3) {
          const pageRawStr = allLines.map((l) => l.text).join(' ');
          const topHdrStr = allLines.slice(0, 12).map((l) => l.text).join(' ');
          const mcqOptLinesOnPage = allLines.filter((ln) => /(?:^|\s)\([A-D1-4]\)\s*\S/.test(String(ln.text || ''))).length;
          const hasExplicitInstrBanner = /\b(?:GENERAL\s+INSTRUCTIONS?|INSTRUCTIONS?\s+(?:FOR|TO)\s+(?:THE\s+)?CANDIDATES?|READ\s+(?:THE\s+)?INSTRUCTIONS?\s+CAREFULLY|IMPORTANT\s+INSTRUCTIONS?|EXAMINATION\s+INSTRUCTIONS?|TEST\s+BOOKLET\s+INSTRUCTIONS?|SCHEME\s+OF\s+EXAMINATION|MARKING\s+SCHEME\s+AND\s+INSTRUCTIONS?|SOME\s+USEFUL\s+CONSTANTS|USEFUL\s+DATA\s+AND\s+CONSTANTS)\b|सामान्य\s*निर्देश|महत्वपूर्ण\s*निर्देश/i.test(pageRawStr);
          const hasSoftInstrBanner = /\bINSTRUCTIONS?\b/i.test(topHdrStr)
            && /\b(?:DURATION|MAXIMUM\s+MARKS|MARKING\s+SCHEME|NEGATIVE\s+MARKING|ROUGH\s+WORK|OMR|TEST\s+PAPER\s+CONTAINS|QUESTION\s+PAPER\s+CONTAINS|TOTAL\s+MARKS)\b/i.test(pageRawStr);
          if ((hasExplicitInstrBanner || hasSoftInstrBanner) && mcqOptLinesOnPage < 2) {
            window.efPipelineLog?.(docNameForGroup, 'skip_instruction_page', `Skipped General Instructions / Constants page p.${pNum}`, 'info', { pageNum: pNum });
            continue;
          }
        }

        // Skip Table of Contents / Index pages (including multi-page dotted RACE indexes pp.1-4, 1-char separator pages, and PW promo end pages)
        if (!isSolutionMode) {
          const pageRawStr = allLines.map((l) => l.text).join(' ');
          const cleanCoverStr = stripWatermarkNoiseText(pageRawStr);
          const dottedLeaderCount = (pageRawStr.match(/\.{8,}/g) || []).length;
          const looksLikeDottedIndex = pNum <= 5 && dottedLeaderCount >= 4 && !/\(A\)[\s\S]{0,120}\(B\)/i.test(cleanCoverStr);
          const looksLikePwPromo = /Master\s+NCERT\s+with\s+PW\s+Books/i.test(pageRawStr) && pageRawStr.length < 180;
          const looksLikeRoughOnly = /SPACE\s+FOR\s+ROUGH\s+WORK/i.test(pageRawStr) && !/\(A\)|\(1\)/i.test(pageRawStr) && cleanCoverStr.length < 280;
          if (looksLikeDottedIndex || looksLikePwPromo || looksLikeRoughOnly) {
            window.efPipelineLog?.(docNameForGroup, 'skip_cover_page', `Skipped index / promo / rough-work page p.${pNum}`, 'info', { pageNum: pNum });
            continue;
          }
        }
        if (!isSolutionMode && pNum <= 5 && !activeSectionName && !activeTestGroup) {
          const pageRawStr = allLines.map((l) => l.text).join(' ');
          const cleanCoverStr = stripWatermarkNoiseText(pageRawStr);
          const looksLikeTocPage = /\bContent\b/i.test(cleanCoverStr) && /\b(?:Topics?|S\.No\.|Answers?)\b/i.test(cleanCoverStr) && !/\(A\)[\s\S]{0,120}\(B\)/i.test(cleanCoverStr);
          const looksLikePromoOnlyCover = pageRawStr.length > 0 && cleanCoverStr.length < 25;
          if (looksLikeTocPage || looksLikePromoOnlyCover) {
            window.efPipelineLog?.(docNameForGroup, 'skip_cover_page', `Skipped TOC / promo cover page p.${pNum}`, 'info', { pageNum: pNum });
            continue;
          }
          const looksLikeModuleCover = /(?:\(\s*English\s+Medium\s*\)|\b(?:NURTURE|ENTHUSIAST|LEADER)\s+COURSE\b|\bJEE\s*\(\s*MAIN\s*\+\s*ADVANCED\s*\)\b)/i.test(pageRawStr)
            && !/\bEXERCISE\s*(?:#|:|-|\()?\s*(?:O|S|JM|JA|MAINS?|ADV|IIT|[IVX]+|\d+)\b/i.test(pageRawStr);
          if (looksLikeModuleCover) {
            const realProseLines = allLines.filter((ln) => ln.text.length >= 28 && !/^(?:Exercise|JEE|NURTURE|ENTHUSIAST|LEADER|English\s+Medium|Physics|Chemistry|Mathematics|Allen)/i.test(ln.text));
            if (realProseLines.length < 2) {
              window.efPipelineLog?.(docNameForGroup, 'skip_cover_page', `Skipped module cover/title page p.${pNum}`, 'info', { pageNum: pNum });
              continue;
            }
          }
        }

        // Bilingual English + Hindi filter (English-only recognition) + Automatic 2-Column English Detection:
        // 1) Skip pure Hindi-only pages completely (e.g. JEE Advanced Hindi half where Devanagari >= 120 and >= 1.05x Latin).
        // 2) Auto-detect side-by-side 2-column English|Hindi pages -> crop ONLY the English column!
        // 3) Auto-detect 2-column English JEE Main papers even when Columns=1 -> crop BOTH left & right columns!
        let colBounds = (!chemConsMeta && (numCols === 2 || autoDetectedTwoColEnglish)) ? [{ l: 0.02, r: 0.50 }, { l: 0.50, r: 0.98 }] : [{ l: 0.02, r: 0.98 }];
        if (!isSolutionMode) {
          const bodyItems = pageAllItems.filter((it) => it.y >= effectiveTopLimit && it.y <= effectiveBottomLimit);
          const fullBodyText = bodyItems.map((it) => it.str).join(' ');
          const fullBodyDev = (fullBodyText.match(/[\u0900-\u097F]/g) || []).length;
          const fullBodyLatin = (fullBodyText.match(/[A-Za-z]/g) || []).length;
          if ((fullBodyDev >= 120 && fullBodyDev >= fullBodyLatin * 1.05) || (isHindiDominantText(fullBodyText) && fullBodyLatin < 140)) {
            window.efPipelineLog?.(docNameForGroup, 'skip_hindi_page', `Skipped Hindi-only page p.${pNum} (dev=${fullBodyDev}, lat=${fullBodyLatin})`, 'info', { pageNum: pNum });
            continue;
          }
          const leftHalfItems = bodyItems.filter((it) => it.x < pageW * 0.49);
          const rightHalfItems = bodyItems.filter((it) => it.x >= pageW * 0.49);
          const leftHalfText = leftHalfItems.map((it) => it.str).join(' ');
          const rightHalfText = rightHalfItems.map((it) => it.str).join(' ');
          const leftIsHindi = isHindiDominantText(leftHalfText);
          const rightIsHindi = isHindiDominantText(rightHalfText);
          const leftLatin = (leftHalfText.match(/[A-Za-z]/g) || []).length;
          const rightLatin = (rightHalfText.match(/[A-Za-z]/g) || []).length;
          if (rightIsHindi && !leftIsHindi && leftLatin >= 30) {
            colBounds = [{ l: 0.02, r: 0.495 }];
          } else if (leftIsHindi && !rightIsHindi && rightLatin >= 30) {
            colBounds = [{ l: 0.505, r: 0.98 }];
          } else if (numCols === 1 && !autoDetectedTwoColEnglish && !chemConsMeta && !leftIsHindi && !rightIsHindi && leftLatin >= 120 && rightLatin >= 120) {
            // Check for right-column English numbered question starts ("1.", "1)", or PW "Q1".."Q100") with no lines crossing the center gutter
            // v3.3.44: Never flip single-column Allen Kota modules into 2-column mode on stray mid-line numbers!
            const isAllenSingleColPage = /\b(?:ALLEN|EXERCISE\s*(?:#|\()\s*(?:O|S|JM|JA|JEE)|[A-Z]{2}\d{4})\b/.test(fullBodyText);
            const rightColQStarts = rightHalfItems.filter((it) =>
              it.x >= pageW * 0.49 && it.x <= pageW * 0.58 && /^(?:Q\.?\s*\d{1,3}|\d{1,3}\s*[\.\)])(?:\s|$)/i.test(String(it.str || '').trim())
            ).length;
            const gutterSpanningItems = bodyItems.filter((it) =>
              it.x < pageW * 0.46 && (it.x + (it.w || 0)) > pageW * 0.54 && String(it.str || '').trim().length >= 6
            ).length;
            const wideFullLines = allLines.filter((ln) => {
              if (ln.y < effectiveTopLimit || ln.y > effectiveBottomLimit || ln.items.length < 2) return false;
              const minX = ln.items[0].x;
              const lastIt = ln.items[ln.items.length - 1];
              const maxX = lastIt.x + (lastIt.w || 0);
              return minX < pageW * 0.18 && maxX > pageW * 0.72 && !ln.items.some((it, idx) => idx > 0 && (it.x - (ln.items[idx - 1].x + (ln.items[idx - 1].w || 0))) > pageW * 0.09);
            }).length;
            const leftGridAnchors = leftHalfItems.filter((it) => it.x < pageW * 0.16 && /^\d{1,3}\.$/.test(String(it.str || '').trim())).length;
            const rightGridAnchors = rightHalfItems.filter((it) => it.x >= pageW * 0.48 && it.x <= pageW * 0.62 && /^\d{1,3}\.$/.test(String(it.str || '').trim())).length;
            const isAllenTwoColStructureGrid = leftGridAnchors >= 4 && rightGridAnchors >= 4 && gutterSpanningItems <= 1;
            if (isAllenTwoColStructureGrid) {
              // Per-page 2-col split ONLY (do NOT flip autoDetectedTwoColEnglish for the rest of the PDF!)
              colBounds = [{ l: 0.02, r: 0.50 }, { l: 0.50, r: 0.98 }];
            } else if (!isAllenSingleColPage && rightColQStarts >= 2 && gutterSpanningItems <= 2 && wideFullLines <= 1) {
              autoDetectedTwoColEnglish = true;
              colBounds = [{ l: 0.02, r: 0.50 }, { l: 0.50, r: 0.98 }];
              window.efPipelineLog?.(docNameForGroup, 'auto_detect_2col', `Auto-detected 2-column English layout on p.${pNum} (rightQStarts=${rightColQStarts})`, 'info', { pageNum: pNum });
            }
          }
        }

        for (const col of colBounds) {
          const colLeftPx = col.l * pageW, colRightPx = col.r * pageW;
          const colItems = pageAllItems.filter((it) => it.x >= colLeftPx && it.x <= colRightPx && it.y >= effectiveTopLimit && it.y <= effectiveBottomLimit);

          colItems.sort((a, b) => a.y - b.y || a.x - b.x);
          const lines = [];
          for (const it of colItems) {
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.y - it.y) <= 8) last.items.push(it);
            else lines.push({ y: it.y, minY: it.y - it.h, items: [it] });
          }
          for (const ln of lines) {
            ln.items.sort((a, b) => a.x - b.x);
            ln.text = ln.items.map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
          }
          if (!isSolutionMode && lines.length > 0 && isHindiDominantText(lines.map((l) => l.text).join(' '))) {
            const colLatin = (lines.map((l) => l.text).join(' ').match(/[A-Za-z]/g) || []).length;
            if (colLatin < 140) continue;
          }

          // Detect structural breaks (Section headers & Paragraph headers) and track active section per line
          const structuralBreaks = [];
          const paraHeaders = [];
          const lineSectionMap = new Array(lines.length);
          const linePartSubjMap = new Array(lines.length);
          for (let i = 0; i < lines.length; i++) {
            const txt = lines[i].text;
            const isLikelyHeaderLine = txt.length <= 85 && !regex.test(txt);
            const pSubj = isLikelyHeaderLine ? detectPartSubjectFromLine(txt) : '';
            if (pSubj) {
              activePartSubject = pSubj;
              activeSectionName = '';
            } else {
              const normSec = isLikelyHeaderLine ? normalizeSectionName(txt) : '';
              if (normSec) {
                const nextTxt = (i + 1 < lines.length) ? lines[i + 1].text : '';
                const isSubjHdr = /\bSUBJECTIVE\b/i.test(txt) || /SUBJECTIVE\s*TYPE/i.test(nextTxt);
                activeSectionName = (isSubjHdr && !/\(Subjective\)$/i.test(normSec)) ? `${normSec} (Subjective)` : normSec;
              } else if (!isSolutionMode && (!/^EXERCISE-/i.test(activeSectionName || '') || /^TOPIC-\d+$/i.test(activeSectionName || '')) && lines[i].y <= pageH * 0.25) {
                // Multi-topic chapter handouts with numbered top headings (e.g. Name rxn.pdf: "(1) CANNIZARO REACTION" ... "(7) Beayer villiger oxidation")
                const tm = txt.match(/^\(\s*(\d{1,2})\s*\)\s+([A-Za-z][A-Za-z0-9\s\-–—,&\(\)αβa-z]{4,64})$/);
                if (tm && !/\([A-D]\)/i.test(txt) && !/->|→|;|=|\b(?:is|are|was|were|find|which|what|the\s+product)\b/i.test(txt)) {
                  activeSectionName = `TOPIC-${tm[1]}`;
                }
              }
            }
            lineSectionMap[i] = activeSectionName;
            linePartSubjMap[i] = activePartSubject;
            if (paraHeaderRegex.test(txt)) {
              const targetQNums = parseParagraphTargetQNums(txt);
              const entry = { lineIdx: i, yTop: Math.max(effectiveTopLimit, lines[i].minY - 6), title: txt, targetQNums, section: activeSectionName, partSubject: activePartSubject };
              paraHeaders.push(entry);
              structuralBreaks.push(entry);
            } else if (pSubj || sectionBreakRegex.test(txt)) {
              structuralBreaks.push({ lineIdx: i, yTop: Math.max(effectiveTopLimit, lines[i].minY - 6), title: txt, section: activeSectionName, partSubject: activePartSubject });
            }
          }

          // Detect numbered question starts
          const matches = [];
          const maxStartX = colLeftPx + (colRightPx - colLeftPx) * profileMaxStartXRatio;
          for (let i = 0; i < lines.length; i++) {
            const firstItem = lines[i].items[0];
            if (firstItem && firstItem.x > maxStartX) continue;
            const lnTxt = lines[i].text;
            if (profileWatermarkRes.length > 0 && profileWatermarkRes.some((wre) => wre.test(lnTxt)) && lnTxt.length < 90) continue;
            if (!isSolutionMode) {
              const preview2 = lnTxt + ' ' + (lines[i + 1]?.text || '');
              if (isHindiLineText(lnTxt) || isHindiDominantText(preview2)) continue;
            }
            if (paraHeaderRegex.test(lnTxt) || sectionBreakRegex.test(lnTxt)) continue;
            if (isSolutionMode && /^(?:Ans(?:wer)?\.?|Sol(?:ution)?\.?)\s+(?!\d+\s*(?:\.(?!\d)|[\)\:]))/i.test(lnTxt)) continue;
            if (/^\d+\.\d+/.test(lnTxt)) continue;
            // Skip inline enumerated lists inside a paragraph/stem (e.g. "1) Molarity 2) Molality 3) Normality...")
            if (!isSolutionMode && /^1\s*[\)\.]\s+\S+[\s\S]{1,45}\b2\s*[\)\.]\s+\S+[\s\S]{1,45}\b3\s*[\)\.]/.test(lnTxt)) continue;
            // Reject isolated physics/diagram symbol tokens like "p1", "v1", "p2", "v2" or bare short tokens without punctuation/prose
            if (!isSolutionMode && (/^[pvPV]\d+\s*$/i.test(lnTxt) || (lnTxt.length < 5 && !/^\d{1,3}\s*[\.\)\:]/.test(lnTxt)))) continue;
            const m = lnTxt.match(regex) || (profileAnchorRegex ? lnTxt.match(profileAnchorRegex) : null);
            let matchedQNum = m ? parseInt(m[1] || m[2], 10) : NaN;
            // Dot-less left-margin question anchors (e.g. Carbonyl p.26 "1 Which...", "3 1-propanol...", Nomenclature p.15 "7 Column - I")
            // Strictly restricted to single-column pages at the true question margin (<= 11% from left edge) and exact sequential or prose starts!
            if (Number.isNaN(matchedQNum) && !isSolutionMode && colBounds.length === 1 && firstItem && firstItem.x <= pageW * 0.11) {
              const prevInCol = matches.length > 0 ? matches[matches.length - 1].qNum : (results.length > 0 && (results[results.length - 1].section || '') === (lineSectionMap[i] || activeSectionName) ? results[results.length - 1].qNum : 0);
              const bareProseM = lnTxt.match(/^(\d{1,3})\s+(?=(?:Column|Match|Which|What|When|Where|Write|Find|Identify|Consider|Calculate|Predict|Give|Choose|Select|Among|Read|State|Arrange|Compound|For|In|An|A|The|Two|Three|Four|One|Total|Maximum|Minimum|Re-orient)\b)/);
              const bareSeqM = !bareProseM && lnTxt.match(/^(\d{1,3})\s+\S/);
              if (bareProseM) {
                const bq = parseInt(bareProseM[1], 10);
                if (bq >= 1 && bq <= 150 && (bq === prevInCol + 1 || (prevInCol === 0 && bq === 1) || (bq > prevInCol && bq <= prevInCol + 4))) {
                  matchedQNum = bq;
                }
              } else if (bareSeqM && firstItem.x <= pageW * 0.10 && prevInCol >= 1) {
                const bq = parseInt(bareSeqM[1], 10);
                const restAfterQ = lnTxt.slice(bareSeqM[1].length).trim();
                const isUnitOrFormula = /^(?:m|cm|mm|km|kg|g|gm|mol|ml|L|K|°C|sec|atm|bar|J|kJ|cal|V|A|W|Hz|nm|pm|M|N)\b/i.test(restAfterQ) || /^[=+\-<>\/]/.test(restAfterQ);
                if (bq === prevInCol + 1 && !isUnitOrFormula && !/^\d/.test(restAfterQ) || (bq === prevInCol + 1 && /^\d+-[a-z]/i.test(restAfterQ))) {
                  matchedQNum = bq;
                }
              }
            }
            if (!Number.isNaN(matchedQNum)) {
              const qNum = matchedQNum;
              if (!Number.isNaN(qNum) && qNum > 0) {
                // If we are right after a Paragraph header with explicit targetQNums (e.g. "Paragraph for Question No. 13 to 15")
                // and haven't reached the first target question yet, ignore numbered step lists (1., 2., 3.) inside the passage!
                const activeParaHdr = [...paraHeaders].reverse().find((ph) => ph.lineIdx < i && ph.targetQNums && ph.targetQNums.length > 0);
                if (activeParaHdr) {
                  const firstTargetReached = matches.some((mm) => mm.lineIdx > activeParaHdr.lineIdx && activeParaHdr.targetQNums.includes(mm.qNum));
                  if (!firstTargetReached && !activeParaHdr.targetQNums.includes(qNum)) {
                    continue;
                  }
                }
                const prevLine = i > 0 ? lines[i - 1] : null;
                let yTop = Math.max(effectiveTopLimit, lines[i].minY - 6);
                if (prevLine && prevLine.y < lines[i].y - 4) {
                  yTop = Math.max(yTop, Math.min(lines[i].minY, prevLine.y + 2));
                }
                matches.push({ qNum, lineIdx: i, yTop, startX: firstItem ? firstItem.x : colLeftPx, section: lineSectionMap[i] || activeSectionName, partSubject: linePartSubjMap[i] || activePartSubject });
              }
            }
          }

          // Filter out stray ghost question numbers (e.g., indented reagent steps "1. C2H5MgBr / 2. H2O" inside Q13,
          // wrapped exponent "m/s 2 ." or stray "1." / "6." inside a question) across both multi-test and exercise PDFs.
          if (!isSolutionMode && matches.length > 0) {
            const colW = colRightPx - colLeftPx;
            const minColStartX = Math.min(...matches.map((m) => m.startX ?? colLeftPx));
            const cleanMatches = [];
            let lastCleanTgKey = '';
            for (let mi = 0; mi < matches.length; mi++) {
              const curM = matches[mi];
              const tgKey = `${activeTestGroup || '__main__'}||${curM.partSubject || ''}||${curM.section || ''}`;
              if (tgKey !== seenQNumsTestGroupKey) {
                seenQNumsInTestGroup = new Set();
                seenQNumsTestGroupKey = tgKey;
              }
              const nextM = mi + 1 < matches.length ? matches[mi + 1] : null;
              const sameSectionPrev = cleanMatches.length > 0 && lastCleanTgKey === tgKey;
              const prevQNum = sameSectionPrev
                ? cleanMatches[cleanMatches.length - 1].qNum
                : (seenQNumsInTestGroup.size > 0 ? Math.max(...seenQNumsInTestGroup) : 0);
              // Drop indented reagent/sub-step numbers far to the right of the column's question margin
              if (matches.length >= 2 && (curM.startX - minColStartX) > colW * 0.12) {
                continue;
              }
              if (!chemConsMeta) {
                // Drop out-of-order numbers sandwiched between consecutive question numbers (e.g. 13 -> 1 -> 2 -> 14)
                if (prevQNum > 0 && curM.qNum <= prevQNum && nextM && nextM.qNum > prevQNum) {
                  continue;
                }
                // Drop duplicate qNum already seen in this testGroup + section (e.g. stray "2." after Q10 or stray "1." between Q8 & Q9)
                if (seenQNumsInTestGroup.has(curM.qNum)) continue;
                // Drop isolated forward-jump spike (e.g. 1 -> 6 -> 2 -> 3 -> 4 -> 5 -> 6 in RACE # 58)
                if (prevQNum > 0 && curM.qNum > prevQNum + 2 && nextM && nextM.qNum >= prevQNum + 1 && nextM.qNum <= prevQNum + 2) {
                  continue;
                }
              }
              cleanMatches.push(curM);
              lastCleanTgKey = tgKey;
              seenQNumsInTestGroup.add(curM.qNum);
            }
            matches.length = 0;
            cleanMatches.forEach((cm) => matches.push(cm));

            // Offline Deterministic Skipped-Question Gap Recovery Pass:
            // When consecutive question numbers have a small gap (1..3 missing Qs) inside this column or right before the first Q on this column,
            // scan ONLY the exact geometric line window for that exact missing integer with relaxed X/punctuation tolerance.
            const recoveredMatches = [];
            const colWRec = colRightPx - colLeftPx;
            const relaxedMaxStartX = colLeftPx + colWRec * 0.46;
            const tryRecoverGap = (startQ, endQ, lineStart, lineEnd, secHint, partHint) => {
              const gapCount = endQ - startQ - 1;
              if (gapCount < 1 || gapCount > 3 || lineEnd <= lineStart) return;
              let cursorLine = lineStart;
              for (let targetQ = startQ + 1; targetQ < endQ; targetQ++) {
                if (seenQNumsInTestGroup.has(targetQ)) continue;
                const exactQRe = new RegExp(`^\\s*(?:Q\\.?\\s*)?(?:\\(\\s*${targetQ}\\s*\\)|${targetQ}\\s*(?:[\\.\\)\\:\\-]|(?=\\s+[A-Z\\(\\[\\u0370-\\u03FF\\u2200-\\u22FF])))`, 'i');
                for (let li = cursorLine; li < lineEnd; li++) {
                  const candTxt = lines[li].text;
                  if (!candTxt || paraHeaderRegex.test(candTxt) || sectionBreakRegex.test(candTxt)) continue;
                  if (isHindiLineText(candTxt)) continue;
                  const fIt = lines[li].items[0];
                  if (fIt && fIt.x > relaxedMaxStartX) continue;
                  // Guard against MCQ option "(1)", "(2)", "(3)", "(4)" when recovering small Q numbers
                  if (targetQ <= 4 && new RegExp(`^\\(\\s*${targetQ}\\s*\\)`).test(candTxt)) {
                    const prevT = li > 0 ? lines[li - 1].text : '';
                    if (/\([1-4]\)/.test(prevT)) continue;
                  }
                  if (exactQRe.test(candTxt)) {
                    const prevL = li > 0 ? lines[li - 1] : null;
                    let yTopRec = Math.max(effectiveTopLimit, lines[li].minY - 6);
                    if (prevL && prevL.y < lines[li].y - 4) yTopRec = Math.max(yTopRec, Math.min(lines[li].minY, prevL.y + 2));
                    recoveredMatches.push({
                      qNum: targetQ,
                      lineIdx: li,
                      yTop: yTopRec,
                      startX: fIt ? fIt.x : colLeftPx,
                      section: lineSectionMap[li] || secHint || activeSectionName,
                      partSubject: linePartSubjMap[li] || partHint || activePartSubject
                    });
                    seenQNumsInTestGroup.add(targetQ);
                    cursorLine = li + 1;
                    window.efPipelineLog?.(docNameForGroup, 'gap_recovered', `Recovered skipped Q.${targetQ} on p.${pNum} via offline gap-recovery`, 'info', { pageNum: pNum, qNum: targetQ });
                    break;
                  }
                }
              }
            };
            // Intra-column gaps between adjacent matched questions in the same section
            for (let mi = 0; mi < matches.length - 1; mi++) {
              const aM = matches[mi];
              const bM = matches[mi + 1];
              if ((aM.section || '') === (bM.section || '') && (aM.partSubject || '') === (bM.partSubject || '') && bM.qNum > aM.qNum + 1) {
                tryRecoverGap(aM.qNum, bM.qNum, aM.lineIdx + 1, bM.lineIdx, aM.section, aM.partSubject);
              }
            }
            // Cross-column / cross-page leading gap before matches[0]
            if (matches.length > 0 && results.length > 0) {
              const prevRes = results[results.length - 1];
              const firstM = matches[0];
              if ((prevRes.testGroup || '') === (activeTestGroup || '') && (prevRes.section || '') === (firstM.section || '') && (prevRes.partSubject || '') === (firstM.partSubject || '') && firstM.qNum > prevRes.qNum + 1) {
                tryRecoverGap(prevRes.qNum, firstM.qNum, 0, firstM.lineIdx, firstM.section, firstM.partSubject);
              }
            }
            if (recoveredMatches.length > 0) {
              matches.push(...recoveredMatches);
              matches.sort((a, b) => a.lineIdx - b.lineIdx);
            }
          }

          // Scanned / Image-Only / Watermark-Only PDF Fallback (Zero API Key):
          // Supports BOTH Question PDFs AND mixed scanned+text Solution PDFs (e.g. Maths Enthuse Special Races Solutions)!
          if (matches.length === 0 && paraHeaders.length === 0) {
            const lineFreq = new Map();
            for (const ln of allLines) {
              const k = ln.text.toLowerCase();
              lineFreq.set(k, (lineFreq.get(k) || 0) + 1);
            }
            const uniqueMeaningfulText = stripWatermarkNoiseText(
              lines
                .filter((ln) => (lineFreq.get(ln.text.toLowerCase()) || 0) < 3)
                .map((ln) => ln.text)
                .join(' ')
            );
            const isNotesOrRoughPage = /\b(?:important\s+notes?|space\s+for\s+rough\s+work|rough\s+work)\b/i.test(uniqueMeaningfulText) && uniqueMeaningfulText.length < 80;
            const uniqueMeaningfulChars = uniqueMeaningfulText.length;
            if (!isNotesOrRoughPage && uniqueMeaningfulChars < 80) {
              try {
                const hdrWorker = await ensureTesseractWorker();
                if (hdrWorker) {
                  const stripH = Math.max(80, Math.round(offCanvas.height * 0.24));
                  const stripC = document.createElement('canvas');
                  stripC.width = offCanvas.width;
                  stripC.height = stripH;
                  const sCtx = stripC.getContext('2d');
                  sCtx.fillStyle = '#ffffff';
                  sCtx.fillRect(0, 0, stripC.width, stripC.height);
                  sCtx.drawImage(offCanvas, 0, 0, offCanvas.width, stripH, 0, 0, stripC.width, stripH);
                  const hRes = await hdrWorker.recognize(stripC);
                  const hText = String(hRes?.data?.text || '');
                  if (/\bANSWERS?[\s\-]*KEY\b/i.test(hText) && !/\([A-D]\)/.test(hText)) {
                    skippedAnswerKeyPages++;
                    skippedAnswerKeyPageNums.push(pNum);
                    continue;
                  }
                  // v3.3.44: Also detect chapter transition headers on vector-outlined multi-chapter PDFs (e.g. Relation/Stats/Reasoning)
                  for (const hLn of hText.split(/\r?\n/)) {
                    const cleanHLn = hLn.trim();
                    if (cleanHLn.length >= 4 && cleanHLn.length <= 58 && !/ALLEN|JEE|EXERCISE|ANSWER/i.test(cleanHLn)) {
                      const canonOcrChap = matchCanonicalJeeChapter(cleanHLn, '');
                      if (canonOcrChap && canonOcrChap.score >= 22 && canonOcrChap.chapter !== activeTestGroup) {
                        activeTestGroup = canonOcrChap.chapter;
                        activeSectionName = '';
                        visualSeqQNum = 1;
                        break;
                      }
                    }
                  }
                  for (const hLn of hText.split(/\r?\n/)) {
                    const ns = normalizeSectionName(hLn.trim());
                    if (ns) {
                      activeSectionName = ns;
                      visualSeqQNum = 1;
                      break;
                    }
                  }
                }
              } catch {}
              const vis = detectVisualQuestionBlocksOnCanvas(offCanvas, colLeftPx, colRightPx, visualStartHeaderBottomY);
              if (vis.blocks.length > 0) {
                visualFallbackPages++;
                // Continue question numbering seamlessly from the previous page in the same section/testGroup (e.g. p.27 after Q37 -> Q38..41, p.30 after Q6 -> Q7..10)
                if (results.length > 0) {
                  const prevRes = results[results.length - 1];
                  if ((prevRes.testGroup || '') === (activeTestGroup || '') && (prevRes.section || '') === (activeSectionName || '') && prevRes.qNum > 0) {
                    visualSeqQNum = prevRes.qNum + 1;
                  }
                }
                let blkWorker = null;
                if (isSolutionMode) {
                  try { blkWorker = await ensureTesseractWorker(); } catch {}
                }
                for (const blk of vis.blocks) {
                  const normRect = { l: col.l, r: col.r, t: blk.yTop / pageH, b: Math.min(1, blk.yBottom / pageH) };
                  const dataUrl = cropCanvasNormalized(offCanvas, normRect, { isSolution: Boolean(isSolutionMode) });
                  if (dataUrl) {
                    let blkQNum = visualSeqQNum;
                    let blkKey = '';
                    let blkText = '';
                    if (isSolutionMode && blkWorker) {
                      try {
                        const sx0 = Math.max(0, Math.floor(normRect.l * offCanvas.width));
                        const sy0 = Math.max(0, Math.floor(normRect.t * offCanvas.height));
                        const sw = Math.max(20, Math.floor((normRect.r - normRect.l) * offCanvas.width));
                        const sh = Math.max(24, Math.min(68, Math.floor((normRect.b - normRect.t) * offCanvas.height)));
                        const stripC = document.createElement('canvas');
                        stripC.width = sw; stripC.height = sh;
                        const sCtx = stripC.getContext('2d');
                        sCtx.fillStyle = '#ffffff';
                        sCtx.fillRect(0, 0, sw, sh);
                        sCtx.drawImage(offCanvas, sx0, sy0, sw, sh, 0, 0, sw, sh);
                        const bRes = await blkWorker.recognize(stripC);
                        blkText = String(bRes?.data?.text || '').replace(/\s+/g, ' ').trim();
                        const qm = blkText.match(/^(\d{1,3})\s*\.\s*(?:Ans\.?\s*)?(\([^)]+\)|-?\d+(?:\.\d+)?)?/i);
                        if (qm) {
                          const parsedQ = parseInt(qm[1], 10);
                          if (parsedQ >= 1 && parsedQ <= 200) blkQNum = parsedQ;
                          if (qm[2]) {
                            const normAns = normalizeInlineAnswerValue(qm[2]);
                            if (normAns.answer && !normAns.isSubjectiveKey) blkKey = normAns.answer;
                          }
                        }
                      } catch {}
                    }
                    visualSeqQNum = Math.max(visualSeqQNum + 1, blkQNum + 1);
                    results.push({ qNum: blkQNum, section: activeSectionName || '', testGroup: activeTestGroup || '', pageNum: pNum, normRect, dataUrl, text: blkText, detectedKey: blkKey });
                  }
                }
                continue;
              }
            }
          }

          // Lift each question's top boundary upward ONLY when a chemical structure/ring/diagram
          // actually protrudes across the question-start line, with a strict ceiling below any prior
          // option line (A)-(D), marking-scheme text, or substantive prose line.
          const skipLeftPct = numCols === 1 ? 0.08 : 0.02;
          const ceilingLineRegex = /(?:\([A-D]\)|\b[A-Z]{2,4}\d{3,5}\b|(?:Full|Partial|Zero|Negative|Maximum)\s+Marks\b|In\s+all\s+other\s+cases|This\s+section\s+contains|Answer\s+to\s+each\s+question)/i;
          for (let mIdx = 0; mIdx < matches.length; mIdx++) {
            const cur = matches[mIdx];
            const prevQ = mIdx > 0 ? matches[mIdx - 1] : null;
            // If a Paragraph/Passage header sits directly above this question (no intervening question),
            // everything between that header and cur.yTop (including diagrams, tables, or reactions)
            // belongs to the Paragraph block — NEVER lift cur.yTop up into it!
            const prevPara = [...paraHeaders].reverse().find((ph) => ph.lineIdx < cur.lineIdx && (!prevQ || ph.lineIdx > prevQ.lineIdx));
            if (prevPara) {
              const tightMinY = Math.max(prevPara.yTop + 18, cur.yTop - 6);
              cur.yTop = findCleanCutAboveY(offCanvas, colLeftPx, colRightPx, tightMinY, cur.yTop, skipLeftPct);
              continue;
            }

            let minSearchY = Math.max(effectiveTopLimit, cur.yTop - 220);
            if (prevQ) minSearchY = Math.max(minSearchY, prevQ.yTop + 28);
            const prevBreak = [...structuralBreaks].reverse().find((sb) => sb.lineIdx < cur.lineIdx);
            if (prevBreak) minSearchY = Math.max(minSearchY, prevBreak.yTop + 18);

            // Hard text ceiling: never climb above a previous question's (A)-(D) options, item code, or full prose sentence
            const prevStartIdx = prevQ ? prevQ.lineIdx + 1 : 0;
            for (let li = cur.lineIdx - 1; li >= prevStartIdx; li--) {
              const ln = lines[li];
              if (ln.minY >= lines[cur.lineIdx].minY) continue;
              const wordCount = ln.text.split(/\s+/).filter((w) => /[a-zA-Z]{2,}/.test(w)).length;
              if (ceilingLineRegex.test(ln.text) || (ln.text.length >= 26 && wordCount >= 4)) {
                minSearchY = Math.max(minSearchY, Math.min(cur.yTop, ln.y + 3));
                break;
              }
            }
            cur.yTop = findCleanCutAboveY(offCanvas, colLeftPx, colRightPx, minSearchY, cur.yTop, skipLeftPct);
          }

          // Crop detected Paragraph / Passage blocks (capturing text, diagrams, tables, and reactions in full!)
          for (let pIdx = 0; pIdx < paraHeaders.length; pIdx++) {
            const ph = paraHeaders[pIdx];
            const nextQ = matches.find((m) => m.lineIdx > ph.lineIdx);
            const nextPara = paraHeaders[pIdx + 1];
            let endLineIdx = lines.length;
            let rawYBottom = effectiveBottomLimit;
            if (nextQ) { endLineIdx = nextQ.lineIdx; rawYBottom = nextQ.yTop - 4; }
            if (nextPara && nextPara.lineIdx < endLineIdx) { endLineIdx = nextPara.lineIdx; rawYBottom = nextPara.yTop - 4; }

            const paraLines = lines.slice(ph.lineIdx, endLineIdx);
            const lastParaTextY = paraLines.length > 0 ? paraLines[paraLines.length - 1].y + 8 : ph.yTop + 24;
            // Use skipLeftPct = 0.01 so wide diagrams, tables, or reactions near the left margin are never trimmed
            const trimmedYBottom = trimRegionBottomPx(offCanvas, colLeftPx, colRightPx, ph.yTop, rawYBottom, lastParaTextY, 0.01);
            const normRect = { l: col.l, r: col.r, t: ph.yTop / pageH, b: Math.min(1, trimmedYBottom / pageH) };
            const dataUrl = cropCanvasNormalized(offCanvas, normRect);
            if (dataUrl) {
              paragraphs.push({
                title: ph.title,
                targetQNums: ph.targetQNums,
                pageNum: pNum,
                testGroup: activeTestGroup,
                section: ph.section || activeSectionName,
                partSubject: ph.partSubject || activePartSubject || '',
                normRect,
                dataUrl,
                text: paraLines.map((l) => l.text).join('\n')
              });
            }
          }

          // Stitch orphan page-break (or 2-col column-break) continuation at top of page/column before first item/break
          // onto the previous question or worked solution so multi-page / 2-col text-layer items never lose trailing steps/options!
          if (results.length > 0 && (lines.length > 0 || pageEmbeddedImgs.length > 0)) {
            const prevRes = results[results.length - 1];
            const sameGroup = (prevRes.testGroup || '') === (activeTestGroup || '') || !prevRes.testGroup;
            const isConsecutivePage = prevRes.pageNum === pNum - 1 && sameGroup;
            const isSamePageNextCol = numCols === 2 && col === colBounds[1] && prevRes.pageNum === pNum && sameGroup || (colBounds.length === 2 && col === colBounds[1] && prevRes.pageNum === pNum && sameGroup);
            if ((isConsecutivePage && col === colBounds[0]) || isSamePageNextCol) {
              const firstMatchIdx = matches.length > 0 ? matches[0].lineIdx : lines.length;
              const firstBreakIdx = structuralBreaks.length > 0 ? structuralBreaks[0].lineIdx : lines.length;
              const firstBoundaryIdx = Math.min(firstMatchIdx, firstBreakIdx);
              if (firstBoundaryIdx > 0 || (lines.length === 0 && pageEmbeddedImgs.length > 0)) {
                const isHeaderOrBannerLine = (t) => (
                  /^(?:Page\s*\d+(?:\s*of\s*\d+)?|\d{1,3}|[A-Z0-9]{8,}|\d{2}-\d{2}-\d{4}|JM|JA|ALLEN|RESONANCE|FIITJEE|EDUNITI|PW|SOLUTIONS?|HINT\s*[-–—]?\s*SHEET|HS[-–—]\d+\/\d+|Physics|Chemistry|Mathematics)$/i.test(t) ||
                  /(?:ALLEN\s+CAREER\s+INSTITUTE|Regular\s+Analysis\s+through|ENTHUSIAST|LEADER\s+COURSE|NURTURE\s+COURSE|SCORE[-\s]*ADVANCED|TARGET\s*:?\s*JEE|JEE\s*\(?Main\s*\+?\s*Adv|https?:\/\/|www\.)/i.test(t) ||
                  /^(?:RACE|GRP|DPP|GR)\s*(?:#|No\.?|[-–—:])?\s*\d*$/i.test(t) ||
                  /^(?:Multiple\s+correct|Single\s+correct|One\s+or\s+more\s+than\s+one|Numerical\s*(?:value|type)?|Integer\s*(?:type|value)?|Matrix\s*Match|Linked\s*Comprehension|Comprehension\s*Type|Paragraph\s*Type)\s*:?$/i.test(t)
                );
                const orphanLines = lines.slice(0, firstBoundaryIdx).filter((ln) => {
                  const t = ln.text.trim();
                  if (!t) return false;
                  if (isHeaderOrBannerLine(t)) return false;
                  return true;
                });
                const firstBoundaryY = firstBoundaryIdx < lines.length
                  ? (matches[0] && matches[0].lineIdx === firstBoundaryIdx ? matches[0].yTop : structuralBreaks[0].yTop)
                  : effectiveBottomLimit;
                const orphanImgCandidates = (orphanLines.length === 0 && pageEmbeddedImgs.length > 0)
                  ? pageEmbeddedImgs.filter((im) => {
                      const cx = (im.l + im.r) / 2;
                      const cyTop = im.t * pageH;
                      const cyBot = im.b * pageH;
                      return cx >= col.l && cx <= col.r && cyTop >= effectiveTopLimit && cyBot <= firstBoundaryY - 4 && (im.r - im.l) >= 0.08 && (im.b - im.t) >= 0.03;
                    })
                  : [];
                if (orphanLines.length > 0 || orphanImgCandidates.length > 0) {
                  // Scan downward from effectiveTopLimit to orphanLines[0].minY so raster diagrams/tables
                  // sitting ABOVE the first text line on page p+1 (e.g. parabola, spring circuit, truth table) are included!
                  let firstOrphanInkY = orphanLines.length > 0
                    ? orphanLines[0].minY
                    : Math.min(...orphanImgCandidates.map((im) => im.t * pageH));
                  if (orphanLines.length > 0) {
                    try {
                      const oScanTop = Math.max(0, Math.floor(effectiveTopLimit));
                      const oScanBot = Math.min(offCanvas.height - 1, Math.ceil(orphanLines[0].minY));
                      const oSx = Math.max(0, Math.floor(colLeftPx + (colRightPx - colLeftPx) * 0.02));
                      const oEx = Math.min(offCanvas.width, Math.ceil(colRightPx - (colRightPx - colLeftPx) * 0.02));
                      const oW = oEx - oSx;
                      if (oW > 10 && oScanBot > oScanTop + 4) {
                        const oData = offCtx.getImageData(oSx, oScanTop, oW, oScanBot - oScanTop).data;
                        for (let r = 0; r < oScanBot - oScanTop; r++) {
                          let dark = 0;
                          const off = r * oW * 4;
                          for (let c = 0; c < oW; c += 2) {
                            const idx = off + c * 4;
                            if (Math.min(oData[idx], oData[idx + 1], oData[idx + 2]) < 165) {
                              dark++;
                              if (dark >= 3) break;
                            }
                          }
                          if (dark >= 3) {
                            firstOrphanInkY = oScanTop + r;
                            break;
                          }
                        }
                      }
                    } catch { /* ignore */ }
                  }
                  const orphanTop = Math.max(effectiveTopLimit, Math.min(orphanLines.length > 0 ? orphanLines[0].minY - 8 : firstOrphanInkY - 8, firstOrphanInkY - 8));
                  const lastOrphanY = orphanLines.length > 0
                    ? Math.min(firstBoundaryY - 4, orphanLines[orphanLines.length - 1].y + 10)
                    : Math.min(firstBoundaryY - 4, Math.max(...orphanImgCandidates.map((im) => im.b * pageH)) + 8);
                  const trimmedOrphanBot = trimRegionBottomPx(offCanvas, colLeftPx, colRightPx, orphanTop, Math.max(orphanTop + 20, firstBoundaryY - 4), lastOrphanY, skipLeftPct);
                  const orphanBot = Math.min(Math.max(orphanTop + 20, firstBoundaryY - 2), trimmedOrphanBot + 8);
                  if (orphanBot - orphanTop >= 14) {
                    const contRect = { l: col.l, r: col.r, t: orphanTop / pageH, b: Math.min(1, orphanBot / pageH) };
                    const contDataUrl = cropCanvasNormalized(offCanvas, contRect, { isSolution: Boolean(isSolutionMode) });
                    if (contDataUrl) {
                      const orphanTextJoined = orphanLines.map((l) => l.text).join('\n');
                      if (chemConsMeta && !isSolutionMode) {
                        const consInlineAnsRe = /^(?:(?:\d{1,3}\s*\.|\.)\s*)?(?:(?:Sol\.?\s*)?(?:2?Ans|ns)\.?\s*[\(\[:A-Za-z0-9\-+]|Sol\.\s*)/i;
                        if (prevRes._consHasInlineSol) {
                          prevRes.solutionImageDataUrl = prevRes.solutionImageDataUrl
                            ? await stitchImagesVertically(prevRes.solutionImageDataUrl, contDataUrl)
                            : contDataUrl;
                          if (!prevRes.detectedKey) {
                            prevRes.detectedKey = window.extractConsolidateInlineAnswer?.(orphanTextJoined, prevRes._hasNumberOpts, prevRes.section) || '';
                          }
                        } else {
                          const oAnsIdx = orphanLines.findIndex((ol) => consInlineAnsRe.test(ol.text.trim()));
                          if (oAnsIdx >= 0) {
                            const splitY = Math.max(orphanTop + 6, orphanLines[oAnsIdx].minY - 3);
                            if (oAnsIdx > 0 && splitY > orphanTop + 10) {
                              const qPartRect = { l: col.l, r: col.r, t: orphanTop / pageH, b: Math.min(1, splitY / pageH) };
                              const qPartUrl = cropCanvasNormalized(offCanvas, qPartRect, { isSolution: false });
                              if (qPartUrl) prevRes.dataUrl = await stitchImagesVertically(prevRes.dataUrl, qPartUrl);
                              prevRes.text = (prevRes.text ? prevRes.text + '\n' : '') + orphanLines.slice(0, oAnsIdx).map((l) => l.text).join('\n');
                              prevRes.continuationOverlay = { page: pNum, ...qPartRect };
                            }
                            const sPartRect = { l: col.l, r: col.r, t: splitY / pageH, b: Math.min(1, orphanBot / pageH) };
                            const sPartUrl = cropCanvasNormalized(offCanvas, sPartRect, { isSolution: true });
                            if (sPartUrl) {
                              prevRes.solutionImageDataUrl = prevRes.solutionImageDataUrl
                                ? await stitchImagesVertically(prevRes.solutionImageDataUrl, sPartUrl)
                                : sPartUrl;
                            }
                            prevRes._consHasInlineSol = true;
                            if (!prevRes.detectedKey) {
                              prevRes.detectedKey = window.extractConsolidateInlineAnswer?.(orphanLines.slice(oAnsIdx).map((l) => l.text).join('\n'), prevRes._hasNumberOpts, prevRes.section) || '';
                            }
                          } else {
                            prevRes.dataUrl = await stitchImagesVertically(prevRes.dataUrl, contDataUrl);
                            prevRes.text = (prevRes.text ? prevRes.text + '\n' : '') + orphanTextJoined;
                            prevRes.continuationOverlay = { page: pNum, ...contRect };
                          }
                        }
                      } else {
                        prevRes.dataUrl = await stitchImagesVertically(prevRes.dataUrl, contDataUrl);
                        prevRes.text = (prevRes.text ? prevRes.text + '\n' : '') + orphanTextJoined;
                        prevRes.continuationOverlay = { page: pNum, ...contRect };
                      }
                    }
                  }
                }
              }
            }
          }

          // Crop each question tightly (stopping before Section/Paragraph breaks + trimming trailing whitespace)
          for (let mIdx = 0; mIdx < matches.length; mIdx++) {
            const cur = matches[mIdx], next = matches[mIdx + 1];
            let endLineIdx = next ? next.lineIdx : lines.length;
            let rawYBottom = next ? Math.max(cur.yTop + 24, next.yTop - 2) : effectiveBottomLimit;

            const breakBeforeNext = structuralBreaks.find((sb) => sb.lineIdx > cur.lineIdx && sb.lineIdx < endLineIdx);
            if (breakBeforeNext) {
              endLineIdx = breakBeforeNext.lineIdx;
              rawYBottom = Math.max(cur.yTop + 24, breakBeforeNext.yTop + 3);
            }

            let blockLines = lines.slice(cur.lineIdx, endLineIdx).filter((l) => l.minY < rawYBottom - 2);
            if (!isSolutionMode && blockLines.length >= 2) {
              const firstHindiIdx = blockLines.findIndex((bl, bi) => bi >= 1 && isHindiLineText(bl.text));
              if (firstHindiIdx >= 1) {
                const hindiTopY = blockLines[firstHindiIdx].minY - 4;
                if (hindiTopY > cur.yTop + 20) {
                  rawYBottom = Math.min(rawYBottom, hindiTopY);
                  blockLines = blockLines.slice(0, firstHindiIdx);
                }
              }
            }
            const fullBlockText = blockLines.map((l) => l.text).join('\n');
            if (!isSolutionMode && isHindiDominantText(fullBlockText)) continue;

            // v3.3.44 Chemistry Consolidates: split question crop strictly ABOVE inline Ans./Sol. so answers are never spoiled!
            let consSolImageUrl = '';
            let consSolRect = null;
            let consHasInlineSol = false;
            let qOnlyBlockLines = blockLines;
            let qRawYBottom = rawYBottom;
            let ansSolText = fullBlockText;
            if (!isSolutionMode && chemConsMeta && blockLines.length >= 2) {
              const consSplitRe = /^(?:(?:\d{1,3}\s*\.|\.)\s*)?(?:(?:Sol\.?\s*)?(?:2?Ans|ns)\.?\s*[\(\[:A-Za-z0-9\-+]|Sol\.\s*)/i;
              const splitIdx = blockLines.findIndex((bl, bi) => bi >= 1 && consSplitRe.test(bl.text.trim()));
              if (splitIdx >= 1) {
                const splitY = Math.max(cur.yTop + 20, blockLines[splitIdx].minY - 3);
                qRawYBottom = Math.min(rawYBottom, splitY);
                qOnlyBlockLines = blockLines.slice(0, splitIdx);
                ansSolText = blockLines.slice(splitIdx).map((l) => l.text).join('\n');
                consHasInlineSol = true;
                const solLastY = Math.min(rawYBottom, blockLines[blockLines.length - 1].y + 10);
                const solTrimBot = trimRegionBottomPx(offCanvas, colLeftPx, colRightPx, splitY, rawYBottom, solLastY, skipLeftPct);
                const solYBot = Math.min(rawYBottom, solTrimBot + 10);
                if (solYBot - splitY >= 12) {
                  const solRect = { l: col.l, r: col.r, t: splitY / pageH, b: Math.min(1, solYBot / pageH) };
                  consSolRect = solRect;
                  consSolImageUrl = cropCanvasNormalized(offCanvas, solRect, { isSolution: true }) || '';
                }
              }
            }

            const blockText = qOnlyBlockLines.map((l) => l.text).join('\n');
            const lastTextY = qOnlyBlockLines.length > 0 ? Math.min(qRawYBottom, qOnlyBlockLines[qOnlyBlockLines.length - 1].y + 10) : cur.yTop + 28;
            const trimmedYBot = trimRegionBottomPx(offCanvas, colLeftPx, colRightPx, cur.yTop, qRawYBottom, lastTextY, skipLeftPct);
            const safePadPx = isSolutionMode ? 12 : 8;
            const yBottom = Math.min(qRawYBottom, trimmedYBot + safePadPx);

            const blockHasNumOpts = /\(1\)[\s\S]{0,600}\(2\)/.test(blockText) && !/\([A-D]\)/.test(blockText);
            let detectedKey = '';
            if (chemConsMeta) {
              detectedKey = window.extractConsolidateInlineAnswer?.(ansSolText, blockHasNumOpts, cur.section || activeConsSectionType) || '';
            } else {
              const parenAnsMatch = fullBlockText.match(/(?:Ans(?:wer)?\.?|Correct\s*(?:Option|Answer)?)\s*[:\-\.]?\s*\(\s*((?:\b(?:to|or)\b|[A-DP-T0-9\.\-,>\-\s→])+?)\s*\)/i);
              if (parenAnsMatch) {
                const rawParenVal = parenAnsMatch[1].replace(/\s+/g, ' ').trim();
                detectedKey = /\b(?:to|or)\b/i.test(rawParenVal)
                  ? rawParenVal.replace(/\s*\b(to|or)\b\s*/gi, (_, kw) => ` ${kw.toLowerCase()} `)
                  : rawParenVal.replace(/\s+/g, '').toUpperCase();
              } else {
                const keyMatch = fullBlockText.match(/(?:Ans(?:wer)?|Correct\s*(?:Option|Answer)?)\s*[:\-\.]\s*([A-D](?:\s*,\s*[A-D])*|-?\d+(?:\.\d+)?)(?=\s|$|[,\.;\)])/);
                if (keyMatch) {
                  detectedKey = keyMatch[1].replace(/\s+/g, '').toUpperCase();
                }
              }
            }

            const qCodeMatch = blockText.match(/\b([A-Z]{2}\d{4})\b/);
            let cropL = col.l, cropR = col.r;
            // v3.3.44 Exact Embedded-Image Gutter-Crossing Expansion (ONLY expands Col 1 -> full-width when a real embedded image crosses the gutter)
            if (!isSolutionMode && isEdunitiImageBody && colBounds.length === 2 && col === colBounds[0] && pageEmbeddedImgs.length > 0) {
              const qTopNorm = cur.yTop / pageH;
              const qBotNorm = yBottom / pageH;
              const spanningImg = pageEmbeddedImgs.find((im) =>
                im.l < 0.45 && im.r > 0.58 && im.t < qBotNorm && im.b > qTopNorm
              );
              if (spanningImg) {
                cropR = Math.min(0.99, spanningImg.r + 0.008);
              }
            }
            const pageVidUrl = isEdunitiImageBody ? ((allLines.map((l) => l.text).join(' ').match(/https?:\/\/(?:youtu\.be|www\.youtube\.com)\/[A-Za-z0-9_\-?=&]+/i) || [])[0] || '') : '';
            const normRect = { l: cropL, r: cropR, t: cur.yTop / pageH, b: Math.min(1, yBottom / pageH) };
            const dataUrl = cropCanvasNormalized(offCanvas, normRect, { isSolution: Boolean(isSolutionMode) });
            const consIndependentChap = chemConsMeta
              ? (window.classifyConsolidateChapter?.(fullBlockText, activeConsBlockChapters, activeConsBlock || 'General Chemistry') || 'General Chemistry')
              : '';
            results.push({
              qNum: cur.qNum,
              qCode: qCodeMatch ? qCodeMatch[1] : '',
              section: chemConsMeta ? (activeConsSectionType || cur.section || 'SCQ') : (cur.section || ''),
              partSubject: chemConsMeta ? 'Chemistry' : (cur.partSubject || activePartSubject || (edunitiMeta ? edunitiMeta.subject : '')),
              testGroup: chemConsMeta ? consIndependentChap : (activeTestGroup || (edunitiMeta?.chapter || '')),
              pageNum: pNum,
              normRect,
              dataUrl,
              text: blockText,
              detectedKey: detectedKey || ((edunitiMeta?.isHcv && edunitiHandwrittenKeyUrl) ? 'See Handwritten Key' : ((edunitiMeta?.collection === 'Rank Booster (260)' && pageVidUrl) ? 'See Video Solution' : '')),
              edunitiBookName: chemConsMeta ? chemConsMeta.bookName : (edunitiMeta ? edunitiMeta.bookName : ''),
              edunitiCollection: chemConsMeta ? (activeConsBlock || chemConsMeta.defaultBlock || 'Block-1') : (edunitiMeta ? edunitiMeta.collection : ''),
              edunitiIsHcv: Boolean(edunitiMeta?.isHcv),
              isChemConsolidate: Boolean(chemConsMeta),
              consIndependentChap,
              _consHasInlineSol: consHasInlineSol,
              _hasNumberOpts: blockHasNumOpts,
              videoSolutionUrl: pageVidUrl,
              solutionImageDataUrl: consSolImageUrl || edunitiHandwrittenKeyUrl || '',
              solutionCropRect: consSolRect || null
            });
          }
        }
      }
      if (skippedAnswerKeyPageNums.length > 0) {
        try { pdfDoc._efSkippedAkPages = [...new Set(skippedAnswerKeyPageNums)].sort((a, b) => a - b); } catch {}
      }
      return withMeta ? { questions: results, paragraphs, skippedAnswerKeyPages, skippedAnswerKeyPageNums, visualFallbackPages } : results;
    }

    async function runPatternQuestionCrop(forceDocKey = '', opts = {}) {
      const cropT0 = performance.now();
      const targetKey = forceDocKey || (state.docs.questions.pdfDoc ? 'questions' : state.activeDocKey);
      if (targetKey !== state.activeDocKey && state.docs[targetKey]?.pdfDoc) {
        await switchActiveDoc(targetKey);
      }
      const doc = state.docs[targetKey] || getActiveDoc();
      if (!doc.pdfDoc) { showToast('Open a Questions PDF first to run Pattern Auto-Crop.', 'error'); return 0; }
      const regexStr = document.getElementById('pat-regex').value.trim();
      const numCols = parseInt(document.getElementById('pat-columns').value, 10) || 1;
      let pages = parsePageRange(document.getElementById('pat-pages').value, doc.pageCount);
      let mixedZeroTextPages = [];
      if (!opts.skipCoverageCheck && pages.length >= 20 && typeof window.inspectPdfTextCoverage === 'function') {
        const cov = await window.inspectPdfTextCoverage(doc.pdfDoc);
        if (cov.isMixed && cov.zeroTextPages.length >= 10) {
          const textSet = new Set(cov.textPages);
          const filteredPages = pages.filter((p) => textSet.has(p));
          mixedZeroTextPages = pages.filter((p) => !textSet.has(p));
          if (filteredPages.length > 0) pages = filteredPages;
        }
      }
      const topM = parseFloat(document.getElementById('pat-top-margin').value) || 6;
      const botM = parseFloat(document.getElementById('pat-bottom-margin').value) || 6;
      // Auto-detect Subject, Module/GRP/SQB/RACE, and Chapter from PDF name & first 2 pages
      let sampleHeaderText = '';
      try {
        for (const sp of pages.slice(0, 2)) {
          const pg = await doc.pdfDoc.getPage(sp);
          const tc = await pg.getTextContent();
          sampleHeaderText += ' ' + tc.items.slice(0, 40).map((i) => i.str).join(' ');
        }
      } catch {}
      const autoMeta = detectPdfMetadata(doc.name || '', sampleHeaderText);
      const cropBookMeta = window.detectChemConsolidateMeta?.(doc.name || '', sampleHeaderText) || window.detectEdunitiMeta?.(doc.name || '', sampleHeaderText) || null;
      const subjInput = document.getElementById('batch-cat-0');
      const chapInput = document.getElementById('batch-cat-1');
      const modInput = document.getElementById('batch-cat-2');
      const exInput = document.getElementById('batch-cat-3');
      if ((cropBookMeta?.subject || autoMeta.subject) && (!subjInput.value.trim() || (subjInput.value.trim() === 'Chemistry' && (cropBookMeta?.subject || autoMeta.subject) !== 'Chemistry' && !chapInput.value.trim()))) {
        subjInput.value = cropBookMeta?.subject || autoMeta.subject;
      }
      if ((cropBookMeta?.chapter || autoMeta.chapter) && !chapInput.value.trim()) chapInput.value = cropBookMeta?.chapter || autoMeta.chapter;
      if (cropBookMeta?.bookName) {
        if (modInput) modInput.value = cropBookMeta.bookName;
        if (exInput && (cropBookMeta.collection || cropBookMeta.defaultBlock)) exInput.value = cropBookMeta.collection || cropBookMeta.defaultBlock;
        const bkTog = document.getElementById('pdf-to-book-toggle');
        const bkOpts = document.getElementById('pdf-to-book-options');
        const bkName = document.getElementById('pdf-to-book-name');
        const bkTarget = document.getElementById('pdf-to-book-target');
        if (bkTog) bkTog.checked = true;
        if (bkOpts) bkOpts.classList.remove('hidden');
        if (typeof populatePdfToBookSelect === 'function') populatePdfToBookSelect();
        const existingBk = (state.folders || []).find((f) => !f.parentId && f.isBook && String(f.name || '').trim().toLowerCase() === cropBookMeta.bookName.toLowerCase());
        if (bkTarget && existingBk) {
          bkTarget.value = existingBk.id;
          if (bkName) bkName.value = '';
        } else {
          if (bkTarget) bkTarget.value = '__new__';
          if (bkName) bkName.value = cropBookMeta.bookName;
        }
      } else if (autoMeta.moduleType && !modInput.value.trim()) {
        modInput.value = autoMeta.moduleType;
      }
      const defs = getBatchDefaultCats();

      if (!opts.suppressToast) showToast(`Scanning ${pages.length} page(s) for questions & paragraphs...`, 'info');
      const extracted = await runPatternExtractionOnDoc(doc.pdfDoc, pages, regexStr, numCols, topM, botM, true, false, {
        docName: doc.name || '',
        onProgress: opts.onProgress || null
      });
      const items = extracted.questions || [];
      const paragraphs = extracted.paragraphs || [];
      window.efPipelineLog?.(doc.name || '', 'crop_complete', `Extracted ${items.length} question(s) & ${paragraphs.length} paragraph(s) across ${pages.length} page(s) in ${Math.round(performance.now() - cropT0)}ms`, items.length > 0 ? 'info' : 'warn', { subject: autoMeta.subject, chapter: autoMeta.chapter, module: autoMeta.moduleType });
      if (items.length === 0) { showToast('No matching question numbers found. Try Line Mode or One-Click AI Process.', 'error'); return 0; }

      setRightTab('staged');
      const docName = doc.name || '';
      const targetPageSet = new Set(pages);
      state.staged = state.staged.filter((s) => !(s.sourceDocName === docName && targetPageSet.has(s.pageNum)));
      let nextSeqQNum = state.staged.length > 0 ? Math.max(...state.staged.map((s) => s.qNum)) + 1 : 1;
      const usedQNums = new Set(state.staged.map((s) => s.qNum));
      let sectionCounter = 1;
      let prevOrigQNum = 0;
      let prevTestGroup = '';
      const newlyAdded = [];

      for (const it of items) {
        if (it.testGroup && it.testGroup !== prevTestGroup) {
          sectionCounter = 1;
          prevOrigQNum = 0;
          prevTestGroup = it.testGroup;
        } else if (prevOrigQNum > 0 && it.qNum <= prevOrigQNum) {
          sectionCounter++;
        }
        prevOrigQNum = it.qNum;

        let assignedQNum = it.qNum;
        if (sectionCounter > 1 || usedQNums.has(assignedQNum)) {
          while (usedQNums.has(nextSeqQNum)) nextSeqQNum++;
          assignedQNum = nextSeqQNum++;
        } else {
          nextSeqQNum = Math.max(nextSeqQNum, assignedQNum + 1);
        }
        usedQNums.add(assignedQNum);

        const qText = it.text || '';
        const hasLetterOpts = /\([A-D]\)/.test(qText);
        const hasNumberOpts = /\(1\)[\s\S]{0,800}\(2\)/i.test(qText) || (/(?:^|\s)\(1\)/.test(qText) && /(?:^|\s)\(2\)/.test(qText));
        const hasMatrixCue = /\b(?:match\s+the\s+(?:following|column|list)|column\s*[-–—]?\s*i\b|list\s*[-–—]?\s*i\b)/i.test(qText);
        const isSubjSec = (/^EXERCISE-S(?:-\d+)?$/i.test(it.section || '') && !hasLetterOpts && !hasNumberOpts && !hasMatrixCue) || /subjective/i.test(it.section || '') || Boolean(it.edunitiIsHcv && it.detectedKey === 'See Handwritten Key');
        const stagedObj = {
          sourceDocName: docName,
          qNum: assignedQNum,
          origQNum: it.qNum,
          qCode: it.qCode || '',
          hasMcqOptions: hasLetterOpts || hasNumberOpts,
          hasNumberOptions: hasNumberOpts && !hasLetterOpts,
          section: it.section || (sectionCounter > 1 ? `Sec ${sectionCounter}` : ''),
          testGroup: it.testGroup || '',
          subject: it.partSubject || defs.subject,
          topic: it.isChemConsolidate ? (it.consIndependentChap || it.testGroup || defs.topic) : (isDetectedChapterGroup(it.testGroup) ? resolveChapterTopicName(it.partSubject || defs.subject, it.testGroup) : defs.topic),
          module: it.edunitiBookName || defs.module,
          exercise: it.edunitiCollection || defs.exercise || shortSectionLabel(it.section) || '',
          collection: it.edunitiCollection || '',
          bookName: it.edunitiBookName || '',
          difficulty: 'Medium',
          type: it.isChemConsolidate
            ? (/integer|numerical/i.test(it.section) ? 'Numerical' : (/matrix|match/i.test(it.section) ? 'Matrix' : (/paragraph|comparison/i.test(it.section) ? 'Paragraph' : (/mcq|one\s+or\s+more|multiple/i.test(it.section) ? 'Multi-Correct' : 'MCQ'))))
            : (isSubjSec ? 'Subjective' : 'MCQ'),
          text: '', imageDataUrl: it.dataUrl,
          paragraphTitle: '', paragraphText: '', paragraphImageDataUrl: '',
          options: ['', '', '', ''], correctAnswer: it.detectedKey || '',
          solution: it.videoSolutionUrl ? `Video Solution: ${it.videoSolutionUrl}` : '',
          solutionImageDataUrl: it.solutionImageDataUrl || '',
          solutionCropRect: it.solutionCropRect || null,
          solutionPageNum: it.solutionCropRect ? it.pageNum : 0,
          pageNum: it.pageNum,
          continuationRect: it.continuationOverlay ? { l: it.continuationOverlay.l, r: it.continuationOverlay.r, t: it.continuationOverlay.t, b: it.continuationOverlay.b } : null,
          continuationPage: it.continuationOverlay ? (it.continuationOverlay.page || it.pageNum) : 0,
          overlays: [
            { page: it.pageNum, docKey: state.activeDocKey, ...it.normRect, target: 'question' },
            ...(it.continuationOverlay ? [{ ...it.continuationOverlay, docKey: state.activeDocKey, target: 'question', isContinuation: true }] : [])
          ]
        };
        state.staged.push(stagedObj);
        newlyAdded.push(stagedObj);
      }

      // Auto-bundle detected Paragraphs to EVERY related question in their range!
      let pairedCount = 0;
      for (const para of paragraphs) {
        const paraNormSec = normalizeSectionName(para.section);
        const sameGroupPool = newlyAdded.filter((q) =>
          (!para.testGroup || q.testGroup === para.testGroup)
          && (!para.partSubject || (q.subject || '').toLowerCase() === para.partSubject.toLowerCase())
          && (!paraNormSec || normalizeSectionName(q.section) === paraNormSec)
        );
        const isAfterPara = (q) => (q.pageNum > para.pageNum) || (q.pageNum === para.pageNum && ((q.overlays[0]?.t ?? 1) >= (para.normRect.t - 0.02)));
        let targets = [];
        if (para.targetQNums && para.targetQNums.length > 0) {
          const tSet = new Set(para.targetQNums);
          targets = sameGroupPool.filter((q) => tSet.has(q.origQNum) && q.pageNum >= para.pageNum && q.pageNum <= para.pageNum + 2 && isAfterPara(q));
        } else {
          targets = sameGroupPool.filter((q) => ((q.pageNum === para.pageNum && (q.overlays[0]?.t ?? 0) >= para.normRect.t) || q.pageNum === para.pageNum + 1)).slice(0, 2);
        }
        const label = targets.length > 1
          ? `Para Q${targets[0].qNum}-${targets[targets.length - 1].qNum}`
          : (targets.length === 1 ? `Para Q${targets[0].qNum}` : 'Paragraph');
        for (const q of targets) {
          q.type = (q.type === 'Multiple Correct' || q.type === 'Paragraph (Multiple Correct)' || normalizeMultiCorrect(q.correctAnswer).includes(',')) ? 'Paragraph (Multiple Correct)' : 'Paragraph (Single Correct)';
          q.paragraphTitle = para.title || label;
          q.paragraphImageDataUrl = para.dataUrl;
          q.overlays.push({ page: para.pageNum, docKey: state.activeDocKey, ...para.normRect, target: 'paragraph', label });
          pairedCount++;
        }
      }

      document.getElementById('crop-next-qnum').value = String(nextSeqQNum);
      state.staged.sort((a, b) => a.qNum - b.qNum);
      if (!state.detectedTestMeta?.hasExplicitTime && !state.userEditedTestDuration && state.staged.length > 0) {
        const durEl = document.getElementById('pdf-test-duration');
        if (durEl) durEl.value = String(Math.max(1, Math.round(state.staged.length * state.testMinsPerQ)));
      }
      if (!opts.batchMode) {
        renderPdfTestSectionSchemes();
        renderMultiTestSplitBanner();
        renderAllVisibleOverlays();
        renderStagedQueue();
      }
      const notes = [];
      if (extracted.visualFallbackPages > 0) notes.push(`scanned PDF detected — used visual splitter on ${extracted.visualFallbackPages} page${extracted.visualFallbackPages === 1 ? '' : 's'}`);
      if (extracted.skippedAnswerKeyPages > 0) notes.push(`skipped ${extracted.skippedAnswerKeyPages} Answer Key page${extracted.skippedAnswerKeyPages === 1 ? '' : 's'}`);
      const notesSuffix = notes.length > 0 ? ` (${notes.join('; ')})` : '';
      const cropElapsed = formatElapsedDuration(performance.now() - cropT0);
      if (mixedZeroTextPages.length > 0) {
        const rangeStr = window.formatCompactPageRanges?.(mixedZeroTextPages) || '';
        const aiRangeInp = document.getElementById('ai-pages-range');
        if (aiRangeInp && rangeStr) aiRangeInp.value = rangeStr;
        if (!opts.suppressToast) {
          showToast(`Offline-cropped ${items.length} Qs from ${pages.length} text pages (${cropElapsed}). ${mixedZeroTextPages.length} vector-outlined pages (${rangeStr}) pre-loaded in AI Scan & Repair!`, 'info');
        }
      } else if (!opts.suppressToast) {
        showToast(pairedCount > 0
          ? `Auto-cropped ${items.length} question(s) & auto-bundled ${paragraphs.length} paragraph(s) to ${pairedCount} question(s) in ${cropElapsed}${notesSuffix}!`
          : `Auto-cropped ${items.length} distinct question(s) across ${pages.length} page(s) in ${cropElapsed}${notesSuffix}!`);
      }
      return items.length;
    }

    async function generateAiWorkedSolutionsForStaged(apiKey, model, { onlyMissing = true, targetItems = null, onProgress = null } = {}) {
      const pool = Array.isArray(targetItems) ? targetItems : state.staged;
      const targets = pool.filter((item) => (!onlyMissing || !item.solution || !item.solution.trim()) && (item.imageDataUrl || item.text));
      if (targets.length === 0) return 0;

      const solveSchema = {
        type: 'OBJECT',
        properties: {
          correctAnswer: { type: 'STRING' },
          solution: { type: 'STRING' }
        },
        required: ['solution']
      };

      let solvedCount = 0;
      for (let i = 0; i < targets.length; i++) {
        const item = targets[i];
        if (i > 0) await new Promise((r) => setTimeout(r, 3200));
        if (onProgress) onProgress(i + 1, targets.length, item);
        const keyHint = item.type === 'Subjective'
          ? `This is a Subjective / proof question. Write a clear, concise step-by-step proof or solution. Leave "correctAnswer" as "" (empty string).`
          : (item.correctAnswer
            ? `The official answer key for this question is "${item.correctAnswer}". Verify and write a clear, accurate step-by-step worked solution that arrives at this exact answer.`
            : `Determine the correct answer ("A"/"B"/"C"/"D" for MCQ, or the exact number for Numerical) and write a clear, concise step-by-step worked solution.`);

        const prompt = `You are an expert JEE/NEET/competitive exam tutor. Solve this question step-by-step.
${keyHint}
Question Type: ${item.type}
${item.text ? `Question Text: ${item.text}` : ''}
Format the "solution" with clear numbered steps (Step 1, Step 2, ...) and a final "Answer: ..." line. Keep it crisp, accurate, and easy to read for a student reviewing after an attempt.`;

        try {
          let res;
          if (item.imageDataUrl && item.imageDataUrl.includes(',')) {
            const qImg = await compressDataUrlForAi(item.imageDataUrl, 960, 0.76);
            const extraImgs = [];
            if (item.paragraphImageDataUrl && item.paragraphImageDataUrl.includes(',')) {
              const pImg = await compressDataUrlForAi(item.paragraphImageDataUrl, 960, 0.74);
              if (pImg.data) extraImgs.push(pImg);
            }
            res = await callGeminiStructuredVision(apiKey, model, qImg.data, prompt, solveSchema, null, 750, {
              thinkingBudget: 0,
              mimeType: qImg.mimeType,
              extraImages: extraImgs
            });
          } else {
            const data = await callGeminiWithRetryAndFallback(apiKey, model, {
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.1, maxOutputTokens: 750, thinkingConfig: { thinkingBudget: 0 }, responseMimeType: 'application/json', responseSchema: solveSchema }
            });
            res = parseJsonObjectResilient(extractGeminiResponseText(data));
          }
          if (res && res.solution) {
            item.solution = String(res.solution).trim();
            if (!item.correctAnswer && res.correctAnswer) {
              const rawAns = String(res.correctAnswer).trim().toUpperCase();
              if ((item.type === 'MCQ' || isParagraphType(item.type)) && /^[A-D]$/.test(rawAns)) item.correctAnswer = rawAns;
              else if (item.type === 'Numerical') item.correctAnswer = rawAns;
            }
            solvedCount++;
          }
        } catch {
          // Continue solving remaining questions if one fails
        }
      }
      renderStagedQueue();
      return solvedCount;
    }

    async function findAnswerKeyPagesInDoc(pdfDoc) {
      if (!pdfDoc) return [];
      const total = pdfDoc.numPages;
      const ansHdrRe = /\b(?:ANSWERS?[\s\-–—]*KEY|KEY\s*TO\s*QUESTIONS)\b|^ANSWERS\b/i;
      const detected = [];
      for (let p = 1; p <= total; p++) {
        const pg = await pdfDoc.getPage(p);
        const tc = await pg.getTextContent();
        const items = tc.items.filter((i) => i.str && i.str.trim());
        const byY = [];
        for (const it of items) {
          const y = it.transform[5];
          const last = byY[byY.length - 1];
          if (last && Math.abs(last.y - y) <= 6) last.parts.push(it.str);
          else byY.push({ y, parts: [it.str] });
        }
        const lineTexts = byY.map((r) => r.parts.join(' ').replace(/\s+/g, ' ').trim());
        // v3.3.44: Reject Table of Contents / INDEX pages (e.g. "26. OFFICIAL ANSWER KEY 35") and blank "FILL YOUR ANSWER" self-check sheets
        const isTocOrIndexPage = lineTexts.some((t) => /^(?:INDEX|TABLE\s+OF\s+CONTENTS|CONTENTS)\b/i.test(t))
          && lineTexts.some((t) => /\b(?:S\.?\s*No\.?|Page\s*No\.?|No\.?\s*of\s*Ques|Chapter)\b/i.test(t));
        const isFillYourAnswerPage = lineTexts.some((t) => /\bFILL\s+YOUR\s+ANSWER\b/i.test(t))
          && !lineTexts.some((t) => /^\s*(?:OFFICIAL\s+)?ANSWERS?[\s\-–—]*KEY\s*$/i.test(t));
        const isCoverBlurPage = p === 1 && total >= 5 && lineTexts.some((t) => /\b(?:TOP\s+\d+|EDUNITI|JEE\s+MAIN\s+20\d\d)\b/i.test(t)) && !lineTexts.some((t) => /^(?:Q\.?|Que\.?|Q\s*No\.?)\s+(?:ANS\.?|ANSWER|KEY)\b/i.test(t));
        if (isTocOrIndexPage || isFillYourAnswerPage || isCoverBlurPage) continue;
        const hasHdr = lineTexts.some((t) => t.length <= 85 && t.split(/\s+/).length <= 10 && !/^\d{1,3}\s*[\.\)]\s+/.test(t) && !/\b(?:along\s*with|you\s+also|provided\s+at|given\s+at|refer\s+to)\b/i.test(t) && ansHdrRe.test(t));
        const hasQueRow = lineTexts.some((t) => /^(?:Q\.?|Que\.?|Q\s*No\.?)\s*\d{1,3}/i.test(t));
        const hasAnsRow = lineTexts.some((t) => /^(?:A\.|Ans\.?|Answer\.?)\s+[A-DP-T0-9]/i.test(t));
        const hasWorkedSolHdr = lineTexts.slice(0, 12).some((t) => /\b(?:HINT\s*[-–—]\s*SHEET|DETAILED\s+SOLUTIONS?|HINTS?\s*(?:&|AND)\s*SOLUTIONS?)\b|^SOLUTIONS?(?:\s+|$)/i.test(t));
        const hasSolLine = lineTexts.some((t) => /^Sol(?:ution)?\.\s+/i.test(t));
        const hasNumKeyLine = lineTexts.some((t) => /^\d{1,3}\.?\s*(?:Ans\.?\s*)?\(\s*(?:[A-D](?:\s*,\s*[A-D])*|\d+)\s*\)/i.test(t));
        const hasExHdrOnPage = lineTexts.some((t) => /\bEXERCISE\s*#/i.test(t));
        const hasTopicHdrOnPage = lineTexts.some((t) => /^\(\s*\d{1,2}\s*\)\s+[A-Z][A-Za-z\s\-–—]{4,}$/i.test(t));
        const hasQueAnsGrid = hasQueRow && hasAnsRow;
        const denseAnsRows = lineTexts.filter((t) => isInlineAnswerKeyLine(t)).length;
        const simplePairLineRe = /^(?:Q\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*(?:\(?\s*[A-D1-4](?:\s*,\s*[A-D])*\s*\)?|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP)(?:\s+(?:Q\.?\s*)?\d{1,3}\s*[\.\)\:\-]\s*(?:\(?\s*[A-D1-4](?:\s*,\s*[A-D])*\s*\)?|-?\d+(?:\.\d+)?(?:\s*(?:to|or)\s*-?\d+(?:\.\d+)?)?|BONUS|DROP))*$/i;
        const simpleKeyPairLines = lineTexts.filter((t) => t.length >= 3 && t.length <= 80 && simplePairLineRe.test(t)).length;
        const bareSeqRows = lineTexts.filter((t) => isBareConsecutiveIntRow(t) && t.split(/\s+/).length >= 4).length;
        const hasBareSeqKeyGrid = bareSeqRows >= 2;
        const isAfterDetectedAk = detected.length > 0 && detected[detected.length - 1] === p - 1;
        const isNotesOnlyPage = lineTexts.some((t) => /\bImportant\s+Notes\b/i.test(t)) && lineTexts.length < 15;
        // Never classify worked-solution / Hint-Sheet pages as Answer Key Grid pages — UNLESS it is a direct continuation of an active Answer Key or carries an EXERCISE # banner!
        const isWorkedSolPage = !hasHdr && !hasExHdrOnPage && !isAfterDetectedAk && !hasQueAnsGrid && !hasBareSeqKeyGrid && denseAnsRows < 2 && simpleKeyPairLines < 5 && (hasWorkedSolHdr || (hasNumKeyLine && lineTexts.length >= 22 && !hasAnsRow));
        const isContinuation = !isNotesOnlyPage && !isWorkedSolPage && isAfterDetectedAk && (hasQueAnsGrid || hasBareSeqKeyGrid || bareSeqRows >= 1 || hasAnsRow || denseAnsRows >= 1 || simpleKeyPairLines >= 2 || (hasSolLine && hasNumKeyLine) || hasNumKeyLine || hasExHdrOnPage || hasTopicHdrOnPage || lineTexts.some((t) => /\b(?:Do\s+yourself\b|^\d{1,3}\.?\s*\(?[A-E]\)?\s*(?:®|↑|→|->)|\b\d{1,2}\.?\s*\([a-d]\)\s|\b\d{1,2}\.?\s*\([iI]\)\s)/i.test(t)));
        if (!isNotesOnlyPage && !isWorkedSolPage && (hasHdr || hasQueAnsGrid || hasBareSeqKeyGrid || denseAnsRows >= 2 || simpleKeyPairLines >= 5 || (hasHdr && denseAnsRows >= 1) || (hasAnsRow && denseAnsRows >= 1) || (hasSolLine && hasNumKeyLine) || isContinuation)) detected.push(p);
      }
      // v3.3.44: Merge any scanned/outlined Answer Key pages discovered during question extraction (e.g. multi-chapter outlined PDFs)
      if (Array.isArray(pdfDoc._efSkippedAkPages) && pdfDoc._efSkippedAkPages.length > 0) {
        for (const sp of pdfDoc._efSkippedAkPages) {
          if (!detected.includes(sp)) detected.push(sp);
        }
        detected.sort((a, b) => a - b);
      }
      // Fill ANY scanned/watermark-only gap OR trailing scanned Answer Key pages (even when followed by "Important Notes", e.g. Acid base p.35-36, Purification p.18-19)
      // AND continue scanning text AK continuation pages that follow a sparse rasterized page (e.g. Carbonyl p.39-43 after rasterized p.38)!
      if (detected.length >= 1) {
        const detSet = new Set(detected);
        const firstDet = detected[0];
        for (let p = firstDet + 1; p <= total; p++) {
          if (detSet.has(p)) continue;
          const prevIn = detSet.has(p - 1);
          if (prevIn) {
            try {
              const pg = await pdfDoc.getPage(p);
              const tc = await pg.getTextContent();
              const cleanTxt = tc.items.map((i) => (i.str || '').trim()).filter((s) => s && !/^(?:\$\/\/\(1|®|ALLEN|E$|node\d+\\)/i.test(s)).join(' ');
              const isNotesOnly = /\bImportant\s+Notes\b/i.test(cleanTxt) && cleanTxt.length < 120;
              if (isNotesOnly) continue;
              const isSparseImgAk = cleanTxt.replace(/\s+/g, '').length < 25;
              const isPostSparseAkCont = /\b(?:Sol\.|\d{1,3}\.\s*(?:Ans\.?\s*)?\([A-D1-4](?:\s*,\s*[A-D])*\)|EXERCISE\s*#)/i.test(cleanTxt) && !/\b[A-Z]{2}\d{4}\b/.test(cleanTxt);
              if (isSparseImgAk || isPostSparseAkCont) {
                detSet.add(p);
              }
            } catch {}
          }
        }
        return [...detSet].sort((a, b) => a - b);
      }
      // Offline Scanned Answer Key Probe: if no text-based AK pages were found, check the last scanned pages with Tesseract.js
      try {
        const scannedTrailing = [];
        const probeLimit = Math.min(total, 6);
        for (let p = total; p >= Math.max(1, total - probeLimit + 1); p--) {
          const pg = await pdfDoc.getPage(p);
          const tc = await pg.getTextContent();
          const cleanTxt = tc.items.map((i) => (i.str || '').trim()).filter((s) => s && !/^(?:\$\/\/\(1|®|ALLEN|E$|node\d+\\)/i.test(s)).join('');
          if (cleanTxt.length < 25) scannedTrailing.push(p);
        }
        if (scannedTrailing.length > 0) {
          const ocrW = await ensureTesseractWorker();
          if (ocrW) {
            let firstAkScanned = 0;
            for (const p of scannedTrailing.sort((a, b) => a - b)) {
              const pg = await pdfDoc.getPage(p);
              const vp = pg.getViewport({ scale: 1.4 });
              const c = document.createElement('canvas');
              c.width = Math.round(vp.width);
              c.height = Math.round(vp.height * 0.45);
              const ctx = c.getContext('2d');
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
              await pg.render({ canvasContext: ctx, viewport: vp }).promise;
              const res = await ocrW.recognize(c);
              const txt = String(res?.data?.text || '');
              if (/\b(?:ANSWER[\s\-]*KEY|KEY\s*TO\s*QUESTIONS)\b/i.test(txt) || (/\b(?:Que\.?|Q\.?)\s*\d/i.test(txt) && /\b(?:Ans\.?|A\.)\s*[A-D0-9]/i.test(txt))) {
                firstAkScanned = p;
                break;
              }
            }
            if (firstAkScanned > 0) {
              for (let p = firstAkScanned; p <= total; p++) detected.push(p);
            }
          }
        }
      } catch (err) {
        console.warn('Scanned Answer Key trailing probe failed:', err);
      }
      return detected;
    }

    async function findDetailedSolutionPagesInDoc(pdfDoc, excludePages = []) {
      if (!pdfDoc) return [];
      const excludeSet = new Set(excludePages || []);
      const total = pdfDoc.numPages;
      const solHdrRe = /(?:^|\b)(?:DETAILED\s+SOLUTIONS?|HINTS?\s*(?:&|AND)\s*SOLUTIONS?|HINT\s*[-–—]\s*SHEET)\b|^SOLUTIONS?\s*[:\-–—]?$/i;
      const ansKeyRe = /\b(?:ANSWER[\s\-]*KEY|KEY\s*TO\s*QUESTIONS)\b|^ANSWERS\b/i;
      let startPage = 0;
      for (let p = 1; p <= total; p++) {
        if (excludeSet.has(p)) continue;
        const pg = await pdfDoc.getPage(p);
        const vp = pg.getViewport({ scale: 1.0 });
        const tc = await pg.getTextContent();
        const topLines = [];
        for (const it of tc.items) {
          const s = (it.str || '').trim();
          if (!s) continue;
          const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
          if (tx[5] <= vp.height * 0.30) {
            const last = topLines[topLines.length - 1];
            if (last && Math.abs(last.y - tx[5]) <= 6) last.text += ' ' + s;
            else topLines.push({ y: tx[5], text: s });
          }
        }
        const texts = topLines.map((l) => l.text.replace(/\s+/g, ' ').trim());
        if (texts.some((t) => solHdrRe.test(t) && !ansKeyRe.test(t))) {
          startPage = p;
          break;
        }
      }
      if (!startPage) return [];
      const pages = [];
      for (let p = startPage; p <= total; p++) {
        if (!excludeSet.has(p)) pages.push(p);
      }
      return pages;
    }

    async function detectSolColumns(pdfDoc, pages, regexStr) {
      let rightHalfStarts = 0, leftHalfStarts = 0;
      let testRe;
      try { testRe = new RegExp(regexStr, 'i'); } catch { testRe = /^(\d{1,3})\s*(?:\.(?!\d)|[\)\:])/; }
      for (const pNum of pages.slice(0, 3)) {
        const pg = await pdfDoc.getPage(pNum);
        const vp = pg.getViewport({ scale: 1.0 });
        const tc = await pg.getTextContent();
        for (const it of tc.items) {
          const s = (it.str || '').trim();
          if (!s || !testRe.test(s) || /^\d+\.\d+/.test(s)) continue;
          const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
          if (tx[4] >= vp.width * 0.48 && tx[4] <= vp.width * 0.68) rightHalfStarts++;
          else if (tx[4] <= vp.width * 0.25) leftHalfStarts++;
        }
      }
      return (rightHalfStarts >= 2 && rightHalfStarts >= leftHalfStarts * 0.35) ? 2 : 1;
    }

    async function runAutoOfflineSolutionMatch(opts = {}) {
      return runWithBackgroundKeepAlive('Matching Solutions', async () => {
        const res = await _runAutoOfflineSolutionMatchImpl(opts);
        const extras = Array.isArray(state.extraSolutionFiles) ? state.extraSolutionFiles : [];
        if (extras.length > 0 && !opts._isExtraPass) {
          for (let ei = 0; ei < extras.length; ei++) {
            const ef = extras[ei];
            try {
              const eBuf = new Uint8Array(await ef.arrayBuffer());
              await loadPdfBytesIntoSlot(eBuf, ef.name || `solutions_${ei + 2}.pdf`, 'solutions');
              await _runAutoOfflineSolutionMatchImpl({ ...opts, closeModal: ei === extras.length - 1 ? opts.closeModal : false, quietIfNone: true, _isExtraPass: true });
            } catch (err) {
              console.warn('Extra Solution PDF match failed:', ef?.name, err);
            }
          }
        }
        return res;
      });
    }
    async function _runAutoOfflineSolutionMatchImpl({ closeModal = true, quietIfNone = false, onProgress = null } = {}) {
      const qDoc = state.docs.questions.pdfDoc;
      const sDoc = state.docs.solutions.pdfDoc;
      const statusEl = document.getElementById('sol-status-msg');
      const regexStr = (document.getElementById('sol-regex')?.value || '^(?:Sol(?:ution)?\.?\s*|Q\.?\s*)?(\d{1,3})(?:\s+Text\s+Solution\s*:|\s*(?:\.(?!\d)|[\)\:]))').trim();
      const colChoice = document.getElementById('sol-columns')?.value || 'auto';

      let gridMatched = 0;
      let solMatched = 0;
      const summaryParts = [];
      window.efPipelineLog?.(state.docs.solutions?.name || state.docs.questions?.name || '', 'match_start', `Starting answer/solution matching (qDoc=${state.docs.questions?.name || 'none'}, sDoc=${state.docs.solutions?.name || 'none'})`, 'info');

      // 1. Check Questions PDF trailing Answer Key pages first (handles "grid at end of Questions PDF + separate Solutions PDF")
      let qAnsPages = [];
      if (qDoc) {
        qAnsPages = await findAnswerKeyPagesInDoc(qDoc);
        if (qAnsPages.length > 0) {
          const qGridEntries = await parseAnswerKeyGridFromDoc(qDoc, qAnsPages);
          if (qGridEntries.length > 0) {
            gridMatched += applyParsedAnswerKeysToStaged(qGridEntries, { allowSequentialFallback: true });
            summaryParts.push(`${gridMatched} grid key(s) from Questions PDF (p.${qAnsPages.join(',')})`);
          }
        }
      }

      // 2. Check Solutions PDF — or automatically check embedded Detailed Solutions pages inside Questions PDF when no separate Solutions PDF is loaded
      let embeddedQSolPages = [];
      if (!sDoc && qDoc) {
        embeddedQSolPages = await findDetailedSolutionPagesInDoc(qDoc, qAnsPages);
      }
      const targetDoc = sDoc || (embeddedQSolPages.length > 0 ? qDoc : (state.solSourceMode === 'main' ? qDoc : null));
      if (targetDoc) {
        const pagesInput = document.getElementById('sol-pages-range')?.value || `1-${targetDoc.numPages}`;
        const pages = sDoc
          ? Array.from({ length: targetDoc.numPages }, (_, i) => i + 1)
          : (embeddedQSolPages.length > 0 ? embeddedQSolPages : parsePageRange(pagesInput, targetDoc.numPages));

        // 2a. Check if separate Solutions PDF itself contains an Answer Key Grid
        const solGridPages = sDoc ? await findAnswerKeyPagesInDoc(targetDoc) : [];
        const gridPagesToParse = solGridPages.length > 0 ? solGridPages : (sDoc && targetDoc.numPages <= 2 ? pages : []);
        if (gridPagesToParse.length > 0) {
          const sGridEntries = await parseAnswerKeyGridFromDoc(targetDoc, gridPagesToParse, {
            onProgress: onProgress ? (cur, tot, isOcr) => onProgress(cur, tot, isOcr ? 'OCR Key' : 'Matching Keys') : null
          });
          if (sGridEntries.length > 0) {
            const newlyMatched = applyParsedAnswerKeysToStaged(sGridEntries, { allowSequentialFallback: true });
            gridMatched += newlyMatched;
            summaryParts.push(`${newlyMatched} grid key(s) from Solutions PDF`);
          }
        }

        // 2b. Extract Detailed Worked Solution blocks (skipping pure Answer Key grid pages)
        const detailedPages = solGridPages.length > 0 ? pages.filter((p) => !solGridPages.includes(p)) : pages;
        if (detailedPages.length > 0) {
          let numCols = colChoice === '1' ? 1 : colChoice === '2' ? 2 : await detectSolColumns(targetDoc, detailedPages, regexStr);
          const solItems = await runPatternExtractionOnDoc(targetDoc, detailedPages, regexStr, numCols, 5, 5, false, true);
          if (solItems.length > 0) {
            const solSections = [];
            let prevSolQ = 0;
            let fallbackSecIdx = 0;
            const mapped = solItems.map((s) => {
              const normSec = normalizeSectionName(s.section);
              let sIdx = 0;
              if (normSec) {
                if (!solSections.includes(normSec)) solSections.push(normSec);
                sIdx = solSections.indexOf(normSec);
                fallbackSecIdx = sIdx;
              } else {
                if (prevSolQ > 1 && s.qNum === 1) fallbackSecIdx++;
                sIdx = fallbackSecIdx;
              }
              prevSolQ = s.qNum;
              return {
                sectionIdx: sIdx,
                section: normSec,
                partSubject: s.partSubject || '',
                qNum: s.qNum,
                answer: s.detectedKey,
                solution: '',
                solutionImageDataUrl: s.dataUrl,
                solutionPageNum: s.pageNum || 0
              };
            });
            solMatched = applyParsedAnswerKeysToStaged(mapped, { allowSequentialFallback: false, preserveExistingKey: gridMatched > 0 });
            summaryParts.push(`${solMatched} worked solution(s)`);
          } else if (targetDoc === sDoc) {
            // Check if Solutions PDF is a scanned 1-page-per-solution PDF (0 selectable text)
            let sampleChars = 0;
            for (const sp of detailedPages.slice(0, 3)) {
              const pg = await targetDoc.getPage(sp);
              const tc = await pg.getTextContent();
              sampleChars += tc.items.map((i) => (i.str || '').trim()).join('').length;
            }
            const isNamedAnswerKey = /(?:answer|key)/i.test(state.docs.solutions.name || '');
            if (sampleChars < 60 && detailedPages.length > 0 && (isNamedAnswerKey || gridMatched > 0)) {
              // Scanned Answer Key pages with 0 text layer (e.g. Enthuse RACE 01-77 / Nurture RACE 72-75): run local browser OCR & parse keys!
              const distinctGroups = [];
              state.staged.forEach((s) => { if (s.testGroup && !distinctGroups.includes(s.testGroup)) distinctGroups.push(s.testGroup); });
              const pageToGroupMap = new Map();
              if (distinctGroups.length === targetDoc.numPages) {
                for (const sp of detailedPages) {
                  const tg = distinctGroups[sp - 1];
                  if (tg) {
                    pageToGroupMap.set(sp, tg);
                    state.staged.filter((s) => s.testGroup === tg && !s.solutionPageNum).forEach((s) => { s.solutionPageNum = sp; });
                  }
                }
              }
              const ocrEntries = await parseAnswerKeyGridFromDoc(targetDoc, detailedPages, {
                pageToGroupMap,
                enableOcr: true,
                onProgress: onProgress ? (cur, tot) => onProgress(cur, tot, 'OCR Key') : null
              });
              let ocrMatched = 0;
              if (ocrEntries.length > 0) {
                ocrMatched = applyParsedAnswerKeysToStaged(ocrEntries, { allowSequentialFallback: true });
                gridMatched += ocrMatched;
              }
              if (ocrMatched > 0) {
                summaryParts.push(`${ocrMatched} OCR key(s) from ${detailedPages.length} scanned page(s)`);
              } else {
                summaryParts.push(`${detailedPages.length} scanned key page(s) could not be OCR'd (p.${detailedPages[0]}${detailedPages.length > 1 ? '-' + detailedPages[detailedPages.length - 1] : ''})`);
              }
            } else if (sampleChars < 60 && state.staged.length > 0 && gridMatched === 0 && solGridPages.length === 0) {
              const solCanvas = document.createElement('canvas');
              const solCtx = solCanvas.getContext('2d');
              const orderedStaged = [...state.staged].sort((a, b) => a.qNum - b.qNum);
              const limit = Math.min(detailedPages.length, orderedStaged.length);
              for (let idx = 0; idx < limit; idx++) {
                if (onProgress) onProgress(idx + 1, limit, 'Linking Sols');
                const pNum = detailedPages[idx];
                const pg = await targetDoc.getPage(pNum);
                const vp = pg.getViewport({ scale: 1.4 });
                solCanvas.width = vp.width;
                solCanvas.height = vp.height;
                solCtx.fillStyle = '#ffffff';
                solCtx.fillRect(0, 0, solCanvas.width, solCanvas.height);
                await pg.render({ canvasContext: solCtx, viewport: vp }).promise;
                const yTop = Math.floor(vp.height * 0.13);
                const yBot = trimRegionBottomPx(solCanvas, 0, vp.width, yTop, vp.height * 0.96, yTop + 40, 0.04);
                const dataUrl = cropCanvasNormalized(solCanvas, { l: 0.02, r: 0.98, t: yTop / vp.height, b: Math.min(0.98, yBot / vp.height) }, { isSolution: true });
                if (dataUrl) {
                  orderedStaged[idx].solutionImageDataUrl = dataUrl;
                  orderedStaged[idx].solutionPageNum = pNum;
                  solMatched++;
                }
              }
              if (solMatched > 0) {
                renderStagedQueue();
                summaryParts.push(`${solMatched} scanned solution page(s) linked sequentially`);
              }
            }
          }
        }
      }

      if (gridMatched === 0 && solMatched === 0) {
        if (!quietIfNone && statusEl) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = 'Auto-Detect could not find a text-based Answer Key Grid or numbered Solutions in either PDF. If scanned, switch Solution Format to "AI Vision Parser".';
          statusEl.classList.remove('hidden');
        }
        return { gridMatched: 0, solMatched: 0, summary: '' };
      }

      if (closeModal) document.getElementById('sol-matcher-modal').classList.add('hidden');
      const summary = summaryParts.join(' & ');
      if (!quietIfNone) showToast(`Auto-Detect matched ${summary}!`);
      return { gridMatched, solMatched, summary };
    }

    function formatElapsedDuration(ms) {
      const totalSec = Math.max(0.1, ms / 1000);
      if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
      const mins = Math.floor(totalSec / 60);
      const secs = Math.round(totalSec % 60);
      return `${mins}m ${secs}s`;
    }

    function formatEtaShort(ms) {
      if (!Number.isFinite(ms) || ms <= 600) return '';
      return formatEtaSeconds(ms / 1000);
    }

    async function runOneClickOfflineProcess() {
      if (!state.docs.questions.pdfDoc) {
        showToast('Load a Questions PDF first.', 'error');
        return;
      }
      const tStart = performance.now();
      const btn = document.getElementById('one-click-offline-btn');
      const fillEl = document.getElementById('one-click-progress-fill');
      const labelEl = document.getElementById('one-click-label');
      const prevLabelHtml = labelEl ? labelEl.innerHTML : btn.innerHTML;
      const hasSolDoc = Boolean(state.docs.solutions.pdfDoc);
      const cropWeight = hasSolDoc ? 72 : 100;
      const setOneClickProgress = (pct, text) => {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        if (fillEl) fillEl.style.width = `${clamped}%`;
        if (labelEl) {
          labelEl.innerHTML = `<span class="w-3 h-3 rounded-full border-2 border-white/40 border-t-white animate-spin inline-block shrink-0"></span><span>${text} (${clamped}%)</span>`;
        }
      };

      btn.disabled = true;
      setOneClickProgress(2, 'Starting...');

      try {
        if (state.activeDocKey !== 'questions') await switchActiveDoc('questions');
        // v3.0 Scanned PDF Policy: Skip automatic Local OCR by default; ask user with Pros/Cons!
        if (!window._efBypassScannedPromptOnce && typeof window.checkAndPromptScannedPdf === 'function') {
          const isImgOnly = await window.detectPdfImageOnlyQuick(state.docs.questions.pdfDoc);
          if (isImgOnly) {
            const savedKeyNow = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || '').trim();
            const onlineNow = (typeof navigator === 'undefined' || navigator.onLine !== false);
            if (savedKeyNow && onlineNow && typeof window.runV30AiScanAndRepair === 'function') {
              showToast('Vector-outlined PDF detected (no selectable text) — routing directly to AI Scan & Chapter Categorizer...', 'info');
              const totalP = state.docs.questions.pageCount || 1;
              const pgRangeEl = document.getElementById('ai-pages-range');
              if (pgRangeEl) pgRangeEl.value = `1-${totalP}`;
              document.getElementById('ai-extract-modal')?.classList.remove('hidden');
              await window.runV30AiScanAndRepair(Array.from({ length: totalP }, (_, k) => k + 1));
              return;
            }
            const choice = await window.checkAndPromptScannedPdf(state.docs.questions.pageCount || 0, state.docs.questions.name || '');
            if (choice === 'cancel') return;
            if (choice === 'ai') {
              document.getElementById('open-ai-extract-btn')?.click();
              return;
            }
            if (choice === 'ocr') {
              await maybeUpgradeSlotWithLocalOcr('questions', (msg) => setOneClickProgress(4, `Local OCR: ${msg}`), { forceRun: true });
            }
            // choice === 'visual' proceeds directly to offline visual splitter
          }
        }
        window._efBypassScannedPromptOnce = false;
        const tCropPhaseStart = performance.now();
        const croppedCount = await runPatternQuestionCrop('questions', {
          suppressToast: true,
          onProgress: (cur, tot) => {
            const pct = Math.max(2, (cur / Math.max(1, tot)) * cropWeight);
            const eta = cur >= 2 && cur < tot ? formatEtaShort(((performance.now() - tCropPhaseStart) / cur) * (tot - cur)) : '';
            setOneClickProgress(pct, eta ? `Cropping ${cur}/${tot} • ${eta}` : `Cropping ${cur}/${tot}`);
          }
        });
        if (!croppedCount) return;
        const testCatSel = document.getElementById('pdf-test-cat');
        if (testCatSel && !testCatSel.dataset.userEdited) {
          const recAfter = detectRecommendedTestCategory(state.docs.questions.name || '', '', state.staged);
          testCatSel.value = recAfter.testCat;
          if (typeof populatePdfTestFolderSelect === 'function') populatePdfTestFolderSelect();
        }
        const cropMs = performance.now() - tStart;
        const tSolStart = performance.now();
        if (hasSolDoc) {
          setOneClickProgress(cropWeight, 'Checking Solutions OCR...');
          // v3.0: Skip automatic Local OCR on Solutions by default (AI Scan & Repair handles scanned keys accurately)
          setOneClickProgress(cropWeight + 4, 'Matching Keys...');
        }
        const solRes = await runAutoOfflineSolutionMatch({
          closeModal: false,
          quietIfNone: true,
          onProgress: (cur, tot, phaseLabel) => {
            const pct = cropWeight + ((cur / Math.max(1, tot)) * (100 - cropWeight));
            const eta = cur >= 2 && cur < tot ? formatEtaShort(((performance.now() - tSolStart) / cur) * (tot - cur)) : '';
            const baseTxt = `${phaseLabel || 'Keys'} ${cur}/${tot}`;
            setOneClickProgress(pct, eta ? `${baseTxt} • ${eta}` : baseTxt);
          }
        });
        const solMs = performance.now() - tSolStart;
        if (fillEl) fillEl.style.width = '100%';
        if (labelEl) labelEl.innerHTML = '<span>Done ✓ (100%)</span>';
        await new Promise((r) => setTimeout(r, 380));

        const totalElapsed = formatElapsedDuration(performance.now() - tStart);
        const breakdown = `(Crop: ${formatElapsedDuration(cropMs)} + Solutions: ${formatElapsedDuration(solMs)})`;
        if (typeof playExamForgeSound === 'function') playExamForgeSound('pdf_done');
        if (solRes.summary) {
          showToast(`Auto Extract complete in ${totalElapsed} ${breakdown} — cropped ${croppedCount} Q(s), matched ${solRes.summary}!`);
        } else if (!state.docs.solutions.pdfDoc) {
          showToast(`Auto Extract complete in ${totalElapsed}: cropped ${croppedCount} Q(s). Load a Solutions PDF anytime to auto-link answers.`, 'info');
        } else {
          showToast(`Auto Extract complete in ${totalElapsed} ${breakdown} — cropped ${croppedCount} Q(s).`, 'info');
        }
        // v3.0: Persist single-PDF error audit & offer Smart Hybrid AI Repair for leftover issues
        if (typeof window.auditAndOfferAiRepair === 'function') {
          setTimeout(() => window.auditAndOfferAiRepair({ source: 'single' }), 250);
        }
      } catch (err) {
        console.error('Auto Extract failed:', err);
        showToast('Auto Extract failed: ' + (err?.message || 'Unknown error'), 'error');
      } finally {
        btn.disabled = false;
        if (fillEl) fillEl.style.width = '0%';
        if (labelEl) labelEl.innerHTML = prevLabelHtml;
        if (window.lucide) lucide.createIcons();
      }
    }

    async function runAutoMatchSolutions() {
      const mode = document.getElementById('sol-parse-mode').value;
      const genAiSteps = document.getElementById('sol-ai-generate-steps').checked;
      const docSlot = state.solSourceMode === 'main' ? state.docs.questions : state.docs.solutions;
      const statusEl = document.getElementById('sol-status-msg');
      if (statusEl) statusEl.classList.add('hidden');

      const getApiAndModel = () => {
        const apiKey = document.getElementById('ai-api-key').value.trim();
        const selModel = document.getElementById('ai-model').value;
        const model = selModel === 'custom' ? document.getElementById('ai-custom-model').value.trim() : selModel;
        return { apiKey, model };
      };

      if (mode === 'auto') {
        if (state.docs.solutions?.pdfDoc) {
          await maybeUpgradeSlotWithLocalOcr('solutions', (msg) => {
            const st = document.getElementById('sol-matcher-status');
            if (st) { st.className = 'rounded-lg p-2.5 text-xs bg-indigo-50 text-indigo-800 border border-indigo-200'; st.textContent = `Local OCR Companion: ${msg}`; st.classList.remove('hidden'); }
          });
        }
        const res = await runAutoOfflineSolutionMatch({ closeModal: false, quietIfNone: true });
        let totalMatched = (res.gridMatched || 0) + (res.solMatched || 0);

        // If offline matching found 0 keys on scanned/image-only pages and user has a Gemini API key, auto-fallback to AI Vision!
        if (totalMatched === 0 && (docSlot?.pdfDoc || docSlot?.imageLoaded)) {
          const { apiKey, model } = getApiAndModel();
          const rangeVal = document.getElementById('sol-pages-range')?.value || '';
          const targetPages = docSlot.pdfDoc
            ? parsePageRange(rangeVal || `1-${docSlot.pageCount}`, docSlot.pageCount)
            : [1];
          let isScannedSol = !docSlot.pdfDoc;
          if (docSlot.pdfDoc && targetPages.length > 0) {
            try {
              const sample = targetPages.slice(0, 3);
              let chars = 0;
              for (const sp of sample) {
                const pg = await docSlot.pdfDoc.getPage(sp);
                const tc = await pg.getTextContent();
                chars += (tc.items || []).map((it) => it.str || '').join('').trim().length;
              }
              isScannedSol = (chars / sample.length) < 60;
            } catch { isScannedSol = true; }
          }
          if (isScannedSol && apiKey && targetPages.length > 0) {
            if (statusEl) {
              statusEl.className = 'rounded-lg p-2.5 text-xs bg-emerald-50 text-emerald-800 border border-emerald-200';
              statusEl.textContent = `Scanned answer key detected — reading ${targetPages.length} page(s) with Gemini Vision...`;
              statusEl.classList.remove('hidden');
            }
            try {
              totalMatched = await runAiSolutionExtraction(docSlot, targetPages, apiKey, state._lastHealthyGeminiModel || model, (sMsg) => {
                if (statusEl) statusEl.textContent = sMsg;
              });
              if (totalMatched > 0) {
                showToast(`Scanned Answer Key: AI Vision matched ${totalMatched} answer(s)!`, 'success');
              } else {
                showToast('No answer keys matched on the selected pages. Try adjusting the page range.', 'info');
              }
            } catch (aiSolErr) {
              window.logAiDebug?.('ai_sol_fallback_err', aiSolErr?.message || 'AI solution fallback failed', aiSolErr?.stack || '');
              if (statusEl) {
                statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
                statusEl.textContent = `AI solution parsing failed: ${aiSolErr.message}`;
                statusEl.classList.remove('hidden');
              }
              return;
            }
          } else if (totalMatched === 0) {
            showToast(isScannedSol
              ? 'Selected answer key pages are scanned images. Add a Gemini API key or switch mode to AI Vision.'
              : 'No answer keys found on the selected pages. Try selecting the exact Answer Key page range.', 'info');
          }
        }
        if (totalMatched > 0) {
          document.getElementById('sol-matcher-modal')?.classList.add('hidden');
          if (genAiSteps) {
            const { apiKey, model } = getApiAndModel();
            if (apiKey) {
              await generateAiWorkedSolutionsForStaged(apiKey, state._lastHealthyGeminiModel || model, { onlyMissing: true });
            }
          }
        }
        return;
      }

      if (mode === 'ai-solve') {
        if (state.staged.length === 0) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = 'Stage at least one cropped question first before generating AI worked solutions.';
          statusEl.classList.remove('hidden');
          return;
        }
        const { apiKey, model } = getApiAndModel();
        if (!apiKey) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = 'Enter your Gemini API key in "One-Click AI Process" first to generate AI worked solutions.';
          statusEl.classList.remove('hidden');
          return;
        }
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-violet-50 text-violet-800 border border-violet-200';
        statusEl.textContent = `Generating step-by-step solutions for ${state.staged.length} staged question(s)...`;
        statusEl.classList.remove('hidden');
        try {
          const solved = await generateAiWorkedSolutionsForStaged(apiKey, model, {
            onlyMissing: false,
            onProgress: (idx, total, item) => {
              statusEl.textContent = `Solving Q${item.qNum} (${idx}/${total}) with ${model}...`;
            }
          });
          document.getElementById('sol-matcher-modal').classList.add('hidden');
          showToast(`AI generated step-by-step solutions for ${solved} staged question(s)!`);
        } catch (err) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
          statusEl.textContent = `AI solving failed: ${err.message}`;
        }
        return;
      }

      if (!docSlot.pdfDoc && !docSlot.imageLoaded) {
        showToast(state.solSourceMode === 'main' ? 'Load a Questions PDF first.' : 'Upload a Solutions PDF first.', 'error');
        return;
      }

      if (mode === 'ai') {
        const { apiKey, model } = getApiAndModel();
        if (!apiKey) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = 'Enter your Gemini API key in "One-Click AI Process" first to use AI Vision solution parsing.';
          statusEl.classList.remove('hidden');
          return;
        }
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-emerald-50 text-emerald-800 border border-emerald-200';
        statusEl.textContent = 'Reading Answer Key Grid / Solutions with Gemini Vision...';
        statusEl.classList.remove('hidden');
        try {
          const pages = docSlot.pdfDoc ? parsePageRange(document.getElementById('sol-pages-range').value, docSlot.pageCount) : [1];
          const matched = await runAiSolutionExtraction(docSlot, pages, apiKey, model);
          let solved = 0;
          if (genAiSteps) {
            statusEl.textContent = 'Generating step-by-step worked solutions for matched questions...';
            solved = await generateAiWorkedSolutionsForStaged(apiKey, model, {
              onlyMissing: true,
              onProgress: (idx, total, item) => { statusEl.textContent = `Writing worked solution for Q${item.qNum} (${idx}/${total})...`; }
            });
          }
          document.getElementById('sol-matcher-modal').classList.add('hidden');
          showToast(solved > 0
            ? `Matched ${matched} answer(s) & generated ${solved} worked solution(s)!`
            : `AI matched ${matched} answer/solution(s) to your Staged Questions!`);
        } catch (err) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
          statusEl.textContent = `AI solution parsing failed: ${err.message}`;
        }
        return;
      }

      if (!docSlot.pdfDoc) {
        showToast('Non-AI parsing requires a PDF with selectable text. Switch format to "AI Vision Parser" for images/scans!', 'info');
        return;
      }

      const pages = parsePageRange(document.getElementById('sol-pages-range').value, docSlot.pageCount);

      if (mode === 'grid') {
        const entries = await parseAnswerKeyGridFromDoc(docSlot.pdfDoc, pages);
        if (entries.length === 0) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = 'Could not detect a text-based Q/A grid (PDF may be scanned). Switch Solution Format to "AI Vision Parser" to read any scanned grid!';
          statusEl.classList.remove('hidden');
          return;
        }
        const matched = applyParsedAnswerKeysToStaged(entries);
        const numCnt = state.staged.filter((s) => s.type === 'Numerical').length;
        let solved = 0;
        if (genAiSteps) {
          const { apiKey, model } = getApiAndModel();
          if (apiKey) {
            statusEl.className = 'rounded-lg p-2.5 text-xs bg-violet-50 text-violet-800 border border-violet-200';
            statusEl.classList.remove('hidden');
            solved = await generateAiWorkedSolutionsForStaged(apiKey, model, {
              onlyMissing: true,
              onProgress: (idx, total, item) => { statusEl.textContent = `Matched ${matched} keys! Writing worked solution for Q${item.qNum} (${idx}/${total})...`; }
            });
          } else {
            showToast('Matched answer keys! Add a Gemini API key in One-Click AI to auto-generate worked steps.', 'info');
          }
        }
        document.getElementById('sol-matcher-modal').classList.add('hidden');
        showToast(solved > 0
          ? `Matched ${matched} grid keys (${numCnt} Numerical) & generated ${solved} worked solution(s)!`
          : `Parsed ${entries.length} grid keys & matched ${matched} staged question(s) (${numCnt} Numerical/Integer)!`);
        return;
      }

      // Combined Mode: Answer Key Grid + Detailed Solutions / Hint-Sheet PDF (No API Key!)
      let gridMatched = 0;
      if (mode === 'both') {
        const gridSrcType = document.getElementById('sol-grid-source-type').value;
        const gridDoc = gridSrcType === 'extra-pdf' ? state.extraGridPdfDoc : state.docs.questions.pdfDoc;
        if (!gridDoc) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-amber-50 text-amber-800 border border-amber-200';
          statusEl.textContent = gridSrcType === 'extra-pdf'
            ? 'Upload the separate Answer Key Grid PDF first (or switch Grid Location to Pages in Questions PDF).'
            : 'Load a Questions PDF first to read its Answer Key Grid pages.';
          statusEl.classList.remove('hidden');
          return;
        }
        const gridPages = parsePageRange(document.getElementById('sol-grid-pages-range').value, gridDoc.numPages);
        const gridEntries = await parseAnswerKeyGridFromDoc(gridDoc, gridPages);
        if (gridEntries.length > 0) {
          gridMatched = applyParsedAnswerKeysToStaged(gridEntries, { allowSequentialFallback: true });
        }
      }

      // Detailed Solutions / Hint-Sheet PDF Auto-Crop & Link (No API Key!)
      const colChoice = document.getElementById('sol-columns').value;
      const regexStr = document.getElementById('sol-regex').value.trim();
      let numCols = colChoice === '1' ? 1 : colChoice === '2' ? 2 : 0;
      if (numCols === 0) {
        // Auto-detect 1-col vs 2-col by checking whether numbered starts appear in the right half of sample pages
        let rightHalfStarts = 0;
        let leftHalfStarts = 0;
        let testRe;
        try { testRe = new RegExp(regexStr, 'i'); } catch { testRe = /^(\d{1,3})\s*(?:\.(?!\d)|[\)\:])/; }
        for (const pNum of pages.slice(0, 3)) {
          const pg = await docSlot.pdfDoc.getPage(pNum);
          const vp = pg.getViewport({ scale: 1.0 });
          const tc = await pg.getTextContent();
          for (const it of tc.items) {
            const s = (it.str || '').trim();
            if (!s || !testRe.test(s) || /^\d+\.\d+/.test(s)) continue;
            const tx = window.pdfjsLib.Util.transform(vp.transform, it.transform);
            if (tx[4] >= vp.width * 0.48 && tx[4] <= vp.width * 0.68) rightHalfStarts++;
            else if (tx[4] <= vp.width * 0.25) leftHalfStarts++;
          }
        }
        numCols = rightHalfStarts >= 2 && rightHalfStarts >= leftHalfStarts * 0.35 ? 2 : 1;
      }
      const solItems = await runPatternExtractionOnDoc(docSlot.pdfDoc, pages, regexStr, numCols, 5, 5, false, true);
      if (solItems.length === 0 && gridMatched === 0) {
        statusEl.className = 'rounded-lg p-2.5 text-xs bg-rose-50 text-rose-700 border border-rose-200';
        statusEl.textContent = 'No numbered solution blocks found. Try toggling 1 vs 2 Columns or switching to "Answer Key Grid Table".';
        statusEl.classList.remove('hidden');
        return;
      }

      // Assign sectionIdx from detected section headers or Q# resets so Hint-Sheet matches exact sections
      const solSections = [];
      let prevSolQ = 0;
      let fallbackSecIdx = 0;
      const mapped = solItems.map((s) => {
        const normSec = normalizeSectionName(s.section);
        let sIdx = 0;
        if (normSec) {
          if (!solSections.includes(normSec)) solSections.push(normSec);
          sIdx = solSections.indexOf(normSec);
          fallbackSecIdx = sIdx;
        } else {
          if (prevSolQ > 1 && s.qNum === 1) fallbackSecIdx++;
          sIdx = fallbackSecIdx;
        }
        prevSolQ = s.qNum;
        return {
          sectionIdx: sIdx,
          section: normSec,
          partSubject: s.partSubject || '',
          qNum: s.qNum,
          answer: s.detectedKey,
          solution: '',
          solutionImageDataUrl: s.dataUrl,
          solutionPageNum: s.pageNum || 0
        };
      });

      const matched = mapped.length > 0
        ? applyParsedAnswerKeysToStaged(mapped, { allowSequentialFallback: false, preserveExistingKey: mode === 'both' && gridMatched > 0 })
        : 0;

      let solved = 0;
      if (genAiSteps) {
        const { apiKey, model } = getApiAndModel();
        if (apiKey) {
          statusEl.className = 'rounded-lg p-2.5 text-xs bg-violet-50 text-violet-800 border border-violet-200';
          statusEl.classList.remove('hidden');
          solved = await generateAiWorkedSolutionsForStaged(apiKey, model, {
            onlyMissing: true,
            onProgress: (idx, total, item) => { statusEl.textContent = `Writing worked solution for Q${item.qNum} (${idx}/${total})...`; }
          });
        }
      }
      document.getElementById('sol-matcher-modal').classList.add('hidden');
      if (mode === 'both') {
        showToast(`Applied ${gridMatched} grid answer key(s) & linked ${matched} worked PDF solution(s)!`);
      } else {
        showToast(solved > 0
          ? `Linked ${matched} PDF solution(s) & generated ${solved} AI solution(s)!`
          : `Auto-linked ${matched} worked solution(s) from Solutions PDF!`);
      }
    }

    // ---- v3.3.47 Item 8: In-Place "Re-Parse Stored PDF (Keep Progress)" ----
    window.reparseStoredPdfInPlace = async function reparseStoredPdfInPlace(pdfId, scopeQs = null, opts = {}) {
      if (!window.pdfjsLib) {
        showToast('PDF library still loading — try again in a moment.', 'error');
        return { updated: 0, added: 0 };
      }
      if (!pdfId) {
        showToast('No stored PDF selected to re-parse.', 'info');
        return { updated: 0, added: 0 };
      }

      const recStub = state.storedPdfs.find((p) => p.id === pdfId) || { id: pdfId, _isLightPdf: true };
      const fullRec = (storageMode === 'indexeddb' && (recStub._isLightPdf || !recStub.data))
        ? (await idbGet('pdfs', pdfId) || recStub)
        : recStub;
      if (!fullRec?.data || (fullRec.mimeType && fullRec.mimeType.startsWith('image/'))) {
        showToast('Stored PDF binary data not found in IndexedDB.', 'error');
        return { updated: 0, added: 0 };
      }

      const candidatePool = Array.isArray(scopeQs) ? scopeQs : (state.questions || []);
      const matchingExisting = candidatePool.filter((q) =>
        q && (q.sourcePdfId === pdfId || (fullRec.name && (q.sourcePdfName === fullRec.name || q.sourcePdf === fullRec.name)))
      );

      const modal = document.getElementById('db-transfer-modal');
      const titleEl = document.getElementById('db-transfer-title');
      const pctEl = document.getElementById('db-transfer-pct');
      const barEl = document.getElementById('db-transfer-bar');
      const detEl = document.getElementById('db-transfer-detail');
      const etaEl = document.getElementById('db-transfer-eta');
      const updateProg = async (pct, detail) => {
        if (modal) modal.classList.remove('hidden');
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        if (titleEl) titleEl.textContent = `Re-Parsing ${fullRec.name || 'Stored PDF'}`;
        if (pctEl) pctEl.textContent = `${clamped}%`;
        if (barEl) barEl.style.width = `${clamped}%`;
        if (detEl) detEl.textContent = detail;
        if (etaEl) etaEl.textContent = '';
        setBgProgressTitle(`Re-Parsing ${clamped}%`);
        await bgYield();
      };

      let updated = 0;
      let added = 0;
      let pdfDoc = null;
      let solPdfDoc = null;

      await runWithBackgroundKeepAlive('Re-Parsing Stored PDF', async () => {
        const savedStaged = state.staged;
        const savedQDoc = state.docs.questions;
        const savedSDoc = state.docs.solutions;
        const savedActiveDocKey = state.activeDocKey;
        try {
          await updateProg(5, 'Loading stored PDF...');
          const bytes = fullRec.data instanceof Uint8Array ? fullRec.data.slice() : new Uint8Array(fullRec.data);
          pdfDoc = await window.pdfjsLib.getDocument({ data: bytes }).promise;
          const totalPages = pdfDoc.numPages;
          const allPages = Array.from({ length: totalPages }, (_, i) => i + 1);

          // Check if existing questions reference a separate stored Solution PDF
          const solPdfId = matchingExisting.find((q) => q.solutionPdfId && q.solutionPdfId !== pdfId)?.solutionPdfId || '';
          let solFullRec = null;
          if (solPdfId) {
            const sStub = state.storedPdfs.find((p) => p.id === solPdfId) || { id: solPdfId, _isLightPdf: true };
            solFullRec = (storageMode === 'indexeddb' && (sStub._isLightPdf || !sStub.data))
              ? (await idbGet('pdfs', solPdfId) || sStub)
              : sStub;
            if (solFullRec?.data && !(solFullRec.mimeType && solFullRec.mimeType.startsWith('image/'))) {
              const sBytes = solFullRec.data instanceof Uint8Array ? solFullRec.data.slice() : new Uint8Array(solFullRec.data);
              solPdfDoc = await window.pdfjsLib.getDocument({ data: sBytes }).promise;
            }
          }

          state.docs.questions = {
            name: fullRec.name || 'document.pdf',
            pdfDoc,
            imageLoaded: null,
            pageCount: totalPages,
            rawBytes: bytes,
            dbPdfId: pdfId
          };
          state.docs.solutions = solPdfDoc
            ? { name: solFullRec.name || 'solutions.pdf', pdfDoc: solPdfDoc, imageLoaded: null, pageCount: solPdfDoc.numPages, rawBytes: null, dbPdfId: solPdfId }
            : { name: '', pdfDoc: null, imageLoaded: null, pageCount: 0, rawBytes: null, dbPdfId: '' };
          state.staged = [];

          const regexStr = document.getElementById('pat-regex')?.value?.trim() || '^(?:Q\\.?\\s*)?(\\d{1,3})\\s*(?:\\.(?!\\d)|[\\)\\:])';
          const extracted = await runPatternExtractionOnDoc(pdfDoc, allPages, regexStr, 1, 6, 6, true, false, {
            docName: fullRec.name || '',
            onProgress: (pgIdx, pgTot, qFound) => {
              const p = 10 + (55 * (pgIdx / Math.max(1, pgTot)));
              updateProg(p, `Extracting p.${pgIdx}/${pgTot} (${qFound || 0} Qs)...`);
            }
          });
          const items = extracted.questions || [];
          const paragraphs = extracted.paragraphs || [];
          if (items.length === 0) {
            showToast(`Re-parse found 0 text-layer questions in "${fullRec.name}". Existing questions were left untouched.`, 'info');
            return;
          }

          // Build temporary staged items mirroring runPatternQuestionCrop
          let nextSeqQNum = 1;
          const usedQNums = new Set();
          let sectionCounter = 1;
          let prevOrigQNum = 0;
          let prevTestGroup = '';
          const fallbackMeta = matchingExisting[0] || {};
          for (const it of items) {
            if (it.testGroup && it.testGroup !== prevTestGroup) {
              sectionCounter = 1; prevOrigQNum = 0; prevTestGroup = it.testGroup;
            } else if (prevOrigQNum > 0 && it.qNum <= prevOrigQNum) {
              sectionCounter++;
            }
            prevOrigQNum = it.qNum;
            let assignedQNum = it.qNum;
            if (sectionCounter > 1 || usedQNums.has(assignedQNum)) {
              while (usedQNums.has(nextSeqQNum)) nextSeqQNum++;
              assignedQNum = nextSeqQNum++;
            } else {
              nextSeqQNum = Math.max(nextSeqQNum, assignedQNum + 1);
            }
            usedQNums.add(assignedQNum);
            const qText = it.text || '';
            const hasLetterOpts = /\([A-D]\)/i.test(qText);
            const hasNumberOpts = /\(1\)[\s\S]{0,800}\(2\)/i.test(qText) || (/(?:^|\s)\(1\)/.test(qText) && /(?:^|\s)\(2\)/.test(qText));
            const isSubjSec = /^EXERCISE-S(?:-\d+)?$/i.test(it.section || '') || /subjective/i.test(it.section || '') || Boolean(it.edunitiIsHcv && it.detectedKey === 'See Handwritten Key');
            state.staged.push({
              sourceDocName: fullRec.name || '',
              sourcePdfName: fullRec.name || '',
              qNum: assignedQNum,
              origQNum: it.qNum,
              qCode: it.qCode || '',
              hasMcqOptions: hasLetterOpts || hasNumberOpts,
              hasNumberOptions: hasNumberOpts && !hasLetterOpts,
              section: it.section || (sectionCounter > 1 ? `Sec ${sectionCounter}` : ''),
              testGroup: it.testGroup || '',
              subject: it.partSubject || fallbackMeta.subject || 'Physics',
              topic: it.isChemConsolidate ? (it.consIndependentChap || it.testGroup || fallbackMeta.topic || '') : (isDetectedChapterGroup(it.testGroup) ? resolveChapterTopicName(it.partSubject || fallbackMeta.subject || 'Physics', it.testGroup) : (fallbackMeta.topic || '')),
              module: it.edunitiBookName || fallbackMeta.module || '',
              exercise: it.edunitiCollection || shortSectionLabel(it.section) || '',
              collection: it.edunitiCollection || '',
              bookName: it.edunitiBookName || fallbackMeta.bookName || '',
              difficulty: 'Medium',
              type: it.isChemConsolidate
                ? (/integer|numerical/i.test(it.section) ? 'Numerical' : (/matrix|match/i.test(it.section) ? 'Matrix' : (/paragraph|comparison/i.test(it.section) ? 'Paragraph' : (/mcq|one\s+or\s+more|multiple/i.test(it.section) ? 'Multi-Correct' : 'MCQ'))))
                : (isSubjSec ? 'Subjective' : 'MCQ'),
              text: '',
              imageDataUrl: it.dataUrl,
              paragraphTitle: '', paragraphText: '', paragraphImageDataUrl: '',
              options: ['', '', '', ''],
              correctAnswer: it.detectedKey || '',
              solution: it.videoSolutionUrl ? `Video Solution: ${it.videoSolutionUrl}` : '',
              solutionImageDataUrl: it.solutionImageDataUrl || '',
              solutionCropRect: it.solutionCropRect || null,
              solutionPageNum: it.solutionCropRect ? it.pageNum : 0,
              pageNum: it.pageNum,
              continuationRect: it.continuationOverlay ? { l: it.continuationOverlay.l, r: it.continuationOverlay.r, t: it.continuationOverlay.t, b: it.continuationOverlay.b } : null,
              continuationPage: it.continuationOverlay ? (it.continuationOverlay.page || it.pageNum) : 0,
              overlays: [
                { page: it.pageNum, docKey: 'questions', ...it.normRect, target: 'question' },
                ...(it.continuationOverlay ? [{ ...it.continuationOverlay, docKey: 'questions', target: 'question', isContinuation: true }] : [])
              ]
            });
          }

          // Bundle paragraphs
          for (const para of paragraphs) {
            const paraNormSec = normalizeSectionName(para.section);
            const sameGroupPool = state.staged.filter((q) =>
              (!para.testGroup || q.testGroup === para.testGroup)
              && (!para.partSubject || (q.subject || '').toLowerCase() === para.partSubject.toLowerCase())
              && (!paraNormSec || normalizeSectionName(q.section) === paraNormSec)
            );
            let targets = [];
            if (para.targetQNums && para.targetQNums.length > 0) {
              const tSet = new Set(para.targetQNums);
              targets = sameGroupPool.filter((q) => tSet.has(q.origQNum) && q.pageNum >= para.pageNum && q.pageNum <= para.pageNum + 2);
            } else {
              targets = sameGroupPool.filter((q) => ((q.pageNum === para.pageNum && (q.overlays[0]?.t ?? 0) >= para.normRect.t) || q.pageNum === para.pageNum + 1)).slice(0, 2);
            }
            const label = targets.length > 1 ? `Para Q${targets[0].qNum}-${targets[targets.length - 1].qNum}` : (targets.length === 1 ? `Para Q${targets[0].qNum}` : 'Paragraph');
            for (const q of targets) {
              q.paragraphTitle = label;
              q.paragraphImageDataUrl = para.dataUrl;
              q.paragraphText = para.text;
              if (q.type === 'MCQ' || q.type === 'Multiple Correct') q.type = q.type === 'Multiple Correct' ? 'Paragraph (Multiple Correct)' : 'Paragraph';
            }
          }

          await updateProg(70, 'Re-matching Answer Keys & Solutions...');
          await _runAutoOfflineSolutionMatchImpl({ closeModal: false, quietIfNone: true });

          // Load existing records in small batches (25) to match by Q# and carry over bookmarked, stats, notes, tags & placement
          const existingMetaMap = new Map();
          const consumedExistingIds = new Set();
          for (let i = 0; i < matchingExisting.length; i += 25) {
            const sliceIds = matchingExisting.slice(i, i + 25).map((q) => q.id);
            const fullBatch = (storageMode === 'indexeddb') ? await idbGetBatchByKeys('questions', sliceIds) : matchingExisting.slice(i, i + 25);
            for (const ex of fullBatch) {
              if (ex && ex.id) existingMetaMap.set(ex.id, ex);
            }
          }
          const existingList = Array.from(existingMetaMap.values());
          const findExistingMatch = (st) => {
            const stOrig = Number(st.origQNum || st.qNum || 0);
            const stSec = normalizeSectionName(st.section || '') || String(st.section || '').trim();
            const stTopic = String(st.topic || '').trim().toLowerCase();
            // 1. Exact section + origQNum
            let hit = existingList.find((ex) => !consumedExistingIds.has(ex.id) && Number(ex.origQNum || ex.qNum || 0) === stOrig && stSec && (normalizeSectionName(ex.section || '') === stSec || String(ex.section || '').trim() === stSec));
            // 2. Topic + origQNum
            if (!hit && stTopic) {
              hit = existingList.find((ex) => !consumedExistingIds.has(ex.id) && Number(ex.origQNum || ex.qNum || 0) === stOrig && String(ex.topic || '').trim().toLowerCase() === stTopic);
            }
            // 3. Unique origQNum / qNum
            if (!hit) {
              hit = existingList.find((ex) => !consumedExistingIds.has(ex.id) && Number(ex.origQNum || ex.qNum || 0) === stOrig);
            }
            if (hit) consumedExistingIds.add(hit.id);
            return hit || null;
          };

          const keepExistingPlacement = opts.keepPlacement !== false;
          const recordsToSave = [];
          const baseTs = Date.now();
          for (let si = 0; si < state.staged.length; si++) {
            const st = state.staged[si];
            const ex = findExistingMatch(st);
            const primaryOv = st.overlays?.[0] || null;
            const contOv = st.continuationRect
              ? { page: st.continuationPage || st.pageNum || 1, ...st.continuationRect }
              : (st.overlays?.find((o) => o && o.isContinuation) || null);
            if (ex) {
              const merged = {
                ...ex,
                imageDataUrl: st.imageDataUrl || ex.imageDataUrl || '',
                cropRect: primaryOv ? { l: primaryOv.l, r: primaryOv.r, t: primaryOv.t, b: primaryOv.b } : (ex.cropRect || null),
                continuationRect: contOv ? { l: contOv.l, r: contOv.r, t: contOv.t, b: contOv.b } : null,
                continuationPage: contOv ? (contOv.page || st.pageNum || 1) : 0,
                pageNum: st.pageNum || ex.pageNum || 1,
                origQNum: st.origQNum || st.qNum || ex.origQNum,
                qNum: st.qNum || ex.qNum,
                section: st.section || ex.section || '',
                sectionLabel: shortSectionLabel(st.section || ex.section || '') || ex.sectionLabel || '',
                type: st.type || ex.type || 'MCQ',
                correctAnswer: st.correctAnswer || ex.correctAnswer || '',
                solution: st.solution || ex.solution || '',
                solutionImageDataUrl: st.solutionImageDataUrl || ex.solutionImageDataUrl || '',
                solutionCropRect: st.solutionCropRect || ex.solutionCropRect || null,
                solutionPageNum: st.solutionPageNum || ex.solutionPageNum || 0,
                paragraphTitle: st.paragraphTitle || ex.paragraphTitle || '',
                paragraphText: st.paragraphText || ex.paragraphText || '',
                paragraphImageDataUrl: st.paragraphImageDataUrl || ex.paragraphImageDataUrl || '',
                sourcePdfId: pdfId,
                sourcePdfName: fullRec.name || ex.sourcePdfName || '',
                sourcePdf: fullRec.name || ex.sourcePdf || '',
                // Explicitly preserve user progress & notes
                bookmarked: Boolean(ex.bookmarked),
                stats: ex.stats ? { ...ex.stats } : { attempts: 0, correct: 0 },
                attempts: ex.attempts || 0,
                correctAttempts: ex.correctAttempts || 0,
                notes: ex.notes || '',
                tags: Array.isArray(ex.tags) ? [...ex.tags] : ex.tags,
                microConcept: ex.microConcept || '',
                pyqYear: ex.pyqYear || '',
                _hasImage: Boolean(st.imageDataUrl || ex.imageDataUrl),
                _missingImageInDb: false,
                _isLightStub: false
              };
              if (!keepExistingPlacement) {
                merged.subject = st.subject || ex.subject;
                merged.topic = st.topic || ex.topic;
                merged.module = st.module || ex.module;
                merged.exercise = window.resolveExerciseLabelForBank ? window.resolveExerciseLabelForBank(st, st.exercise || '', false) : (st.exercise || ex.exercise);
              }
              recordsToSave.push(merged);
              updated++;
            } else {
              const newId = `q_${baseTs + si}_${st.qNum}_${Math.random().toString(36).slice(2, 5)}`;
              const newRec = {
                id: newId,
                subject: fallbackMeta.subject || st.subject || 'Physics',
                topic: keepExistingPlacement && fallbackMeta.topic ? fallbackMeta.topic : (st.topic || fallbackMeta.topic || ''),
                module: keepExistingPlacement && fallbackMeta.module ? fallbackMeta.module : (st.module || fallbackMeta.module || ''),
                exercise: window.resolveExerciseLabelForBank ? window.resolveExerciseLabelForBank(st, st.exercise || '', false) : (st.exercise || ''),
                qNum: st.qNum,
                origQNum: st.origQNum || st.qNum,
                type: st.type || 'MCQ',
                difficulty: 'Medium',
                text: st.text || '',
                imageDataUrl: st.imageDataUrl || '',
                cropRect: primaryOv ? { l: primaryOv.l, r: primaryOv.r, t: primaryOv.t, b: primaryOv.b } : null,
                continuationRect: contOv ? { l: contOv.l, r: contOv.r, t: contOv.t, b: contOv.b } : null,
                continuationPage: contOv ? (contOv.page || st.pageNum || 1) : 0,
                pageNum: st.pageNum || 1,
                options: ['', '', '', ''],
                correctAnswer: st.correctAnswer || '',
                solution: st.solution || '',
                solutionImageDataUrl: st.solutionImageDataUrl || '',
                solutionCropRect: st.solutionCropRect || null,
                solutionPageNum: st.solutionPageNum || 0,
                paragraphTitle: st.paragraphTitle || '',
                paragraphText: st.paragraphText || '',
                paragraphImageDataUrl: st.paragraphImageDataUrl || '',
                sourcePdf: fullRec.name || 'PDF Import',
                sourcePdfName: fullRec.name || 'PDF Import',
                sourcePdfId: pdfId,
                solutionPdfId: solPdfId || '',
                section: st.section || '',
                sectionLabel: shortSectionLabel(st.section || ''),
                folderId: fallbackMeta.folderId || '',
                folderIds: Array.isArray(fallbackMeta.folderIds) ? [...fallbackMeta.folderIds] : [],
                bookName: fallbackMeta.bookName || st.bookName || '',
                bookOnly: Boolean(fallbackMeta.bookOnly || fallbackMeta.folderId || st.bookName),
                bookmarked: false,
                stats: { attempts: 0, correct: 0 },
                notes: '',
                createdAt: baseTs + si,
                _hasImage: Boolean(st.imageDataUrl),
                _missingImageInDb: false,
                _isLightStub: false
              };
              registerCategoryPath(newRec.subject, newRec.topic, newRec.module, newRec.exercise);
              recordsToSave.push(newRec);
              added++;
            }
          }

          // Save in RAM-safe 25-question batches
          const memMap = new Map(state.questions.map((q, idx) => [q.id, idx]));
          for (let bi = 0; bi < recordsToSave.length; bi += 25) {
            const sub = recordsToSave.slice(bi, bi + 25);
            if (storageMode === 'indexeddb') {
              await idbPutBatch('questions', sub);
              for (const rec of sub) {
                const stub = toLightQuestionStub(rec);
                const idx = memMap.get(rec.id);
                if (idx !== undefined) state.questions[idx] = stub;
                else { memMap.set(rec.id, state.questions.length); state.questions.push(stub); }
                _hydratedQOrder.delete(rec.id);
              }
            } else {
              for (const rec of sub) {
                const idx = memMap.get(rec.id);
                if (idx !== undefined) state.questions[idx] = rec;
                else { memMap.set(rec.id, state.questions.length); state.questions.push(rec); }
              }
            }
            const pct = 75 + (25 * Math.min(recordsToSave.length, bi + 25) / Math.max(1, recordsToSave.length));
            await updateProg(pct, `Saving ${Math.min(recordsToSave.length, bi + 25)}/${recordsToSave.length} Qs...`);
          }

          await saveCategoriesToDB();
          if (typeof flushQuestionsLightIndexNow === 'function') await flushQuestionsLightIndexNow();
        } finally {
          state.staged = savedStaged;
          state.docs.questions = savedQDoc;
          state.docs.solutions = savedSDoc;
          state.activeDocKey = savedActiveDocKey;
          try { if (pdfDoc && typeof pdfDoc.destroy === 'function') await pdfDoc.destroy(); } catch {}
          try { if (solPdfDoc && typeof solPdfDoc.destroy === 'function') await solPdfDoc.destroy(); } catch {}
          if (modal) setTimeout(() => modal.classList.add('hidden'), 450);
        }
      });

      refreshGlobalCountsAndSelects();
      if (typeof renderBank === 'function') renderBank();
      if (typeof renderPracticeHub === 'function') renderPracticeHub();
      if (updated > 0 || added > 0) {
        playExamForgeSound?.('pdf_done');
        showToast(`Re-parsed "${fullRec.name}": updated ${updated} Q(s) (progress kept)${added ? ` + added ${added} new Q(s)` : ''}!`, 'success');
      }
      return { updated, added };
    };

    window.promptReparseScopeStoredPdfs = function promptReparseScopeStoredPdfs(scopeQs, scopeLabel = 'Chapter') {
      const pool = Array.isArray(scopeQs) ? scopeQs : [];
      const pdfIds = Array.from(new Set(pool.map((q) => getStoredPdfRecordForQuestion(q, 'questions')?.id).filter(Boolean)));
      if (pdfIds.length === 0) {
        showToast(`No stored source PDF found for questions in ${scopeLabel}.`, 'info');
        return;
      }
      const primaryPdf = state.storedPdfs.find((p) => p.id === pdfIds[0]);
      const pdfDesc = pdfIds.length === 1
        ? `"${primaryPdf?.name || pdfIds[0]}"`
        : `${pdfIds.length} stored PDFs (${primaryPdf?.name || 'first'} + ${pdfIds.length - 1} more)`;
      openModal(
        `Re-Parse Stored PDF (${scopeLabel})`,
        `Re-run the latest parser on ${pdfDesc}? Existing question crops, answer keys, and continuations will update in place while preserving your bookmarked flags, attempt stats, notes, tags, and folder placement by matching Q#.`,
        `Re-Parse ${pdfIds.length === 1 ? 'PDF' : `${pdfIds.length} PDFs`}`,
        async () => {
          for (const pid of pdfIds) {
            await window.reparseStoredPdfInPlace(pid, pool, { keepPlacement: true });
          }
        },
        false
      );
    };
