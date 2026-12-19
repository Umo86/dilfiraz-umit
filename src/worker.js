// Cloudflare Worker for dilfirazumit.com
//   Public:
//     GET  /api/media             -> guest + professional files stored in R2
//     *    /api/upload?action=..  -> chunked upload (start / part / complete / abort)
//     GET  /r2/<key>              -> a stored file, with range support so videos can seek
//     POST /api/track             -> records a photo being opened or downloaded
//   Admin (/gs, password in the ADMIN_PASSWORD secret):
//     POST /api/admin/login | /api/admin/logout
//     GET  /api/admin/stats | /api/admin/media
//     POST /api/admin/delete | /api/admin/rename
// Everything else is served from the static files in /public.

export { Stats } from './stats.js';
import { londonDay } from './stats.js';

const ALLOWED = /\.(jpe?g|png|gif|webp|avif|heic|heif|mp4|webm|mov|m4v)$/i;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|curl|wget|python|headless/i;
const COOKIE = 'gs_session';
const SESSION_DAYS = 30;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    try {
      if (path === '/engagement.mp4' && (method === 'GET' || method === 'HEAD')) return serveFilm(request, env);
      if (path === '/api/media' && method === 'GET') return listMedia(env);
      if (path === '/api/upload') return upload(request, env, url);
      if (path === '/api/track' && method === 'POST') return track(request, env);
      if (path.startsWith('/r2/') && (method === 'GET' || method === 'HEAD')) return serveFile(request, env, path);
      if (path.startsWith('/api/admin/')) return admin(request, env, path);
    } catch (e) {
      return err('Something went wrong: ' + e.message, 500);
    }

    // Count visits to the gallery and upload page (not admin, not bots)
    if (method === 'GET' && (path === '/' || path === '/index.html' || path === '/upload')) {
      ctx.waitUntil(recordView(request, env, url, path === '/upload' ? '/upload' : '/'));
    }

    const res = await env.ASSETS.fetch(request);
    if (path === '/gs' || path === '/gs/') {
      const h = new Headers(res.headers);
      h.set('x-robots-tag', 'noindex, nofollow');
      h.set('cache-control', 'no-store');
      return new Response(res.body, { status: res.status, headers: h });
    }
    return res;
  }
};

// ---------- helpers ----------

const stats = env => env.STATS ? env.STATS.get(env.STATS.idFromName('main')) : null;
const today = () => londonDay();

// ---------- visitor details (no personal data is stored) ----------

function parseUA(ua) {
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(ua) ? 'Tablet'
    : /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone/i.test(ua) ? 'Phone' : 'Computer';
  const browser =
    /Instagram/i.test(ua) ? 'Instagram app' :
    /FBAN|FBAV|FB_IAB/i.test(ua) ? 'Facebook app' :
    /WhatsApp/i.test(ua) ? 'WhatsApp' :
    /Snapchat/i.test(ua) ? 'Snapchat app' :
    /musical_ly|BytedanceWebview|TikTok/i.test(ua) ? 'TikTok app' :
    /LinkedInApp/i.test(ua) ? 'LinkedIn app' :
    /SamsungBrowser/i.test(ua) ? 'Samsung Internet' :
    /Edg\//i.test(ua) ? 'Edge' :
    /OPR\/|Opera/i.test(ua) ? 'Opera' :
    /Firefox|FxiOS/i.test(ua) ? 'Firefox' :
    /CriOS|Chrome/i.test(ua) ? 'Chrome' :
    /Safari/i.test(ua) ? 'Safari' : 'Other';
  const os =
    /iPhone|iPad|iPod/i.test(ua) ? 'iOS' :
    /Android/i.test(ua) ? 'Android' :
    /Windows/i.test(ua) ? 'Windows' :
    /Mac OS X|Macintosh/i.test(ua) ? 'macOS' :
    /CrOS/i.test(ua) ? 'ChromeOS' :
    /Linux/i.test(ua) ? 'Linux' : 'Other';
  return { device, browser, os };
}

