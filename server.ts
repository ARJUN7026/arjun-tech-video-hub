import 'dotenv/config';
import express from 'express';
import type { Request } from 'express';
import fs from 'fs';
import path from 'path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId: string;
  storageBucket?: string;
}

const PORT = 3000;
const MAX_VIDEO_SIZE_BYTES = Number(process.env.MAX_VIDEO_SIZE_BYTES || 250 * 1024 * 1024);
const MAX_THUMBNAIL_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_VIDEO_MIME_TYPES = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'mallukoti5@gmail.com').trim().toLowerCase();

function loadFirebaseConfig(): FirebaseAppletConfig | null {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(configPath)) return null;
  try {
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const firebaseConfig = loadFirebaseConfig();

if (firebaseConfig && !getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '-');
  return base.slice(0, 80) || 'media-file';
}

function isValidVideoId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

function isSafeImageUrl(url: string): boolean {
  return url.startsWith('https://') || url.startsWith('/src/assets/');
}

function resolveBaseUrl(req: Request): string {
  if (process.env.APP_URL && process.env.APP_URL.startsWith('http')) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function checkCloudStorageStatus(): Promise<{
  configured: boolean;
  bucket: string | null;
  status: 'ready' | 'bucket_not_found' | 'not_configured' | 'check_failed';
  message: string;
}> {
  if (!firebaseConfig?.storageBucket) {
    return {
      configured: false,
      bucket: null,
      status: 'not_configured',
      message: 'No storageBucket found in firebase-applet-config.json.',
    };
  }

  const bucket = firebaseConfig.storageBucket;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(
      `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`,
      { signal: controller.signal }
    );
    clearTimeout(timer);

    if (res.status === 404) {
      return {
        configured: false,
        bucket,
        status: 'bucket_not_found',
        message:
          'Firebase Cloud Storage has not been activated for this project yet. Enable Storage in the Firebase Console and deploy storage.rules before uploading video files.',
      };
    }

    // 200 (public list) or 401/403 (secured bucket) indicates the bucket exists and is active.
    if (res.ok || res.status === 401 || res.status === 403) {
      return {
        configured: true,
        bucket,
        status: 'ready',
        message: 'Firebase Cloud Storage bucket is active.',
      };
    }

    return {
      configured: false,
      bucket,
      status: 'check_failed',
      message: `Storage health check returned HTTP ${res.status}. Verify Firebase Storage setup.`,
    };
  } catch {
    clearTimeout(timer);
    return {
      configured: false,
      bucket,
      status: 'check_failed',
      message: 'Could not reach Firebase Cloud Storage to verify bucket activation.',
    };
  }
}

async function fetchPublicChannelName(): Promise<string> {
  if (!firebaseConfig) return 'ARJUN';
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/channel/profile?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);

  try {
    const response = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return 'ARJUN';
    const payload = (await response.json()) as {
      fields?: { channelName?: { stringValue?: string } };
    };
    return payload.fields?.channelName?.stringValue || 'ARJUN';
  } catch {
    clearTimeout(timer);
    return 'ARJUN';
  }
}

