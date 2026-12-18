    // ==================== P2P MULTI-DEVICE SYNC ENGINE (WEBRTC / PEERJS) ====================
    (function initP2pSyncEngine() {
      const SELF_KEY = 'forgeprep_p2p_self_v1';
      const PEERS_KEY = 'forgeprep_p2p_peers_v1';
      const CHUNK_SIZE = 48 * 1024; // 48KB safe WebRTC chunk size

      let peerInstance = null;
      let peerReady = false;
      let connectPromise = null;
      let autoReconnectTimer = null;
      let reconnectAttempts = 0;
      let lastRelayError = '';
      let lastRelayErrorType = '';
      let activePeerUnavailableCb = null;
      const P2P_ICE_CONFIG = {
        iceCandidatePoolSize: 10,
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' },
          { urls: 'stun:stun.cloudflare.com:3478' }
        ]
      };
      let qrScanner = null;
      let activeTransfers = new Map();
      let pendingUnpairId = null;

      function randHex(len = 16) {
        const bytes = new Uint8Array(Math.ceil(len / 2));
        if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(bytes);
        else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('').slice(0, len);
      }

      function detectDefaultDeviceName() {
        const ua = navigator.userAgent || '';
        if (/iPad|Tablet/i.test(ua)) return 'Tablet';
        if (/iPhone/i.test(ua)) return 'iPhone';
        if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
        if (/Macintosh|Mac OS/i.test(ua)) return 'MacBook / Mac';
        if (/Windows/i.test(ua)) return 'Windows Laptop';
        if (/Linux/i.test(ua)) return 'Linux PC';
        return 'My Device';
      }

      function getSelfIdentity() {
        try {
          const raw = JSON.parse(localStorage.getItem(SELF_KEY) || 'null');
          if (raw && raw.peerId && raw.secret) return raw;
        } catch {}
        const created = {
          peerId: 'fp-' + randHex(14),
          name: detectDefaultDeviceName(),
          secret: randHex(24)
        };
        localStorage.setItem(SELF_KEY, JSON.stringify(created));
        return created;
      }

      function saveSelfIdentity(self) {
        localStorage.setItem(SELF_KEY, JSON.stringify(self));
      }

      function getPairedDevices() {
        try {
          const arr = JSON.parse(localStorage.getItem(PEERS_KEY) || '[]');
          return Array.isArray(arr) ? arr : [];
        } catch {
          return [];
        }
      }

      function savePairedDevices(list) {
        localStorage.setItem(PEERS_KEY, JSON.stringify(list));
        updateSidebarP2pBadge();
      }

      function upsertPairedDevice(dev) {
        if (!dev || !dev.peerId || !dev.secret) return;
        const self = getSelfIdentity();
        if (dev.peerId === self.peerId) return;
        const list = getPairedDevices();
        const idx = list.findIndex((x) => x.peerId === dev.peerId);
        const merged = {
          peerId: dev.peerId,
          name: (dev.name || 'Paired Device').slice(0, 32),
          secret: dev.secret,
          addedAt: idx >= 0 ? (list[idx].addedAt || Date.now()) : Date.now(),
          lastSyncAt: dev.lastSyncAt || (idx >= 0 ? list[idx].lastSyncAt : null)
        };
        if (idx >= 0) list[idx] = merged;
        else list.unshift(merged);
        savePairedDevices(list);
        renderPairedDevicesList();
      }

      function updateSidebarP2pBadge() {
        const badge = document.getElementById('sidebar-p2p-badge');
        if (!badge) return;
        const n = getPairedDevices().length;
        if (n > 0) {
          badge.textContent = String(n);
          badge.classList.remove('hidden');
        } else {
          badge.classList.add('hidden');
        }
      }

      function setStatusUI(stateKey, text) {
        const dot = document.getElementById('p2p-status-dot');
        const txt = document.getElementById('p2p-status-text');
        if (txt) txt.textContent = text;
        if (dot) {
          dot.className = 'w-2.5 h-2.5 rounded-full shrink-0 ' + (
            stateKey === 'ready' ? 'bg-emerald-500' :
            stateKey === 'error' ? 'bg-rose-500' : 'bg-amber-400 animate-pulse'
          );
        }
      }

      let _p2pEtaStartMs = 0;
      function setProgressUI(visible, title = '', pct = 0, detail = '') {
        const box = document.getElementById('p2p-progress-box');
        if (!box) return;
        box.classList.toggle('hidden', !visible);
        if (!visible) { _p2pEtaStartMs = 0; return; }
        const tEl = document.getElementById('p2p-progress-title');
        const pEl = document.getElementById('p2p-progress-pct');
        const bEl = document.getElementById('p2p-progress-bar');
        const dEl = document.getElementById('p2p-progress-detail');
        if (tEl) tEl.textContent = title;
        const safePct = Math.max(0, Math.min(100, Math.round(pct)));
        if (!_p2pEtaStartMs || safePct <= 5) _p2pEtaStartMs = Date.now();
        let etaStr = '';
        if (safePct >= 8 && safePct < 99) {
          const elapsedSec = (Date.now() - _p2pEtaStartMs) / 1000;
          if (elapsedSec >= 1.5) etaStr = formatEtaSeconds((elapsedSec / safePct) * (100 - safePct));
        }
        if (pEl) pEl.textContent = etaStr ? `${safePct}% • ${etaStr}` : `${safePct}%`;
        if (bEl) bEl.style.width = `${safePct}%`;
        if (dEl) dEl.textContent = detail;
      }

      function formatRelTime(ts) {
        if (!ts) return 'Never synced';
        const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) return 'Synced just now';
        if (diffSec < 3600) return `Synced ${Math.floor(diffSec / 60)}m ago`;
        if (diffSec < 86400) return `Synced ${Math.floor(diffSec / 3600)}h ago`;
        return `Synced ${Math.floor(diffSec / 86400)}d ago`;
      }

      function makePairingPayload() {
        const self = getSelfIdentity();
        return 'FP1:' + btoa(unescape(encodeURIComponent(JSON.stringify({
          id: self.peerId,
          s: self.secret,
          n: self.name
        }))));
      }

      function parsePairingPayload(rawStr) {
        const trimmed = String(rawStr || '').trim();
        if (!trimmed) throw new Error('Empty pairing code');
        const b64 = trimmed.startsWith('FP1:') ? trimmed.slice(4) : trimmed;
        const obj = JSON.parse(decodeURIComponent(escape(atob(b64))));
        if (!obj || !obj.id || !obj.s) throw new Error('Invalid pairing code format');
        return { peerId: String(obj.id), secret: String(obj.s), name: String(obj.n || 'Paired Device') };
      }

      function renderQrCodeBox() {
        const container = document.getElementById('p2p-qr-canvas');
        if (!container) return;
        container.innerHTML = '';
        const payload = makePairingPayload();
        if (typeof window.QRCode === 'function') {
          new window.QRCode(container, {
            text: payload,
            width: 168,
            height: 168,
            colorDark: '#0f172a',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel.M
          });
        } else {
          container.innerHTML = '<p class="text-[11px] text-slate-500 p-4 text-center max-w-[168px]">QR library offline — use Copy Pairing Code instead.</p>';
        }
      }

      function stripGeminiApiKeyDeep(val) {
        if (!val || typeof val !== 'object') return val;
        if (Array.isArray(val)) return val.map(stripGeminiApiKeyDeep);
        if (val instanceof Uint8Array || val instanceof ArrayBuffer) return val;
        const out = {};
        for (const [k, v] of Object.entries(val)) {
          if (k === 'geminiApiKey' || k === 'examforge_gemini_key') continue;
          out[k] = (v && typeof v === 'object') ? stripGeminiApiKeyDeep(v) : v;
        }
        return out;
      }

      async function buildSyncSnapshot(includePdfs = false) {
        // Strictly NEVER includes geminiApiKey or examforge_gemini_key
        const payload = {
          version: 2,
          exportedAt: Date.now(),
          questions: state.questions || [],
          tests: state.tests || [],
          savedTests: state.savedTests || [],
          testFolders: state.testFolders || [],
          categories: state.categories || null,
          folders: state.folders || [],
          hierFolders: state.hierFolders || [],
          homeSettings: typeof getHomeSettings === 'function' ? getHomeSettings() : null,
          activityDays: typeof getActivityMap === 'function' ? getActivityMap() : {},
          bookmarkGroups: typeof getBookmarkGroups === 'function' ? getBookmarkGroups() : [],
          chapterSections: typeof getChapterSectionOverrides === 'function' ? getChapterSectionOverrides() : {},
          subjectSections: typeof loadSubjectSectionsStore === 'function' ? loadSubjectSectionsStore() : {},
          pdfs: []
        };
        if (includePdfs) {
          const allPdfs = await idbGetAll('pdfs');
          for (const p of allPdfs) {
            if (!p || !p.id) continue;
            const rawVal = p.data !== undefined ? p.data : (p.bytes !== undefined ? p.bytes : p.dataUrl);
            if (!rawVal) continue;
            if (typeof rawVal === 'string') {
              payload.pdfs.push({ id: p.id, role: p.role, name: p.name, mimeType: p.mimeType || 'application/pdf', createdAt: p.createdAt, isDataUrl: true, dataStr: rawVal });
            } else {
              const u8 = rawVal instanceof Uint8Array ? rawVal : (rawVal instanceof ArrayBuffer ? new Uint8Array(rawVal) : null);
              if (u8 && u8.byteLength > 0 && u8.byteLength <= 35 * 1024 * 1024) {
                let bin = '';
                const step = 0x8000;
                for (let i = 0; i < u8.length; i += step) {
                  bin += String.fromCharCode.apply(null, u8.subarray(i, i + step));
                }
                payload.pdfs.push({ id: p.id, role: p.role, name: p.name, mimeType: p.mimeType || 'application/pdf', createdAt: p.createdAt, isDataUrl: false, b64: btoa(bin) });
              }
            }
          }
        }
        return payload;
      }

      async function mergeIncomingSnapshot(parsed, { skipRefresh = false } = {}) {
        if (!parsed || typeof parsed !== 'object') return { addedQ: 0, updatedQ: 0, addedTests: 0, addedPdfs: 0 };
        let addedQ = 0, updatedQ = 0, addedTests = 0, addedPdfs = 0;

        if (parsed.subjectSections && typeof parsed.subjectSections === 'object') {
          const curSS = loadSubjectSectionsStore();
          saveSubjectSectionsStore({ ...curSS, ...parsed.subjectSections });
        }
        if (parsed.chapterSections && typeof parsed.chapterSections === 'object') {
          for (const [k, v] of Object.entries(parsed.chapterSections)) saveChapterSectionOverride(k, v);
        }
        if (parsed.categories?.tree) {
          const curTree = state.categories.tree || {};
          for (const [subj, chObj] of Object.entries(parsed.categories.tree)) {
            if (!curTree[subj]) curTree[subj] = {};
            for (const [ch, modObj] of Object.entries(chObj || {})) {
              if (!curTree[subj][ch]) curTree[subj][ch] = {};
              for (const [mod, exArr] of Object.entries(modObj || {})) {
                if (!Array.isArray(curTree[subj][ch][mod])) curTree[subj][ch][mod] = [];
                (exArr || []).forEach((ex) => {
                  if (!curTree[subj][ch][mod].includes(ex)) curTree[subj][ch][mod].push(ex);
                });
              }
            }
          }
          mergeDefaultJeeChaptersIntoCategories();
        }
        if (Array.isArray(parsed.folders)) {
          for (const f of parsed.folders) {
            if (f && f.id && !state.folders.some((x) => x.id === f.id)) await saveFolderToDB(f);
          }
        }
        if (Array.isArray(parsed.hierFolders)) {
          for (const hf of parsed.hierFolders) addHierFolderEntry(hf);
        }
        if (Array.isArray(parsed.savedTests)) {
          for (const st of parsed.savedTests) {
            if (st && st.id && !state.savedTests.some((x) => x.id === st.id)) state.savedTests.push(st);
          }
          persistSavedTests();
        }
        if (Array.isArray(parsed.testFolders)) {
          for (const tf of parsed.testFolders) {
            if (tf && tf.id && !state.testFolders.some((x) => x.id === tf.id)) state.testFolders.push(tf);
          }
          persistTestFolders();
        }
        if (Array.isArray(parsed.tests)) {
          for (const t of parsed.tests) {
            if (t && t.id && !state.tests.some((x) => x.id === t.id)) {
              state.tests.push(t);
              await idbPut('tests', t);
              addedTests++;
            }
          }
        }
        if (Array.isArray(parsed.pdfs)) {
          const existingPdfIds = new Set((state.storedPdfs || []).map((p) => p.id));
          for (const pm of parsed.pdfs) {
            if (!pm || !pm.id || existingPdfIds.has(pm.id)) continue;
            let dataVal = null;
            if (pm.isDataUrl && pm.dataStr) dataVal = pm.dataStr;
            else if (pm.b64) {
              const bin = atob(pm.b64);
              const u8 = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
              dataVal = u8;
            }
            if (dataVal) {
              await idbPut('pdfs', { id: pm.id, role: pm.role, name: pm.name, mimeType: pm.mimeType || 'application/pdf', data: dataVal, createdAt: pm.createdAt || Date.now() });
              existingPdfIds.add(pm.id);
              addedPdfs++;
            }
          }
          if (addedPdfs > 0) state.storedPdfs = await loadLightPdfIndexFromIdb();
        }

        const existingMap = opts?.existingMap instanceof Map ? opts.existingMap : new Map(state.questions.map((q) => [q.id, q]));
        for (const rawInc of (parsed.questions || [])) {
          const inc = stripGeminiApiKeyDeep(rawInc);
          if (!inc || !inc.id || (!inc.text && !inc.imageDataUrl && !inc._hasImage)) continue;
          const cur = existingMap.get(inc.id);
          if (!cur) {
            await saveQuestionToDB(inc);
            existingMap.set(inc.id, getQuestionByIdFast(inc.id) || inc);
            addedQ++;
          } else {
            const curTs = Number(cur.updatedAt || cur.lastAttemptedAt || cur.createdAt || 0);
            const incTs = Number(inc.updatedAt || inc.lastAttemptedAt || inc.createdAt || 0);
            const curAtt = Number(cur.stats?.attempts ?? cur.attempts ?? 0);
            const incAtt = Number(inc.stats?.attempts ?? inc.attempts ?? 0);
            const curCor = Number(cur.stats?.correct ?? cur.correctAttempts ?? 0);
            const incCor = Number(inc.stats?.correct ?? inc.correctAttempts ?? 0);
            const hasNewerSol = (!cur.solutionImageDataUrl && !cur._hasSolImg && inc.solutionImageDataUrl) || (!cur.solution && inc.solution);
            if (incTs > curTs || incAtt > curAtt || hasNewerSol) {
              const fullCur = (cur._isLightStub && typeof storageMode !== 'undefined' && storageMode === 'indexeddb' && typeof idbGet === 'function')
                ? (await idbGet('questions', cur.id) || cur)
                : cur;
              const bestAtt = Math.max(curAtt, incAtt);
              const bestCor = Math.max(curCor, incCor);
              const mergedQ = {
                ...fullCur,
                ...inc,
                _isLightStub: false,
                attempts: bestAtt,
                correctAttempts: bestCor,
                stats: { attempts: bestAtt, correct: bestCor },
                imageDataUrl: inc.imageDataUrl || fullCur.imageDataUrl || '',
                solution: inc.solution || fullCur.solution || '',
                solutionImageDataUrl: inc.solutionImageDataUrl || fullCur.solutionImageDataUrl || '',
                paragraphImageDataUrl: inc.paragraphImageDataUrl || fullCur.paragraphImageDataUrl || '',
                answerKeyImageDataUrl: inc.answerKeyImageDataUrl || fullCur.answerKeyImageDataUrl || '',
                extraImages: (Array.isArray(inc.extraImages) && inc.extraImages.length > 0) ? inc.extraImages : (fullCur.extraImages || []),
                updatedAt: Math.max(curTs, incTs)
              };
              await saveQuestionToDB(mergedQ);
              existingMap.set(inc.id, getQuestionByIdFast(inc.id) || mergedQ);
              updatedQ++;
            }
          }
        }

        if (Array.isArray(parsed.bookmarkGroups)) {
          const curG = getBookmarkGroups();
          const mapG = new Map(curG.map((g) => [g.id, { ...g, questionIds: [...(g.questionIds || [])] }]));
          parsed.bookmarkGroups.forEach((g) => {
            if (!g || !g.id) return;
            if (!mapG.has(g.id)) mapG.set(g.id, g);
            else {
              const ex = mapG.get(g.id);
              const qSet = new Set([...(ex.questionIds || []), ...(g.questionIds || [])]);
              ex.questionIds = Array.from(qSet);
            }
          });
          saveBookmarkGroups(Array.from(mapG.values()));
        }
        if (parsed.activityDays && typeof parsed.activityDays === 'object') {
          const mergedAct = { ...getActivityMap() };
          for (const [day, cnt] of Object.entries(parsed.activityDays)) {
            const n = parseInt(cnt, 10) || 0;
            if (n > (mergedAct[day] || 0)) mergedAct[day] = n;
          }
          localStorage.setItem('examforge_activity_days', JSON.stringify(mergedAct));
        }

        if (!skipRefresh) {
          refreshGlobalCountsAndSelects();
          if (state.activeTab === 'home') renderHomeDashboard();
          renderBank();
          renderTestsHub();
        }
        return { addedQ, updatedQ, addedTests, addedPdfs };
      }

      const STREAM_CHUNK_SIZE = 16 * 1024; // 16KB universal WebRTC SCTP safe chunk
      const MAX_BUFFERED_BYTES = 128 * 1024; // 128KB backpressure ceiling
      const BATCH_MAX_QS = 4; // Commit every 4 Qs straight to IndexedDB so mobile RAM stays tiny (<10 MB)
      const BATCH_MAX_CHARS = 1200 * 1024; // ~1.2 MB max JSON string per micro-batch

      async function sendP2PControl(conn, obj) {
        const json = JSON.stringify(obj);
        if (json.length <= 20000) {
          conn.send(obj);
          return;
        }
        const msgId = `ctrl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const total = Math.ceil(json.length / STREAM_CHUNK_SIZE);
        for (let i = 0; i < total; i++) {
          if (!conn.open) throw new Error('Connection closed while sending manifest');
          await waitForDataChannelDrain(conn);
          conn.send({ type: 'ctrl_chunk', msgId, idx: i, total, data: json.slice(i * STREAM_CHUNK_SIZE, (i + 1) * STREAM_CHUNK_SIZE) });
          if (i % 6 === 0) await bgYield();
        }
      }

      function createCtrlChunkHandler(onFullMessage) {
        const pendingCtrl = new Map();
        return async (rawMsg) => {
          if (rawMsg && rawMsg.type === 'ctrl_chunk') {
            let entry = pendingCtrl.get(rawMsg.msgId);
            if (!entry) {
              entry = { parts: new Array(rawMsg.total), received: 0, total: rawMsg.total };
              pendingCtrl.set(rawMsg.msgId, entry);
            }
            if (entry.parts[rawMsg.idx] === undefined) {
              entry.parts[rawMsg.idx] = rawMsg.data;
              entry.received++;
            }
            if (entry.received >= entry.total) {
              pendingCtrl.delete(rawMsg.msgId);
              const full = JSON.parse(entry.parts.join(''));
              await onFullMessage(full);
            }
            return;
          }
          await onFullMessage(rawMsg);
        };
      }

      function buildLocalManifest(includePdfs = false) {
        const q = {};
        for (const item of (state.questions || [])) {
          if (!item || !item.id) continue;
          q[item.id] = {
            ts: Number(item.updatedAt || item.lastAttemptedAt || item.createdAt || 0),
            att: Number(item.stats?.attempts ?? item.attempts ?? 0),
            sol: Boolean(item.solution || item.solutionImageDataUrl || item._hasSolImg) ? 1 : 0
          };
        }
        const t = (state.tests || []).map((x) => x?.id).filter(Boolean);
        const p = includePdfs ? (state.storedPdfs || []).map((x) => x?.id).filter(Boolean) : [];
        return { q, t, p };
      }

      function shouldSendQuestionToRemote(localQ, remoteEntry) {
        if (!remoteEntry) return true;
        const lTs = Number(localQ.updatedAt || localQ.lastAttemptedAt || localQ.createdAt || 0);
        const lAtt = Number(localQ.stats?.attempts ?? localQ.attempts ?? 0);
        const lSol = Boolean(localQ.solution || localQ.solutionImageDataUrl || localQ._hasSolImg) ? 1 : 0;
        return lTs > (remoteEntry.ts || 0) || lAtt > (remoteEntry.att || 0) || (lSol === 1 && !remoteEntry.sol);
      }

      function buildDeltaTransferPlan(remoteManifest, includePdfs = false) {
        const rm = remoteManifest || { q: {}, t: [], p: [] };
        const remoteQ = rm.q || {};
        const remoteT = new Set(rm.t || []);
        const remoteP = new Set(rm.p || []);

        const deltaTests = (state.tests || []).filter((t) => t && t.id && !remoteT.has(t.id));
        const metaPayload = stripGeminiApiKeyDeep({
          version: 2,
          exportedAt: Date.now(),
          categories: state.categories,
          folders: state.folders,
          hierFolders: state.hierFolders,
          savedTests: state.savedTests,
          testFolders: state.testFolders,
          subjectSections: typeof loadSubjectSectionsStore === 'function' ? loadSubjectSectionsStore() : {},
          chapterSections: typeof getChapterSectionOverrides === 'function' ? getChapterSectionOverrides() : {},
          bookmarkGroups: typeof getBookmarkGroups === 'function' ? getBookmarkGroups() : [],
          activityDays: typeof getActivityMap === 'function' ? getActivityMap() : {},
          tests: deltaTests
        });

        const deltaQIds = (state.questions || [])
          .filter((q) => q && q.id && shouldSendQuestionToRemote(q, remoteQ[q.id]))
          .map((q) => q.id);

        const qSlices = [];
        for (let i = 0; i < deltaQIds.length; i += BATCH_MAX_QS) {
          qSlices.push(deltaQIds.slice(i, i + BATCH_MAX_QS));
        }

        const pdfIds = includePdfs
          ? (state.storedPdfs || []).map((p) => p?.id).filter((id) => id && !remoteP.has(id))
          : [];

        const steps = [{ kind: 'meta', payload: metaPayload }];
        for (const ids of qSlices) steps.push({ kind: 'questions', ids });
        for (const pid of pdfIds) steps.push({ kind: 'pdf', pdfId: pid });

        return {
          steps,
          deltaQCount: deltaQIds.length,
          deltaTestCount: deltaTests.length,
          deltaPdfCount: pdfIds.length
        };
      }

      async function materializeDeltaStep(step) {
        if (step.kind === 'meta') return [step.payload];
        if (step.kind === 'questions') {
          await hydrateQuestionsBatch(step.ids);
          const outPayloads = [];
          let curQs = [];
          let curSize = 0;
          for (const id of step.ids) {
            const q = getQuestionByIdFast(id);
            if (!q) continue;
            const cleanQ = stripGeminiApiKeyDeep(q);
            const est = (cleanQ.imageDataUrl?.length || 0) + (cleanQ.solutionImageDataUrl?.length || 0) + (cleanQ.paragraphImageDataUrl?.length || 0) + (cleanQ.text?.length || 0) + 1024;
            if (curQs.length > 0 && curSize + est > BATCH_MAX_CHARS) {
              outPayloads.push({ questions: curQs });
              curQs = [];
              curSize = 0;
            }
            curQs.push(cleanQ);
            curSize += est;
          }
          if (curQs.length > 0) outPayloads.push({ questions: curQs });
          return outPayloads;
        }
        if (step.kind === 'pdf') {
          const p = await idbGet('pdfs', step.pdfId);
          if (!p || !p.id) return [];
          let entry = null;
          if (p.data instanceof Uint8Array || p.data instanceof ArrayBuffer) {
            const u8 = p.data instanceof Uint8Array ? p.data : new Uint8Array(p.data);
            if (u8.byteLength > 0 && u8.byteLength <= 35 * 1024 * 1024) {
              let bin = '';
              const stepSz = 0x8000;
              for (let i = 0; i < u8.length; i += stepSz) {
                bin += String.fromCharCode.apply(null, u8.subarray(i, i + stepSz));
              }
              entry = { id: p.id, role: p.role, name: p.name, mimeType: p.mimeType || 'application/pdf', b64: btoa(bin), createdAt: p.createdAt || Date.now() };
            }
          } else if (typeof p.data === 'string') {
            entry = { id: p.id, role: p.role, name: p.name, mimeType: p.mimeType || 'application/pdf', dataStr: p.data, isDataUrl: true, createdAt: p.createdAt || Date.now() };
          }
          return entry ? [{ pdfs: [entry] }] : [];
        }
        return [];
      }

      async function waitForDataChannelDrain(conn) {
        const dc = conn?.dataChannel || conn?._dc;
        if (!dc) return;
        if (dc.readyState && dc.readyState !== 'open') {
          throw new Error('Data channel closed while streaming');
        }
        if (dc.bufferedAmount <= MAX_BUFFERED_BYTES) return;
        try { dc.bufferedAmountLowThreshold = Math.floor(MAX_BUFFERED_BYTES / 2); } catch {}
        let spins = 0;
        while (conn.open && dc.readyState === 'open' && dc.bufferedAmount > MAX_BUFFERED_BYTES && spins < 1200) {
          await new Promise((resolve) => {
            let done = false;
            const finishWait = () => {
              if (done) return;
              done = true;
              dc.removeEventListener?.('bufferedamountlow', finishWait);
              clearTimeout(t);
              resolve();
            };
            const t = setTimeout(finishWait, 25);
            dc.addEventListener?.('bufferedamountlow', finishWait, { once: true });
          });
          spins++;
        }
        if (!conn.open || (dc.readyState && dc.readyState !== 'open')) {
          throw new Error('Data channel closed while waiting for buffer drain');
        }
        if (dc.bufferedAmount > MAX_BUFFERED_BYTES * 4) {
          throw new Error('WebRTC data channel stalled (backpressure timeout)');
        }
      }

      async function sendBatchesWithAck(conn, planOrBatches, label, waitAckFn) {
        const steps = Array.isArray(planOrBatches) ? planOrBatches : (planOrBatches?.steps || []);
        const totalSteps = steps.length;
        let wireBatchIdx = 0;
        for (let sIdx = 0; sIdx < totalSteps; sIdx++) {
          if (!conn.open) throw new Error('Connection closed mid-sync');
          const step = steps[sIdx];
          const payloads = step.payload !== undefined ? [step.payload] : await materializeDeltaStep(step);
          for (const payloadObj of payloads) {
            if (!conn.open) throw new Error('Connection closed mid-sync');
            const bIdx = wireBatchIdx++;
            const jsonStr = JSON.stringify(payloadObj);
            const totalChunks = Math.max(1, Math.ceil(jsonStr.length / STREAM_CHUNK_SIZE));
            conn.send({ type: 'stream_batch_start', batchIdx: bIdx, totalBatches: Math.max(totalSteps, wireBatchIdx), totalChunks, kind: step.kind });
            for (let ci = 0; ci < totalChunks; ci++) {
              if (!conn.open) throw new Error('Connection closed mid-sync');
              await waitForDataChannelDrain(conn);
              const slice = jsonStr.slice(ci * STREAM_CHUNK_SIZE, (ci + 1) * STREAM_CHUNK_SIZE);
              conn.send({ type: 'stream_chunk', batchIdx: bIdx, idx: ci, data: slice });
              if (ci % 4 === 0 || ci === totalChunks - 1) {
                const frac = (sIdx + (ci + 1) / totalChunks) / Math.max(1, totalSteps);
                setProgressUI(true, label, frac * 100, `Step ${sIdx + 1}/${totalSteps} (chunk ${ci + 1}/${totalChunks}) — keep both devices open...`);
                await bgYield();
              }
            }
            conn.send({ type: 'stream_batch_end', batchIdx: bIdx });
            // Wait for receiver to commit this micro-batch to IndexedDB & free RAM before sending the next!
            await waitAckFn(bIdx);
          }
        }
      }

      function createStreamReceiverState() {
        return {
          curBatch: null,
          existingMap: new Map(state.questions.map((q) => [q.id, q])),
          receivedQIds: new Set(),
          receivedTIds: new Set(),
          receivedPIds: new Set(),
          stats: { addedQ: 0, updatedQ: 0, addedTests: 0, addedPdfs: 0 }
        };
      }

      async function handleStreamReceiveMessage(conn, msg, peerName, rxState) {
        if (msg.type === 'stream_batch_start') {
          rxState.curBatch = {
            batchIdx: msg.batchIdx,
            totalBatches: msg.totalBatches || 1,
            totalChunks: msg.totalChunks || 1,
            parts: new Array(msg.totalChunks || 1),
            received: 0
          };
          return true;
        }
        if (msg.type === 'stream_chunk') {
          const b = rxState.curBatch;
          if (!b || b.batchIdx !== msg.batchIdx) return true;
          b.parts[msg.idx] = msg.data;
          b.received++;
          if (b.received % 4 === 0 || b.received === b.totalChunks) {
            const frac = (b.batchIdx + b.received / Math.max(1, b.totalChunks)) / Math.max(1, b.totalBatches);
            setProgressUI(true, `Receiving from ${peerName}...`, frac * 100, `Saving batch ${b.batchIdx + 1}/${b.totalBatches} (+${rxState.stats.addedQ} Qs saved so far)...`);
          }
          return true;
        }
        if (msg.type === 'stream_batch_end') {
          const b = rxState.curBatch;
          rxState.curBatch = null;
          if (!b) {
            conn.send({ type: 'stream_batch_ack', batchIdx: msg.batchIdx });
            return true;
          }
          const parsed = JSON.parse(b.parts.join(''));
          b.parts = null; // Free chunk strings immediately
          if (Array.isArray(parsed?.questions)) {
            for (const q of parsed.questions) if (q?.id) rxState.receivedQIds.add(q.id);
          }
          if (Array.isArray(parsed?.tests)) {
            for (const t of parsed.tests) if (t?.id) rxState.receivedTIds.add(t.id);
          }
          if (Array.isArray(parsed?.pdfs)) {
            for (const p of parsed.pdfs) if (p?.id) rxState.receivedPIds.add(p.id);
          }
          const st = await mergeIncomingSnapshot(parsed, { skipRefresh: true, existingMap: rxState.existingMap });
          rxState.stats.addedQ += st.addedQ;
          rxState.stats.updatedQ += st.updatedQ;
          rxState.stats.addedTests += st.addedTests;
          rxState.stats.addedPdfs += st.addedPdfs;
          conn.send({ type: 'stream_batch_ack', batchIdx: msg.batchIdx });
          return true;
        }
        return false;
      }

      async function refreshUIAfterSync() {
        if (typeof flushQuestionsLightIndexNow === 'function') {
          await flushQuestionsLightIndexNow();
        }
        refreshGlobalCountsAndSelects();
        if (state.activeTab === 'home') renderHomeDashboard();
        renderBank();
        renderTestsHub();
      }

      async function probeRelayReachability() {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 4500);
          await fetch('https://0.peerjs.com/peerjs/id?ts=' + Date.now(), { mode: 'cors', cache: 'no-store', signal: ctrl.signal });
          clearTimeout(t);
          return true;
        } catch {
          return false;
        }
      }

      function scheduleAutoReconnect() {
        if (autoReconnectTimer) return;
        if (!navigator.onLine) {
          setStatusUI('error', 'Offline — waiting for internet connection');
          return;
        }
        const modalOpen = !document.getElementById('p2p-sync-modal')?.classList.contains('hidden');
        if (!modalOpen && getPairedDevices().length === 0) return;
        if (reconnectAttempts >= 4) {
          const reason = lastRelayError ? ` (${lastRelayError})` : '';
          setStatusUI('error', `Relay failed${reason} — lower Brave Shields / check Wi-Fi or tap Reconnect`);
          return;
        }
        const delayMs = lastRelayErrorType === 'unavailable-id'
          ? 5000
          : Math.min(16000, 1500 * Math.pow(2, reconnectAttempts));
        reconnectAttempts++;
        const reasonSuffix = lastRelayError ? ` [${lastRelayError}]` : '';
        setStatusUI('connecting', `Reconnecting to relay (${reconnectAttempts}/4)${reasonSuffix}...`);
        autoReconnectTimer = setTimeout(() => {
          autoReconnectTimer = null;
          if (!peerReady && navigator.onLine) ensurePeerConnected({ forceFresh: lastRelayErrorType === 'unavailable-id' });
        }, delayMs);
      }

      function ensurePeerConnected({ forceFresh = false } = {}) {
        if (peerInstance && !peerInstance.destroyed && !peerInstance.disconnected && peerReady && !forceFresh) {
          return Promise.resolve(peerInstance);
        }
        if (connectPromise && !forceFresh) return connectPromise;

        if (autoReconnectTimer) {
          clearTimeout(autoReconnectTimer);
          autoReconnectTimer = null;
        }

        const runConnect = () => new Promise(async (resolve) => {
          if (typeof window.Peer !== 'function') {
            for (let wi = 0; wi < 20 && typeof window.Peer !== 'function'; wi++) {
              await new Promise((r) => setTimeout(r, 200));
            }
          }
          if (typeof window.Peer !== 'function') {
            setStatusUI('error', 'PeerJS unavailable — check internet or lower Brave Shields');
            resolve(null);
            return;
          }
          if (!navigator.onLine) {
            setStatusUI('error', 'Offline — check your internet connection');
            resolve(null);
            return;
          }

          // Fast-path: if Peer exists and is merely disconnected, call reconnect() instead of destroying (avoids unavailable-id)
          if (!forceFresh && peerInstance && !peerInstance.destroyed && peerInstance.disconnected) {
            const existing = peerInstance;
            setStatusUI('connecting', 'Reconnecting to signaling relay...');
            let settled = false;
            const done = (val) => { if (!settled) { settled = true; resolve(val); } };
            const onOpen = () => {
              clearTimeout(rt);
              existing.off('open', onOpen);
              peerReady = true;
              reconnectAttempts = 0;
              setStatusUI('ready', 'Ready & Listening — keep ForgePrep open on both devices');
              done(existing);
            };
            const rt = setTimeout(() => {
              existing.off('open', onOpen);
              done(null);
            }, 5000);
            existing.on('open', onOpen);
            try {
              existing.reconnect();
              return;
            } catch {
              clearTimeout(rt);
              existing.off('open', onOpen);
            }
          }

          const self = getSelfIdentity();
          setStatusUI('connecting', 'Connecting to signaling relay...');
          try {
            if (peerInstance && !peerInstance.destroyed) peerInstance.destroy();
          } catch {}
          peerReady = false;
          const p = new window.Peer(self.peerId, {
            debug: 0,
            pingInterval: 5000,
            config: P2P_ICE_CONFIG
          });
          peerInstance = p;

          let settled = false;
          const done = (val) => { if (!settled) { settled = true; resolve(val); } };
          const timeout = setTimeout(() => {
            if (!peerReady && peerInstance === p) {
              setStatusUI('error', 'Signaling relay timeout — tap Reconnect (or lower Brave Shields)');
            }
            done(peerReady ? p : null);
          }, 11000);

          p.on('open', () => {
            if (peerInstance !== p) return;
            clearTimeout(timeout);
            peerReady = true;
            reconnectAttempts = 0;
            lastRelayError = '';
            lastRelayErrorType = '';
            setStatusUI('ready', 'Ready & Listening — keep ForgePrep open on both devices');
            done(p);
          });

          p.on('error', (err) => {
            if (peerInstance !== p) return;
            clearTimeout(timeout);
            if (err?.type === 'peer-unavailable' && typeof activePeerUnavailableCb === 'function') {
              activePeerUnavailableCb();
              return;
            }
            if (err?.type === 'unavailable-id') {
              peerReady = false;
              lastRelayErrorType = 'unavailable-id';
              lastRelayError = 'ID held by previous tab';
              setStatusUI('error', 'Device ID busy (close other ForgePrep tab or wait 5s)');
              done(null);
              return;
            }
            if (err?.type !== 'peer-unavailable') {
              peerReady = false;
              lastRelayErrorType = err?.type || 'network';
              lastRelayError = err?.type ? `${err.type}` : 'network blocked';
              setStatusUI('error', `Relay error (${lastRelayError}) — checking connection...`);
              probeRelayReachability().then((reachable) => {
                if (peerReady || peerInstance !== p) return;
                if (!reachable) {
                  lastRelayError = '0.peerjs.com blocked/unreachable';
                  setStatusUI('error', '0.peerjs.com blocked on this browser/Wi-Fi — lower Brave Shields or use Export/Import');
                }
              });
            }
            done(peerReady ? p : null);
          });

          p.on('disconnected', () => {
            if (peerInstance !== p) return;
            peerReady = false;
            scheduleAutoReconnect();
          });

          p.on('close', () => {
            if (peerInstance !== p) return;
            peerReady = false;
          });

          p.on('connection', (conn) => handleIncomingConnection(conn));
        });

        connectPromise = runConnect().then(async (res) => {
          // If fast-path reconnect() timed out, automatically fall back to a fresh Peer instance once
          if (!res && !forceFresh && peerInstance && !peerInstance.destroyed && peerInstance.disconnected && navigator.onLine) {
            return await ensurePeerConnected({ forceFresh: true });
          }
          return res;
        }).finally(() => {
          connectPromise = null;
        });
        return connectPromise;
      }

      function attachIceDiagnostics(conn, onFailedCb) {
        let iceChecking = false;
        let iceFailed = false;
        const bind = () => {
          const pc = conn && conn.peerConnection;
          if (!pc || pc._fpIceBound) return;
          pc._fpIceBound = true;
          pc.addEventListener('iceconnectionstatechange', () => {
            const st = pc.iceConnectionState;
            if (st === 'checking') iceChecking = true;
            if (st === 'failed') {
              iceFailed = true;
              if (typeof onFailedCb === 'function') onFailedCb();
            }
          });
        };
        bind();
        setTimeout(bind, 150);
        setTimeout(bind, 600);
        return () => ({ iceChecking, iceFailed });
      }

      function handleIncomingConnection(conn) {
        const self = getSelfIdentity();
        let authedPeer = null;
        let remoteManifest = null;
        let syncIncludePdfs = false;
        const rxState = createStreamReceiverState();
        const pendingAcks = new Map();

        const waitAck = (batchIdx) => new Promise((res, rej) => {
          const t = setTimeout(() => { pendingAcks.delete(batchIdx); rej(new Error('Sync timed out waiting for device ACK')); }, 45000);
          pendingAcks.set(batchIdx, (err) => {
            clearTimeout(t);
            if (err) rej(err);
            else res();
          });
        });

        conn.on('close', () => {
          for (const cb of pendingAcks.values()) { try { cb(new Error('Connection closed')); } catch {} }
          pendingAcks.clear();
          if (rxState.stats.addedQ > 0 || rxState.stats.updatedQ > 0) {
            refreshUIAfterSync().catch(() => {});
          }
        });
        conn.on('error', () => {
          for (const cb of pendingAcks.values()) { try { cb(new Error('Connection error')); } catch {} }
          pendingAcks.clear();
        });
        const onConnMsg = createCtrlChunkHandler(async (msg) => {
          if (!msg || typeof msg !== 'object') return;

          // 1. Pairing handshake
          if (msg.type === 'pair_hello') {
            if (msg.targetSecret !== self.secret) {
              conn.send({ type: 'auth_error', message: 'Invalid pairing key' });
              setTimeout(() => conn.close(), 150);
              return;
            }
            upsertPairedDevice({ peerId: msg.peerId, name: msg.name, secret: msg.reverseSecret });
            conn.send({ type: 'pair_ack', peerId: self.peerId, name: self.name });
            showToast(`Paired with "${msg.name}"! You can now tap Sync anytime.`);
            playExamForgeSound('pdf_done');
            return;
          }

          // 2. Streaming Delta Sync v2 handshake
          if (msg.type === 'sync_hello_v2' || msg.type === 'sync_hello') {
            const paired = getPairedDevices().find((d) => d.peerId === msg.peerId);
            const validSecret = (msg.targetSecret === self.secret) || (paired && msg.senderSecret === paired.secret);
            if (!validSecret) {
              conn.send({ type: 'auth_error', message: 'Device not paired or key mismatch' });
              setTimeout(() => conn.close(), 150);
              return;
            }
            if (msg.type === 'sync_hello') {
              conn.send({ type: 'auth_error', message: 'Please refresh ForgePrep on the other device so both are on v2.47+.' });
              setTimeout(() => conn.close(), 200);
              return;
            }
            authedPeer = paired || { peerId: msg.peerId, name: msg.name || 'Paired Device', secret: msg.senderSecret || self.secret };
            if (msg.name && paired && paired.name !== msg.name) {
              upsertPairedDevice({ ...paired, name: msg.name });
            }
            remoteManifest = msg.manifest || { q: {}, t: [], p: [] };
            syncIncludePdfs = !!msg.includePdfs || !!document.getElementById('p2p-include-pdfs')?.checked;
            await sendP2PControl(conn, { type: 'sync_manifest_v2', name: self.name, manifest: buildLocalManifest(syncIncludePdfs) });
            setProgressUI(true, `Syncing with ${authedPeer.name}...`, 8, 'Exchanged manifest — receiving only new/updated items...');
            return;
          }

          if (!authedPeer) return;

          if (msg.type === 'stream_batch_ack') {
            const fn = pendingAcks.get(msg.batchIdx);
            if (fn) { pendingAcks.delete(msg.batchIdx); fn(); }
            return;
          }

          try {
            if (await handleStreamReceiveMessage(conn, msg, authedPeer.name, rxState)) return;
          } catch (err) {
            setProgressUI(false);
            showToast('Incoming sync batch failed: ' + err.message, 'error');
            try { conn.close(); } catch {}
            return;
          }

          if (msg.type === 'stream_phase_done') {
            try {
              // Refresh remoteManifest with anything we just received so we never echo it back
              const mergedQ = { ...(remoteManifest?.q || {}) };
              for (const qid of rxState.receivedQIds) {
                const cur = getQuestionByIdFast(qid);
                mergedQ[qid] = {
                  ts: Number(cur?.updatedAt || cur?.lastAttemptedAt || cur?.createdAt || Date.now()),
                  att: Number(cur?.stats?.attempts ?? cur?.attempts ?? 0),
                  sol: Boolean(cur?.solution || cur?.solutionImageDataUrl || cur?._hasSolImg) ? 1 : 0
                };
              }
              const mergedRemote = {
                q: mergedQ,
                t: Array.from(new Set([...(remoteManifest?.t || []), ...rxState.receivedTIds])),
                p: Array.from(new Set([...(remoteManifest?.p || []), ...rxState.receivedPIds]))
              };
              const plan = buildDeltaTransferPlan(mergedRemote, syncIncludePdfs);
              await sendBatchesWithAck(conn, plan, `Sending updates to ${authedPeer.name}...`, waitAck);
              conn.send({ type: 'sync_all_done' });
              await refreshUIAfterSync();
              upsertPairedDevice({ ...authedPeer, lastSyncAt: Date.now() });
              setProgressUI(true, 'Sync Complete!', 100, `Merged +${rxState.stats.addedQ} new Qs, ${rxState.stats.updatedQ} updated, +${rxState.stats.addedTests} tests`);
              setTimeout(() => setProgressUI(false), 1800);
              playExamForgeSound('pdf_done');
              showToast(`Synced with ${authedPeer.name}! (+${rxState.stats.addedQ} Qs, ${rxState.stats.updatedQ} updated)`);
            } catch (err) {
              setProgressUI(false);
              showToast('Reply sync failed: ' + err.message, 'error');
            }
          }
        });
        conn.on('data', onConnMsg);
      }

      async function pairWithCode(rawCode) {
        let info;
        try {
          info = parsePairingPayload(rawCode);
        } catch (err) {
          showToast('Invalid QR / pairing code: ' + err.message, 'error');
          return;
        }
        const self = getSelfIdentity();
        if (info.peerId === self.peerId) {
          showToast('That is this same device! Scan from a different device.', 'info');
          return;
        }
        const peer = await ensurePeerConnected();
        if (!peer) {
          showToast('Cannot connect to signaling relay right now.', 'error');
          return;
        }
        setProgressUI(true, `Pairing with ${info.name}...`, 35, 'Make sure ForgePrep is open on the other device too...');
        const conn = peer.connect(info.peerId, { reliable: true });
        let finished = false;
        const getIceState = attachIceDiagnostics(conn, () => {
          if (!finished) {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            showToast(`Direct P2P to "${info.name}" was blocked by 5G/NAT firewall or Brave Shields. Put both devices on the same Wi-Fi and try again.`, 'error');
            try { conn.close(); } catch {}
          }
        });
        const nudgeTimer = setTimeout(() => {
          if (!finished) {
            setProgressUI(true, `Waiting for "${info.name}"...`, 35, `Make sure ForgePrep is open on "${info.name}" and shows green "Ready & Listening"...`);
          }
        }, 5000);
        const clearPairTimers = () => { clearTimeout(timer); clearTimeout(nudgeTimer); activePeerUnavailableCb = null; };
        activePeerUnavailableCb = () => {
          if (!finished) {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            showToast(`"${info.name}" wasn't detected — open ForgePrep on that device and make sure it shows green "Ready & Listening"!`, 'error');
            try { conn.close(); } catch {}
          }
        };
        const timer = setTimeout(() => {
          if (!finished) {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            const ice = getIceState();
            const msg = ice.iceChecking || ice.iceFailed
              ? `Direct P2P to "${info.name}" timed out (blocked by 5G NAT / firewall or Brave Shields). Put both devices on the same Wi-Fi and try again.`
              : `Could not reach "${info.name}". Make sure both devices show green "Ready & Listening" (and try same Wi-Fi).`;
            showToast(msg, 'error');
            try { conn.close(); } catch {}
          }
        }, 18000);

        conn.on('open', () => {
          conn.send({
            type: 'pair_hello',
            targetSecret: info.secret,
            peerId: self.peerId,
            name: self.name,
            reverseSecret: self.secret
          });
        });

        conn.on('data', (msg) => {
          if (finished) return;
          if (msg?.type === 'pair_ack') {
            finished = true;
            clearPairTimers();
            upsertPairedDevice({ peerId: info.peerId, name: msg.name || info.name, secret: info.secret });
            setProgressUI(true, 'Device Paired!', 100, `Paired with ${msg.name || info.name}. Tap Sync anytime!`);
            setTimeout(() => setProgressUI(false), 1500);
            playExamForgeSound('pdf_done');
            showToast(`Paired with "${msg.name || info.name}"!`);
            const inp = document.getElementById('p2p-manual-code-input');
            if (inp) inp.value = '';
            setTimeout(() => { try { conn.close(); } catch {} }, 300);
          } else if (msg?.type === 'auth_error') {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            showToast(msg.message || 'Pairing rejected', 'error');
            try { conn.close(); } catch {}
          }
        });

        conn.on('close', () => {
          if (!finished) {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            showToast(`Pairing connection to "${info.name}" closed early. Ensure both devices stay open and try again.`, 'error');
          }
        });

        conn.on('error', () => {
          if (!finished) {
            finished = true;
            clearPairTimers();
            setProgressUI(false);
            showToast(`Could not pair with "${info.name}". Ensure both devices are open.`, 'error');
          }
        });
      }

      async function syncWithPairedDevice(dev) {
        const peer = await ensurePeerConnected();
        if (!peer) {
          showToast('Not connected to signaling relay.', 'error');
          return false;
        }
        const self = getSelfIdentity();
        const includePdfs = !!document.getElementById('p2p-include-pdfs')?.checked;
        setProgressUI(true, `Connecting to ${dev.name}...`, 5, 'Both devices must have ForgePrep open right now...');

        return await runWithBackgroundKeepAlive('P2P Sync', () => new Promise((resolve) => {
          const conn = peer.connect(dev.peerId, { reliable: true });
          const rxState = createStreamReceiverState();
          const pendingAcks = new Map();
          let done = false;
          const finish = (ok) => {
            if (done) return;
            done = true;
            clearTimeout(timeout);
            clearTimeout(nudgeTimer);
            activePeerUnavailableCb = null;
            for (const fn of pendingAcks.values()) { try { fn(new Error('Connection closed')); } catch {} }
            pendingAcks.clear();
            resolve(ok);
          };

          const getIceState = attachIceDiagnostics(conn, () => {
            if (!done) {
              setProgressUI(false);
              showToast(`"${dev.name}" is online, but direct P2P was blocked by 5G/NAT firewall or Brave Shields. Connect both to the same Wi-Fi (and lower Brave Shields) and tap Sync again.`, 'error');
              try { conn.close(); } catch {}
              finish(false);
            }
          });

          const waitAck = (batchIdx) => new Promise((res, rej) => {
            const t = setTimeout(() => { pendingAcks.delete(batchIdx); rej(new Error('Other device stopped responding')); }, 45000);
            pendingAcks.set(batchIdx, (err) => {
              clearTimeout(t);
              if (err) rej(err);
              else res();
            });
          });

          const nudgeTimer = setTimeout(() => {
            if (!done) {
              const ice = getIceState();
              setProgressUI(
                true,
                ice.iceChecking ? `Negotiating direct P2P with "${dev.name}"...` : `Waiting for "${dev.name}"...`,
                8,
                ice.iceChecking
                  ? `Found "${dev.name}" — establishing encrypted WebRTC tunnel (same Wi-Fi works fastest)...`
                  : `Make sure ForgePrep is open on "${dev.name}" and shows green "Ready & Listening"...`
              );
            }
          }, 5000);

          activePeerUnavailableCb = () => {
            if (!done) {
              setProgressUI(false);
              showToast(`"${dev.name}" wasn't detected — open ForgePrep on that device and make sure it shows green "Ready & Listening"!`, 'error');
              try { conn.close(); } catch {}
              finish(false);
            }
          };

          const timeout = setTimeout(() => {
            setProgressUI(false);
            const ice = getIceState();
            const msg = ice.iceChecking || ice.iceFailed
              ? `Found "${dev.name}", but direct P2P timed out (5G NAT/firewall or Brave Shields). Put both devices on the same Wi-Fi (lower Brave Shields) and tap Sync again.`
              : `Could not connect to "${dev.name}". Make sure both devices show green "Ready & Listening" (and try same Wi-Fi).`;
            showToast(msg, 'error');
            try { conn.close(); } catch {}
            finish(false);
          }, 18000);

          conn.on('open', async () => {
            try {
              await sendP2PControl(conn, {
                type: 'sync_hello_v2',
                peerId: self.peerId,
                name: self.name,
                targetSecret: dev.secret,
                senderSecret: self.secret,
                includePdfs,
                manifest: buildLocalManifest(includePdfs)
              });
            } catch (err) {
              setProgressUI(false);
              showToast('Sync handshake failed: ' + err.message, 'error');
              finish(false);
            }
          });

          const onSyncData = createCtrlChunkHandler(async (msg) => {
            if (!msg || typeof msg !== 'object') return;
            if (msg.type === 'auth_error') {
              setProgressUI(false);
              showToast(msg.message || 'Auth failed — try re-pairing this device.', 'error');
              try { conn.close(); } catch {}
              finish(false);
              return;
            }
            if (msg.type === 'stream_batch_ack') {
              const fn = pendingAcks.get(msg.batchIdx);
              if (fn) { pendingAcks.delete(msg.batchIdx); fn(); }
              return;
            }
            if (msg.type === 'sync_manifest_v2') {
              clearTimeout(timeout);
              clearTimeout(nudgeTimer);
              activePeerUnavailableCb = null;
              try {
                const plan = buildDeltaTransferPlan(msg.manifest, includePdfs);
                setProgressUI(true, `Sending to ${dev.name}...`, 10, plan.deltaQCount > 0 ? `Streaming ${plan.deltaQCount} new/updated Q(s) in memory-safe batches...` : 'Syncing metadata & checking for updates from other device...');
                await sendBatchesWithAck(conn, plan, `Sending to ${dev.name}...`, waitAck);
                conn.send({ type: 'stream_phase_done' });
                setProgressUI(true, `Receiving from ${dev.name}...`, 15, 'Waiting for updates from other device...');
              } catch (err) {
                setProgressUI(false);
                showToast('Sync send failed: ' + err.message, 'error');
                try { conn.close(); } catch {}
                finish(false);
              }
              return;
            }
            try {
              if (await handleStreamReceiveMessage(conn, msg, dev.name, rxState)) return;
            } catch (err) {
              setProgressUI(false);
              showToast('Merge failed: ' + err.message, 'error');
              try { conn.close(); } catch {}
              finish(false);
              return;
            }
            if (msg.type === 'sync_all_done') {
              await refreshUIAfterSync();
              upsertPairedDevice({ ...dev, lastSyncAt: Date.now() });
              setProgressUI(true, 'Sync Complete!', 100, `Synced with ${dev.name}: +${rxState.stats.addedQ} new Qs, ${rxState.stats.updatedQ} updated, +${rxState.stats.addedTests} tests`);
              setTimeout(() => setProgressUI(false), 1800);
              playExamForgeSound('pdf_done');
              showToast(`Synced with ${dev.name}! (+${rxState.stats.addedQ} Qs, ${rxState.stats.updatedQ} updated)`);
              setTimeout(() => { try { conn.close(); } catch {} }, 300);
              finish(true);
            }
          });
          conn.on('data', onSyncData);

          conn.on('close', async () => {
            if (!done) {
              if (rxState.stats.addedQ > 0 || rxState.stats.updatedQ > 0) {
                await refreshUIAfterSync();
                showToast(`Connection closed early — saved +${rxState.stats.addedQ} Qs so far. Tap Sync again to resume!`, 'info');
              } else {
                showToast(`Connection to "${dev.name}" closed before sync finished.`, 'error');
              }
              setProgressUI(false);
              finish(false);
            }
          });

          conn.on('error', () => {
            if (!done) {
              setProgressUI(false);
              showToast(`Could not reach "${dev.name}". Make sure ForgePrep is open on both devices.`, 'error');
              finish(false);
            }
          });
        }));
      }

      function renderPairedDevicesList() {
        const listEl = document.getElementById('p2p-paired-list');
        const syncAllBtn = document.getElementById('p2p-sync-all-btn');
        if (!listEl) return;
        const peers = getPairedDevices();
        if (syncAllBtn) syncAllBtn.classList.toggle('hidden', peers.length < 2);

        if (peers.length === 0) {
          listEl.innerHTML = `<div class="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
            No devices paired yet. Click <strong>Show My QR</strong> on one device and <strong>Scan QR</strong> on your phone, tablet, or other laptop.
          </div>`;
          return;
        }
        listEl.innerHTML = peers.map((dev) => {
          const isConfirming = pendingUnpairId === dev.peerId;
          return `
            <div class="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-bold text-slate-900 truncate">${escapeHtml(dev.name || 'Paired Device')}</span>
                  <span class="text-[10px] font-mono text-slate-400">${escapeHtml(dev.peerId.slice(0, 10))}</span>
                </div>
                <p class="text-[11px] text-slate-500">${escapeHtml(formatRelTime(dev.lastSyncAt))}</p>
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" data-p2p-sync="${escapeHtml(dev.peerId)}" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition">Sync</button>
                ${isConfirming
                  ? `<button type="button" data-p2p-unpair-yes="${escapeHtml(dev.peerId)}" class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold">Confirm</button>
                     <button type="button" data-p2p-unpair-no="1" class="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-semibold">Cancel</button>`
                  : `<button type="button" data-p2p-unpair="${escapeHtml(dev.peerId)}" class="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition" title="Unpair device"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>`
                }
              </div>
            </div>
          `;
        }).join('');
        if (window.lucide) lucide.createIcons();
      }

      async function stopQrScanner() {
        const panel = document.getElementById('p2p-scanner-panel');
        if (panel) panel.classList.add('hidden');
        if (qrScanner) {
          try { await qrScanner.stop(); } catch {}
          try { qrScanner.clear(); } catch {}
          qrScanner = null;
        }
      }

      async function startQrScanner() {
        const panel = document.getElementById('p2p-scanner-panel');
        if (!panel) return;
        if (typeof window.Html5Qrcode !== 'function') {
          showToast('QR scanner library unavailable offline — paste the Pairing Code below instead.', 'info');
          return;
        }
        await stopQrScanner();
        panel.classList.remove('hidden');
        try {
          qrScanner = new window.Html5Qrcode('p2p-qr-reader');
          await qrScanner.start(
            { facingMode: 'environment' },
            { fps: 10, qrbox: { width: 220, height: 220 } },
            async (decodedText) => {
              await stopQrScanner();
              await pairWithCode(decodedText);
            },
            () => {}
          );
        } catch (err) {
          await stopQrScanner();
          showToast('Camera access unavailable — paste the Pairing Code below instead.', 'info');
        }
      }

      function openP2pSyncModal() {
        const modal = document.getElementById('p2p-sync-modal');
        if (!modal) return;
        const self = getSelfIdentity();
        const nameInp = document.getElementById('p2p-self-name');
        const idPill = document.getElementById('p2p-self-id-pill');
        if (nameInp) nameInp.value = self.name;
        if (idPill) idPill.textContent = `ID: ${self.peerId.slice(0, 10)}`;
        pendingUnpairId = null;
        renderPairedDevicesList();
        modal.classList.remove('hidden');
        if (window.lucide) lucide.createIcons();
        ensurePeerConnected();
      }

      function closeP2pSyncModal() {
        stopQrScanner();
        document.getElementById('p2p-sync-modal')?.classList.add('hidden');
      }

      // Wire buttons
      document.getElementById('sidebar-p2p-sync-btn')?.addEventListener('click', openP2pSyncModal);
      document.getElementById('bank-p2p-sync-btn')?.addEventListener('click', openP2pSyncModal);
      document.getElementById('p2p-close-btn')?.addEventListener('click', closeP2pSyncModal);
      document.getElementById('p2p-sync-modal')?.addEventListener('click', (e) => {
        if (e.target.id === 'p2p-sync-modal') closeP2pSyncModal();
      });

      document.getElementById('p2p-reconnect-btn')?.addEventListener('click', () => {
        reconnectAttempts = 0;
        lastRelayError = '';
        lastRelayErrorType = '';
        peerReady = false;
        ensurePeerConnected({ forceFresh: true });
      });

      document.getElementById('p2p-self-name')?.addEventListener('change', (e) => {
        const self = getSelfIdentity();
        self.name = (e.target.value || '').trim().slice(0, 32) || detectDefaultDeviceName();
        e.target.value = self.name;
        saveSelfIdentity(self);
        if (!document.getElementById('p2p-qr-panel')?.classList.contains('hidden')) renderQrCodeBox();
        showToast('Device name saved');
      });

      document.getElementById('p2p-toggle-qr-btn')?.addEventListener('click', () => {
        const panel = document.getElementById('p2p-qr-panel');
        if (!panel) return;
        const willShow = panel.classList.contains('hidden');
        panel.classList.toggle('hidden', !willShow);
        if (willShow) {
          stopQrScanner();
          renderQrCodeBox();
        }
      });

      document.getElementById('p2p-scan-qr-btn')?.addEventListener('click', () => {
        document.getElementById('p2p-qr-panel')?.classList.add('hidden');
        startQrScanner();
      });
      document.getElementById('p2p-stop-scan-btn')?.addEventListener('click', stopQrScanner);

      document.getElementById('p2p-copy-code-btn')?.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(makePairingPayload());
          showToast('Pairing code copied! Paste it on your other device.');
        } catch {
          showToast('Could not access clipboard.', 'error');
        }
      });

      document.getElementById('p2p-rotate-secret-btn')?.addEventListener('click', () => {
        const self = getSelfIdentity();
        self.secret = randHex(24);
        saveSelfIdentity(self);
        renderQrCodeBox();
        showToast('Generated fresh pairing key (new devices will use this key).', 'info');
      });

      document.getElementById('p2p-pair-code-btn')?.addEventListener('click', () => {
        const val = document.getElementById('p2p-manual-code-input')?.value || '';
        pairWithCode(val);
      });

      document.getElementById('p2p-paired-list')?.addEventListener('click', async (e) => {
        const syncBtn = e.target.closest('[data-p2p-sync]');
        if (syncBtn) {
          const dev = getPairedDevices().find((d) => d.peerId === syncBtn.dataset.p2pSync);
          if (dev) await syncWithPairedDevice(dev);
          return;
        }
        const unpairBtn = e.target.closest('[data-p2p-unpair]');
        if (unpairBtn) {
          pendingUnpairId = unpairBtn.dataset.p2pUnpair;
          renderPairedDevicesList();
          return;
        }
        const yesBtn = e.target.closest('[data-p2p-unpair-yes]');
        if (yesBtn) {
          const id = yesBtn.dataset.p2pUnpairYes;
          savePairedDevices(getPairedDevices().filter((d) => d.peerId !== id));
          pendingUnpairId = null;
          renderPairedDevicesList();
          showToast('Device unpaired', 'info');
          return;
        }
        if (e.target.closest('[data-p2p-unpair-no]')) {
          pendingUnpairId = null;
          renderPairedDevicesList();
        }
      });

      document.getElementById('p2p-sync-all-btn')?.addEventListener('click', async () => {
        const peers = getPairedDevices();
        let okCount = 0;
        for (const dev of peers) {
          const ok = await syncWithPairedDevice(dev);
          if (ok) okCount++;
        }
        if (okCount === 0) showToast('No paired devices were open to sync right now.', 'info');
        else showToast(`Synced with ${okCount}/${peers.length} paired device(s)!`);
      });

      updateSidebarP2pBadge();
      // Auto-listen quietly in background if user already has paired devices so another device can tap Sync immediately!
      if (getPairedDevices().length > 0 && navigator.onLine) {
        setTimeout(() => { if (typeof window.Peer === 'function') ensurePeerConnected(); }, 2500);
      }

      // Auto-recover signaling connection whenever user returns to the tab, wakes device, or regains internet
      const maybeAutoReconnectP2p = () => {
        if (!navigator.onLine || typeof window.Peer !== 'function') return;
        const modalOpen = !document.getElementById('p2p-sync-modal')?.classList.contains('hidden');
        if (!modalOpen && getPairedDevices().length === 0) return;
        if (!peerReady || !peerInstance || peerInstance.destroyed || peerInstance.disconnected) {
          reconnectAttempts = 0;
          ensurePeerConnected({ forceFresh: false });
        }
      };
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') maybeAutoReconnectP2p();
      });
      window.addEventListener('focus', maybeAutoReconnectP2p);
      window.addEventListener('online', maybeAutoReconnectP2p);
      window.addEventListener('pagehide', () => {
        try {
          if (peerInstance && !peerInstance.destroyed) peerInstance.destroy();
        } catch {}
      });
    })();


