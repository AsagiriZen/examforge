    // ==================== ZERO-DEPENDENCY STORE-MODE ZIP (FULL DB + PDFs EXPORT/IMPORT) ====================
    const _crcTable = (() => {
      const t = new Uint32Array(256);
      for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        t[i] = c >>> 0;
      }
      return t;
    })();
    function _crc32(bytes) {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < bytes.length; i++) c = _crcTable[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    }
    function buildZipBlob(entries) {
      // entries: [{ name: string, data: Uint8Array }]
      const enc = new TextEncoder();
      const localParts = [];
      const centralParts = [];
      let offset = 0;
      for (const e of entries) {
        const nameBytes = enc.encode(e.name);
        const data = e.data instanceof Uint8Array ? e.data : new Uint8Array(e.data);
        const crc = _crc32(data);
        const lh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lh.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true); // UTF-8
        lv.setUint16(8, 0, true); // Store
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.length, true);
        lv.setUint32(22, data.length, true);
        lv.setUint16(26, nameBytes.length, true);
        lh.set(nameBytes, 30);
        localParts.push(lh, data);

        const ch = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(ch.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, data.length, true);
        cv.setUint32(24, data.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, offset, true);
        ch.set(nameBytes, 46);
        centralParts.push(ch);

        offset += lh.length + data.length;
      }
      const centralSize = centralParts.reduce((s, a) => s + a.length, 0);
      const eocd = new Uint8Array(22);
      const ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, entries.length, true);
      ev.setUint16(10, entries.length, true);
      ev.setUint32(12, centralSize, true);
      ev.setUint32(16, offset, true);
      return new Blob([...localParts, ...centralParts, eocd], { type: 'application/zip' });
    }
    function parseZipArrayBuffer(buf) {
      const bytes = new Uint8Array(buf);
      const view = new DataView(buf);
      const dec = new TextDecoder();
      let eocdOff = -1;
      for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
        if (view.getUint32(i, true) === 0x06054b50) { eocdOff = i; break; }
      }
      if (eocdOff === -1) throw new Error('Not a valid ZIP archive');
      const count = view.getUint16(eocdOff + 10, true);
      let cdOff = view.getUint32(eocdOff + 16, true);
      const files = {};
      for (let i = 0; i < count; i++) {
        if (view.getUint32(cdOff, true) !== 0x02014b50) break;
        const method = view.getUint16(cdOff + 10, true);
        const compSize = view.getUint32(cdOff + 20, true);
        const nameLen = view.getUint16(cdOff + 28, true);
        const extraLen = view.getUint16(cdOff + 30, true);
        const cmtLen = view.getUint16(cdOff + 32, true);
        const lhOff = view.getUint32(cdOff + 42, true);
        const name = dec.decode(bytes.subarray(cdOff + 46, cdOff + 46 + nameLen));
        const lhNameLen = view.getUint16(lhOff + 26, true);
        const lhExtraLen = view.getUint16(lhOff + 28, true);
        const dataStart = lhOff + 30 + lhNameLen + lhExtraLen;
        if (method === 0) {
          files[name] = bytes.slice(dataStart, dataStart + compSize);
        }
        cdOff += 46 + nameLen + extraLen + cmtLen;
      }
      return files;
    }


    // ---- v3.1.4 Streaming ZIP Writer (Direct-to-Disk via File System Access API + Blob fallback) ----
    class StreamingZipWriter {
      constructor(writable = null) {
        this.writable = writable;
        this.parts = writable ? null : [];
        this.centralParts = [];
        this.offset = 0;
        this.entryCount = 0;
        this.enc = new TextEncoder();
      }
      async addEntry(name, bytesOrStr) {
        const nameBytes = this.enc.encode(name);
        const data = (typeof bytesOrStr === 'string')
          ? this.enc.encode(bytesOrStr)
          : (bytesOrStr instanceof Uint8Array ? bytesOrStr : new Uint8Array(bytesOrStr));
        const crc = _crc32(data);
        const lh = new Uint8Array(30 + nameBytes.length);
        const lv = new DataView(lh.buffer);
        lv.setUint32(0, 0x04034b50, true);
        lv.setUint16(4, 20, true);
        lv.setUint16(6, 0x0800, true);
        lv.setUint16(8, 0, true);
        lv.setUint32(14, crc, true);
        lv.setUint32(18, data.byteLength >>> 0, true);
        lv.setUint32(22, data.byteLength >>> 0, true);
        lv.setUint16(26, nameBytes.length, true);
        lh.set(nameBytes, 30);

        const ch = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(ch.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint16(8, 0x0800, true);
        cv.setUint16(10, 0, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, data.byteLength >>> 0, true);
        cv.setUint32(24, data.byteLength >>> 0, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, this.offset >>> 0, true);
        ch.set(nameBytes, 46);
        this.centralParts.push(ch);

        if (this.writable) {
          await this.writable.write(lh);
          await this.writable.write(data);
        } else {
          this.parts.push(lh, data);
        }
        this.offset += lh.byteLength + data.byteLength;
        this.entryCount++;
      }
      async finish() {
        const centralSize = this.centralParts.reduce((s, a) => s + a.byteLength, 0);
        const eocd = new Uint8Array(22);
        const ev = new DataView(eocd.buffer);
        ev.setUint32(0, 0x06054b50, true);
        ev.setUint16(8, this.entryCount, true);
        ev.setUint16(10, this.entryCount, true);
        ev.setUint32(12, centralSize >>> 0, true);
        ev.setUint32(16, this.offset >>> 0, true);

        if (this.writable) {
          for (const cp of this.centralParts) await this.writable.write(cp);
          await this.writable.write(eocd);
          await this.writable.close();
          this.centralParts = [];
          return null;
        }
        const blob = new Blob([...this.parts, ...this.centralParts, eocd], { type: 'application/zip' });
        this.parts = [];
        this.centralParts = [];
        return blob;
      }
    }

    // ---- v3.1.4 Streaming ZIP Reader (reads Central Directory & individual entries via File.slice, < 1MB RAM!) ----
    async function parseZipDirectoryFromFile(file) {
      const size = file.size;
      const tailLen = Math.min(size, 65557);
      const tailBuf = await file.slice(size - tailLen, size).arrayBuffer();
      const tailBytes = new Uint8Array(tailBuf);
      const tailView = new DataView(tailBuf);
      let eocdRel = -1;
      for (let i = tailBytes.length - 22; i >= 0; i--) {
        if (tailView.getUint32(i, true) === 0x06054b50) { eocdRel = i; break; }
      }
      if (eocdRel === -1) throw new Error('Not a valid ZIP archive');
      const count = tailView.getUint16(eocdRel + 10, true);
      const cdSize = tailView.getUint32(eocdRel + 12, true);
      const cdOff = tailView.getUint32(eocdRel + 16, true);
      const cdBuf = await file.slice(cdOff, cdOff + cdSize).arrayBuffer();
      const cdBytes = new Uint8Array(cdBuf);
      const cdView = new DataView(cdBuf);
      const dec = new TextDecoder();
      const index = {};
      let pos = 0;
      for (let i = 0; i < count; i++) {
        if (pos + 46 > cdBytes.length || cdView.getUint32(pos, true) !== 0x02014b50) break;
        const method = cdView.getUint16(pos + 10, true);
        const compSize = cdView.getUint32(pos + 20, true);
        const nameLen = cdView.getUint16(pos + 28, true);
        const extraLen = cdView.getUint16(pos + 30, true);
        const cmtLen = cdView.getUint16(pos + 32, true);
        const lhOff = cdView.getUint32(pos + 42, true);
        const name = dec.decode(cdBytes.subarray(pos + 46, pos + 46 + nameLen));
        index[name] = { name, method, compSize, lhOff };
        pos += 46 + nameLen + extraLen + cmtLen;
      }
      return index;
    }

    async function readZipEntryFromFile(file, entry) {
      if (!entry || entry.method !== 0) return null;
      const lhBuf = await file.slice(entry.lhOff, entry.lhOff + 30).arrayBuffer();
      const lhView = new DataView(lhBuf);
      const lhNameLen = lhView.getUint16(26, true);
      const lhExtraLen = lhView.getUint16(28, true);
      const dataStart = entry.lhOff + 30 + lhNameLen + lhExtraLen;
      const dataBuf = await file.slice(dataStart, dataStart + entry.compSize).arrayBuffer();
      return new Uint8Array(dataBuf);
    }

    // ---- v3.3.47 Compact WebP Binary Image & Security Helpers ----
    function parseImageDataUrl(dataUrl) {
      if (typeof dataUrl !== 'string') return null;
      const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return null;
      return { mime: m[1].toLowerCase(), base64: m[2] };
    }

    function base64ToUint8Array(base64) {
      const bin = atob(base64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return u8;
    }

    function uint8ArrayToDataUrl(u8, mimeType = 'image/webp') {
      if (!u8 || !u8.byteLength) return '';
      const CHUNK = 8192;
      let bin = '';
      for (let i = 0; i < u8.length; i += CHUNK) {
        const sub = u8.subarray(i, Math.min(i + CHUNK, u8.length));
        bin += String.fromCharCode.apply(null, sub);
      }
      return `data:${mimeType};base64,${btoa(bin)}`;
    }

    function estimateBase64DataUrlBytes(dataUrl) {
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return 0;
      const comma = dataUrl.indexOf(',');
      if (comma < 0) return 0;
      const b64Len = dataUrl.length - comma - 1;
      return Math.max(0, Math.floor((b64Len * 3) / 4));
    }

    async function convertDataUrlToWebp(dataUrl, quality = 0.92) {
      const parsed = parseImageDataUrl(dataUrl);
      if (!parsed) return null;
      if (parsed.mime === 'image/webp') {
        const bytes = base64ToUint8Array(parsed.base64);
        return { dataUrl, bytes, mime: 'image/webp', ext: 'webp', converted: false };
      }
      try {
        const img = await new Promise((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = dataUrl;
        });
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) throw new Error('Zero image dimensions');
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0);
        const webpDataUrl = c.toDataURL('image/webp', quality);
        if (webpDataUrl && webpDataUrl.startsWith('data:image/webp;base64,')) {
          const webpB64 = webpDataUrl.split(',')[1];
          const bytes = base64ToUint8Array(webpB64);
          return { dataUrl: webpDataUrl, bytes, mime: 'image/webp', ext: 'webp', converted: true };
        }
      } catch {}
      const origExt = parsed.mime.includes('png') ? 'png' : (parsed.mime.includes('jpeg') || parsed.mime.includes('jpg') ? 'jpg' : 'bin');
      return { dataUrl, bytes: base64ToUint8Array(parsed.base64), mime: parsed.mime, ext: origExt, converted: false };
    }

    function stripGeminiApiKeyFromBackupObj(obj) {
      if (!obj || typeof obj !== 'object') return obj;
      if (typeof stripGeminiApiKeyDeep === 'function') return stripGeminiApiKeyDeep(obj);
      const clone = Array.isArray(obj) ? obj.map(stripGeminiApiKeyFromBackupObj) : { ...obj };
      if (!Array.isArray(clone)) {
        for (const k of Object.keys(clone)) {
          if (/gemini.*key|api.?key/i.test(k)) {
            delete clone[k];
          } else if (clone[k] && typeof clone[k] === 'object') {
            clone[k] = stripGeminiApiKeyFromBackupObj(clone[k]);
          }
        }
      }
      return clone;
    }
