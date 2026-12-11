const { handleUpload } = require('@vercel/blob/client');
const { list, del } = require('@vercel/blob');

const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_TOTAL_BYTES = 750 * 1024 * 1024; // 750 MB safety cap under Vercel Hobby 1 GB limit

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body);
  }
  if (Buffer.isBuffer(req.body) && req.body.length > 0) {
    return JSON.parse(req.body.toString('utf8'));
  }
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

async function cleanupOldReportBlobs(keepUrl, token) {
  try {
    const allZips = [];
    let cursor = undefined;
    let pages = 0;
    do {
      const page = await list({ limit: 100, cursor, token });
      for (const b of (page.blobs || [])) {
        if (b && b.url && /\.zip$/i.test(b.pathname || '')) {
          allZips.push(b);
        }
      }
      cursor = page.hasMore ? page.cursor : undefined;
      pages++;
    } while (cursor && pages < 10);

    if (allZips.length === 0) return;

    const now = Date.now();
    const toDelete = new Set();
    const kept = [];

    for (const b of allZips) {
      if (b.url === keepUrl) {
        kept.push(b);
        continue;
      }
      const uploadedMs = b.uploadedAt ? new Date(b.uploadedAt).getTime() : now;
      if (Number.isFinite(uploadedMs) && (now - uploadedMs) > RETENTION_MS) {
        toDelete.add(b.url);
      } else {
        kept.push(b);
      }
    }

    // Enforce 750 MB total cap by pruning oldest remaining ZIPs first (never deleting keepUrl)
    kept.sort((a, b) => new Date(a.uploadedAt || 0).getTime() - new Date(b.uploadedAt || 0).getTime());
    let totalBytes = kept.reduce((sum, b) => sum + (Number(b.size) || 0), 0);
    for (const b of kept) {
      if (totalBytes <= MAX_TOTAL_BYTES) break;
      if (b.url === keepUrl) continue;
      toDelete.add(b.url);
      totalBytes -= (Number(b.size) || 0);
    }

    const urls = Array.from(toDelete);
    for (let i = 0; i < urls.length; i += 50) {
      await del(urls.slice(i, i + 50), { token });
    }
  } catch (err) {
    console.warn('Old report cleanup skipped:', err?.message || err);
  }
}

module.exports = async function handler(req, res) {
  // Quick diagnostic GET check (exposes only booleans, never secrets)
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      endpoint: '/api/report-error',
      hasBlobToken: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      hasDiscordWebhook: Boolean(process.env.DISCORD_WEBHOOK_URL)
    });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  if (!blobToken) {
    return res.status(500).json({
      error: 'Server missing BLOB_READ_WRITE_TOKEN. Connect a Vercel Blob store in Storage tab and Redeploy.'
    });
  }

  try {
    const body = await readJsonBody(req);

    const jsonResponse = await handleUpload({
      token: blobToken,
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (!/\.zip$/i.test(pathname)) {
          throw new Error('Only .zip error reports are allowed.');
        }
        return {
          allowedContentTypes: [
            'application/zip',
            'application/x-zip-compressed',
            'application/octet-stream'
          ],
          maximumSizeInBytes: 50 * 1024 * 1024, // 50 MB max
          addRandomSuffix: true,
          tokenPayload: clientPayload || '{}'
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
        if (webhookUrl) {
          let meta = {};
          try {
            meta = JSON.parse(tokenPayload || '{}');
          } catch {}

          const pdfName = meta.pdfName || 'Unknown PDF';
          const issueType = meta.issueType || 'PDF Parsing / Answer Key Issue';
          const affectedQuestions = (meta.affectedQuestions || '').trim();
          const userNote = (meta.userNote || '').trim();
          const missingCount = meta.missingCount ?? 0;
          const totalStaged = meta.totalStaged ?? '?';
          const appVersion = meta.appVersion || 'unknown';
          const includedPdfs = Array.isArray(meta.includedPdfs) && meta.includedPdfs.length
            ? meta.includedPdfs.join(', ')
            : 'JSON only';
          const screenshotCount = Number(meta.screenshotCount) || 0;

          const downloadUrl = blob.downloadUrl || blob.url;
          const fields = [
            { name: 'Issue Type', value: issueType, inline: true },
            { name: 'App Version', value: appVersion, inline: true },
            { name: 'PDF File', value: `\`${pdfName}\``, inline: false },
            { name: 'Staged / Missing Answers', value: `${totalStaged} staged • ${missingCount} missing`, inline: true }
          ];
          if (affectedQuestions) {
            fields.push({ name: 'Affected Q#(s)', value: affectedQuestions.slice(0, 200), inline: true });
          }
          if (userNote) {
            fields.push({ name: 'User Note', value: userNote.slice(0, 500), inline: false });
          }
          if (screenshotCount > 0) {
            fields.push({ name: 'Screenshots', value: `${screenshotCount} compressed screenshot${screenshotCount > 1 ? 's' : ''} (inside ZIP)`, inline: true });
          }
          fields.push(
            { name: 'Attached Files', value: includedPdfs, inline: false },
            { name: 'Error Bundle (.zip)', value: `[Download ZIP](${downloadUrl}) (auto-deleted after ${RETENTION_DAYS} days)`, inline: false }
          );

          await fetch(webhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: 'ForgePrep Reports',
              embeds: [
                {
                  title: '🛠️ New ForgePrep Issue Report',
                  color: issueType.toLowerCase().includes('crop') ? 0xf59e0b : 0xe11d48,
                  fields,
                  timestamp: new Date().toISOString()
                }
              ]
            })
          });
        }

        // Auto-delete error ZIPs older than 30 days (and enforce 750 MB storage cap)
        await cleanupOldReportBlobs(blob.url, blobToken);
      }
    });

    return res.status(200).json(jsonResponse);
  } catch (err) {
    console.error('report-error handler failed:', err);
    return res.status(400).json({ error: err?.message || 'Upload failed' });
  }
};