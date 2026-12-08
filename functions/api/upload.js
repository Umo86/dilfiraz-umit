// Chunked upload to R2, so videos of any size work.
//   POST /api/upload?action=start     body: {name, type, by}  -> {key, uploadId}
//   PUT  /api/upload?action=part&key=..&uploadId=..&part=N   body: raw bytes -> {partNumber, etag}
//   POST /api/upload?action=complete  body: {key, uploadId, parts}
//   POST /api/upload?action=abort     body: {key, uploadId}
// If an UPLOAD_CODE variable is set in Cloudflare, guests must send it in the x-upload-code header.

const ALLOWED = /\.(jpe?g|png|gif|webp|avif|heic|heif|mp4|webm|mov|m4v)$/i;

export async function onRequest({ request, env }) {
  if (!env.MEDIA_BUCKET) return err('Storage is not connected yet.', 500);

  if (env.UPLOAD_CODE) {
    const code = (request.headers.get('x-upload-code') || '').trim().toLowerCase();
    if (code !== String(env.UPLOAD_CODE).trim().toLowerCase()) return err('Wrong upload code.', 401);
  }

  const url = new URL(request.url);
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
      const mpu = bucket.resumeMultipartUpload(key, uploadId);
      const part = await mpu.uploadPart(partNumber, request.body);
      return json(part);
    }

    if (action === 'complete' && request.method === 'POST') {
      const { key, uploadId, parts } = await request.json();
      if (!key?.startsWith('guests/')) return err('Bad request.', 400);
      const mpu = bucket.resumeMultipartUpload(key, uploadId);
      await mpu.complete(parts);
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

function guessType(name) {
  const ext = name.split('.').pop().toLowerCase();
  return ({
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
    avif: 'image/avif', heic: 'image/heic', heif: 'image/heif',
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/mp4'
  })[ext] || 'application/octet-stream';
}

const json = d => new Response(JSON.stringify(d), { headers: { 'content-type': 'application/json' } });
const err = (msg, status) => new Response(JSON.stringify({ error: msg }), { status, headers: { 'content-type': 'application/json' } });
