    // ==================== PWA INSTALLABILITY & DARK MODE (DISABLED IN REAL CBT MODE) ====================
    let deferredPwaPrompt = null;

    function getUserThemePref() {
      const t = localStorage.getItem('examforge_theme');
      return (t === 'dark' || t === 'soft') ? t : 'light';
    }

    function getUserAccentPref() {
      const a = localStorage.getItem('examforge_accent');
      return (a === 'teal' || a === 'charcoal') ? a : 'indigo';
    }

    function applyAccentTheme(accent) {
      const val = (accent === 'teal' || accent === 'charcoal') ? accent : 'indigo';
      localStorage.setItem('examforge_accent', val);
      document.documentElement.setAttribute('data-accent', val);
      document.querySelectorAll('[data-accent-pick]').forEach((btn) => {
        const active = btn.dataset.accentPick === val;
        btn.classList.toggle('is-active', active);
        if (btn.classList.contains('settings-accent-btn')) {
          btn.style.borderColor = active ? 'var(--fp-accent)' : '';
          btn.style.backgroundColor = active ? 'var(--fp-accent-soft)' : '';
        }
      });
    }

    function getUserDarkPref() {
      return getUserThemePref() === 'dark';
    }

    function isNtaInterfaceActive() {
      if (state.cbtActive && state.cbtActive.ntaMode) return true;
      const prefOpen = !document.getElementById('nta-preface-view')?.classList.contains('hidden');
      const actOpen = !document.getElementById('nta-active-view')?.classList.contains('hidden');
      return prefOpen || actOpen;
    }

    function syncThemeForActiveMode() {
      const pref = getUserThemePref();
      const activeTheme = isNtaInterfaceActive() ? 'light' : pref;
      const wantDark = activeTheme === 'dark';
      const wantSoft = activeTheme === 'soft';
      document.documentElement.classList.toggle('dark-mode', wantDark);
      document.documentElement.classList.toggle('dark', wantDark);
      document.documentElement.classList.toggle('soft-mode', wantSoft);
      document.documentElement.setAttribute('data-accent', isNtaInterfaceActive() ? 'indigo' : getUserAccentPref());
      if (isNtaInterfaceActive()) {
        // Authentic NTA Light Mode keeps crops un-inverted unless explicitly toggled inside CBT
        if (localStorage.getItem('fp_eye_saver_auto_dark') === '1') {
          document.documentElement.classList.remove('fp-eye-saver-crops');
        }
      } else if (wantDark && localStorage.getItem('fp_eye_saver_dark_manual_off') !== '1') {
        if (typeof window.applyEyeSaverState === 'function') {
          window.applyEyeSaverState(true, { autoDark: true });
        } else {
          document.documentElement.classList.add('fp-eye-saver-crops');
          try {
            localStorage.setItem('fp_eye_saver_crops', '1');
            localStorage.setItem('fp_eye_saver_auto_dark', '1');
          } catch {}
        }
      }
      if (document.body) document.body.classList.toggle('nta-active-body', isNtaInterfaceActive());
      const bgHex = wantDark ? '#090e1a' : (wantSoft ? '#dfe4ec' : '#f8fafc');
      const barHex = wantDark ? '#090e1a' : (wantSoft ? '#e7ebf2' : '#ffffff');
      const schemeVal = wantDark ? 'dark' : 'light';
      document.documentElement.style.colorScheme = schemeVal;
      document.documentElement.style.backgroundColor = bgHex;
      if (document.body) {
        document.body.style.colorScheme = schemeVal;
        document.body.style.backgroundColor = bgHex;
      }
      const oldScheme = document.getElementById('meta-color-scheme');
      if (oldScheme) oldScheme.remove();
      const freshScheme = document.createElement('meta');
      freshScheme.id = 'meta-color-scheme';
      freshScheme.name = 'color-scheme';
      freshScheme.content = schemeVal;
      document.head.appendChild(freshScheme);
      const oldMeta = document.getElementById('meta-theme-color');
      if (oldMeta) oldMeta.remove();
      const freshMeta = document.createElement('meta');
      freshMeta.id = 'meta-theme-color';
      freshMeta.name = 'theme-color';
      freshMeta.content = barHex;
      document.head.appendChild(freshMeta);
      const oldAppleBar = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (oldAppleBar) oldAppleBar.setAttribute('content', wantDark ? 'black-translucent' : 'default');
      if (typeof window._efRefreshPwaManifestColors === 'function') {
        try { window._efRefreshPwaManifestColors(bgHex, barHex); } catch {}
      }
      const icon = document.getElementById('theme-toggle-icon');
      const lbl = document.getElementById('theme-toggle-label');
      const btn = document.getElementById('theme-toggle-btn');
      if (pref === 'light') {
        if (icon) icon.setAttribute('data-lucide', 'sun');
        if (lbl) lbl.textContent = 'Light';
        if (btn) btn.title = 'Theme: Light — click for Soft (Eye-Care Grey)';
      } else if (pref === 'soft') {
        if (icon) icon.setAttribute('data-lucide', 'cloud');
        if (lbl) lbl.textContent = 'Soft';
        if (btn) btn.title = 'Theme: Soft Grey — click for Dark Mode';
      } else {
        if (icon) icon.setAttribute('data-lucide', 'moon');
        if (lbl) lbl.textContent = 'Dark';
        if (btn) btn.title = 'Theme: Dark — click for Light Mode';
      }
      if (window.lucide) lucide.createIcons();
    }

    function generatePwaIconDataUrl(size) {
      const c = document.createElement('canvas');
      c.width = size; c.height = size;
      const ctx = c.getContext('2d');
      const r = Math.round(size * 0.22);
      ctx.fillStyle = '#2563eb';
      ctx.beginPath();
      ctx.moveTo(r, 0); ctx.lineTo(size - r, 0); ctx.quadraticCurveTo(size, 0, size, r);
      ctx.lineTo(size, size - r); ctx.quadraticCurveTo(size, size, size - r, size);
      ctx.lineTo(r, size); ctx.quadraticCurveTo(0, size, 0, size - r);
      ctx.lineTo(0, r); ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.closePath(); ctx.fill();
      ctx.save();
      const s = size / 100;
      ctx.scale(s, s);
      const anvilPath = new Path2D('M10 42 C16 43 26 42 35 41 L35 35 L86 35 L86 41 C77 45 68 50 62 56 C59 62 61 70 72 79 L72 84 L57 84 C54 77 46 77 43 84 L26 84 L26 79 C37 70 39 62 37 55 C24 55 14 49 10 42 Z');
      const handlePath = new Path2D('M60 19 L67 19 L74 71 L67 71 Z');
      const headPath = new Path2D('M56 70 L84 68 L85 81 L57 83 Z');
      ctx.fillStyle = '#ffffff';
      ctx.fill(anvilPath);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = '#2563eb';
      ctx.stroke(handlePath);
      ctx.fill(handlePath);
      ctx.stroke(headPath);
      ctx.fill(headPath);
      ctx.restore();
      return c.toDataURL('image/png');
    }

    function initPwaAndTheme() {
      applyAccentTheme(getUserAccentPref());
      syncThemeForActiveMode();
      document.querySelectorAll('[data-accent-pick]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (isNtaInterfaceActive()) {
            showToast('Theme switching is disabled during Real CBT tests.', 'info');
            return;
          }
          const picked = btn.dataset.accentPick;
          applyAccentTheme(picked);
          syncThemeForActiveMode();
          const labels = { indigo: 'Deep Indigo', teal: 'Emerald Teal', charcoal: 'Charcoal & Amber' };
          showToast(`Accent theme: ${labels[picked] || picked}`, 'info');
        });
      });

      document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
        if (isNtaInterfaceActive()) {
          showToast('Theme switching is disabled during Real CBT tests.', 'info');
          return;
        }
        const cur = getUserThemePref();
        const next = cur === 'light' ? 'soft' : (cur === 'soft' ? 'dark' : 'light');
        localStorage.setItem('examforge_theme', next);
        if (next === 'dark') {
          if (localStorage.getItem('fp_eye_saver_dark_manual_off') !== '1') {
            if (typeof window.applyEyeSaverState === 'function') {
              window.applyEyeSaverState(true, { autoDark: true });
            } else {
              document.documentElement.classList.add('fp-eye-saver-crops');
              try {
                localStorage.setItem('fp_eye_saver_crops', '1');
                localStorage.setItem('fp_eye_saver_auto_dark', '1');
              } catch {}
            }
          }
        } else if (cur === 'dark') {
          if (localStorage.getItem('fp_eye_saver_auto_dark') === '1') {
            if (typeof window.applyEyeSaverState === 'function') {
              window.applyEyeSaverState(false, { autoDark: false });
            } else {
              document.documentElement.classList.remove('fp-eye-saver-crops');
              try {
                localStorage.setItem('fp_eye_saver_crops', '0');
                localStorage.removeItem('fp_eye_saver_auto_dark');
              } catch {}
            }
          }
        }
        syncThemeForActiveMode();
        const names = { light: 'Light Mode', soft: 'Soft Grey (Eye-Care)', dark: 'Dark Mode' };
        showToast(`Switched to ${names[next]}`, 'info');
      });

      // Attach dynamic Web App Manifest with 192x192 & 512x512 PNG icons
      try {
        const icon192 = generatePwaIconDataUrl(192);
        const icon512 = generatePwaIconDataUrl(512);
        const isHttp = window.location.protocol.startsWith('http');
        const absStart = isHttp ? (window.location.origin + window.location.pathname) : './';
        const absScope = isHttp ? (window.location.origin + '/') : './';
        const manifest = {
          id: absScope,
          name: 'ForgePrep — PDF2CBT Studio',
          short_name: 'ForgePrep',
          description: 'Offline PDF-to-CBT studio, Question Bank, Mock Tests, Real CBT Mode & Analytics.',
          start_url: absStart,
          scope: absScope,
          display: 'standalone',
          background_color: getUserThemePref() === 'dark' ? '#090e1a' : (getUserThemePref() === 'soft' ? '#dfe4ec' : '#f8fafc'),
          theme_color: getUserThemePref() === 'dark' ? '#090e1a' : (getUserThemePref() === 'soft' ? '#e7ebf2' : '#ffffff'),
          icons: [
            { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
          ]
        };
        const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
        const link = document.createElement('link');
        link.id = 'pwa-dynamic-manifest';
        link.rel = 'manifest';
        link.href = URL.createObjectURL(blob);
        document.head.appendChild(link);
        window._efRefreshPwaManifestColors = (newBg, newTheme) => {
          try {
            const updated = { ...manifest, background_color: newBg, theme_color: newTheme };
            const prev = document.getElementById('pwa-dynamic-manifest');
            if (prev?.href?.startsWith('blob:')) URL.revokeObjectURL(prev.href);
            if (prev) prev.href = URL.createObjectURL(new Blob([JSON.stringify(updated)], { type: 'application/manifest+json' }));
          } catch {}
        };
        const appleIcon = document.createElement('link');
        appleIcon.rel = 'apple-touch-icon';
        appleIcon.href = icon192;
        document.head.appendChild(appleIcon);
      } catch (e) { console.warn('Manifest init skipped:', e); }

      // Register real ./sw.js Service Worker for full offline PWA support (browsers reject blob: SW URLs)
      const updateNetStatusBadge = () => {
        const el = document.getElementById('db-status-text');
        if (!el) return;
        const base = storageMode === 'indexeddb' ? 'IndexedDB Active' : 'Local Storage';
        el.textContent = navigator.onLine ? base : `${base} (Offline)`;
      };
      const CURRENT_APP_VERSION = 'v3.3.55';
      let _updateCheckInFlight = false;
      const checkForAppUpdate = async (silent = true) => {
        if (!navigator.onLine || _updateCheckInFlight) return;
        if (!window.location.protocol.startsWith('http')) return;
        _updateCheckInFlight = true;
        try {
          if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration('./');
            if (reg) {
              reg.update().catch(() => {});
              if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              if (reg.active) reg.active.postMessage({ type: 'REFRESH_APP_SHELL' });
            }
          }
          const res = await fetch(window.location.pathname || './', { cache: 'no-store' });
          if (res && res.ok) {
            const htmlText = await res.text();
            const m = htmlText.match(/>(v\d+\.\d+)<\/span>/);
            const remoteVer = m ? m[1] : '';
            // Always refresh Cache Storage directly so offline reloads never revert to an older version
            if ('caches' in window) {
              try {
                const keys = await caches.keys();
                const efKeys = keys.filter((k) => k.startsWith('examforge-'));
                for (const k of efKeys) {
                  const c = await caches.open(k);
                  const freshRes = new Response(htmlText, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
                  await Promise.allSettled([
                    c.put('./', freshRes.clone()),
                    c.put('./index.html', freshRes.clone()),
                    c.put(window.location.href, freshRes.clone())
                  ]);
                }
              } catch {}
            }
            if (remoteVer && remoteVer !== CURRENT_APP_VERSION) {
              const lastAttempt = sessionStorage.getItem('examforge_updating_to');
              if (lastAttempt !== remoteVer) {
                sessionStorage.setItem('examforge_updating_to', remoteVer);
                showToast(`Updating ForgePrep to ${remoteVer}...`, 'info');
                setTimeout(() => window.location.reload(), 900);
              }
            }
          }
        } catch {} finally {
          _updateCheckInFlight = false;
        }
      };

      window.addEventListener('online', () => {
        updateNetStatusBadge();
        syncPwaInstallButtonState();
        showToast('Back online — checking for updates...', 'info');
        checkForAppUpdate(false);
      });
      window.addEventListener('offline', () => {
        updateNetStatusBadge();
        syncPwaInstallButtonState();
        showToast('You are offline — ForgePrep is running locally from cache', 'info');
      });
      updateNetStatusBadge();

      if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
        const hadSwController = Boolean(navigator.serviceWorker.controller);
        let _reloadingForSw = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          // Only reload on genuine SW upgrades — never reload a user's first visit on initial claim()
          if (!hadSwController || _reloadingForSw) return;
          _reloadingForSw = true;
          window.location.reload();
        });
        navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                nw.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
          if (reg.active) {
            const el = document.getElementById('db-status-text');
            if (el && !navigator.onLine) el.textContent = 'Offline Ready • Local DB';
          }
          checkForAppUpdate(true);
        }).catch(() => {});
      }



      window.addEventListener('appinstalled', () => {
        deferredPwaPrompt = null;
        try { localStorage.setItem('examforge_pwa_installed', '1'); } catch {}
        syncPwaInstallButtonState();
        showToast('ForgePrep installed as an app!');
      });

      if (navigator.getInstalledRelatedApps) {
        navigator.getInstalledRelatedApps().then((apps) => {
          if (Array.isArray(apps) && apps.length > 0) {
            try { localStorage.setItem('examforge_pwa_installed', '1'); } catch {}
            syncPwaInstallButtonState();
          }
        }).catch(() => {});
      }
      syncPwaInstallButtonState();

      const closePwaModal = () => document.getElementById('pwa-install-modal')?.classList.add('hidden');
      document.getElementById('pwa-modal-x')?.addEventListener('click', closePwaModal);
      document.getElementById('pwa-modal-close')?.addEventListener('click', closePwaModal);

      document.getElementById('pwa-install-btn')?.addEventListener('click', async () => {
        const btn = document.getElementById('pwa-install-btn');
        if (btn?.dataset.pwaMode === 'open') {
          const modal = document.getElementById('pwa-install-modal');
          const titleEl = modal?.querySelector('h3');
          const hintEl = document.getElementById('pwa-modal-hint');
          if (titleEl) titleEl.textContent = 'ForgePrep App Installed';
          if (hintEl) hintEl.innerHTML = 'ForgePrep is already installed on your device. Click the <strong>Open in ForgePrep</strong> icon in your browser address bar or launch it from your desktop / home screen.';
          modal?.classList.remove('hidden');
          if (window.lucide) lucide.createIcons();
          return;
        }
        if (deferredPwaPrompt) {
          deferredPwaPrompt.prompt();
          const { outcome } = await deferredPwaPrompt.userChoice;
          deferredPwaPrompt = null;
          if (outcome === 'accepted') {
            try { localStorage.setItem('examforge_pwa_installed', '1'); } catch {}
            syncPwaInstallButtonState();
            showToast('Installing ForgePrep...');
          }
          return;
        }
        const modal = document.getElementById('pwa-install-modal');
        const titleEl = modal?.querySelector('h3');
        const hintEl = document.getElementById('pwa-modal-hint');
        if (titleEl) titleEl.textContent = 'Install ForgePrep as App';
        if (hintEl) hintEl.innerHTML = 'To install it like a native app, open your browser menu (⋮ or Share) and choose <strong>Install ForgePrep</strong> or <strong>Add to Home Screen</strong>.';
        modal?.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
      });
    }

    function syncPwaInstallButtonState() {
      const btn = document.getElementById('pwa-install-btn');
      if (!btn) return;
      const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      if (isStandalone) {
        try { localStorage.setItem('examforge_pwa_installed', '1'); } catch {}
        btn.classList.add('hidden');
        return;
      }
      if (navigator.onLine === false) {
        btn.classList.add('hidden');
        return;
      }
      let isInstalled = false;
      try { isInstalled = localStorage.getItem('examforge_pwa_installed') === '1'; } catch {}
      if (isInstalled && !deferredPwaPrompt) {
        btn.classList.add('hidden');
        return;
      }
      btn.classList.remove('hidden');
      btn.dataset.pwaMode = 'install';
      btn.title = 'Install ForgePrep as an App (PWA)';
      btn.innerHTML = '<i data-lucide="download" class="w-4 h-4 shrink-0"></i><span class="sidebar-label truncate">Install App</span>';
      btn.className = 'w-full px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-2xs transition' + (deferredPwaPrompt ? ' ring-2 ring-blue-400' : '');
      if (window.lucide) lucide.createIcons();
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPwaPrompt = e;
      try { localStorage.removeItem('examforge_pwa_installed'); } catch {}
      syncPwaInstallButtonState();
    });
    window.addEventListener('storage', (e) => {
      if (e.key === 'examforge_pwa_installed') syncPwaInstallButtonState();
    });
    window.addEventListener('focus', () => syncPwaInstallButtonState());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncPwaInstallButtonState();
    });

    window.addEventListener('DOMContentLoaded', async () => {
      if (window.pdfjsLib && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      initPwaAndTheme();
      wireEvents();
      initStudioEnhancements();
      try { updateJeeCountdownUI(); } catch {}
      if (window.lucide) lucide.createIcons();
      requestAnimationFrame(() => document.documentElement.classList.remove('fp-booting'));
      let initialTab = 'home';
      try {
        const hashTab = (window.location.hash || '').replace(/^#/, '').trim();
        const savedTab = sessionStorage.getItem('forgeprep_last_tab') || '';
        if (RESTORABLE_TABS.includes(hashTab)) initialTab = hashTab;
        else if (RESTORABLE_TABS.includes(savedTab)) initialTab = savedTab;
        const savedBankSub = sessionStorage.getItem('forgeprep_bank_subtab') || '';
        if (['subjects', 'books', 'all', 'custom'].includes(savedBankSub)) state.bankSubtab = savedBankSub;
      } catch {}
      const refreshActiveView = () => {
        if (state.activeTab === 'home') renderHomeDashboard?.();
        else if (state.activeTab === 'bank') renderBank();
        else if (state.activeTab === 'tests') renderTestsHub();
        else if (state.activeTab === 'bookmarks') renderBookmarksHub?.();
        else if (state.activeTab === 'analytics') renderAnalytics?.();
        if (window.lucide) lucide.createIcons();
      };
      await initDatabase(refreshActiveView);
      let restoredDeepView = false;
      try {
        if (initialTab === 'practice') {
          const rawPrac = JSON.parse(sessionStorage.getItem('forgeprep_active_practice_v1') || 'null');
          if (rawPrac && Array.isArray(rawPrac.ids) && rawPrac.ids.length > 0) {
            const qById = new Map((state.questions || []).map((q) => [q.id, q]));
            const restoredList = rawPrac.ids.map((id) => qById.get(id)).filter(Boolean);
            if (restoredList.length > 0) {
              const safeIdx = Math.max(0, Math.min(restoredList.length - 1, Number(rawPrac.index || 0)));
              if (typeof hydrateQuestionsBatch === 'function') {
                const targetIds = restoredList.slice(Math.max(0, safeIdx - 1), safeIdx + 3).map((q) => q.id);
                await hydrateQuestionsBatch(targetIds);
              }
              startPracticeWithList(restoredList, rawPrac.title || 'Practice Session', false, safeIdx, null, rawPrac.elapsedByQId || null);
              restoredDeepView = true;
            }
          }
          if (!restoredDeepView) initialTab = 'bank';
        } else if (initialTab === 'cbt') {
          const resId = sessionStorage.getItem('forgeprep_active_result_id') || '';
          if (resId) {
            const rec = (state.tests || []).find((r) => String(r.id) === String(resId));
            if (rec) {
              doSwitchTab('cbt');
              showCbtResult(rec);
              restoredDeepView = true;
            }
          }
        }
      } catch {}
      if (!restoredDeepView) doSwitchTab(initialTab);
      if (window.lucide) lucide.createIcons();
    });

    // ==================== WEB AUDIO SOUNDS, PRACTICE SETTINGS & BOOKMARK GROUPS ====================
    let _efAudioCtx = null;
    function getEfAudioCtx() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!_efAudioCtx) _efAudioCtx = new AC();
      if (_efAudioCtx.state === 'suspended') _efAudioCtx.resume().catch(() => {});
      return _efAudioCtx;
    }

    function getPracticeSettings() {
      const defaults = { playSounds: true, soundVolume: 0.85, hideCorrectOnWrong: true, solutionMode: false };
      try {
        const raw = JSON.parse(localStorage.getItem('examforge_practice_settings') || '{}');
        return { ...defaults, ...(raw && typeof raw === 'object' ? raw : {}) };
      } catch {
        return defaults;
      }
    }

    function savePracticeSettings(settings) {
      localStorage.setItem('examforge_practice_settings', JSON.stringify(settings));
    }

    async function playExamForgeSound(type) {
      try {
        const ps = getPracticeSettings();
        if (!ps.playSounds) return;
        const vol = Math.max(0, Math.min(1, typeof ps.soundVolume === 'number' ? ps.soundVolume : 0.85));
        if (vol <= 0.01) return;

        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!_efAudioCtx) _efAudioCtx = new AC();
        if (_efAudioCtx.state === 'suspended') {
          await _efAudioCtx.resume().catch(() => {});
        }
        const ctx = _efAudioCtx;
        const now = ctx.currentTime + 0.01;

        const scheduleTone = (wave, freqStart, freqEnd, offset, dur, peakGain) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freqStart, now + offset);
          if (freqEnd && freqEnd !== freqStart) {
            osc.frequency.exponentialRampToValueAtTime(freqEnd, now + offset + dur);
          }
          const g = Math.min(0.9, peakGain * vol);
          gain.gain.setValueAtTime(0.0001, now + offset);
          gain.gain.exponentialRampToValueAtTime(g, now + offset + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + offset);
          osc.stop(now + offset + dur + 0.03);
        };

        if (type === 'correct') {
          // Crisp, bright two-note ascending chime (C5 -> G5 + shimmer)
          scheduleTone('triangle', 523.25, 523.25, 0, 0.16, 0.42);
          scheduleTone('triangle', 783.99, 783.99, 0.09, 0.28, 0.48);
          scheduleTone('sine', 1046.5, 1046.5, 0.10, 0.22, 0.22);
        } else if (type === 'incorrect') {
          // Crisp, unmistakable descending double-tap (E4 -> B3 with triangle body)
          scheduleTone('triangle', 349.23, 311.13, 0, 0.13, 0.44);
          scheduleTone('triangle', 261.63, 220.00, 0.12, 0.22, 0.48);
        } else if (type === 'pdf_done') {
          // Clear resonant completion bell (C6 -> E6 -> G6)
          scheduleTone('sine', 1046.5, 1046.5, 0, 0.72, 0.42);
          scheduleTone('sine', 1318.5, 1318.5, 0.11, 0.72, 0.38);
          scheduleTone('sine', 1567.98, 1567.98, 0.22, 0.85, 0.45);
        }
      } catch (e) {}
    }

    function syncSettingsApiKeyUI() {
      const persisted = (localStorage.getItem('examforge_gemini_key') || '').trim();
      const existing = (document.getElementById('ai-api-key')?.value || state.savedGeminiApiKey || persisted || '').trim();
      const inp = document.getElementById('settings-api-key-input');
      const badge = document.getElementById('settings-api-status-badge');
      if (inp && inp.value.trim() !== existing) inp.value = existing;
      if (badge) {
        if (persisted) {
          badge.textContent = 'Saved Locally ✓';
          badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600';
        } else if (existing) {
          badge.textContent = 'Session Only';
          badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700';
        } else {
          badge.textContent = 'Not Set';
          badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-600';
        }
      }
    }

    function openPracticeSettingsModal() {
      const s = getPracticeSettings();
      const sSounds = document.getElementById('ps-toggle-sounds');
      const sHide = document.getElementById('ps-toggle-hide-correct');
      const sSol = document.getElementById('ps-toggle-solution-mode');
      const sHard = document.getElementById('ps-toggle-hard-mode');
      const sVol = document.getElementById('ps-volume-slider');
      const sVolLbl = document.getElementById('ps-volume-label');
      const pct = Math.round((typeof s.soundVolume === 'number' ? s.soundVolume : 0.85) * 100);
      if (sSounds) sSounds.checked = !!s.playSounds;
      if (sHide) sHide.checked = !!s.hideCorrectOnWrong;
      if (sSol) sSol.checked = !!s.solutionMode;
      if (sHard) sHard.checked = isHardModeEnabled();
      const sTabSw = document.getElementById('ps-toggle-tab-switch');
      if (sTabSw) sTabSw.checked = isTabSwitchDetectionEnabled();
      if (typeof syncPdfRenderQualityUI === 'function') syncPdfRenderQualityUI();
      if (sVol) { sVol.value = pct; sVol.disabled = !s.playSounds; }
      if (sVolLbl) sVolLbl.textContent = `${pct}%`;
      syncSettingsApiKeyUI();
      document.getElementById('practice-settings-modal')?.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
      if (typeof window.refreshStorageBreakdownUI === 'function') window.refreshStorageBreakdownUI();
    }

    (function wirePracticeSettingsModal() {
      document.getElementById('practice-settings-btn')?.addEventListener('click', openPracticeSettingsModal);
      document.getElementById('sidebar-settings-btn')?.addEventListener('click', () => {
        closeMobileSidebar();
        openPracticeSettingsModal();
      });
      document.getElementById('settings-api-key-eye')?.addEventListener('click', () => {
        const inp = document.getElementById('settings-api-key-input');
        if (!inp) return;
        inp.classList.toggle('fp-mask-key');
      });
      document.getElementById('settings-api-key-save')?.addEventListener('click', async () => {
        const val = (document.getElementById('settings-api-key-input')?.value || '').trim();
        if (!val) { showToast('Paste a Gemini API key first.', 'info'); return; }
        await persistApiKey(val, { force: true });
        state.savedGeminiApiKey = val;
        const aiInp = document.getElementById('ai-api-key');
        if (aiInp) aiInp.value = val;
        syncSettingsApiKeyUI();
        if (typeof fetchAvailableGeminiModels === 'function') fetchAvailableGeminiModels(true);
        showToast('Gemini API key saved locally on this device only!');
      });
      document.getElementById('settings-api-key-clear')?.addEventListener('click', async () => {
        try { localStorage.removeItem('examforge_gemini_key'); } catch {}
        try { await idbPut('meta', { key: 'gemini_api_key', value: '' }); } catch {}
        state.savedGeminiApiKey = '';
        const aiInp = document.getElementById('ai-api-key');
        if (aiInp) aiInp.value = '';
        const sInp = document.getElementById('settings-api-key-input');
        if (sInp) sInp.value = '';
        document.getElementById('ai-key-saved-badge')?.classList.add('hidden');
        syncSettingsApiKeyUI();
        showToast('API key cleared', 'info');
      });
      const closeModal = () => document.getElementById('practice-settings-modal')?.classList.add('hidden');
      // Local OCR Companion Settings wiring
      (() => {
        const ocrToggle = document.getElementById('ps-toggle-local-ocr');
        const ocrUrlInp = document.getElementById('ps-local-ocr-url');
        const ocrTestBtn = document.getElementById('ps-test-local-ocr-btn');
        const ocrStatusEl = document.getElementById('ps-local-ocr-status');
        const cfg = getLocalOcrSettings();
        if (ocrToggle) {
          ocrToggle.checked = cfg.enabled;
          ocrToggle.addEventListener('change', () => {
            localStorage.setItem('forgeprep_local_ocr_enabled', ocrToggle.checked ? 'true' : 'false');
          });
        }
        if (ocrUrlInp) {
          ocrUrlInp.value = cfg.url;
          ocrUrlInp.addEventListener('change', () => {
            const clean = (ocrUrlInp.value || '').trim().replace(/\/+$/, '') || 'http://127.0.0.1:8765';
            ocrUrlInp.value = clean;
            localStorage.setItem('forgeprep_local_ocr_url', clean);
          });
        }
        ocrTestBtn?.addEventListener('click', async () => {
          const cleanUrl = (ocrUrlInp?.value || '').trim().replace(/\/+$/, '') || 'http://127.0.0.1:8765';
          localStorage.setItem('forgeprep_local_ocr_url', cleanUrl);
          if (ocrStatusEl) {
            ocrStatusEl.className = 'text-[11px] font-medium text-violet-700';
            ocrStatusEl.textContent = 'Testing connection to Local OCR Companion...';
          }
          const h = await checkLocalOcrHealth(cleanUrl);
          if (ocrStatusEl) {
            if (h.ok) {
              ocrStatusEl.className = 'text-[11px] font-semibold text-emerald-700';
              ocrStatusEl.textContent = `✓ Connected! Engine: ${h.engine || 'ocrmypdf'} (${h.jobs || '?'} CPU cores) — Ready for scanned PDFs.`;
              if (ocrToggle && !ocrToggle.checked) {
                ocrToggle.checked = true;
                localStorage.setItem('forgeprep_local_ocr_enabled', 'true');
              }
            } else {
              ocrStatusEl.className = 'text-[11px] font-semibold text-rose-700';
              ocrStatusEl.textContent = `✕ Not reachable (${h.error || 'offline'}). Start start_ocr_companion.bat on your laptop and try again.`;
            }
          }
        });

      // Illustrated Gemini API Key Setup Guide modal wiring
      const geminiKeyGuideModal = document.getElementById('gemini-key-guide-modal');
      const openGeminiKeyGuide = () => {
        if (geminiKeyGuideModal) geminiKeyGuideModal.classList.remove('hidden');
      };
      const closeGeminiKeyGuide = () => {
        if (geminiKeyGuideModal) geminiKeyGuideModal.classList.add('hidden');
      };
      document.querySelectorAll('[data-open-gemini-key-guide]').forEach((btn) => {
        btn.addEventListener('click', (e) => { e.preventDefault(); openGeminiKeyGuide(); });
      });
      document.getElementById('gemini-key-guide-close')?.addEventListener('click', closeGeminiKeyGuide);
      document.getElementById('gemini-key-guide-done')?.addEventListener('click', () => {
        closeGeminiKeyGuide();
        const aiModal = document.getElementById('ai-extract-modal');
        if (aiModal && !aiModal.classList.contains('hidden')) {
          document.getElementById('ai-api-key')?.focus();
        }
      });
      geminiKeyGuideModal?.addEventListener('click', (e) => {
        if (e.target === geminiKeyGuideModal) closeGeminiKeyGuide();
      });

        // Illustrated Local OCR Setup Guide modal wiring
        const guideModal = document.getElementById('local-ocr-guide-modal');
        const openGuide = () => { guideModal?.classList.remove('hidden'); };
        const closeGuide = () => { guideModal?.classList.add('hidden'); };
        document.getElementById('ps-open-ocr-guide-btn')?.addEventListener('click', openGuide);
        document.getElementById('bq-open-ocr-guide-btn')?.addEventListener('click', openGuide);
        document.getElementById('local-ocr-guide-close')?.addEventListener('click', closeGuide);
        document.getElementById('local-ocr-guide-done')?.addEventListener('click', closeGuide);
        guideModal?.addEventListener('click', (e) => { if (e.target === guideModal) closeGuide(); });

        guideModal?.querySelectorAll('[data-copy-cmd]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const cmd = btn.getAttribute('data-copy-cmd') || '';
            try {
              await navigator.clipboard.writeText(cmd);
              const prev = btn.textContent;
              btn.textContent = 'Copied ✓';
              setTimeout(() => { btn.textContent = prev; }, 1400);
            } catch {
              showToast('Copy failed — select and copy the command manually.', 'info');
            }
          });
        });

        const triggerTextDownload = (filename, content) => {
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 2000);
          showToast(`Downloaded ${filename}!`);
        };

        const LOCAL_OCR_PY_CONTENT = "#!/usr/bin/env python3\n\"\"\"\nForgePrep Local OCR Companion v1.3\nRuns locally on http://127.0.0.1:8765 so ForgePrep (even when hosted on HTTPS Vercel)\ncan convert image-only / scanned PDFs into fast, searchable text-layer PDFs using\nyour laptop's multi-core CPU via OCRmyPDF + Tesseract (100% offline, zero AI cost).\n\nv1.3:\n- Async Job API (/ocr/start, /ocr/status/<id>, /ocr/result/<id>) so large PDFs taking\n  2+ minutes NEVER trigger browser idle-socket timeouts (WinError 10053).\n- Uses --output-type pdf and auto-repairs malformed /FlateDecode PDFs via pypdfium2 + img2pdf.\n\"\"\"\n\nimport io\nimport json\nimport os\nimport shutil\nimport subprocess\nimport sys\nimport tempfile\nimport threading\nimport time\nimport urllib.parse\nimport uuid\nfrom http.server import BaseHTTPRequestHandler, ThreadingHTTPServer\nfrom pathlib import Path\n\nHOST = os.environ.get(\"FORGEPREP_OCR_HOST\", \"127.0.0.1\")\nPORT = int(os.environ.get(\"FORGEPREP_OCR_PORT\", \"8765\"))\nCPU_JOBS = max(1, min(os.cpu_count() or 2, int(os.environ.get(\"FORGEPREP_OCR_JOBS\", str(max(1, (os.cpu_count() or 2) - 1))))))\nOCR_LANG = os.environ.get(\"FORGEPREP_OCR_LANG\", \"eng\")\n\n# Automatically add standard Windows Tesseract install path if not yet on PATH\nfor _tess_dir in (r\"C:\\Program Files\\Tesseract-OCR\", r\"C:\\Program Files (x86)\\Tesseract-OCR\"):\n    if os.path.isdir(_tess_dir) and _tess_dir.lower() not in os.environ.get(\"PATH\", \"\").lower():\n        os.environ[\"PATH\"] = os.environ.get(\"PATH\", \"\") + os.pathsep + _tess_dir\n\n\ndef _probe_engine():\n    ocrmypdf_bin = shutil.which(\"ocrmypdf\")\n    tesseract_bin = shutil.which(\"tesseract\")\n    py_ocrmypdf = False\n    if not ocrmypdf_bin:\n        try:\n            r = subprocess.run([sys.executable, \"-m\", \"ocrmypdf\", \"--version\"], capture_output=True, text=True, timeout=15)\n            py_ocrmypdf = r.returncode == 0\n        except Exception:\n            py_ocrmypdf = False\n    has_ocr = bool(ocrmypdf_bin or py_ocrmypdf)\n    return {\n        \"ok\": has_ocr and bool(tesseract_bin),\n        \"version\": \"1.3\",\n        \"async_jobs\": True,\n        \"engine\": \"ocrmypdf\" if has_ocr else \"missing\",\n        \"ocrmypdf\": has_ocr,\n        \"ocrmypdf_cmd\": [ocrmypdf_bin] if ocrmypdf_bin else ([sys.executable, \"-m\", \"ocrmypdf\"] if py_ocrmypdf else []),\n        \"tesseract\": bool(tesseract_bin),\n        \"jobs\": CPU_JOBS,\n        \"lang\": OCR_LANG,\n    }\n\n\nCACHED_ENGINE = None\n\n\ndef detect_engine(force=False):\n    global CACHED_ENGINE\n    if CACHED_ENGINE is None or force:\n        CACHED_ENGINE = _probe_engine()\n    return dict(CACHED_ENGINE)\n\n\ndef _rebuild_clean_pdf_with_pypdfium2(src_pdf: Path, dst_pdf: Path) -> bool:\n    \"\"\"Re-renders a malformed/broken PDF into a clean image PDF via pypdfium2 + img2pdf.\"\"\"\n    try:\n        import img2pdf\n        import pypdfium2 as pdfium\n    except Exception:\n        return False\n    try:\n        doc = pdfium.PdfDocument(str(src_pdf))\n        page_jpegs = []\n        for idx in range(len(doc)):\n            page = doc[idx]\n            bitmap = page.render(scale=2.2)\n            pil_img = bitmap.to_pil().convert(\"RGB\")\n            buf = io.BytesIO()\n            pil_img.save(buf, format=\"JPEG\", quality=88)\n            page_jpegs.append(buf.getvalue())\n            page.close()\n        doc.close()\n        if not page_jpegs:\n            return False\n        dst_pdf.write_bytes(img2pdf.convert(page_jpegs))\n        return True\n    except Exception as exc:\n        print(f\"[OCR] Rebuild fallback error: {exc}\", flush=True)\n        return False\n\n\ndef _run_ocrmypdf_cmd(base_cmd, in_pdf: Path, out_pdf: Path):\n    cmd = base_cmd + [\n        \"--output-type\", \"pdf\",\n        \"--skip-text\",\n        \"--deskew\",\n        \"--rotate-pages\",\n        \"--optimize\", \"0\",\n        \"--jobs\", str(CPU_JOBS),\n        \"-l\", OCR_LANG,\n        str(in_pdf),\n        str(out_pdf),\n    ]\n    return subprocess.run(cmd, capture_output=True, text=True, timeout=1800)\n\n\ndef _process_pdf_bytes(pdf_bytes: bytes, fname: str, info: dict, status_cb=None):\n    t0 = time.time()\n    print(f\"[OCR] Received '{fname}' ({len(pdf_bytes) / (1024 * 1024):.2f} MB) \u2014 running OCRmyPDF ({CPU_JOBS} cores)...\", flush=True)\n    with tempfile.TemporaryDirectory(prefix=\"forgeprep_ocr_\") as tmpdir:\n        in_pdf = Path(tmpdir) / \"input.pdf\"\n        out_pdf = Path(tmpdir) / \"output.pdf\"\n        in_pdf.write_bytes(pdf_bytes)\n\n        if status_cb:\n            status_cb(f\"Running OCRmyPDF ({CPU_JOBS} cores)...\")\n        proc = _run_ocrmypdf_cmd(info[\"ocrmypdf_cmd\"], in_pdf, out_pdf)\n\n        if proc.returncode not in (0, 6) or not out_pdf.exists():\n            rebuilt_pdf = Path(tmpdir) / \"rebuilt.pdf\"\n            print(f\"[OCR] Malformed PDF streams in '{fname}' \u2014 auto-repairing via pypdfium2 and retrying...\", flush=True)\n            if status_cb:\n                status_cb(\"Auto-repairing malformed PDF streams & running OCR...\")\n            if _rebuild_clean_pdf_with_pypdfium2(in_pdf, rebuilt_pdf):\n                if out_pdf.exists():\n                    out_pdf.unlink()\n                proc = _run_ocrmypdf_cmd(info[\"ocrmypdf_cmd\"], rebuilt_pdf, out_pdf)\n\n        if proc.returncode not in (0, 6) or not out_pdf.exists():\n            err_tail = (proc.stderr or proc.stdout or \"Unknown OCRmyPDF error\").strip().splitlines()[-4:]\n            msg = \" | \".join(err_tail)\n            print(f\"[OCR] Failed for '{fname}': {msg}\", flush=True)\n            return None, 0.0, msg\n\n        out_bytes = out_pdf.read_bytes()\n        elapsed = time.time() - t0\n        print(f\"[OCR] Done '{fname}' in {elapsed:.1f}s ({len(out_bytes) / (1024 * 1024):.2f} MB)\", flush=True)\n        return out_bytes, elapsed, \"\"\n\n\n# In-memory async job store (cleaned up after retrieval or 20 min TTL)\nJOBS_LOCK = threading.Lock()\nJOBS = {}\nOCR_SEMAPHORE = threading.Semaphore(1)  # Serialize heavy multi-core OCR jobs so CPU doesn't thrash\n\n\ndef _cleanup_old_jobs():\n    now = time.time()\n    with JOBS_LOCK:\n        stale = [jid for jid, j in JOBS.items() if now - j.get(\"updated_at\", now) > 1200]\n        for jid in stale:\n            JOBS.pop(jid, None)\n\n\ndef _run_async_job(job_id: str, pdf_bytes: bytes, fname: str, info: dict):\n    def set_stage(msg):\n        with JOBS_LOCK:\n            if job_id in JOBS:\n                JOBS[job_id][\"stage\"] = msg\n                JOBS[job_id][\"updated_at\"] = time.time()\n\n    try:\n        with OCR_SEMAPHORE:\n            out_bytes, elapsed, err = _process_pdf_bytes(pdf_bytes, fname, info, status_cb=set_stage)\n        with JOBS_LOCK:\n            if job_id in JOBS:\n                if out_bytes is not None:\n                    JOBS[job_id][\"status\"] = \"done\"\n                    JOBS[job_id][\"result_bytes\"] = out_bytes\n                    JOBS[job_id][\"duration_sec\"] = round(elapsed, 1)\n                    JOBS[job_id][\"stage\"] = f\"Done in {elapsed:.1f}s\"\n                else:\n                    JOBS[job_id][\"status\"] = \"error\"\n                    JOBS[job_id][\"error\"] = err or \"OCRmyPDF failed\"\n                JOBS[job_id][\"updated_at\"] = time.time()\n    except Exception as exc:\n        with JOBS_LOCK:\n            if job_id in JOBS:\n                JOBS[job_id][\"status\"] = \"error\"\n                JOBS[job_id][\"error\"] = str(exc)\n                JOBS[job_id][\"updated_at\"] = time.time()\n\n\nclass OCRCompanionHandler(BaseHTTPRequestHandler):\n    protocol_version = \"HTTP/1.1\"\n\n    def _send_cors_headers(self):\n        origin = self.headers.get(\"Origin\") or \"*\"\n        self.send_header(\"Access-Control-Allow-Origin\", origin)\n        self.send_header(\"Vary\", \"Origin\")\n        self.send_header(\"Access-Control-Allow-Methods\", \"GET, POST, OPTIONS\")\n        self.send_header(\"Access-Control-Allow-Headers\", \"Content-Type, X-Filename\")\n        self.send_header(\"Access-Control-Allow-Private-Network\", \"true\")\n        self.send_header(\"Access-Control-Expose-Headers\", \"X-OCR-Duration-Sec, X-OCR-Engine\")\n\n    def _send_json(self, code, payload):\n        body = json.dumps(payload).encode(\"utf-8\")\n        try:\n            self.send_response(code)\n            self._send_cors_headers()\n            self.send_header(\"Content-Type\", \"application/json; charset=utf-8\")\n            self.send_header(\"Content-Length\", str(len(body)))\n            self.end_headers()\n            self.wfile.write(body)\n        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):\n            pass\n\n    def _send_pdf(self, pdf_bytes: bytes, elapsed: float):\n        try:\n            self.send_response(200)\n            self._send_cors_headers()\n            self.send_header(\"Content-Type\", \"application/pdf\")\n            self.send_header(\"Content-Length\", str(len(pdf_bytes)))\n            self.send_header(\"X-OCR-Duration-Sec\", f\"{elapsed:.1f}\")\n            self.send_header(\"X-OCR-Engine\", \"ocrmypdf\")\n            self.end_headers()\n            self.wfile.write(pdf_bytes)\n        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):\n            print(\"[OCR] Client disconnected before PDF transfer finished.\", flush=True)\n\n    def do_OPTIONS(self):\n        try:\n            self.send_response(204)\n            self._send_cors_headers()\n            self.send_header(\"Content-Length\", \"0\")\n            self.end_headers()\n        except (ConnectionAbortedError, BrokenPipeError, ConnectionResetError):\n            pass\n\n    def do_GET(self):\n        path = self.path.rstrip(\"/\")\n        if path in (\"\", \"/health\"):\n            info = detect_engine()\n            info.pop(\"ocrmypdf_cmd\", None)\n            self._send_json(200, info)\n            return\n\n        if path.startswith(\"/ocr/status/\"):\n            job_id = path.split(\"/ocr/status/\", 1)[1]\n            with JOBS_LOCK:\n                j = JOBS.get(job_id)\n                if not j:\n                    self._send_json(404, {\"ok\": False, \"error\": \"Job not found\"})\n                    return\n                elapsed = round(time.time() - j[\"started_at\"], 1)\n                self._send_json(200, {\n                    \"ok\": True,\n                    \"job_id\": job_id,\n                    \"status\": j[\"status\"],\n                    \"stage\": j.get(\"stage\", \"\"),\n                    \"elapsed_sec\": elapsed,\n                    \"duration_sec\": j.get(\"duration_sec\", 0),\n                    \"error\": j.get(\"error\", \"\"),\n                })\n            return\n\n        if path.startswith(\"/ocr/result/\"):\n            job_id = path.split(\"/ocr/result/\", 1)[1]\n            with JOBS_LOCK:\n                j = JOBS.get(job_id)\n                if not j or j.get(\"status\") != \"done\" or not j.get(\"result_bytes\"):\n                    self._send_json(404, {\"ok\": False, \"error\": \"Result not ready or expired\"})\n                    return\n                out_bytes = j[\"result_bytes\"]\n                dur = j.get(\"duration_sec\", 0.0)\n                JOBS.pop(job_id, None)\n            self._send_pdf(out_bytes, dur)\n            return\n\n        self._send_json(404, {\"ok\": False, \"error\": \"Not found\"})\n\n    def do_POST(self):\n        path = self.path.rstrip(\"/\")\n        if path not in (\"/ocr\", \"/ocr/start\"):\n            self._send_json(404, {\"ok\": False, \"error\": \"Use POST /ocr/start or POST /ocr\"})\n            return\n\n        info = detect_engine()\n        if not info[\"ok\"]:\n            missing = []\n            if not info[\"ocrmypdf\"]:\n                missing.append(\"ocrmypdf (python -m pip install ocrmypdf)\")\n            if not info[\"tesseract\"]:\n                missing.append(\"Tesseract OCR (winget install UB-Mannheim.TesseractOCR)\")\n            self._send_json(503, {\"ok\": False, \"error\": \"Missing local dependency: \" + \", \".join(missing)})\n            return\n\n        try:\n            content_length = int(self.headers.get(\"Content-Length\", \"0\"))\n        except ValueError:\n            content_length = 0\n        if content_length <= 0:\n            self._send_json(400, {\"ok\": False, \"error\": \"Empty request body \u2014 send raw PDF bytes.\"})\n            return\n\n        pdf_bytes = self.rfile.read(content_length)\n        fname = urllib.parse.unquote(self.headers.get(\"X-Filename\", \"scanned.pdf\"))\n\n        if path == \"/ocr/start\":\n            _cleanup_old_jobs()\n            job_id = uuid.uuid4().hex[:12]\n            now = time.time()\n            with JOBS_LOCK:\n                JOBS[job_id] = {\n                    \"status\": \"running\",\n                    \"stage\": f\"Queued for OCRmyPDF ({CPU_JOBS} cores)...\",\n                    \"started_at\": now,\n                    \"updated_at\": now,\n                    \"result_bytes\": None,\n                    \"duration_sec\": 0.0,\n                    \"error\": \"\",\n                }\n            t = threading.Thread(target=_run_async_job, args=(job_id, pdf_bytes, fname, info), daemon=True)\n            t.start()\n            self._send_json(202, {\"ok\": True, \"job_id\": job_id})\n            return\n\n        # Legacy synchronous POST /ocr\n        with OCR_SEMAPHORE:\n            out_bytes, elapsed, err = _process_pdf_bytes(pdf_bytes, fname, info)\n        if out_bytes is None:\n            self._send_json(500, {\"ok\": False, \"error\": err or \"OCRmyPDF failed\"})\n            return\n        self._send_pdf(out_bytes, elapsed)\n\n    def log_message(self, fmt, *args):\n        pass\n\n\ndef main():\n    print(\"Checking OCRmyPDF and Tesseract (one-time startup check)...\", flush=True)\n    info = detect_engine(force=True)\n    print(\"=\" * 62)\n    print(\"  ForgePrep Local OCR Companion v1.3 (Async Timeout-Free)\")\n    print(f\"  Listening on: http://{HOST}:{PORT}\")\n    print(f\"  CPU Workers : {CPU_JOBS} cores | Language: {OCR_LANG}\")\n    print(f\"  OCRmyPDF    : {'OK' if info['ocrmypdf'] else 'NOT FOUND (run: python -m pip install ocrmypdf)'}\")\n    print(f\"  Tesseract   : {'OK' if info['tesseract'] else 'NOT FOUND (run: winget install UB-Mannheim.TesseractOCR)'}\")\n    print(\"=\" * 62)\n    print(\"Keep this window open while processing scanned PDFs in ForgePrep.\")\n    print(\"Press Ctrl+C to stop.\\n\", flush=True)\n\n    server = ThreadingHTTPServer((HOST, PORT), OCRCompanionHandler)\n    try:\n        server.serve_forever()\n    except KeyboardInterrupt:\n        print(\"\\nStopped ForgePrep Local OCR Companion.\")\n        server.server_close()\n\n\nif __name__ == \"__main__\":\n    main()\n";
        const LOCAL_OCR_BAT_CONTENT = "@echo off\ntitle ForgePrep Local OCR Companion\necho ============================================================\necho   ForgePrep Local OCR Companion Launcher\necho ============================================================\necho.\n\nwhere python >nul 2>nul\nif errorlevel 1 (\n  echo [ERROR] Python 3 was not found in PATH.\n  echo Install Python 3 from https://www.python.org/downloads/ and check \"Add Python to PATH\".\n  pause\n  exit /b 1\n)\n\npython -m ocrmypdf --version >nul 2>nul\nif errorlevel 1 (\n  echo [INFO] OCRmyPDF not found. Installing via pip...\n  python -m pip install --upgrade ocrmypdf\n  if errorlevel 1 (\n    echo [ERROR] Could not install ocrmypdf automatically. Run: pip install ocrmypdf\n    pause\n    exit /b 1\n  )\n)\n\nwhere tesseract >nul 2>nul\nif errorlevel 1 (\n  if exist \"C:\\Program Files\\Tesseract-OCR\\tesseract.exe\" (\n    set \"PATH=%PATH%;C:\\Program Files\\Tesseract-OCR\"\n  ) else (\n    echo [WARN] Tesseract OCR was not found in PATH.\n    echo Run in PowerShell: winget install UB-Mannheim.TesseractOCR\n    echo Then reopen this script.\n    echo.\n  )\n)\n\npython \"%~dp0forgeprep_ocr_companion.py\"\npause\n";
        document.getElementById('guide-dl-py-btn')?.addEventListener('click', () => triggerTextDownload('forgeprep_ocr_companion.py', LOCAL_OCR_PY_CONTENT));
        document.getElementById('guide-dl-bat-btn')?.addEventListener('click', () => triggerTextDownload('start_ocr_companion.bat', LOCAL_OCR_BAT_CONTENT));

        document.getElementById('guide-test-conn-btn')?.addEventListener('click', async () => {
          const stEl = document.getElementById('guide-test-conn-status');
          if (stEl) { stEl.className = 'text-[11px] font-medium text-violet-700'; stEl.textContent = 'Testing...'; }
          const h = await checkLocalOcrHealth();
          if (h.ok) {
            if (ocrToggle) ocrToggle.checked = true;
            localStorage.setItem('forgeprep_local_ocr_enabled', 'true');
            if (ocrStatusEl) {
              ocrStatusEl.className = 'text-[11px] font-semibold text-emerald-700';
              ocrStatusEl.textContent = `✓ Connected! Engine: ${h.engine || 'ocrmypdf'} (${h.jobs || '?'} CPU cores) — Ready for scanned PDFs.`;
            }
            if (stEl) {
              stEl.className = 'text-[11px] font-bold text-emerald-700';
              stEl.textContent = `✓ Connected (${h.jobs || '?'} cores) & enabled!`;
            }
            showToast('Local OCR Companion connected and enabled!');
          } else {
            if (stEl) {
              stEl.className = 'text-[11px] font-semibold text-rose-700';
              stEl.textContent = `✕ Not reachable (${h.error || 'offline'}). Start start_ocr_companion.bat first.`;
            }
          }
        });
      })();
      document.getElementById('ps-modal-close-btn')?.addEventListener('click', closeModal);
      document.getElementById('practice-settings-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'practice-settings-modal') closeModal();
      });

      const syncSettings = () => {
        const volEl = document.getElementById('ps-volume-slider');
        const pct = volEl ? parseInt(volEl.value, 10) : 85;
        const playSounds = !!document.getElementById('ps-toggle-sounds')?.checked;
        if (volEl) volEl.disabled = !playSounds;
        const lbl = document.getElementById('ps-volume-label');
        if (lbl) lbl.textContent = `${pct}%`;
        const next = {
          playSounds,
          soundVolume: Math.max(0, Math.min(1, pct / 100)),
          hideCorrectOnWrong: !!document.getElementById('ps-toggle-hide-correct')?.checked,
          solutionMode: !!document.getElementById('ps-toggle-solution-mode')?.checked
        };
        savePracticeSettings(next);
      };
      document.getElementById('ps-toggle-sounds')?.addEventListener('change', () => {
        syncSettings();
        if (getPracticeSettings().playSounds) playExamForgeSound('correct');
      });
      document.getElementById('ps-volume-slider')?.addEventListener('input', syncSettings);
      document.getElementById('ps-volume-slider')?.addEventListener('change', () => {
        syncSettings();
        if (getPracticeSettings().playSounds) playExamForgeSound('correct');
      });
      document.getElementById('ps-toggle-hide-correct')?.addEventListener('change', syncSettings);
      document.getElementById('ps-toggle-solution-mode')?.addEventListener('change', () => {
        syncSettings();
        if (state.activeTab === 'practice' && !document.getElementById('practice-solver-view')?.classList.contains('hidden')) {
          loadPracticeQuestion();
        }
      });
      document.getElementById('ps-toggle-hard-mode')?.addEventListener('change', (e) => {
        const enabled = !!e.target.checked;
        setHardModeEnabled(enabled);
        showToast(enabled ? 'Offline Mode Lock ON — Real CBT tests now require offline mode.' : 'Offline Mode Lock disabled.', 'info');
      });
      document.getElementById('ps-toggle-tab-switch')?.addEventListener('change', (e) => {
        const enabled = !!e.target.checked;
        setTabSwitchDetectionEnabled(enabled);
        showToast(enabled ? 'Tab / App Switch Detection enabled for Real CBT tests.' : 'Tab / App Switch Detection turned off.', 'info');
      });

      function syncPdfRenderQualityUI() {
        const mode = (typeof getPdfRenderQualityMode === 'function') ? getPdfRenderQualityMode() : 'hd';
        const stdBtn = document.getElementById('ps-pdf-quality-std');
        const hdBtn = document.getElementById('ps-pdf-quality-hd');
        const badge = document.getElementById('ps-pdf-quality-badge');
        if (stdBtn) {
          stdBtn.className = mode === 'standard'
            ? 'px-2.5 py-1.5 rounded-lg border border-blue-500 bg-blue-50 text-xs font-bold text-blue-700 transition'
            : 'px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-blue-400 transition';
        }
        if (hdBtn) {
          hdBtn.className = mode === 'hd'
            ? 'px-2.5 py-1.5 rounded-lg border border-indigo-500 bg-indigo-50 text-xs font-bold text-indigo-700 transition'
            : 'px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:border-indigo-400 transition';
        }
        if (badge) {
          badge.textContent = mode === 'standard' ? 'Standard 1.6x JPEG' : 'HD 2.2x WebP';
        }
      }
      window.syncPdfRenderQualityUI = syncPdfRenderQualityUI;
      document.querySelectorAll('[data-pdf-quality]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const picked = btn.dataset.pdfQuality === 'standard' ? 'standard' : 'hd';
          if (typeof setPdfRenderQualityMode === 'function') setPdfRenderQualityMode(picked);
          syncPdfRenderQualityUI();
          showToast(picked === 'hd' ? 'PDF crop quality set to HD 2.2x (WebP).' : 'PDF crop quality set to Standard 1.6x (JPEG).', 'info');
        });
      });
      syncPdfRenderQualityUI();

      // ---- v3.3.47 Storage Optimizer (RAM-Safe 50-Q Batch WebP Converter + Live Breakdown + Clear PDFs) ----
      let _storageScanInProgress = false;
      const fmtMb = (bytes) => `${(Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MB`;

      window.computeIndexedDbStorageStats = async function computeIndexedDbStorageStats() {
        let qBytes = 0;
        let pdfBytes = 0;
        let linkedPdfBytes = 0;
        let orphanPdfBytes = 0;
        let linkedPdfCount = 0;
        let orphanPdfCount = 0;
        const orphanPdfIds = [];
        let qCount = 0;
        let pdfCount = 0;
        let convertibleCrops = 0;
        let webpCrops = 0;

        if (storageMode === 'indexeddb' && typeof idbGetAllKeys === 'function') {
          const qKeys = await idbGetAllKeys('questions');
          qCount = qKeys.length;
          const BATCH_SIZE = 50;
          for (let i = 0; i < qKeys.length; i += BATCH_SIZE) {
            const batch = await idbGetBatchByKeys('questions', qKeys.slice(i, i + BATCH_SIZE));
            for (const q of batch) {
              if (!q) continue;
              const imgs = [q.imageDataUrl, q.solutionImageDataUrl, q.paragraphImageDataUrl, q.answerKeyImageDataUrl];
              if (Array.isArray(q.extraImages)) {
                for (const ex of q.extraImages) imgs.push(typeof ex === 'string' ? ex : ex?.dataUrl);
              }
              for (const u of imgs) {
                if (typeof u !== 'string' || !u.startsWith('data:image/')) continue;
                qBytes += u.length;
                if (u.startsWith('data:image/webp')) webpCrops++;
                else convertibleCrops++;
              }
              qBytes += (q.text?.length || 0) + (q.solution?.length || 0) + 600;
            }
            await bgYield();
          }
          if (typeof ensureStoredPdfsIndexLoaded === 'function') await ensureStoredPdfsIndexLoaded();
          const refSet = typeof getReferencedPdfIdsSet === 'function'
            ? getReferencedPdfIdsSet({ includeActiveSlots: true })
            : new Set();
          const pdfKeys = await idbGetAllKeys('pdfs');
          pdfCount = pdfKeys.length;
          for (let pi = 0; pi < pdfKeys.length; pi += 5) {
            const pBatch = await idbGetBatchByKeys('pdfs', pdfKeys.slice(pi, pi + 5));
            for (let bi = 0; bi < pBatch.length; bi++) {
              const pid = pdfKeys[pi + bi];
              const p = pBatch[bi];
              const sz = (p && p.data)
                ? ((p.data.byteLength !== undefined) ? p.data.byteLength : String(p.data).length)
                : (p?.size || 0);
              pdfBytes += sz;
              if (refSet.has(pid)) {
                linkedPdfCount++;
                linkedPdfBytes += sz;
              } else {
                orphanPdfCount++;
                orphanPdfBytes += sz;
                orphanPdfIds.push(pid);
              }
            }
            await bgYield();
          }
        } else {
          const qs = state.questions || [];
          qCount = qs.length;
          for (const q of qs) {
            const imgs = [q?.imageDataUrl, q?.solutionImageDataUrl, q?.paragraphImageDataUrl, q?.answerKeyImageDataUrl];
            for (const u of imgs) {
              if (typeof u !== 'string' || !u.startsWith('data:image/')) continue;
              qBytes += u.length;
              if (u.startsWith('data:image/webp')) webpCrops++;
              else convertibleCrops++;
            }
          }
          const refSet = typeof getReferencedPdfIdsSet === 'function'
            ? getReferencedPdfIdsSet({ includeActiveSlots: true })
            : new Set();
          const pdfs = state.storedPdfs || [];
          pdfCount = pdfs.length;
          for (const p of pdfs) {
            const sz = p?.size || (p?.data ? (p.data.byteLength !== undefined ? p.data.byteLength : String(p.data).length) : 0);
            pdfBytes += sz;
            if (p && refSet.has(p.id)) {
              linkedPdfCount++;
              linkedPdfBytes += sz;
            } else if (p?.id) {
              orphanPdfCount++;
              orphanPdfBytes += sz;
              orphanPdfIds.push(p.id);
            }
          }
        }
        return {
          qBytes,
          pdfBytes,
          totalBytes: qBytes + pdfBytes,
          qCount,
          pdfCount,
          linkedPdfCount,
          linkedPdfBytes,
          orphanPdfCount,
          orphanPdfBytes,
          orphanPdfIds,
          convertibleCrops,
          webpCrops
        };
      };

      window.computeOrphanPdfStatsOnly = async function computeOrphanPdfStatsOnly() {
        let pdfCount = 0;
        let linkedPdfCount = 0;
        let orphanPdfCount = 0;
        let orphanPdfBytes = 0;
        const orphanPdfIds = [];
        if (storageMode === 'indexeddb' && typeof idbGetAllKeys === 'function') {
          if (typeof ensureStoredPdfsIndexLoaded === 'function') await ensureStoredPdfsIndexLoaded();
          const refSet = typeof getReferencedPdfIdsSet === 'function'
            ? getReferencedPdfIdsSet({ includeActiveSlots: true })
            : new Set();
          const pdfKeys = await idbGetAllKeys('pdfs');
          pdfCount = pdfKeys.length;
          const stubSizeById = new Map((state.storedPdfs || []).map((p) => [p?.id, p?.size || 0]));
          const idsMissingSize = [];
          for (const pid of pdfKeys) {
            if (refSet.has(pid)) {
              linkedPdfCount++;
            } else {
              orphanPdfCount++;
              orphanPdfIds.push(pid);
              const cachedSz = stubSizeById.get(pid) || 0;
              if (cachedSz > 0) orphanPdfBytes += cachedSz;
              else idsMissingSize.push(pid);
            }
          }
          for (let i = 0; i < idsMissingSize.length; i += 10) {
            const batch = await idbGetBatchByKeys('pdfs', idsMissingSize.slice(i, i + 10));
            for (const p of batch) {
              if (p && p.data) {
                orphanPdfBytes += (p.data.byteLength !== undefined) ? p.data.byteLength : String(p.data).length;
              } else if (p?.size) {
                orphanPdfBytes += p.size;
              }
            }
            if (typeof bgYield === 'function') await bgYield();
          }
        } else {
          const refSet = typeof getReferencedPdfIdsSet === 'function'
            ? getReferencedPdfIdsSet({ includeActiveSlots: true })
            : new Set();
          for (const p of (state.storedPdfs || [])) {
            if (!p?.id) continue;
            pdfCount++;
            if (refSet.has(p.id)) {
              linkedPdfCount++;
            } else {
              orphanPdfCount++;
              orphanPdfIds.push(p.id);
              orphanPdfBytes += p.size || 0;
            }
          }
        }
        return { pdfCount, linkedPdfCount, orphanPdfCount, orphanPdfBytes, orphanPdfIds };
      };

      window.pruneOrphanedPdfsWithConfirm = async function pruneOrphanedPdfsWithConfirm(onDone = null, triggerBtn = null) {
        if (storageMode !== 'indexeddb') {
          showToast('Unused PDF cleanup requires IndexedDB.', 'info');
          return;
        }
        const btn = triggerBtn || document.getElementById('ps-prune-orphans-btn');
        const prevText = btn ? btn.textContent : '';
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Scanning unused PDFs...';
        }
        let st = null;
        try {
          st = await window.computeOrphanPdfStatsOnly();
        } catch (err) {
          showToast('Could not scan stored PDFs: ' + (err?.message || err), 'error');
          if (btn) { btn.disabled = false; btn.textContent = prevText || 'Remove Unused / Orphaned PDFs'; }
          return;
        }
        if (btn) {
          btn.disabled = st.orphanPdfCount === 0;
          btn.textContent = st.orphanPdfCount > 0
            ? (prevText && !prevText.startsWith('Scanning') ? prevText : `Remove ${st.orphanPdfCount} Unused / Orphaned PDF${st.orphanPdfCount === 1 ? '' : 's'} (Free ~${fmtMb(st.orphanPdfBytes)})`)
            : 'No Unused Source PDFs Found ✓';
        }
        if (!st || st.orphanPdfCount === 0) {
          showToast('No unused or orphaned source PDFs found!', 'info');
          return;
        }
        openModal(
          `Remove ${st.orphanPdfCount} Unused Source PDF${st.orphanPdfCount === 1 ? '' : 's'}?`,
          `Permanently remove ${st.orphanPdfCount} unreferenced/duplicate PDF file(s) (~${fmtMb(st.orphanPdfBytes)}) from IndexedDB? All ${st.linkedPdfCount} PDF(s) currently linked to your saved questions, mock tests, and syllabi remain untouched.`,
          `Remove ${st.orphanPdfCount} Unused PDF${st.orphanPdfCount === 1 ? '' : 's'}`,
          async () => {
            const psBtn = document.getElementById('ps-prune-orphans-btn');
            const ebmBtn = document.getElementById('ebm-prune-orphans-btn');
            const infoEl = document.getElementById('ps-storage-convertible-info');
            if (psBtn) { psBtn.disabled = true; psBtn.textContent = `Removing ${st.orphanPdfCount} unused PDFs...`; }
            if (ebmBtn) { ebmBtn.disabled = true; ebmBtn.textContent = 'Removing...'; }
            if (infoEl) infoEl.textContent = `Removing ${st.orphanPdfCount} unused source PDF(s) from IndexedDB...`;
            try {
              const res = await pruneOrphanedPdfs({
                includeActiveSlots: true,
                orphanIdsOverride: st.orphanPdfIds
              });
              const freedMb = fmtMb(res.freedBytes > 0 ? res.freedBytes : st.orphanPdfBytes);
              showToast(`Removed ${res.removedCount} unused source PDF${res.removedCount === 1 ? '' : 's'} (freed ~${freedMb})!`, 'success');
              await window.refreshStorageBreakdownUI({ force: true });
              if (typeof onDone === 'function') await onDone(res);
            } catch (err) {
              showToast('Failed to remove unused PDFs: ' + (err?.message || err), 'error');
              if (psBtn) { psBtn.disabled = false; psBtn.textContent = prevText || 'Remove Unused / Orphaned PDFs'; }
              if (ebmBtn) { ebmBtn.disabled = false; ebmBtn.textContent = 'Clean Up'; }
            }
          },
          true
        );
      };

      window.refreshStorageBreakdownUI = async function refreshStorageBreakdownUI(opts = {}) {
        if (_storageScanInProgress && !opts?.force) return;
        if (_storageScanInProgress && opts?.force) {
          for (let w = 0; w < 20 && _storageScanInProgress; w++) {
            await new Promise((r) => setTimeout(r, 150));
          }
        }
        if (_storageScanInProgress) return;
        _storageScanInProgress = true;
        const qEl = document.getElementById('ps-storage-q-size');
        const pEl = document.getElementById('ps-storage-pdf-size');
        const tEl = document.getElementById('ps-storage-total-size');
        const infoEl = document.getElementById('ps-storage-convertible-info');
        const clearBtn = document.getElementById('ps-clear-pdfs-btn');
        const pruneBtn = document.getElementById('ps-prune-orphans-btn');
        const optBtn = document.getElementById('ps-optimize-webp-btn');
        if (infoEl) infoEl.textContent = 'Scanning IndexedDB in 50-Q batches...';
        try {
          const st = await window.computeIndexedDbStorageStats();
          if (qEl) qEl.textContent = fmtMb(st.qBytes);
          if (pEl) pEl.textContent = fmtMb(st.pdfBytes);
          if (tEl) tEl.textContent = fmtMb(st.totalBytes);
          if (infoEl) {
            const pdfBreakdown = st.orphanPdfCount > 0
              ? `${st.pdfCount} Stored PDF(s) (${st.linkedPdfCount} linked, ${st.orphanPdfCount} unused • ~${fmtMb(st.orphanPdfBytes)})`
              : `${st.pdfCount} Stored PDF(s) (all linked ✓)`;
            infoEl.textContent = `${st.qCount.toLocaleString()} Qs (${st.webpCrops.toLocaleString()} WebP, ${st.convertibleCrops.toLocaleString()} PNG/JPEG convertible) • ${pdfBreakdown}`;
          }
          if (pruneBtn) {
            pruneBtn.disabled = st.orphanPdfCount === 0;
            pruneBtn.textContent = st.orphanPdfCount > 0
              ? `Remove ${st.orphanPdfCount} Unused / Orphaned PDF${st.orphanPdfCount === 1 ? '' : 's'} (Free ~${fmtMb(st.orphanPdfBytes)})`
              : 'No Unused Source PDFs Found ✓';
          }
          if (clearBtn) {
            clearBtn.disabled = st.pdfCount === 0;
            clearBtn.textContent = st.pdfCount > 0
              ? `Clear ALL ${st.pdfCount} Stored Source PDF${st.pdfCount === 1 ? '' : 's'} (Free ~${fmtMb(st.pdfBytes)})`
              : 'No Stored Source PDFs to Clear';
          }
          if (optBtn) {
            optBtn.disabled = st.convertibleCrops === 0;
            optBtn.textContent = st.convertibleCrops > 0
              ? `Optimize ${st.convertibleCrops.toLocaleString()} Crops to WebP (0.92)`
              : 'All Crops Already WebP ✓';
          }
        } catch {
          if (infoEl) infoEl.textContent = 'Could not read storage breakdown.';
        } finally {
          _storageScanInProgress = false;
        }
      };

      window.optimizeExistingCropsToWebp = async function optimizeExistingCropsToWebp() {
        if (typeof convertDataUrlToWebp !== 'function') return;
        const optBtn = document.getElementById('ps-optimize-webp-btn');
        const progWrap = document.getElementById('ps-storage-opt-progress-wrap');
        const progBar = document.getElementById('ps-storage-opt-bar');
        const progTxt = document.getElementById('ps-storage-opt-status');
        if (optBtn) optBtn.disabled = true;
        if (progWrap) progWrap.classList.remove('hidden');

        let convertedCount = 0;
        let bytesSaved = 0;
        const BATCH_SIZE = 50;

        await runWithBackgroundKeepAlive('Optimizing Crops to WebP', async () => {
          const keys = (storageMode === 'indexeddb') ? await idbGetAllKeys('questions') : (state.questions || []).map((q) => q.id);
          const total = keys.length;
          for (let i = 0; i < total; i += BATCH_SIZE) {
            const sliceKeys = keys.slice(i, i + BATCH_SIZE);
            const batch = (storageMode === 'indexeddb')
              ? await idbGetBatchByKeys('questions', sliceKeys)
              : (state.questions || []).slice(i, i + BATCH_SIZE);

            const modified = [];
            for (const q of batch) {
              if (!q) continue;
              let changed = false;
              const fields = ['imageDataUrl', 'solutionImageDataUrl', 'paragraphImageDataUrl', 'answerKeyImageDataUrl'];
              for (const f of fields) {
                const val = q[f];
                if (typeof val === 'string' && val.startsWith('data:image/') && !val.startsWith('data:image/webp')) {
                  const res = await convertDataUrlToWebp(val, 0.92);
                  if (res && res.converted && res.dataUrl && res.dataUrl.length < val.length) {
                    bytesSaved += (val.length - res.dataUrl.length);
                    q[f] = res.dataUrl;
                    changed = true;
                    convertedCount++;
                  }
                }
              }
              if (Array.isArray(q.extraImages) && q.extraImages.length > 0) {
                for (let ei = 0; ei < q.extraImages.length; ei++) {
                  const ex = q.extraImages[ei];
                  const exUrl = typeof ex === 'string' ? ex : ex?.dataUrl;
                  if (typeof exUrl === 'string' && exUrl.startsWith('data:image/') && !exUrl.startsWith('data:image/webp')) {
                    const res = await convertDataUrlToWebp(exUrl, 0.92);
                    if (res && res.converted && res.dataUrl && res.dataUrl.length < exUrl.length) {
                      bytesSaved += (exUrl.length - res.dataUrl.length);
                      if (typeof ex === 'string') q.extraImages[ei] = res.dataUrl;
                      else q.extraImages[ei] = { ...ex, dataUrl: res.dataUrl };
                      changed = true;
                      convertedCount++;
                    }
                  }
                }
              }
              if (changed) {
                q._isLightStub = false;
                modified.push(q);
              }
            }
            if (modified.length > 0 && storageMode === 'indexeddb') {
              await idbPutBatch('questions', modified);
            }
            const done = Math.min(total, i + BATCH_SIZE);
            const pct = total > 0 ? Math.round((done / total) * 100) : 100;
            if (progBar) progBar.style.width = `${pct}%`;
            if (progTxt) progTxt.textContent = `Scanned ${done.toLocaleString()}/${total.toLocaleString()} Qs • Converted ${convertedCount} crops (~${fmtMb(bytesSaved)} saved)`;
            await bgYield();
          }
          if (convertedCount > 0 && typeof flushQuestionsLightIndexNow === 'function') {
            await flushQuestionsLightIndexNow();
          }
        });

        if (optBtn) optBtn.disabled = false;
        showToast(convertedCount > 0
          ? `Converted ${convertedCount.toLocaleString()} crop(s) to WebP (0.92), saving ~${fmtMb(bytesSaved)}!`
          : 'All existing crops are already optimized!', 'success');
        await window.refreshStorageBreakdownUI();
      };

      document.getElementById('ps-refresh-storage-btn')?.addEventListener('click', () => window.refreshStorageBreakdownUI());
      document.getElementById('ps-optimize-webp-btn')?.addEventListener('click', () => window.optimizeExistingCropsToWebp());
      document.getElementById('ps-rerender-hd-btn')?.addEventListener('click', () => {
        closeModal();
        if (typeof window.rerenderQuestionCropsInHd === 'function') {
          window.rerenderQuestionCropsInHd(null, { scopeLabel: 'All Questions' });
        }
      });
      document.getElementById('ps-prune-orphans-btn')?.addEventListener('click', (ev) => window.pruneOrphanedPdfsWithConfirm(null, ev.currentTarget));
      document.getElementById('ps-clear-pdfs-btn')?.addEventListener('click', async () => {
        if (storageMode !== 'indexeddb') return;
        const pdfKeys = await idbGetAllKeys('pdfs');
        if (pdfKeys.length === 0) {
          showToast('No stored source PDFs found.', 'info');
          return;
        }
        openModal(
          `Clear ${pdfKeys.length} Stored Source PDFs?`,
          `This action is irreversible. Permanently remove all ${pdfKeys.length} raw source PDF file(s) from IndexedDB? Your saved questions, crops, answer keys, bookmarks, and mock tests will remain untouched — only raw PDF binaries (used for View Source PDF, Re-Render HD, and Re-Parse) will be cleared.`,
          'Clear Stored PDFs',
          async () => {
            for (let i = 0; i < pdfKeys.length; i += 20) {
              await idbDeleteBatch('pdfs', pdfKeys.slice(i, i + 20));
              await bgYield();
            }
            state.storedPdfs = [];
            showToast(`Cleared ${pdfKeys.length} stored source PDF(s)!`, 'success');
            await window.refreshStorageBreakdownUI();
          },
          true
        );
      });
    })();

    // ---- Bookmark Groups Storage & Helpers ----
    function getBookmarkGroups() {
      try {
        const arr = JSON.parse(localStorage.getItem('examforge_bookmark_groups') || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    }

    function saveBookmarkGroups(groups) {
      localStorage.setItem('examforge_bookmark_groups', JSON.stringify(groups));
      const badge = document.getElementById('nav-bookmarks-count');
      if (badge) badge.textContent = getAllBookmarkedQuestionIds().length;
    }

    function getAllBookmarkedQuestionIds() {
      const set = new Set();
      (state.questions || []).forEach((q) => { if (q.bookmarked) set.add(q.id); });
      getBookmarkGroups().forEach((g) => (g.questionIds || []).forEach((id) => {
        if ((state.questions || []).some((q) => q.id === id)) set.add(id);
      }));
      return Array.from(set);
    }

    function isQuestionBookmarked(q) {
      if (!q) return false;
      if (q.bookmarked) return true;
      return getBookmarkGroups().some((g) => (g.questionIds || []).includes(q.id));
    }

    window.togglePracticeQuestionBookmark = async function togglePracticeQuestionBookmark(q) {
      if (!q) return false;
      const currentlyBm = isQuestionBookmarked(q);
      if (currentlyBm) {
        q.bookmarked = false;
        const allG = getBookmarkGroups();
        allG.forEach((g) => { g.questionIds = (g.questionIds || []).filter((id) => id !== q.id); });
        saveBookmarkGroups(allG);
        if (typeof saveQuestionToDB === 'function') await saveQuestionToDB(q);
        if (typeof showToast === 'function') showToast('Bookmark removed', 'info');
      } else {
        q.bookmarked = true;
        if (typeof updateQuestionSrsInMemory === 'function') updateQuestionSrsInMemory(q, 'schedule');
        if (typeof saveQuestionToDB === 'function') await saveQuestionToDB(q);
        saveBookmarkGroups(getBookmarkGroups());
        if (typeof showToast === 'function') showToast('Bookmarked! (Scheduled in SRS 1d cycle)');
      }
      const btn = document.getElementById('practice-bookmark-btn');
      if (btn) {
        const isBm = isQuestionBookmarked(q);
        btn.className = `p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 ${isBm ? 'text-amber-500' : 'text-slate-400'}`;
        btn.innerHTML = `<i data-lucide="bookmark" class="w-4 h-4 ${isBm ? 'fill-amber-400' : ''}"></i>`;
        if (window.lucide) lucide.createIcons();
      }
      return isQuestionBookmarked(q);
    };

    function getGroupsForQuestion(qId) {
      return getBookmarkGroups().filter((g) => (g.questionIds || []).includes(qId));
    }

    let _bmModalCurrentQ = null;
    let _bmModalOnChange = null;
    let _bmActiveGroupId = '__ALL__';

    function openBookmarkGroupModal(q, onChange = null) {
      if (!q) return;
      _bmModalCurrentQ = q;
      _bmModalOnChange = onChange;
      const modal = document.getElementById('bookmark-group-modal');
      if (!modal) return;
      const prevEl = document.getElementById('bm-modal-q-preview');
      if (prevEl) {
        const snippet = (q.text || '').trim() || `[Image Question • ${q.subject || 'General'} › ${q.topic || 'Topic'}]`;
        prevEl.textContent = snippet;
      }
      renderBookmarkModalGroups();
      modal.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    function renderBookmarkModalGroups() {
      const q = _bmModalCurrentQ;
      if (!q) return;
      const groups = getBookmarkGroups();
      const quickBtn = document.getElementById('bm-modal-quick-toggle');
      const isBm = isQuestionBookmarked(q);
      if (quickBtn) {
        quickBtn.textContent = isBm ? 'Bookmarked ✓' : 'Bookmark';
        quickBtn.className = isBm
          ? 'px-3 py-1 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition'
          : 'px-3 py-1 rounded-lg text-xs font-semibold bg-white border border-amber-300 text-amber-700 hover:bg-amber-100 transition';
      }

      const listEl = document.getElementById('bm-modal-groups-list');
      if (!listEl) return;
      if (groups.length === 0) {
        listEl.innerHTML = `<p class="text-xs text-slate-500 text-center py-4">No bookmark groups yet. Create one below (e.g. <strong>Revision</strong>, <strong>Tough Qs</strong>).</p>`;
      } else {
        listEl.innerHTML = groups.map((g) => {
          const inGroup = (g.questionIds || []).includes(q.id);
          return `
            <div class="bm-modal-row flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(g.name)}</p>
                <p class="text-[11px] text-slate-500">${(g.questionIds || []).length} question${(g.questionIds || []).length === 1 ? '' : 's'}${inGroup ? ' • <span class="text-emerald-600 font-semibold">Saved</span>' : ''}</p>
              </div>
              <button type="button" data-bm-toggle-group="${escapeHtml(g.id)}" class="px-3 py-1 rounded-lg text-xs font-semibold shrink-0 transition ${inGroup ? 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200' : 'bg-blue-600 hover:bg-blue-700 text-white'}">
                ${inGroup ? 'Remove' : 'Add'}
              </button>
            </div>
          `;
        }).join('');
        listEl.querySelectorAll('[data-bm-toggle-group]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const gId = btn.dataset.bmToggleGroup;
            const allG = getBookmarkGroups();
            const grp = allG.find((x) => x.id === gId);
            if (!grp) return;
            grp.questionIds = grp.questionIds || [];
            const idx = grp.questionIds.indexOf(q.id);
            if (idx >= 0) {
              grp.questionIds.splice(idx, 1);
              showToast(`Removed from "${grp.name}"`, 'info');
            } else {
              grp.questionIds.push(q.id);
              q.bookmarked = true;
              if (typeof updateQuestionSrsInMemory === 'function') updateQuestionSrsInMemory(q, 'schedule');
              await saveQuestionToDB(q);
              showToast(`Added to "${grp.name}"`);
            }
            saveBookmarkGroups(allG);
            renderBookmarkModalGroups();
            if (_bmModalOnChange) _bmModalOnChange();
            if (state.activeTab === 'bookmarks') renderBookmarksView();
          });
        });
      }
    }

    (function wireBookmarkGroupModal() {
      const closeBm = () => document.getElementById('bookmark-group-modal')?.classList.add('hidden');
      document.getElementById('bm-modal-close-btn')?.addEventListener('click', closeBm);
      document.getElementById('bookmark-group-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'bookmark-group-modal') closeBm();
      });

      document.getElementById('bm-modal-quick-toggle')?.addEventListener('click', async () => {
        const q = _bmModalCurrentQ;
        if (!q) return;
        const currentlyBm = isQuestionBookmarked(q);
        if (currentlyBm) {
          q.bookmarked = false;
          const allG = getBookmarkGroups();
          allG.forEach((g) => { g.questionIds = (g.questionIds || []).filter((id) => id !== q.id); });
          saveBookmarkGroups(allG);
          await saveQuestionToDB(q);
          showToast('Bookmark removed', 'info');
        } else {
          q.bookmarked = true;
          if (typeof updateQuestionSrsInMemory === 'function') updateQuestionSrsInMemory(q, 'schedule');
          await saveQuestionToDB(q);
          saveBookmarkGroups(getBookmarkGroups());
          showToast('Question bookmarked');
        }
        renderBookmarkModalGroups();
        if (_bmModalOnChange) _bmModalOnChange();
        if (state.activeTab === 'bookmarks') renderBookmarksView();
      });

      const createAndAddGroup = async () => {
        const inp = document.getElementById('bm-modal-new-group-input');
        const name = (inp?.value || '').trim();
        if (!name) { showToast('Enter a group name first.', 'info'); return; }
        const allG = getBookmarkGroups();
        const newG = { id: 'bmg_' + Date.now(), name, questionIds: _bmModalCurrentQ ? [_bmModalCurrentQ.id] : [], createdAt: Date.now() };
        allG.push(newG);
        if (_bmModalCurrentQ) {
          _bmModalCurrentQ.bookmarked = true;
          await saveQuestionToDB(_bmModalCurrentQ);
        }
        saveBookmarkGroups(allG);
        if (inp) inp.value = '';
        showToast(`Created group "${name}" & saved question!`);
        renderBookmarkModalGroups();
        if (_bmModalOnChange) _bmModalOnChange();
        if (state.activeTab === 'bookmarks') renderBookmarksView();
      };
      document.getElementById('bm-modal-create-group-btn')?.addEventListener('click', createAndAddGroup);
      document.getElementById('bm-modal-new-group-input')?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); createAndAddGroup(); }
      });
    })();

    function startBookmarkGroupTest(qs, groupName) {
      if (!qs || qs.length === 0) { showToast('No questions in this group.', 'info'); return; }
      const durationMin = Math.max(5, Math.min(180, qs.length * 2));
      const pos = 4, neg = 1;
      const launch = (useNta) => {
        const selected = orderQuestionsByCbtSections([...qs]);
        state.cbtActive = {
          id: 'test_' + Date.now(),
          title: `Bookmarks — ${groupName}`,
          ntaMode: Boolean(useNta),
          pendingResponse: '',
          durationSec: durationMin * 60,
          remainingSec: durationMin * 60,
          marking: { pos, neg },
          questions: selected,
          currentIndex: 0,
          filterSubject: 'ALL',
          statuses: selected.map((_, idx) => (idx === 0 ? 'not_answered' : 'not_visited')),
          responses: selected.map(() => ''),
          timeSpent: selected.map(() => 0)
        };
        doSwitchTab('cbt');
        if (useNta) {
          showNtaPrefaceScreen();
          return;
        }
        beginActiveCbtSession();
        document.getElementById('active-cbt-title').textContent = state.cbtActive.title;
        document.getElementById('active-cbt-meta').textContent = `${selected.length} Questions • +${pos} / -${neg} Marking`;
        clearInterval(state.cbtTimerId);
        state.cbtTimerId = setInterval(() => {
          if (!state.cbtActive || state.cbtActive.paused) return;
          state.cbtActive.remainingSec--;
          state.cbtActive.timeSpent[state.cbtActive.currentIndex]++;
          updateCbtTimerUI();
          if (state.cbtActive.remainingSec <= 0) {
            clearInterval(state.cbtTimerId);
            document.getElementById('nta-submit-modal')?.classList.add('hidden');
            showToast('Time is up! Submitting test automatically.', 'info');
            finalizeCbtTest();
          }
        }, 1000);
        updateCbtTimerUI();
        renderCbtSubjectTabs();
        renderCbtQuestion();
        renderCbtPalette();
      };

      openPretestPromptModal({
        title: `Bookmarks — ${groupName}`,
        qCount: qs.length,
        durationMin,
        maxMarks: qs.length * pos,
        allowPractice: false,
        onStart: (useNta) => launch(useNta)
      });
    }

    function renderBookmarksView() {
      const groups = getBookmarkGroups();
      const searchQ = (document.getElementById('bm-group-search')?.value || '').trim().toLowerCase();
      const allBmIds = getAllBookmarkedQuestionIds();
      const badge = document.getElementById('nav-bookmarks-count');
      if (badge) badge.textContent = allBmIds.length;

      if (_bmActiveGroupId !== '__ALL__' && !groups.some((g) => g.id === _bmActiveGroupId)) {
        _bmActiveGroupId = '__ALL__';
      }

      const listEl = document.getElementById('bm-groups-list');
      if (!listEl) return;

      const filteredGroups = groups.filter((g) => !searchQ || g.name.toLowerCase().includes(searchQ));
      const allActive = _bmActiveGroupId === '__ALL__';

      listEl.innerHTML = `
        <button type="button" data-bm-select="__ALL__" class="bm-group-btn ${allActive ? 'bm-active bg-blue-50 text-blue-700 font-semibold' : 'text-slate-700 hover:bg-slate-100 font-medium'} w-full px-3 py-2.5 rounded-xl text-xs flex items-center justify-between gap-2 transition">
          <span class="flex items-center gap-2 min-w-0">
            <i data-lucide="bookmark" class="w-4 h-4 text-amber-500 shrink-0"></i>
            <span class="truncate">All Bookmarked</span>
          </span>
          <span class="text-[10px] font-bold bg-slate-200/80 text-slate-700 px-1.5 py-0.5 rounded-full shrink-0">${allBmIds.length}</span>
        </button>
        ${filteredGroups.map((g) => {
          const validIds = (g.questionIds || []).filter((id) => state.questions.some((q) => q.id === id));
          const isAct = _bmActiveGroupId === g.id;
          return `
            <div class="group flex items-center gap-1 rounded-xl ${isAct ? 'bm-active bg-blue-50 text-blue-700' : 'hover:bg-slate-100 text-slate-700'} transition pr-1">
              <button type="button" data-bm-select="${escapeHtml(g.id)}" class="flex-1 min-w-0 px-3 py-2.5 text-left text-xs ${isAct ? 'font-semibold' : 'font-medium'} flex items-center justify-between gap-2">
                <span class="flex items-center gap-2 min-w-0">
                  <i data-lucide="folder" class="w-4 h-4 text-indigo-500 shrink-0"></i>
                  <span class="truncate">${escapeHtml(g.name)}</span>
                </span>
                <span class="text-[10px] font-bold bg-slate-200/80 text-slate-700 px-1.5 py-0.5 rounded-full shrink-0">${validIds.length}</span>
              </button>
              <button type="button" data-bm-del-group="${escapeHtml(g.id)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 opacity-70 group-hover:opacity-100 transition shrink-0" title="Delete Group">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          `;
        }).join('')}
      `;

      listEl.querySelectorAll('[data-bm-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          _bmActiveGroupId = btn.dataset.bmSelect;
          renderBookmarksView();
        });
      });

      listEl.querySelectorAll('[data-bm-del-group]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const gId = btn.dataset.bmDelGroup;
          const grp = getBookmarkGroups().find((x) => x.id === gId);
          if (!grp) return;
          openModal(`Delete group "${grp.name}"?`, 'The questions will remain in your bank and in All Bookmarked; only this group folder will be deleted.', 'Delete Group', () => {
            const next = getBookmarkGroups().filter((x) => x.id !== gId);
            if (_bmActiveGroupId === gId) _bmActiveGroupId = '__ALL__';
            saveBookmarkGroups(next);
            renderBookmarksView();
            showToast(`Deleted group "${grp.name}"`, 'info');
          }, true);
        });
      });

      const activeGroup = groups.find((g) => g.id === _bmActiveGroupId);
      const activeTitle = activeGroup ? activeGroup.name : 'All Bookmarked';
      const targetIds = activeGroup
        ? new Set(activeGroup.questionIds || [])
        : new Set(allBmIds);
      const qs = state.questions.filter((q) => targetIds.has(q.id));

      const titleEl = document.getElementById('bm-active-group-title');
      const metaEl = document.getElementById('bm-active-group-meta');
      if (titleEl) titleEl.textContent = activeTitle;
      if (metaEl) metaEl.textContent = `${qs.length} question${qs.length === 1 ? '' : 's'} saved`;

      const pracBtn = document.getElementById('bm-practice-all-btn');
      const testBtn = document.getElementById('bm-start-test-btn');
      if (pracBtn) {
        pracBtn.disabled = qs.length === 0;
        pracBtn.onclick = () => startPracticeWithList(qs, `Bookmarks: ${activeTitle}`);
      }
      if (testBtn) {
        testBtn.disabled = qs.length === 0;
        testBtn.onclick = () => startBookmarkGroupTest(qs, activeTitle);
      }

      const qListEl = document.getElementById('bm-questions-list');
      if (!qListEl) return;
      if (qs.length === 0) {
        qListEl.innerHTML = `
          <div class="text-center py-12 space-y-2">
            <i data-lucide="bookmark" class="w-8 h-8 text-slate-300 mx-auto"></i>
            <p class="text-sm font-semibold text-slate-700">No bookmarked questions here yet</p>
            <p class="text-xs text-slate-500">Click the bookmark icon on any question in Practice Bank or Practice Mode to save it into groups.</p>
          </div>`;
      } else {
        qListEl.innerHTML = qs.map((q, idx) => {
          const qGrps = getGroupsForQuestion(q.id);
          return `
            <div data-bm-open-idx="${idx}" class="cursor-pointer rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/40 hover:bg-blue-50/30 p-3.5 transition space-y-2">
              <div class="flex items-start justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span class="font-bold text-slate-500">Q${idx + 1}</span>
                  <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">${escapeHtml(q.subject || 'General')}</span>
                  ${q.topic ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">${escapeHtml(q.topic)}</span>` : ''}
                  <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono">${escapeHtml(q.type || 'MCQ')}</span>
                  ${qGrps.map((g) => `<span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">📁 ${escapeHtml(g.name)}</span>`).join('')}
                </div>
                <div class="flex items-center gap-1 shrink-0">
                  <button type="button" data-bm-manage-q="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50" title="Manage Groups">Groups</button>
                  <button type="button" data-bm-remove-q="${escapeHtml(q.id)}" class="px-2 py-1 rounded-lg text-[11px] font-semibold text-rose-600 hover:bg-rose-50" title="${activeGroup ? 'Remove from group' : 'Remove bookmark'}">Remove</button>
                </div>
              </div>
              ${q.imageDataUrl ? `<img src="${q.imageDataUrl}" alt="Question" class="max-h-32 w-auto rounded-lg border border-slate-200 bg-white" />` : ''}
              ${q.text ? `<p class="text-xs sm:text-sm text-slate-800 line-clamp-2">${escapeHtml(q.text)}</p>` : ''}
            </div>
          `;
        }).join('');

        qListEl.querySelectorAll('[data-bm-open-idx]').forEach((card) => {
          card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            const startIdx = parseInt(card.dataset.bmOpenIdx, 10) || 0;
            startPracticeWithList(qs, `Bookmarks: ${activeTitle}`, false, startIdx);
          });
        });

        qListEl.querySelectorAll('[data-bm-manage-q]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const q = state.questions.find((x) => x.id === btn.dataset.bmManageQ);
            if (q) openBookmarkGroupModal(q, () => renderBookmarksView());
          });
        });

        qListEl.querySelectorAll('[data-bm-remove-q]').forEach((btn) => {
          btn.addEventListener('click', async (e) => {
            e.stopPropagation();
            const qId = btn.dataset.bmRemoveQ;
            if (activeGroup) {
              const allG = getBookmarkGroups();
              const grp = allG.find((x) => x.id === activeGroup.id);
              if (grp) {
                grp.questionIds = (grp.questionIds || []).filter((id) => id !== qId);
                saveBookmarkGroups(allG);
                showToast(`Removed from "${grp.name}"`, 'info');
              }
            } else {
              const q = state.questions.find((x) => x.id === qId);
              if (q) {
                q.bookmarked = false;
                await saveQuestionToDB(q);
              }
              const allG = getBookmarkGroups();
              allG.forEach((g) => { g.questionIds = (g.questionIds || []).filter((id) => id !== qId); });
              saveBookmarkGroups(allG);
              showToast('Bookmark removed', 'info');
            }
            renderBookmarksView();
          });
        });
      }

      if (window.lucide) lucide.createIcons();
    }

    (function wireBookmarksViewEvents() {
      const box = document.getElementById('bm-inline-create-box');
      const inp = document.getElementById('bm-inline-group-name');
      document.getElementById('bm-top-new-group-btn')?.addEventListener('click', () => {
        if (box) { box.classList.remove('hidden'); inp?.focus(); }
      });
      document.getElementById('bm-inline-cancel-btn')?.addEventListener('click', () => {
        if (box) box.classList.add('hidden');
        if (inp) inp.value = '';
      });
      const saveInline = () => {
        const name = (inp?.value || '').trim();
        if (!name) { showToast('Enter a group name.', 'info'); return; }
        const allG = getBookmarkGroups();
        const newG = { id: 'bmg_' + Date.now(), name, questionIds: [], createdAt: Date.now() };
        allG.push(newG);
        saveBookmarkGroups(allG);
        _bmActiveGroupId = newG.id;
        if (inp) inp.value = '';
        if (box) box.classList.add('hidden');
        renderBookmarksView();
        showToast(`Created bookmark group "${name}"`);
      };
      document.getElementById('bm-inline-save-btn')?.addEventListener('click', saveInline);
      inp?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); saveInline(); }
      });
      document.getElementById('bm-group-search')?.addEventListener('input', () => renderBookmarksView());
    })();
