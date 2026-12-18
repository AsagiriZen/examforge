      // =====================================================================
      // 10. ENHANCED ANALYTICS (Negative-Mark, Time-Traps, Review Filters, Scorecard PNG)
      // =====================================================================
      window.downloadShareableScorecardPng = function downloadShareableScorecardPng(record) {
        if (!record) return;
        const activeTheme = (typeof localStorage !== 'undefined' && localStorage.getItem('examforge_theme'))
          || (document.documentElement.classList.contains('dark-mode') ? 'dark' : (document.documentElement.classList.contains('soft-mode') ? 'soft' : 'light'));
        const rawAccent = (typeof localStorage !== 'undefined' && localStorage.getItem('examforge_accent'))
          || document.documentElement.getAttribute('data-accent')
          || 'indigo';
        const activeAccent = (rawAccent === 'teal' || rawAccent === 'charcoal') ? rawAccent : 'indigo';
        const accentDisplay = activeAccent === 'teal' ? 'TEAL' : (activeAccent === 'charcoal' ? 'AMBER' : 'INDIGO');

        // 9 Distinct Theme × Accent Scorecard Palettes (3 Surfaces × 3 Accents)
        const SURFACE = {
          light: {
            indigo:   { bg: '#f8fafc', card: '#ffffff', cardBorder: '#e2e8f0', pillBg: '#ffffff', pillBorder: '#e2e8f0', divider: '#e2e8f0', textPrimary: '#0f172a', textSecondary: '#475569', textMuted: '#64748b', ringTrack: '#e2e8f0', ringTick: 'rgba(100,116,139,0.42)', chipBg: 'rgba(79,70,229,0.08)' },
            teal:     { bg: '#f3f9f8', card: '#ffffff', cardBorder: '#d5e7e4', pillBg: '#ffffff', pillBorder: '#cce3df', divider: '#d5e7e4', textPrimary: '#0f1f1e', textSecondary: '#42605d', textMuted: '#5f7d7a', ringTrack: '#d9eae7', ringTick: 'rgba(15,118,110,0.36)', chipBg: 'rgba(13,148,136,0.09)' },
            charcoal: { bg: '#f7f5f0', card: '#ffffff', cardBorder: '#e5dfd5', pillBg: '#ffffff', pillBorder: '#e2dad0', divider: '#e5dfd5', textPrimary: '#18181b', textSecondary: '#52525b', textMuted: '#71717a', ringTrack: '#e7e2d9', ringTick: 'rgba(82,82,91,0.38)', chipBg: 'rgba(217,119,6,0.10)' }
          },
          soft: {
            indigo:   { bg: '#dfe4ec', card: '#edf1f7', cardBorder: '#cfd8e3', pillBg: '#e9eef5', pillBorder: '#ccd5e2', divider: '#c7d1de', textPrimary: '#1e293b', textSecondary: '#475569', textMuted: '#64748b', ringTrack: '#cbd5e1', ringTick: 'rgba(71,85,105,0.42)', chipBg: 'rgba(79,70,229,0.10)' },
            teal:     { bg: '#dce6e5', card: '#ecf3f2', cardBorder: '#c6d8d6', pillBg: '#e7f0ef', pillBorder: '#c2d5d3', divider: '#bfd3d0', textPrimary: '#162c2a', textSecondary: '#3f5f5c', textMuted: '#5b7a77', ringTrack: '#c4d7d4', ringTick: 'rgba(43,122,120,0.42)', chipBg: 'rgba(13,148,136,0.11)' },
            charcoal: { bg: '#e5e1d8', card: '#f2efe9', cardBorder: '#d6cfc3', pillBg: '#eeeae2', pillBorder: '#d2cabd', divider: '#cdc5b7', textPrimary: '#1f1e1c', textSecondary: '#524e47', textMuted: '#6e685f', ringTrack: '#d5cec2', ringTick: 'rgba(82,78,71,0.40)', chipBg: 'rgba(180,83,9,0.11)' }
          },
          dark: {
            indigo:   { bg: '#0c101a', card: '#131926', cardBorder: '#242e42', pillBg: '#161d2c', pillBorder: '#2a364d', divider: '#1f293d', textPrimary: '#f8fafc', textSecondary: '#94a3b8', textMuted: '#64748b', ringTrack: '#1e2638', ringTick: 'rgba(148,163,184,0.38)', chipBg: 'rgba(99,102,241,0.14)' },
            teal:     { bg: '#091214', card: '#101d21', cardBorder: '#1f363c', pillBg: '#122227', pillBorder: '#244047', divider: '#1b3137', textPrimary: '#f0fdfa', textSecondary: '#94b3b6', textMuted: '#5f8488', ringTrack: '#192d33', ringTick: 'rgba(94,234,212,0.30)', chipBg: 'rgba(20,184,166,0.14)' },
            charcoal: { bg: '#101114', card: '#18191f', cardBorder: '#2c2d35', pillBg: '#1b1c22', pillBorder: '#34353f', divider: '#26272f', textPrimary: '#fafafa', textSecondary: '#a1a1aa', textMuted: '#71717a', ringTrack: '#25262e', ringTick: 'rgba(161,161,170,0.34)', chipBg: 'rgba(245,158,11,0.14)' }
          }
        };

        const ACCENT_TOKENS = {
          indigo: {
            light: { iconBg: '#4f46e5', domainBg: 'rgba(79,70,229,0.10)', domainBorder: 'rgba(79,70,229,0.32)', domainText: '#4338ca', ringGradStart: '#4f46e5', ringGradMid: '#6366f1', ringGradEnd: '#3b82f6', denomColor: '#4f46e5', accColor: '#4f46e5', attColor: '#2563eb', negColor: '#e11d48', paceColor: '#4338ca', subjColors: ['#4f46e5', '#0d9488', '#d97706', '#7c3aed'] },
            soft:  { iconBg: '#4f46e5', domainBg: 'rgba(79,70,229,0.11)', domainBorder: 'rgba(79,70,229,0.35)', domainText: '#3730a3', ringGradStart: '#4338ca', ringGradMid: '#4f46e5', ringGradEnd: '#6366f1', denomColor: '#4338ca', accColor: '#4338ca', attColor: '#2563eb', negColor: '#be123c', paceColor: '#4f46e5', subjColors: ['#4f46e5', '#2b7a78', '#b45309', '#6d28d9'] },
            dark:  { iconBg: '#4f46e5', domainBg: 'rgba(99,102,241,0.16)', domainBorder: 'rgba(129,140,248,0.45)', domainText: '#a5b4fc', ringGradStart: '#6366f1', ringGradMid: '#818cf8', ringGradEnd: '#38bdf8', denomColor: '#818cf8', accColor: '#818cf8', attColor: '#60a5fa', negColor: '#fb7185', paceColor: '#38bdf8', subjColors: ['#6366f1', '#10b981', '#f59e0b', '#a855f7'] }
          },
          teal: {
            light: { iconBg: '#0d9488', domainBg: 'rgba(13,148,136,0.10)', domainBorder: 'rgba(13,148,136,0.34)', domainText: '#0f766e', ringGradStart: '#0d9488', ringGradMid: '#14b8a6', ringGradEnd: '#0ea5e9', denomColor: '#0d9488', accColor: '#0d9488', attColor: '#0284c7', negColor: '#e11d48', paceColor: '#0f766e', subjColors: ['#0d9488', '#0284c7', '#d97706', '#6366f1'] },
            soft:  { iconBg: '#2b7a78', domainBg: 'rgba(43,122,120,0.12)', domainBorder: 'rgba(43,122,120,0.38)', domainText: '#1f5f5d', ringGradStart: '#2b7a78', ringGradMid: '#3d828c', ringGradEnd: '#0d9488', denomColor: '#2b7a78', accColor: '#2b7a78', attColor: '#2f6f8f', negColor: '#b91c1c', paceColor: '#b45309', subjColors: ['#2b7a78', '#3d828c', '#c28a38', '#4f46e5'] },
            dark:  { iconBg: '#0d9488', domainBg: 'rgba(20,184,166,0.15)', domainBorder: 'rgba(45,212,191,0.45)', domainText: '#5eead4', ringGradStart: '#0d9488', ringGradMid: '#14b8a6', ringGradEnd: '#2dd4bf', denomColor: '#2dd4bf', accColor: '#2dd4bf', attColor: '#38bdf8', negColor: '#fb7185', paceColor: '#fbbf24', subjColors: ['#14b8a6', '#38bdf8', '#f59e0b', '#a855f7'] }
          },
          charcoal: {
            light: { iconBg: '#18181b', domainBg: 'rgba(217,119,6,0.11)', domainBorder: 'rgba(217,119,6,0.38)', domainText: '#b45309', ringGradStart: '#18181b', ringGradMid: '#d97706', ringGradEnd: '#f59e0b', denomColor: '#d97706', accColor: '#b45309', attColor: '#18181b', negColor: '#dc2626', paceColor: '#d97706', subjColors: ['#d97706', '#18181b', '#0d9488', '#4f46e5'] },
            soft:  { iconBg: '#27272a', domainBg: 'rgba(180,83,9,0.11)', domainBorder: 'rgba(180,83,9,0.36)', domainText: '#92400e', ringGradStart: '#3f3f46', ringGradMid: '#b45309', ringGradEnd: '#d97706', denomColor: '#b45309', accColor: '#b45309', attColor: '#27272a', negColor: '#b91c1c', paceColor: '#92400e', subjColors: ['#b45309', '#3f3f46', '#2b7a78', '#4f46e5'] },
            dark:  { iconBg: '#d97706', domainBg: 'rgba(245,158,11,0.14)', domainBorder: 'rgba(245,158,11,0.45)', domainText: '#fbbf24', ringGradStart: '#d97706', ringGradMid: '#f59e0b', ringGradEnd: '#fbbf24', denomColor: '#fbbf24', accColor: '#fbbf24', attColor: '#e4e4e7', negColor: '#fb7185', paceColor: '#fbbf24', subjColors: ['#f59e0b', '#10b981', '#38bdf8', '#a855f7'] }
          }
        };

        const surfKey = (activeTheme === 'dark' || activeTheme === 'soft') ? activeTheme : 'light';
        const P = { ...SURFACE[surfKey][activeAccent], ...ACCENT_TOKENS[activeAccent][surfKey] };

        const W = 1600, H = 900;
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');

        // Pure flat matte canvas background (zero top glow)
        ctx.fillStyle = P.bg;
        ctx.fillRect(0, 0, W, H);

        // TOP HEADER BAR
        // Official ForgePrep Brand Icon (exact Path2D vector from forgeprep-icon-512.png: upright hammer beside anvil)
        ctx.save();
        ctx.translate(64, 42);
        ctx.scale(0.46, 0.46);
        ctx.fillStyle = P.iconBg;
        ctx.beginPath();
        ctx.roundRect(0, 0, 100, 100, 22);
        ctx.fill();
        const anvilPath = new Path2D('M10 42 C16 43 26 42 35 41 L35 35 L86 35 L86 41 C77 45 68 50 62 56 C59 62 61 70 72 79 L72 84 L57 84 C54 77 46 77 43 84 L26 84 L26 79 C37 70 39 62 37 55 C24 55 14 49 10 42 Z');
        const handlePath = new Path2D('M60 19 L67 19 L74 71 L67 71 Z');
        const headPath = new Path2D('M56 70 L84 68 L85 81 L57 83 Z');
        ctx.fillStyle = '#ffffff';
        ctx.fill(anvilPath);
        ctx.strokeStyle = P.iconBg;
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.stroke(handlePath);
        ctx.fill(handlePath);
        ctx.stroke(headPath);
        ctx.fill(headPath);
        ctx.restore();

        // Wordmark
        ctx.fillStyle = P.textPrimary;
        ctx.font = '800 30px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillText('FORGEPREP', 124, 75);

        // Eye-catching Top-Left Domain + Tagline Pill right beside FORGEPREP
        const topDomTxt = 'forgeprep.vercel.app';
        const topSepTxt = '  •  ';
        const topTagTxt = 'Free Offline JEE CBT';
        ctx.font = '700 15px Inter, system-ui, -apple-system, sans-serif';
        const topDomPartW = ctx.measureText(topDomTxt).width;
        ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
        const topSepPartW = ctx.measureText(topSepTxt).width;
        const topTagPartW = ctx.measureText(topTagTxt).width;
        const topDomW = Math.round(topDomPartW + topSepPartW + topTagPartW + 32);
        const topDomX = 322;
        ctx.fillStyle = P.domainBg;
        ctx.strokeStyle = P.domainBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(topDomX, 47, topDomW, 34, 999);
        ctx.fill();
        ctx.stroke();
        ctx.font = '700 15px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillStyle = P.domainText;
        ctx.fillText(topDomTxt, topDomX + 16, 69);
        ctx.font = '600 14px Inter, system-ui, -apple-system, sans-serif';
        ctx.fillStyle = P.textMuted;
        ctx.fillText(topSepTxt, topDomX + 16 + topDomPartW, 69);
        ctx.fillStyle = P.textSecondary;
        ctx.fillText(topTagTxt, topDomX + 16 + topDomPartW + topSepPartW, 69);

        // Vertical separator
        const sepX = topDomX + topDomW + 20;
        ctx.fillStyle = P.divider;
        ctx.fillRect(sepX, 46, 2, 36);

        // Date + Duration pill (top right, duration highlighted in accent)
        const dateObj = record.submittedAt ? new Date(record.submittedAt) : new Date();
        const dateLabel = dateObj.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
        const durSec = Number(record.timeTakenSec || record.durationSec || (record.items || []).reduce((a, b) => a + Number(b.timeSpentSec || b.timeSpent || 0), 0) || 0);
        const durH = Math.floor(durSec / 3600);
        const durM = Math.max(1, Math.round((durSec % 3600) / 60));
        const durStr = durH > 0 ? `${durH}h ${String(durM).padStart(2, '0')}m` : `${durM}m`;
        const datePart = `${dateLabel}  •  `;
        ctx.font = '600 17px Inter, system-ui, sans-serif';
        const datePartW = ctx.measureText(datePart).width;
        ctx.font = '700 17px Inter, system-ui, sans-serif';
        const durPartW = ctx.measureText(durStr).width;
        const dpW = Math.round(datePartW + durPartW + 40);
        const dpX = W - 64 - dpW;
        ctx.fillStyle = P.pillBg;
        ctx.strokeStyle = P.pillBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(dpX, 44, dpW, 42, 999);
        ctx.fill();
        ctx.stroke();
        ctx.font = '600 17px Inter, system-ui, sans-serif';
        ctx.fillStyle = P.textSecondary;
        ctx.fillText(datePart, dpX + 20, 71);
        ctx.font = '700 17px Inter, system-ui, sans-serif';
        ctx.fillStyle = P.denomColor;
        ctx.fillText(durStr, dpX + 20 + datePartW, 71);

        // Test title (auto-clipped to never collide with top-right date pill)
        const titleX = sepX + 20;
        const maxTitleW = Math.max(180, dpX - titleX - 24);
        ctx.fillStyle = P.textPrimary;
        ctx.font = '700 26px Inter, system-ui, -apple-system, sans-serif';
        let titleStr = String(record.title || 'Mock Test Result');
        while (titleStr.length > 8 && ctx.measureText(titleStr).width > maxTitleW) {
          titleStr = titleStr.slice(0, -2) + '…';
        }
        ctx.fillText(titleStr, titleX, 74);

        // Metrics computation
        const totalQs = Number(record.totalQuestions || (record.items || []).length || ((record.correct || 0) + (record.wrong || 0) + (record.unattempted || 0)) || 0);
        const correct = Number(record.correct || 0);
        const wrong = Number(record.wrong || 0);
        const skipped = Math.max(0, Number(record.unattempted ?? (totalQs - correct - wrong)));
        const attempted = correct + wrong;
        const acc = attempted > 0 ? Math.round((correct / attempted) * 1000) / 10 : 0;
        const attRate = totalQs > 0 ? Math.round((attempted / totalQs) * 1000) / 10 : 0;
        const negLost = Math.round((wrong * (record.marking?.neg ?? 1)) * 100) / 100;
        const scoreVal = Math.round((record.score || 0) * 100) / 100;
        const maxScoreVal = Math.max(1, Math.round((record.maxScore || 300) * 100) / 100);
        const scoreRatio = Math.max(0, Math.min(1, scoreVal / maxScoreVal));
        const avgPaceMin = attempted > 0 && durSec > 0 ? (Math.round((durSec / 60 / attempted) * 10) / 10) : 2.4;
        const avgPaceSec = attempted > 0 && durSec > 0 ? Math.round(durSec / attempted) : Math.round(avgPaceMin * 60);

        // CENTER HERO RING
        const cx = W / 2, cy = 304, r = 142;
        ctx.strokeStyle = P.ringTrack;
        ctx.lineWidth = 18;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        // Inner precision tick marks
        ctx.save();
        ctx.strokeStyle = P.ringTick;
        for (let t = 0; t < 60; t++) {
          const ang = (t / 60) * Math.PI * 2 - Math.PI / 2;
          const isMajor = t % 5 === 0;
          const rIn = r - (isMajor ? 30 : 23);
          const rOut = r - 14;
          ctx.lineWidth = isMajor ? 2.2 : 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
          ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
          ctx.stroke();
        }
        ctx.restore();

        // Progress arc with theme × accent gradient
        if (scoreRatio > 0.005) {
          const ringGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
          ringGrad.addColorStop(0, P.ringGradStart);
          ringGrad.addColorStop(0.55, P.ringGradMid);
          ringGrad.addColorStop(1, P.ringGradEnd);
          ctx.strokeStyle = ringGrad;
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * scoreRatio);
          ctx.stroke();
        }

        // Center Score Typography
        ctx.textAlign = 'center';
        ctx.fillStyle = P.textPrimary;
        ctx.font = '800 72px Inter, system-ui, sans-serif';
        ctx.fillText(String(scoreVal), cx, cy - 6);

        // Slanted fraction divider
        ctx.strokeStyle = P.denomColor;
        ctx.lineWidth = 3.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx - 60, cy + 26);
        ctx.lineTo(cx + 60, cy + 8);
        ctx.stroke();

        ctx.fillStyle = P.denomColor;
        ctx.font = '700 32px Inter, system-ui, sans-serif';
        ctx.fillText(String(maxScoreVal), cx, cy + 62);

        ctx.fillStyle = P.textMuted;
        ctx.font = '700 13px Inter, system-ui, sans-serif';
        ctx.fillText('TOTAL SCORE', cx, cy + 90);
        ctx.textAlign = 'left';

        // Left flanking pill: ACCURACY
        const leftPillW = 248, leftPillH = 56, leftPillX = cx - r - 294, leftPillY = cy - 28;
        ctx.fillStyle = P.pillBg;
        ctx.strokeStyle = P.pillBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(leftPillX, leftPillY, leftPillW, leftPillH, 999);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = P.textPrimary;
        ctx.font = '800 24px Inter, system-ui, sans-serif';
        ctx.fillText(`${acc}%`, leftPillX + 26, leftPillY + 36);
        ctx.fillStyle = P.textSecondary;
        ctx.font = '700 15px Inter, system-ui, sans-serif';
        ctx.fillText('ACCURACY', leftPillX + 120, leftPillY + 35);

        // Right flanking pill: Correct / Wrong / Skipped
        const rightPillX = cx + r + 46, rightPillY = cy - 28, rightPillW = 412, rightPillH = 56;
        ctx.fillStyle = P.pillBg;
        ctx.strokeStyle = P.pillBorder;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(rightPillX, rightPillY, rightPillW, rightPillH, 999);
        ctx.fill();
        ctx.stroke();

        const dots = [
          { col: '#10b981', txt: `${correct} Correct`, dx: 26 },
          { col: '#f43f5e', txt: `${wrong} Wrong`, dx: 162 },
          { col: '#64748b', txt: `${skipped} Skipped`, dx: 282 }
        ];
        dots.forEach(d => {
          ctx.fillStyle = d.col;
          ctx.beginPath();
          ctx.arc(rightPillX + d.dx, rightPillY + 28, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = P.textPrimary;
          ctx.font = '600 16px Inter, system-ui, sans-serif';
          ctx.fillText(d.txt, rightPillX + d.dx + 14, rightPillY + 34);
        });

        // 4 STAT CARDS ROW
        const statY = 498, statH = 136, statGap = 22;
        const statW = (W - 128 - statGap * 3) / 4;
        const statCards = [
          { lbl: 'ACCURACY', val: `${acc}%`, valSuffix: '', sub: acc >= 80 ? 'STRONG PRECISION' : (acc >= 60 ? 'STEADY ACCURACY' : 'KEEP SHARPENING'), valCol: P.accColor },
          { lbl: 'ATTEMPTED', val: `${attempted}`, valSuffix: ` / ${totalQs}`, sub: `${attRate}% RATE`, valCol: P.textPrimary },
          { lbl: 'NEGATIVE LOST', val: negLost > 0 ? `-${negLost}` : '0', valSuffix: '', sub: `${wrong} INCORRECT`, valCol: P.negColor },
          { lbl: 'AVG PACE', val: `${avgPaceMin}m/Q`, valSuffix: '', sub: `${avgPaceSec}s / QUESTION`, valCol: P.textPrimary }
        ];
        statCards.forEach((sc, i) => {
          const sx = 64 + i * (statW + statGap);
          ctx.fillStyle = P.card;
          ctx.strokeStyle = P.cardBorder;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(sx, statY, statW, statH, 16);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = P.textSecondary;
          ctx.font = '700 14px Inter, system-ui, sans-serif';
          ctx.fillText(sc.lbl, sx + 24, statY + 34);

          ctx.fillStyle = sc.valCol;
          ctx.font = '800 38px Inter, system-ui, sans-serif';
          ctx.fillText(sc.val, sx + 24, statY + 84);
          if (sc.valSuffix) {
            const vW = ctx.measureText(sc.val).width;
            ctx.fillStyle = P.textMuted;
            ctx.font = '600 22px Inter, system-ui, sans-serif';
            ctx.fillText(sc.valSuffix, sx + 24 + vW, statY + 84);
          }

          ctx.fillStyle = P.textMuted;
          ctx.font = '600 13px Inter, system-ui, sans-serif';
          ctx.fillText(sc.sub, sx + 24, statY + 114);
        });

        // UNIFIED SINGLE-CONTAINER SUBJECT PROGRESS STRIP
        const subjEntries = Object.entries(record.subjectBreakdown || {});
        const subjY = 658, subjH = 154;
        if (subjEntries.length > 0) {
          const shownSubjs = subjEntries.slice(0, 4);
          const containerW = W - 128;
          ctx.fillStyle = P.card;
          ctx.strokeStyle = P.cardBorder;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(64, subjY, containerW, subjH, 16);
          ctx.fill();
          ctx.stroke();

          const colW = containerW / shownSubjs.length;
          shownSubjs.forEach(([name, d], idx) => {
            const bx = 64 + idx * colW;
            const sCor = Number(d.correct || 0);
            const sWrg = Number(d.wrong || 0);
            const sSkip = Number(d.skipped || 0);
            const sTot = Math.max(1, sCor + sWrg + sSkip);
            const sScore = Math.round((d.score ?? (sCor * (record.marking?.pos ?? 4) - sWrg * (record.marking?.neg ?? 1))) * 100) / 100;
            const sMax = Math.max(1, Math.round((d.maxScore ?? (sTot * (record.marking?.pos ?? 4))) * 100) / 100);
            const pct = Math.max(0, Math.min(1, sScore / sMax));

            // Vertical divider between subjects
            if (idx > 0) {
              ctx.fillStyle = P.divider;
              ctx.fillRect(bx, subjY + 24, 1.5, subjH - 48);
            }

            const padX = 28;
            // Subject name
            ctx.fillStyle = P.textSecondary;
            ctx.font = '700 15px Inter, system-ui, sans-serif';
            ctx.fillText(String(name).toUpperCase().slice(0, 18), bx + padX, subjY + 36);

            // Subject score + /max
            const scTxt = String(sScore);
            ctx.fillStyle = P.textPrimary;
            ctx.font = '800 32px Inter, system-ui, sans-serif';
            ctx.fillText(scTxt, bx + padX, subjY + 76);
            const scW = ctx.measureText(scTxt).width;
            ctx.fillStyle = P.textMuted;
            ctx.font = '600 19px Inter, system-ui, sans-serif';
            ctx.fillText(` / ${sMax}`, bx + padX + scW, subjY + 76);

            // Progress bar track
            const barX = bx + padX, barY = subjY + 96, barW = colW - padX * 2, barH = 10;
            ctx.fillStyle = P.ringTrack;
            ctx.beginPath();
            ctx.roundRect(barX, barY, barW, barH, 5);
            ctx.fill();
            if (pct > 0.01) {
              const barGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
              barGrad.addColorStop(0, P.ringGradStart);
              barGrad.addColorStop(1, P.ringGradEnd);
              ctx.fillStyle = barGrad;
              ctx.beginPath();
              ctx.roundRect(barX, barY, Math.max(12, barW * pct), barH, 5);
              ctx.fill();
            }

            // Compact C / W / Skipped line
            ctx.fillStyle = P.textMuted;
            ctx.font = '600 13px Inter, system-ui, sans-serif';
            ctx.fillText(`${sCor} Correct  •  ${sWrg} Wrong  •  ${sSkip} Skipped`, bx + padX, subjY + 132);
          });
        }

        // CLEAN MINIMAL FOOTER (Domain + tagline already highlighted in top header row)
        ctx.textAlign = 'right';
        ctx.fillStyle = P.textMuted;
        ctx.font = '600 14px Inter, system-ui, sans-serif';
        ctx.fillText(`OFFICIAL SCORECARD  •  ${surfKey.toUpperCase()} ${accentDisplay}`, W - 64, 862);
        ctx.textAlign = 'left';

        const themeLabel = `${surfKey.charAt(0).toUpperCase() + surfKey.slice(1)} ${accentDisplay.charAt(0) + accentDisplay.slice(1).toLowerCase()}`;
        const filename = `ForgePrep_Scorecard_${surfKey}_${activeAccent}_${Date.now()}.png`;

        // 1) Copy PNG to clipboard
        let copyPromise = Promise.resolve(false);
        if (navigator.clipboard && typeof window.ClipboardItem === 'function' && typeof navigator.clipboard.write === 'function') {
          try {
            const blobPromise = new Promise((resolve, reject) => {
              canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png');
            });
            copyPromise = navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })])
              .then(() => true)
              .catch(() => false);
          } catch {
            copyPromise = Promise.resolve(false);
          }
        }

        // 2) Download PNG file
        const url = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();

        copyPromise.then((copied) => {
          if (typeof showToast === 'function') {
            showToast(
              copied
                ? `${themeLabel} Scorecard PNG copied to clipboard & downloaded!`
                : `Downloaded ${themeLabel} Scorecard PNG!`,
              'success'
            );
          }
        });
      };

      function enhanceTestAnalysisUI(record) {
        if (!record) return;
        const tblWrap = document.getElementById('res-subject-table-wrap');
        if (!tblWrap) return;
        const parentGrid = tblWrap.closest('.grid');
        if (!parentGrid) return;

        let panel = document.getElementById('fp-v32-analytics-panel');
        if (!panel) {
          panel = document.createElement('div');
          panel.id = 'fp-v32-analytics-panel';
          panel.className = 'rounded-2xl border border-indigo-200 bg-white p-4 space-y-4 shadow-xs';
          parentGrid.parentNode.insertBefore(panel, parentGrid.nextSibling);
        }

        const items = record.items || [];
        let sillyCount = 0;
        let timeSinkCount = 0;
        const chapterMap = new Map();

        items.forEach((it) => {
          const tSec = Number(it.timeSpentSec ?? it.timeSpent ?? 0);
          if (it.status === 'WRONG' && tSec > 0 && tSec < 30) sillyCount++;
          if (it.status === 'WRONG' && tSec > 150) timeSinkCount++;
          const ch = it.chapter || it.subject || 'General';
          if (!chapterMap.has(ch)) chapterMap.set(ch, { total: 0, correct: 0, wrong: 0, timeSum: 0 });
          const c = chapterMap.get(ch);
          c.total++;
          if (it.status === 'CORRECT' || it.status === 'PARTIAL') c.correct++;
          else if (it.status === 'WRONG') c.wrong++;
          c.timeSum += tSec;
        });

        const negLost = Math.round(items.reduce((acc, it) => acc + (it.status === 'WRONG' ? (record.marking?.neg ?? 1) : 0), 0) * 100) / 100;
        const chRows = Array.from(chapterMap.entries()).map(([ch, st]) => {
          const att = st.correct + st.wrong;
          const acc = att > 0 ? Math.round((st.correct / att) * 100) : 0;
          const avgT = st.total > 0 ? Math.round(st.timeSum / st.total) : 0;
          return `<tr>
            <td class="py-1.5 pr-2 font-semibold text-slate-800">${escapeHtml(ch)}</td>
            <td class="py-1.5 px-2 text-emerald-700 font-bold">${st.correct}</td>
            <td class="py-1.5 px-2 text-rose-600 font-bold">${st.wrong}</td>
            <td class="py-1.5 px-2 font-semibold">${acc}%</td>
            <td class="py-1.5 pl-2 text-slate-500">${avgT}s</td>
          </tr>`;
        }).join('');

        panel.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-xs font-extrabold uppercase tracking-wider text-indigo-700">v3.2 Time-Trap, Negative-Mark &amp; Chapter Analytics</h3>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="fp-share-scorecard-btn" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition">Share Scorecard PNG</button>
              <button type="button" id="fp-export-test-pack-btn" class="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition">Export .forgeprep</button>
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div class="rounded-xl bg-rose-50 border border-rose-200 p-3">
              <div class="text-[10px] font-bold uppercase text-rose-700">Negative-Marking Impact</div>
              <div class="text-lg font-black text-rose-800">-${negLost} marks</div>
              <div class="text-[11px] text-rose-700">Lost to wrong guesses</div>
            </div>
            <div class="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <div class="text-[10px] font-bold uppercase text-amber-800">Silly Mistakes (&lt;30s Wrong)</div>
              <div class="text-lg font-black text-amber-900">${sillyCount} Qs</div>
              <div class="text-[11px] text-amber-800">Rushed answers — double-check units &amp; signs</div>
            </div>
            <div class="rounded-xl bg-purple-50 border border-purple-200 p-3">
              <div class="text-[10px] font-bold uppercase text-purple-800">Time Sinks (&gt;150s Wrong)</div>
              <div class="text-lg font-black text-purple-900">${timeSinkCount} Qs</div>
              <div class="text-[11px] text-purple-800">Ego-trap questions — skip earlier next mock</div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 text-xs">
            <span class="font-bold text-slate-600 mr-1">Review Filter:</span>
            <button type="button" data-rev-filter="ALL" class="fp-rev-filter px-2.5 py-1 rounded-lg bg-slate-900 text-white font-semibold">All (${items.length})</button>
            <button type="button" data-rev-filter="WRONG" class="fp-rev-filter px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold">Wrong Only (${record.wrong || 0})</button>
            <button type="button" data-rev-filter="SKIPPED" class="fp-rev-filter px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 font-semibold">Unattempted (${record.unattempted || 0})</button>
            <button type="button" data-rev-filter="SLOW" class="fp-rev-filter px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 border border-purple-200 font-semibold">Slow (&gt;2.5m)</button>
            <button type="button" id="fp-retest-wrong-set-btn" class="ml-auto px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold">Re-Test Wrong Set →</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left">
              <thead class="text-[10px] uppercase text-slate-400 border-b border-slate-100">
                <tr><th class="py-1.5 pr-2">Chapter / Topic</th><th class="py-1.5 px-2">Correct</th><th class="py-1.5 px-2">Wrong</th><th class="py-1.5 px-2">Accuracy</th><th class="py-1.5 pl-2">Avg Time</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-100">${chRows}</tbody>
            </table>
          </div>
        `;

        document.getElementById('fp-share-scorecard-btn').onclick = () => window.downloadShareableScorecardPng(record);
        document.getElementById('fp-export-test-pack-btn').onclick = () => {
          const qById = new Map((state.questions || []).map((q) => [q.id, q]));
          const qs = items.map((it) => qById.get(it.questionId)).filter(Boolean);
          window.exportForgePrepTestPack(record.title || 'ForgePrep_Mock', qs);
        };
        document.getElementById('fp-retest-wrong-set-btn').onclick = () => {
          const qById = new Map((state.questions || []).map((q) => [q.id, q]));
          const wrongQs = items.filter((it) => it.status === 'WRONG').map((it) => qById.get(it.questionId)).filter(Boolean);
          if (!wrongQs.length) {
            if (typeof showToast === 'function') showToast('Zero wrong questions in this test — great job!', 'success');
            return;
          }
          window.launchCbtFromQuestionSet(`Re-Test Wrong: ${record.title || 'Mock'}`, wrongQs);
        };

        panel.querySelectorAll('.fp-rev-filter').forEach((btn) => {
          btn.addEventListener('click', () => {
            const mode = btn.dataset.revFilter;
            const list = document.getElementById('res-review-list');
            if (!list) return;
            Array.from(list.children).forEach((card, idx) => {
              const it = items[idx];
              if (!it) return;
              const tSec = Number(it.timeSpentSec ?? it.timeSpent ?? 0);
              let show = true;
              if (mode === 'WRONG') show = it.status === 'WRONG';
              else if (mode === 'SKIPPED') show = it.status === 'SKIPPED';
              else if (mode === 'SLOW') show = tSec > 150;
              card.classList.toggle('hidden', !show);
            });
          });
        });
      }

      if (typeof window.renderDetailedTestAnalysis === 'function') {
        const origRenderAnalysis = window.renderDetailedTestAnalysis;
        window.renderDetailedTestAnalysis = function patchedRenderAnalysis(record, ...rest) {
          const out = origRenderAnalysis.call(this, record, ...rest);
          try { enhanceTestAnalysisUI(record); } catch {}
          return out;
        };
      }

      // =====================================================================
      // 11. OFFLINE LATEX + MARKDOWN SOLUTION FORMATTER (XSS-Safe, Zero-CDN)
      // =====================================================================
      function renderLatexFragment(tex) {
        let s = String(tex || '').trim();
        const symMap = {
          '\\implies': '⇒', '\\Rightarrow': '⇒', '\\iff': '⇔', '\\Leftrightarrow': '⇔',
          '\\to': '→', '\\rightarrow': '→', '\\leftarrow': '←',
          '\\neq': '≠', '\\ne': '≠', '\\le': '≤', '\\leq': '≤', '\\ge': '≥', '\\geq': '≥',
          '\\approx': '≈', '\\equiv': '≡', '\\pm': '±', '\\mp': '∓',
          '\\times': '×', '\\cdot': '·', '\\div': '÷', '\\infty': '∞',
          '\\alpha': 'α', '\\beta': 'β', '\\gamma': 'γ', '\\delta': 'δ', '\\Delta': 'Δ',
          '\\theta': 'θ', '\\lambda': 'λ', '\\mu': 'μ', '\\pi': 'π', '\\sigma': 'σ',
          '\\phi': 'φ', '\\omega': 'ω', '\\Omega': 'Ω',
          '\\in': '∈', '\\notin': '∉', '\\subset': '⊂', '\\subseteq': '⊆',
          '\\cup': '∪', '\\cap': '∩', '\\forall': '∀', '\\exists': '∃',
          '\\therefore': '∴', '\\because': '∵', '\\degree': '°', '\\circ': '°'
        };
        s = s.replace(/\\left\s*([(\[{|])/g, '$1').replace(/\\right\s*([)\]}|])/g, '$1');
        s = s.replace(/\\([{}])/g, '$1');
        s = s.replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{([^{}]*)\}/g, '$1');
        // Stacked fractions (supports 1 level of nested braces inside num/den)
        for (let pass = 0; pass < 3; pass++) {
          const next = s.replace(/\\d?frac\s*\{((?:[^{}]|\{[^{}]*\})+)\}\s*\{((?:[^{}]|\{[^{}]*\})+)\}/g, (_, num, den) => (
            `<span class="inline-flex flex-col items-center align-middle mx-0.5 leading-tight text-[0.86em]"><span class="border-b border-current px-0.5">${num}</span><span class="px-0.5">${den}</span></span>`
          ));
          if (next === s) break;
          s = next;
        }
        s = s.replace(/\\sqrt\s*\{([^{}]+)\}/g, '√($1)');
        s = s.replace(/\\(log|ln|sin|cos|tan|sec|csc|cot|lim|max|min|det|exp)\b/g, '<span class="not-italic font-medium">$1</span>');
        for (const [k, v] of Object.entries(symMap)) {
          s = s.split(k).join(v);
        }
        s = s.replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>').replace(/\^([A-Za-z0-9+\-])/g, '<sup>$1</sup>');
        s = s.replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>').replace(/_([A-Za-z0-9])/g, '<sub>$1</sub>');
        s = s.replace(/\s*,\s*/g, ', ');
        return `<span class="font-serif px-0.5">${s}</span>`;
      }

      window.formatSolutionHtml = function formatSolutionHtml(raw) {
        let safe = typeof escapeHtml === 'function' ? escapeHtml(String(raw || '')) : String(raw || '');
        // Extract $$...$$ and $...$ math segments first so markdown bold doesn't touch math *
        const mathTokens = [];
        safe = safe.replace(/\$\$([\s\S]+?)\$\$/g, (_, inner) => {
          const id = `@@MATH_BLK_${mathTokens.length}@@`;
          mathTokens.push(`<div class="my-1.5 pl-2">${renderLatexFragment(inner)}</div>`);
          return id;
        });
        safe = safe.replace(/\$([^$\n]+?)\$/g, (_, inner) => {
          const id = `@@MATH_INL_${mathTokens.length}@@`;
          mathTokens.push(renderLatexFragment(inner));
          return id;
        });
        // Markdown bold & inline code
        safe = safe.replace(/\*\*([^*\n]+?)\*\*/g, '<strong class="font-bold text-slate-900">$1</strong>');
        safe = safe.replace(/`([^`\n]+?)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 text-[0.9em]">$1</code>');
        // Restore rendered math
        safe = safe.replace(/@@MATH_(?:BLK|INL)_(\d+)@@/g, (_, idx) => mathTokens[Number(idx)] || '');
        return safe;
      };

      // =====================================================================