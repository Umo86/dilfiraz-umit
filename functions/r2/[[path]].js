// GET /r2/<key> -> serves a file from R2, with range support so videos can seek
export async function onRequestGet({ request, env, params }) {
  if (!env.MEDIA_BUCKET) return new Response('Not found', { status: 404 });
  const key = (Array.isArray(params.path) ? params.path : [params.path]).map(decodeURIComponent).join('/');

  const object = await env.MEDIA_BUCKET.get(key, {
    range: request.headers,
    onlyIf: request.headers
  });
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
  return new Response(object.body, { status, headers });
}