async function fetchPublicVideoMeta(videoId: string): Promise<{
  title: string;
  description: string;
  thumbnailUrl: string;
} | null> {
  if (!firebaseConfig || !isValidVideoId(videoId)) return null;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/videos/${encodeURIComponent(
    videoId
  )}?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);

  try {
    const response = await fetch(endpoint, { signal: controller.signal });
    clearTimeout(timer);
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      fields?: {
        published?: { booleanValue?: boolean };
        title?: { stringValue?: string };
        description?: { stringValue?: string };
        thumbnailUrl?: { stringValue?: string };
      };
    };

    const fields = payload.fields;
    if (!fields || fields.published?.booleanValue !== true) {
      return null;
    }

    return {
      title: fields.title?.stringValue || 'Watch Video',
      description:
        fields.description?.stringValue ||
        'I publish videos about technology on this platform. Explore my technology tutorials, explainers, reviews, and updates here.',
      thumbnailUrl:
        fields.thumbnailUrl?.stringValue && isSafeImageUrl(fields.thumbnailUrl.stringValue)
          ? fields.thumbnailUrl.stringValue
          : '/src/assets/images/videolink_og_cover_1797101802455.jpg',
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

function injectOpenGraphMeta(
  html: string,
  meta: {
    title: string;
    description: string;
    imageUrl: string;
    pageUrl: string;
    ogType: string;
  }
): string {
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description.slice(0, 200));
  const safeImg = escapeHtml(meta.imageUrl);
  const safeUrl = escapeHtml(meta.pageUrl);
  const safeType = escapeHtml(meta.ogType);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${safeType}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />\n    <meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${safeImg}" />`
    );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '100kb' }));

  // Public storage readiness check
  app.get('/api/health/storage', async (_req, res) => {
    const status = await checkCloudStorageStatus();
    res.json(status);
  });

  // Server-side authenticated upload validation gate
  app.post('/api/uploads/validate', async (req, res) => {
    if (!firebaseConfig) {
      res.status(503).json({
        error: 'Firebase project is not configured on this server.',
      });
      return;
    }

    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required before uploading.' });
      return;
    }

    const idToken = authHeader.slice('Bearer '.length).trim();
    if (!idToken) {
      res.status(401).json({ error: 'Missing authentication token.' });
      return;
    }

    let decodedEmail = '';
    let emailVerified = false;
    let uid = '';

    try {
      const decoded = await getAuth().verifyIdToken(idToken);
      decodedEmail = (decoded.email || '').toLowerCase();
      emailVerified = Boolean(decoded.email_verified);
      uid = decoded.uid;
    } catch {
      res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
      return;
    }

    if (!emailVerified || decodedEmail !== ADMIN_EMAIL) {
      res.status(403).json({
        error: 'Only the verified site admin account can upload or manage videos.',
      });
      return;
    }

    const body = req.body as {
      kind?: unknown;
      fileName?: unknown;
      mimeType?: unknown;
      fileSizeBytes?: unknown;
      videoId?: unknown;
    };

    const kind = body.kind === 'thumbnail' ? 'thumbnail' : 'video';
    const rawName = typeof body.fileName === 'string' ? body.fileName : '';
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.toLowerCase() : '';
    const fileSizeBytes = typeof body.fileSizeBytes === 'number' ? body.fileSizeBytes : -1;
    const videoId = typeof body.videoId === 'string' ? body.videoId : '';

    if (!isValidVideoId(videoId)) {
      res.status(400).json({ error: 'Invalid video identifier.' });
      return;
    }

    if (!rawName.trim()) {
      res.status(400).json({ error: 'File name is required.' });
      return;
    }

    if (kind === 'video') {
      if (!ALLOWED_VIDEO_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported video format. Please upload an MP4, WebM, or MOV file.',
        });
        return;
      }
      if (!Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0 || fileSizeBytes > MAX_VIDEO_SIZE_BYTES) {
        res.status(400).json({
          error: `Video file size must be between 1 byte and ${Math.round(
            MAX_VIDEO_SIZE_BYTES / (1024 * 1024)
          )} MB.`,
        });
        return;
      }
    } else {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported thumbnail format. Please upload a JPG, PNG, or WebP image.',
        });
        return;
      }
      if (
        !Number.isFinite(fileSizeBytes) ||
        fileSizeBytes <= 0 ||
        fileSizeBytes > MAX_THUMBNAIL_SIZE_BYTES
      ) {
        res.status(400).json({
          error: 'Thumbnail image must be 10 MB or smaller.',
        });
        return;
      }
    }

    const storageStatus = await checkCloudStorageStatus();
    if (!storageStatus.configured) {
      res.status(503).json({
        error: storageStatus.message,
        storageStatus: storageStatus.status,
      });
      return;
    }

    const safeName = sanitizeFileName(rawName);
    const folder = kind === 'video' ? 'videos' : 'thumbnails';
    const objectPath = `${folder}/${videoId}/${Date.now()}-${safeName}`;

    res.json({
      valid: true,
      uid,
      objectPath,
      maxAllowedBytes: kind === 'video' ? MAX_VIDEO_SIZE_BYTES : MAX_THUMBNAIL_SIZE_BYTES,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) {
        next();
        return;
      }

      try {
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(templatePath, 'utf8');
        const baseUrl = resolveBaseUrl(req);
        const watchMatch = req.path.match(/^\/watch\/([a-zA-Z0-9_-]{1,128})$/);
        const queryVideoId =
          typeof req.query.v === 'string' && isValidVideoId(req.query.v)
            ? req.query.v
            : null;
        const targetVideoId = watchMatch?.[1] || queryVideoId;

        if (targetVideoId) {
          const [videoMeta, channelName] = await Promise.all([
            fetchPublicVideoMeta(targetVideoId),
            fetchPublicChannelName(),
          ]);
          if (videoMeta) {
            const fullThumb = videoMeta.thumbnailUrl.startsWith('http')
              ? videoMeta.thumbnailUrl
              : `${baseUrl}${videoMeta.thumbnailUrl}`;
            template = injectOpenGraphMeta(template, {
              title: `${videoMeta.title} — ${channelName} | VideoLink Hub`,
              description: videoMeta.description,
              imageUrl: fullThumb,
              pageUrl: `${baseUrl}/watch/${targetVideoId}`,
              ogType: 'video.other',
            });
          }
        }

        const html = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));

    app.use('*', async (req, res) => {
      const indexPath = path.resolve(distDir, 'index.html');
      let html = fs.readFileSync(indexPath, 'utf8');
      const baseUrl = resolveBaseUrl(req);
      const watchMatch = req.path.match(/^\/watch\/([a-zA-Z0-9_-]{1,128})$/);
      const queryVideoId =
        typeof req.query.v === 'string' && isValidVideoId(req.query.v)
          ? req.query.v
          : null;
      const targetVideoId = watchMatch?.[1] || queryVideoId;

      if (targetVideoId) {
        const [videoMeta, channelName] = await Promise.all([
          fetchPublicVideoMeta(targetVideoId),
          fetchPublicChannelName(),
        ]);
        if (videoMeta) {
          const fullThumb = videoMeta.thumbnailUrl.startsWith('http')
            ? videoMeta.thumbnailUrl
            : `${baseUrl}${videoMeta.thumbnailUrl}`;
          html = injectOpenGraphMeta(html, {
            title: `${videoMeta.title} — ${channelName} | VideoLink Hub`,
            description: videoMeta.description,
            imageUrl: fullThumb,
            pageUrl: `${baseUrl}/watch/${targetVideoId}`,
            ogType: 'video.other',
          });
        }
      }

      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VideoLink Hub server listening on port ${PORT}`);
  });
}

startServer();