// Where the visit came from: ?s=whatsapp style links first, then the app, then the referring site
function trafficSource(request, url) {
  const tag = (url.searchParams.get('s') || url.searchParams.get('utm_source') || '').trim().toLowerCase();
  if (tag) {
    const known = { whatsapp: 'WhatsApp', wa: 'WhatsApp', instagram: 'Instagram', ig: 'Instagram', facebook: 'Facebook', fb: 'Facebook',
      email: 'Email', mail: 'Email', sms: 'Text message', text: 'Text message', qr: 'QR code', tiktok: 'TikTok', telegram: 'Telegram' };
    return known[tag] || tag.charAt(0).toUpperCase() + tag.slice(1, 30);
  }
  const ua = request.headers.get('user-agent') || '';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'Facebook';
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  if (/Snapchat/i.test(ua)) return 'Snapchat';
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'TikTok';
  const ref = request.headers.get('referer') || '';
  if (!ref) return 'Direct / shared link';
  let host = '';
  try { host = new URL(ref).hostname.replace(/^www\./, ''); } catch (e) { return 'Other'; }
  if (host === url.hostname.replace(/^www\./, '')) return 'From the site';
  if (/whatsapp/.test(ref)) return 'WhatsApp';
  if (/instagram/.test(host)) return 'Instagram';
  if (/facebook|fb\.com|messenger/.test(host)) return 'Facebook';
  if (/google\./.test(host)) return 'Google';
  if (/bing\./.test(host)) return 'Bing';
  if (/t\.co$|twitter|x\.com/.test(host)) return 'X / Twitter';
  if (/linkedin/.test(host)) return 'LinkedIn';
  if (/mail|outlook|gmail/.test(host)) return 'Email';
  return host;
}

function londonClock() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23', weekday: 'short'
  }).formatToParts(new Date()).map(p => [p.type, p.value]));
  return { hour: Number(parts.hour), wday: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(parts.weekday) };
}

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// An anonymous visitor id: a hash of address + browser, never stored in the clear
async function visitorId(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ua = request.headers.get('user-agent') || '';
  return (await sha(ip + '|' + ua + '|' + (env.ADMIN_PASSWORD || 'salt'))).slice(0, 24);
}

async function recordView(request, env, url, page) {
  const s = stats(env);
  if (!s) return;
  const ua = request.headers.get('user-agent') || '';
  if (!ua || BOT.test(ua)) return;
  if (await isAdmin(request, env)) return; // don't count your own visits
  const lang = (request.headers.get('accept-language') || '').split(',')[0].split('-')[0].trim().toLowerCase();
  await s.view({
    day: today(), visitor: await visitorId(request, env), page,
    country: request.cf?.country || '', region: request.cf?.region || '', city: request.cf?.city || '',
    ...parseUA(ua), lang, source: trafficSource(request, url), ...londonClock()
  });
}

async function track(request, env) {
  const s = stats(env);
  if (!s) return json({ ok: true });
  const ua = request.headers.get('user-agent') || '';
  if (BOT.test(ua) || await isAdmin(request, env)) return json({ ok: true });
  let body = {};
  try { body = await request.json(); } catch (e) {}
  const kind = ['download', 'open', 'time'].includes(body.kind) ? body.kind : null;
  const key = String(body.key || '').slice(0, 300);
  if (!kind) return err('Bad request.', 400);
  const visitor = await visitorId(request, env);
  if (kind === 'time') {
    // Seconds the page was actually on screen, plus the language the visitor chose on the site
    const secs = Math.round(Number(body.value) || 0);
    if (secs < 1 || secs > 7200 || !['/', '/upload'].includes(key)) return json({ ok: true });
    const lang = ['tr', 'en', 'fr'].includes(body.extra) ? body.extra : '';
    await s.event({ day: today(), kind, key, visitor, value: secs, extra: lang });
    return json({ ok: true });
  }
  if (!/^(media|guests|pro)\//.test(key)) return err('Bad request.', 400);
  await s.event({ day: today(), kind, key, visitor });
  return json({ ok: true });
}

// ---------- admin session (signed cookie) ----------

async function hmac(secret, msg) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function isAdmin(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const c = (request.headers.get('cookie') || '').split(/;\s*/).find(x => x.startsWith(COOKIE + '='));
  if (!c) return false;
  const [exp, sig] = c.slice(COOKIE.length + 1).split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(env.ADMIN_PASSWORD, 'admin:' + exp));
}

