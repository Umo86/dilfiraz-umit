// Cloudflare Worker: serves the site from /public and handles guest uploads to R2.
//   GET  /api/media           -> list of guest uploads
//   *    /api/upload?action=.. -> chunked upload (start / part / complete / abort)
//   GET  /r2/<key>            -> a guest file, with range support so videos can seek
// Everything else is served from the static files in /public.

const ALLOWED = /\.(jpe?g|png|gif|webp|avif|heic|heif|mp4|webm|mov|m4v)$/i;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/media' && request.method === 'GET') return listMedia(env);
    if (path === '/api/upload') return upload(request, env, url);
    if (path.startsWith('/r2/') && (request.method === 'GET' || request.method === 'HEAD')) return serveFile(request, env, path);

    return env.ASSETS.fetch(request);
  }
};

async function listMedia(env) {
  if (!env.MEDIA_BUCKET) return json([]);
  const items = [];
  let cursor;
  do {
    const page = await env.MEDIA_BUCKET.list({ cursor, include: ['customMetadata'] });
    for (const o of page.objects) {
      items.push({ key: o.key, size: o.size, uploaded: o.uploaded, by: o.customMetadata?.by || '' });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  items.sort((a, b) => new Date(a.uploaded) - new Date(b.uploaded));
  return json(items, { 'cache-control': 'no-store' });
}

async function upload(request, env, url) {
  if (!env.MEDIA_BUCKET) return err('Storage is not connected yet.', 500);

  if (env.UPLOAD_CODE) {
    const code = (request.headers.get('x-upload-code') || '').trim().toLowerCase();
    if (code !== String(env.UPLOAD_CODE).trim().toLowerCase()) return err('Wrong upload code.', 401);
  }

  const action = url.searchParams.get('action');
  const bucket = env.MEDIA_BUCKET;

  try {
    if (action === 'start' && request.method === 'POST') {
      const { name = 'file', type = '', by = '' } = await request.json();
      if (!ALLOWED.test(name)) return err('Only photos and videos can be uploaded.', 400);
      const safe = name.replace(/[^\w.\-]+/g, '_').slice(-80);
      const key = `guests/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
      const mpu = await bucket.createMultipartUpload(key, {
        httpMetadata: { contentType: type || guessType(name) },
        customMetadata: { by: String(by).slice(0, 60) }
      });
      return json({ key: mpu.key, uploadId: mpu.uploadId });
    }

    if (action === 'part' && request.method === 'PUT') {
      const key = url.searchParams.get('key');
      const uploadId = url.searchParams.get('uploadId');
      const partNumber = parseInt(url.searchParams.get('part'), 10);
      if (!key?.startsWith('guests/') || !uploadId || !partNumber) return err('Bad request.', 400);
      const part = await bucket.resumeMultipartUpload(key, uploadId).uploadPart(partNumber, request.body);
      return json(part);
    }

    if (action === 'complete' && request.method === 'POST') {
      const { key, uploadId, parts } = await request.json();
      if (!key?.startsWith('guests/')) return err('Bad request.', 400);
      await bucket.resumeMultipartUpload(key, uploadId).complete(parts);
      return json({ ok: true, key });
    }

    if (action === 'abort' && request.method === 'POST') {
      const { key, uploadId } = await request.json();
      if (key?.startsWith('guests/')) await bucket.resumeMultipartUpload(key, uploadId).abort();
      return json({ ok: true });
    }

    return err('Unknown action.', 400);
  } catch (e) {
    return err('Upload failed: ' + e.message, 500);
  }
}

async function serveFile(request, env, path) {
  if (!env.MEDIA_BUCKET) return new Response('Not found', { status: 404 });
  const key = path.slice(4).split('/').map(decodeURIComponent).join('/');

  const object = await env.MEDIA_BUCKET.get(key, { range: request.headers, onlyIf: request.headers });
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', 'public, max-age=31536000, immutable');

  if (!('body' in object)) return new Response(null, { status: 304, headers });

  let status = 200;
  if (object.range && request.headers.has('range')) {
    const { offset = 0, length = object.size - offset } = object.range;
    headers.set('content-range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('content-length', String(length));
    status = 206;
  } else {
    headers.set('content-length', String(object.size));
  }
  return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
}

function guessType(name) {
  const ext = name.split('.').pop().toLowerCase();
  return ({
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    avif: 'image/avif', heic: 'image/heic', heif: 'image/heif',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4'
  })[ext] || 'application/octet-stream';
}

const json = (d, extra = {}) => new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json', ...extra } });
const err = (msg, status) => new Response(JSON.stringify({ error: msg }), { status, headers: { 'content-type': 'application/json' } });
