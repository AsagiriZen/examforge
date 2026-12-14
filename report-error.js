const { handleUpload } = require('@vercel/blob/client');
const { list, del } = require('@vercel/blob');

const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const MAX_TOTAL_BYTES = 750 * 1024 * 1024; // 750 MB safety cap under Vercel Hobby 1 GB limit
const MAX_UPLOAD_BYTES = 45 * 1024 * 1024; // 45 MB max per error bundle

// Lightweight in-memory per-IP rate limiter (5 uploads/hour per warm serverless instance)
const RATE_WINDOW_MS = 60 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;
const ipHits = new Map();

function getClientIp(req) {
  const xff = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || '';
  const first = String(xff).split(',')[0].trim();
  return first || req.socket?.remoteAddress || 'unknown';
}

function checkRateLimit(ip) {
  const now = Date.now();
  const prev = (ipHits.get(ip) || []).filter((ts) => (now - ts) < RATE_WINDOW_MS);
  if (prev.length >= RATE_MAX_REQUESTS) {
    const oldest = prev[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    ipHits.set(ip, prev);
    return { allowed: false, retryAfterSec };
  }
  prev.push(now);
  ipHits.set(ip, prev);
  if (ipHits.size > 1000) {
    for (const [k, arr] of ipHits.entries()) {
      const fresh = arr.filter((ts) => (now - ts) < RATE_WINDOW_MS);
      if (fresh.length) ipHits.set(k, fresh);
      else ipHits.delete(k);
    }
  }
  return { allowed: true, retryAfterSec: 0 };
}

function sanitizeText(input, maxLen = 300) {
  return String(input || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/@(everyone|here)/gi, '@​$1')
    .replace(/<@[!&]?\d+>/g, '[mention]')
    .replace(/```/g, "'''")
    .trim()
    .slice(0, maxLen);
}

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

async function triggerGithubAutoImprove(payload) {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  const repo = (process.env.GITHUB_REPO || '').trim();
  if (!token || !repo || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return;

  try {
    const resp = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
        'User-Agent': 'ForgePrep-Vercel-Dispatcher'
      },
      body: JSON.stringify({
        event_type: 'forgeprep_error_report',
        client_payload: payload
      })
    });
    if (!resp.ok) {
      console.warn('GitHub dispatch returned non-OK:', resp.status);
    }
  } catch (err) {
    console.warn('GitHub auto-improve dispatch skipped:', err?.message || err);
  }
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
  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      endpoint: '/api/report-error',
      maxUploadMb: 45,
      hasBlobToken: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      hasDiscordWebhook: Boolean(process.env.DISCORD_WEBHOOK_URL),
      hasGithubDispatch: Boolean(process.env.GITHUB_DISPATCH_TOKEN && process.env.GITHUB_REPO)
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
    const isClientTokenReq = body && body.type === 'blob.generate-client-token';
    if (isClientTokenReq) {
      const rl = checkRateLimit(getClientIp(req));
      if (!rl.allowed) {
        res.setHeader('Retry-After', String(rl.retryAfterSec));
        return res.status(429).json({
          error: `Too many reports from this network. Please retry in ${Math.ceil(rl.retryAfterSec / 60)} minute(s).`
        });
      }
    }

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
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: clientPayload || '{}'
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        let meta = {};
        try {
          meta = JSON.parse(tokenPayload || '{}');
        } catch {}

        const pdfName = sanitizeText(meta.pdfName || 'Unknown PDF', 140);
        const issueType = sanitizeText(meta.issueType || 'PDF Parsing / Answer Key Issue', 80);
        const affectedQuestions = sanitizeText(meta.affectedQuestions || '', 200);
        const userNote = sanitizeText(meta.userNote || '', 500);
        const missingCount = Number(meta.missingCount) || 0;
        const totalStaged = Number.isFinite(Number(meta.totalStaged)) ? Number(meta.totalStaged) : '?';
        const appVersion = sanitizeText(meta.appVersion || 'unknown', 24);
        const includedPdfs = Array.isArray(meta.includedPdfs) && meta.includedPdfs.length
          ? sanitizeText(meta.includedPdfs.join(', '), 240)
          : 'JSON only';
        const screenshotCount = Math.max(0, Math.min(20, Number(meta.screenshotCount) || 0));
        const downloadUrl = blob.downloadUrl || blob.url;

        const webhookUrl = process.env.DISCORD_WEBHOOK_URL;
        if (webhookUrl) {
          const fields = [
            { name: 'Issue Type', value: issueType, inline: true },
            { name: 'App Version', value: appVersion, inline: true },
            { name: 'PDF File', value: `\`${pdfName}\``, inline: false },
            { name: 'Staged / Missing Answers', value: `${totalStaged} staged • ${missingCount} missing`, inline: true }
          ];
          if (affectedQuestions) {
            fields.push({ name: 'Affected Q#(s)', value: affectedQuestions, inline: true });
          }
          if (userNote) {
            fields.push({ name: 'User Note', value: userNote, inline: false });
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
              allowed_mentions: { parse: [] },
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

        // Automatically trigger GitHub Actions JSON-only Auto-Improve workflow (opens PR for review)
        await triggerGithubAutoImprove({
          report_zip_url: downloadUrl,
          pdf_name: pdfName,
          issue_type: issueType,
          affected_questions: affectedQuestions,
          user_note: userNote,
          app_version: appVersion,
          missing_count: missingCount,
          total_staged: totalStaged
        });

        await cleanupOldReportBlobs(blob.url, blobToken);
      }
    });

    return res.status(200).json(jsonResponse);
  } catch (err) {
    console.error('report-error handler failed:', err);
    return res.status(400).json({ error: err?.message || 'Upload failed' });
  }
};