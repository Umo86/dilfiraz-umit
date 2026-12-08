// GET /api/media -> list of guest-uploaded files stored in R2
export async function onRequestGet({ env }) {
  if (!env.MEDIA_BUCKET) return json([]);

  const items = [];
  let cursor;
  do {
    const page = await env.MEDIA_BUCKET.list({ cursor, include: ['customMetadata'] });
    for (const o of page.objects) {
      items.push({
        key: o.key,
        size: o.size,
        uploaded: o.uploaded,
        by: o.customMetadata?.by || ''
      });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);

  items.sort((a, b) => new Date(a.uploaded) - new Date(b.uploaded));
  return json(items);
}

const json = data => new Response(JSON.stringify(data), {
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
});