async function admin(request, env, path) {
  const method = request.method;
  const s = stats(env);

  if (path === '/api/admin/login' && method === 'POST') {
    if (!env.ADMIN_PASSWORD) return err('The admin password has not been set up yet.', 503);
    const ip = request.headers.get('cf-connecting-ip') || 'local';
    if (s && await s.locked(ip)) return err('Too many attempts. Try again in an hour.', 429);
    let body = {};
    try { body = await request.json(); } catch (e) {}
    const userOk = !env.ADMIN_USER ||
      String(body.username || '').trim().toLowerCase() === String(env.ADMIN_USER).trim().toLowerCase();
    const given = await sha(String(body.password || ''));
    const real = await sha(env.ADMIN_PASSWORD);
    if (!userOk || !safeEqual(given, real)) {
      if (s) await s.fail(ip);
      await new Promise(r => setTimeout(r, 600));
      return err('Wrong username or password.', 401);
    }
    if (s) await s.clearFails(ip);
    const exp = String(Date.now() + SESSION_DAYS * 86400000);
    const sig = await hmac(env.ADMIN_PASSWORD, 'admin:' + exp);
    return json({ ok: true }, {
      'set-cookie': `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`
    });
  }

  if (path === '/api/admin/logout') {
    return json({ ok: true }, { 'set-cookie': `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0` });
  }

  if (path === '/api/admin/session') {
    return json({ admin: await isAdmin(request, env), configured: !!env.ADMIN_PASSWORD });
  }

  if (!(await isAdmin(request, env))) return err('Please log in.', 401);

  if (path === '/api/admin/stats' && method === 'GET') {
    const range = Number(new URL(request.url).searchParams.get('range') || 30);
    const days = [1, 7, 30, 90, 365, 0].includes(range) ? range : 30;
    const data = s ? await s.summary(days) : {};
    // Library facts straight from storage
    const objects = await listAll(env);
    const isVid = k => /\.(mp4|webm|mov|m4v)$/i.test(k);
    const lib = { photos: 0, videos: 0, proFiles: 0, familyFiles: 0, bytes: 0, proBytes: 0, familyBytes: 0, largest: null, newest: null };
    for (const o of objects) {
      lib.bytes += o.size;
      isVid(o.key) ? lib.videos++ : lib.photos++;
      if (o.key.startsWith('pro/')) { lib.proFiles++; lib.proBytes += o.size; } else { lib.familyFiles++; lib.familyBytes += o.size; }
      if (!lib.largest || o.size > lib.largest.size) lib.largest = { key: o.key, size: o.size };
      if (!lib.newest || new Date(o.uploaded) > new Date(lib.newest.uploaded)) lib.newest = { key: o.key, uploaded: o.uploaded, by: o.by };
    }
    lib.freeLimitBytes = 10 * 1024 ** 3;
    // Most opened / downloaded, including photos in the GitHub media folder
    const counts = s ? await s.perKey() : [];
    const names = Object.fromEntries(objects.map(o => [o.key, o.by]));
    const exists = new Set(objects.map(o => o.key));
    const top = counts.filter(c => exists.has(c.key) || c.key.startsWith('media/'))
      .map(c => ({ ...c, by: names[c.key] || '' }));
    data.library = lib;
    data.topOpened = [...top].sort((a, b) => b.opens - a.opens).filter(x => x.opens).slice(0, 8);
    data.topDownloaded = [...top].sort((a, b) => b.downloads - a.downloads).filter(x => x.downloads).slice(0, 8);
    data.generatedAt = Date.now();
    return json(data, { 'cache-control': 'no-store' });
  }

  if (path === '/api/admin/export' && method === 'GET') {
    const rows = s ? await s.exportViews() : [];
    const head = ['time_utc', 'day', 'page', 'country', 'region', 'city', 'device', 'browser', 'os', 'language', 'source', 'visitor_id'];
    const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [head.join(','), ...rows.map(r => [new Date(r.ts).toISOString(), r.day, r.page, r.country, r.region, r.city,
      r.device, r.browser, r.os, r.lang, r.source, r.visitor].map(cell).join(','))].join('\n');
    return new Response(csv, { headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="dilfirazumit-visits-${today()}.csv"`
    } });
  }

  if (path === '/api/admin/media' && method === 'GET') {
    const objects = await listAll(env);
    const counts = s ? await s.perKey() : [];
    const byKey = Object.fromEntries(counts.map(c => [c.key, c]));
    return json({
      items: objects.map(o => ({
        ...o,
        opens: byKey[o.key]?.opens || 0,
        downloads: byKey[o.key]?.downloads || 0
      })),
      // stats for photos that live in the GitHub media folder
      repoCounts: counts.filter(c => c.key.startsWith('media/'))
    }, { 'cache-control': 'no-store' });
  }

  if (path === '/api/admin/delete' && method === 'POST') {
    const { key } = await request.json();
    if (!/^(guests|pro)\//.test(key || '')) return err('Only uploaded files can be deleted here.', 400);
    await env.MEDIA_BUCKET.delete(key);
    if (s) await s.forget(key);
    return json({ ok: true });
  }

  if (path === '/api/admin/rename' && method === 'POST') {
    const { key, name } = await request.json();
    if (!/^(guests|pro)\//.test(key || '')) return err('Bad request.', 400);
    const clean = String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (s) await s.setName(key, clean);
    return json({ ok: true, name: clean });
  }

  return err('Not found.', 404);
}

// ---------- media ----------

async function listAll(env) {
  if (!env.MEDIA_BUCKET) return [];
  const s = stats(env);
  const renamed = s ? Object.fromEntries((await s.names()).map(r => [r.key, r.name])) : {};
  const items = [];
  let cursor;
  do {
    const page = await env.MEDIA_BUCKET.list({ cursor, include: ['customMetadata'] });
    for (const o of page.objects) {
      items.push({ key: o.key, size: o.size, uploaded: o.uploaded, by: o.key in renamed ? renamed[o.key] : (o.customMetadata?.by || '') });
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  items.sort((a, b) => new Date(a.uploaded) - new Date(b.uploaded));
  return items;
}

async function listMedia(env) {
  const items = await listAll(env);
  return json({ items }, { 'cache-control': 'no-store' });
}

async function upload(request, env, url) {
  if (!env.MEDIA_BUCKET) return err('Storage is not connected yet.', 500);

  // Professional uploads are admin-only; guests always go to guests/
  const adminUser = await isAdmin(request, env);
  if (!adminUser && env.UPLOAD_CODE) {
    const code = (request.headers.get('x-upload-code') || '').trim().toLowerCase();
    if (code !== String(env.UPLOAD_CODE).trim().toLowerCase()) return err('Wrong upload code.', 401);
  }
  const okPrefix = key => key?.startsWith('guests/') || (adminUser && key?.startsWith('pro/'));

  const action = url.searchParams.get('action');
  const bucket = env.MEDIA_BUCKET;

  try {
    if (action === 'start' && request.method === 'POST') {
      const { name = 'file', type = '', by = '', section = 'guests' } = await request.json();
      if (!ALLOWED.test(name)) return err('Only photos and videos can be uploaded.', 400);
      const prefix = section === 'pro' && adminUser ? 'pro' : 'guests';
      const safe = name.replace(/[^\w.\-]+/g, '_').slice(-80);
      const key = `${prefix}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`;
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
      if (!okPrefix(key) || !uploadId || !partNumber) return err('Bad request.', 400);
      const part = await bucket.resumeMultipartUpload(key, uploadId).uploadPart(partNumber, request.body);
      return json(part);
    }

    if (action === 'complete' && request.method === 'POST') {
      const { key, uploadId, parts } = await request.json();
      if (!okPrefix(key)) return err('Bad request.', 400);
      await bucket.resumeMultipartUpload(key, uploadId).complete(parts);
      // Record the upload for the dashboard
      const s = stats(env);
      if (s) {
        const head = await bucket.head(key);
        const ua = request.headers.get('user-agent') || '';
        await s.upload({
          day: today(), key, name: key.split('/').pop().replace(/^\d+-[a-z0-9]+-/, ''),
          size: head?.size || 0, type: head?.httpMetadata?.contentType || '',
          who: head?.customMetadata?.by || (adminUser ? 'Admin' : ''),
          visitor: adminUser ? '' : await visitorId(request, env),
          country: request.cf?.country || '', device: parseUA(ua).device
        });
      }
      return json({ ok: true, key });
    }

    if (action === 'abort' && request.method === 'POST') {
      const { key, uploadId } = await request.json();
      if (okPrefix(key)) await bucket.resumeMultipartUpload(key, uploadId).abort();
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

// The build stores the fast-start MP4 in static assets below the per-file limit.
async function serveFilm(request, env) {
  const size = 39499539;
  const chunk = 20 * 1024 * 1024;
  const range = request.headers.get('range');
  const match = range && /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  let start = 0, end = size - 1;
  if (match) {
    start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
    if (match[1] && match[2]) end = Math.min(end, Number(match[2]));
    if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + size } });
  }
  const headers = new Headers({
    'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=86400, no-transform',
    'Content-Length': String(end - start + 1)
  });
  if (match) headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  const init = { status: match ? 206 : 200, headers };
  if (request.method === 'HEAD') return new Response(null, init);
  const stream = new FixedLengthStream(end - start + 1);
  async function send() {
    for (let i = Math.floor(start / chunk); i <= Math.floor(end / chunk); i++) {
      const lo = Math.max(0, start - i * chunk);
      const hi = Math.min(chunk - 1, end - i * chunk);
      const part = await env.ASSETS.fetch(new Request(new URL('/engagement-film/' + i + '.bin', request.url), {
        headers: { Range: 'bytes=' + lo + '-' + hi }
      }));
      if (part.status === 206 || (part.status === 200 && !lo && hi + 1 === Math.min(chunk, size - i * chunk))) {
        await part.body.pipeTo(stream.writable, { preventClose: true });
      } else if (part.status === 200) {
        const bytes = new Uint8Array(await part.arrayBuffer());
        const writer = stream.writable.getWriter();
        try { await writer.write(bytes.subarray(lo, hi + 1)); } finally { writer.releaseLock(); }
      } else throw new Error('Film segment unavailable');
    }
    await stream.writable.close();
  }
  send().catch(e => stream.writable.abort(e).catch(() => {}));
  return new Response(stream.readable, init);
}
