// Stores site visits, photo opens/downloads, time on site, uploads, settings and failed logins.
// A single SQLite-backed Durable Object (included in Cloudflare's free plan).
import { DurableObject } from 'cloudflare:workers';

const VIEW_COLS = ['city', 'region', 'device', 'browser', 'os', 'lang', 'source', 'hour', 'wday'];

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS views (ts INTEGER, day TEXT, visitor TEXT, country TEXT, page TEXT);
      CREATE INDEX IF NOT EXISTS views_day ON views(day);
      CREATE INDEX IF NOT EXISTS views_ts ON views(ts);
      CREATE TABLE IF NOT EXISTS events (ts INTEGER, day TEXT, kind TEXT, key TEXT, visitor TEXT);
      CREATE INDEX IF NOT EXISTS events_key ON events(key);
      CREATE TABLE IF NOT EXISTS uploads (ts INTEGER, day TEXT, key TEXT, name TEXT, size INTEGER, type TEXT, who TEXT, visitor TEXT, country TEXT, device TEXT);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS fails (ip TEXT, ts INTEGER);
      CREATE TABLE IF NOT EXISTS names (key TEXT PRIMARY KEY, name TEXT);
    `);
    // Add newer columns to tables created by earlier versions
    for (const c of VIEW_COLS) this.addCol('views', c, c === 'hour' || c === 'wday' ? 'INTEGER' : 'TEXT');
    this.addCol('events', 'value', 'INTEGER');
    this.addCol('events', 'extra', 'TEXT');
  }

  addCol(table, col, type) {
    const cols = this.sql.exec(`PRAGMA table_info(${table})`).toArray().map(r => r.name);
    if (!cols.includes(col)) this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
  }

  rows(q, ...args) { return this.sql.exec(q, ...args).toArray(); }
  one(q, ...args) { return this.rows(q, ...args)[0] || {}; }
  n(q, ...args) { return Number(Object.values(this.one(q, ...args))[0] || 0); }

  // ---------- recording ----------

  view(v) {
    this.sql.exec(
      `INSERT INTO views (ts, day, visitor, country, page, city, region, device, browser, os, lang, source, hour, wday)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      Date.now(), v.day, v.visitor, v.country || '', v.page || '/', v.city || '', v.region || '',
      v.device || '', v.browser || '', v.os || '', v.lang || '', v.source || '', v.hour ?? null, v.wday ?? null
    );
  }

  event({ day, kind, key, visitor, value = null, extra = '' }) {
    if (kind === 'open' || kind === 'download') {
      // Count each person once per photo per day, so repeated taps don't inflate numbers
      const dup = this.one('SELECT 1 AS x FROM events WHERE day = ? AND kind = ? AND key = ? AND visitor = ? LIMIT 1', day, kind, key, visitor);
      if (dup.x) return;
    }
    this.sql.exec('INSERT INTO events (ts, day, kind, key, visitor, value, extra) VALUES (?, ?, ?, ?, ?, ?, ?)',
      Date.now(), day, kind, key, visitor, value, extra);
  }

  upload(u) {
    this.sql.exec('INSERT INTO uploads VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      Date.now(), u.day, u.key, u.name, u.size || 0, u.type || '', u.who || '', u.visitor || '', u.country || '', u.device || '');
  }

  // ---------- reading ----------

  summary(days = 30) {
    const now = Date.now();
    const since = days > 0 ? now - days * 86400000 : 0;
    const list = col => this.rows(
      `SELECT ${col} AS label, COUNT(DISTINCT visitor) AS people, COUNT(*) AS visits FROM views
       WHERE ts >= ? AND ${col} IS NOT NULL AND ${col} != ''
       GROUP BY ${col} ORDER BY people DESC, visits DESC LIMIT 12`, since);

    const visitors = this.n('SELECT COUNT(DISTINCT visitor) FROM views WHERE ts >= ?', since);
    const openers = this.n("SELECT COUNT(DISTINCT visitor) FROM events WHERE kind = 'open' AND ts >= ?", since);
    const uploadPagePeople = this.n("SELECT COUNT(DISTINCT visitor) FROM views WHERE page = '/upload' AND ts >= ?", since);
    const uploaders = this.n("SELECT COUNT(DISTINCT visitor) FROM uploads WHERE ts >= ? AND visitor != ''", since);
    const day = londonDay();

    const views = this.n('SELECT COUNT(*) FROM views WHERE ts >= ?', since);
    const totalSeconds = this.n("SELECT SUM(value) FROM events WHERE kind = 'time' AND value BETWEEN 1 AND 7200 AND ts >= ?", since);
    return {
      range: days,
      totals: {
        views,
        galleryViews: this.n("SELECT COUNT(*) FROM views WHERE page = '/' AND ts >= ?", since),
        visitors,
        returning: this.n('SELECT COUNT(*) FROM (SELECT visitor FROM views WHERE ts >= ? GROUP BY visitor HAVING COUNT(DISTINCT day) > 1)', since),
        activeNow: this.n(`SELECT COUNT(*) FROM (SELECT visitor FROM views WHERE ts >= ? UNION SELECT visitor FROM events WHERE ts >= ?)`,
          now - 5 * 60000, now - 5 * 60000),
        opens: this.n("SELECT COUNT(*) FROM events WHERE kind = 'open' AND ts >= ?", since),
        downloads: this.n("SELECT COUNT(*) FROM events WHERE kind = 'download' AND ts >= ?", since),
        downloaders: this.n("SELECT COUNT(DISTINCT visitor) FROM events WHERE kind = 'download' AND ts >= ?", since),
        totalSeconds,
        avgSeconds: views ? Math.round(totalSeconds / views) : 0,
        uploadPageViews: this.n("SELECT COUNT(*) FROM views WHERE page = '/upload' AND ts >= ?", since),
        uploadPagePeople,
        uploads: this.n('SELECT COUNT(*) FROM uploads WHERE ts >= ?', since),
        uploadBytes: this.n('SELECT SUM(size) FROM uploads WHERE ts >= ?', since),
        uploaders,
        engagement: visitors ? Math.round((openers / visitors) * 100) : 0,
        uploadConversion: uploadPagePeople ? Math.min(100, Math.round((uploaders / uploadPagePeople) * 100)) : 0
      },
      today: {
        views: this.n('SELECT COUNT(*) FROM views WHERE day = ?', day),
        visitors: this.n('SELECT COUNT(DISTINCT visitor) FROM views WHERE day = ?', day)
      },
      daily: this.rows(`
        SELECT d.day,
          (SELECT COUNT(*) FROM views v WHERE v.day = d.day) AS views,
          (SELECT COUNT(DISTINCT visitor) FROM views v WHERE v.day = d.day) AS visitors,
          (SELECT COUNT(*) FROM events e WHERE e.day = d.day AND e.kind = 'open') AS opens,
          (SELECT COUNT(*) FROM events e WHERE e.day = d.day AND e.kind = 'download') AS downloads,
          (SELECT COUNT(*) FROM uploads u WHERE u.day = d.day) AS uploads
        FROM (SELECT day FROM views WHERE ts >= ? UNION SELECT day FROM events WHERE ts >= ? UNION SELECT day FROM uploads WHERE ts >= ?) d
        ORDER BY d.day`, since, since, since),
      hourly: this.rows('SELECT hour, COUNT(*) AS visits FROM views WHERE ts >= ? AND hour IS NOT NULL GROUP BY hour', since),
      weekday: this.rows('SELECT wday, COUNT(*) AS visits FROM views WHERE ts >= ? AND wday IS NOT NULL GROUP BY wday', since),
      countries: list('country'),
      cities: this.rows(`SELECT city || CASE WHEN country != '' THEN ', ' || country ELSE '' END AS label,
        COUNT(DISTINCT visitor) AS people, COUNT(*) AS visits
        FROM views WHERE ts >= ? AND city IS NOT NULL AND city != '' GROUP BY city, country ORDER BY people DESC LIMIT 12`, since),
      devices: list('device'),
      browsers: list('browser'),
      os: list('os'),
      languages: list('lang'),
      sources: list('source'),
      siteLanguages: this.rows(`SELECT extra AS label, COUNT(DISTINCT visitor) AS people, COUNT(*) AS visits FROM events
        WHERE kind = 'time' AND extra IS NOT NULL AND extra != '' AND ts >= ? GROUP BY extra ORDER BY people DESC`, since),
      uploadsBy: this.rows(`SELECT CASE WHEN who = '' THEN '(no name)' ELSE who END AS label, COUNT(*) AS files, SUM(size) AS bytes
        FROM uploads WHERE ts >= ? GROUP BY who ORDER BY files DESC LIMIT 15`, since),
      recent: this.recent()
    };
  }

  recent(limit = 40) {
    const views = this.rows(`SELECT ts, 'visit' AS kind, page AS key, country, city, device, browser, source, visitor FROM views ORDER BY ts DESC LIMIT ?`, limit);
    const events = this.rows(`SELECT ts, kind, key, visitor FROM events WHERE kind IN ('open', 'download') ORDER BY ts DESC LIMIT ?`, limit);
    const ups = this.rows(`SELECT ts, 'upload' AS kind, key, name, size, who, country, device, visitor FROM uploads ORDER BY ts DESC LIMIT ?`, limit);
    return [...views, ...events, ...ups].sort((a, b) => b.ts - a.ts).slice(0, limit);
  }

  perKey() {
    return this.rows(
      "SELECT key, SUM(kind = 'open') AS opens, SUM(kind = 'download') AS downloads FROM events WHERE kind IN ('open', 'download') GROUP BY key"
    );
  }

  exportViews() {
    return this.rows('SELECT ts, day, page, country, region, city, device, browser, os, lang, source, visitor FROM views ORDER BY ts');
  }

  forget(key) {
    this.sql.exec('DELETE FROM events WHERE key = ?', key);
    this.sql.exec('DELETE FROM names WHERE key = ?', key);
  }

  // Names edited by the admin take priority over the name typed at upload
  names() { return this.rows('SELECT key, name FROM names'); }
  setName(key, name) {
    this.sql.exec('INSERT INTO names (key, name) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET name = excluded.name', key, name);
  }

  getMeta(k) { return this.one('SELECT v FROM meta WHERE k = ?', k).v ?? null; }
  setMeta(k, v) {
    if (v === null) this.sql.exec('DELETE FROM meta WHERE k = ?', k);
    else this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v', k, v);
  }

  // Login protection: at most 10 wrong passwords per hour from one address
  locked(ip) {
    this.sql.exec('DELETE FROM fails WHERE ts < ?', Date.now() - 3600000);
    return this.n('SELECT COUNT(*) FROM fails WHERE ip = ?', ip) >= 10;
  }
  fail(ip) { this.sql.exec('INSERT INTO fails VALUES (?, ?)', ip, Date.now()); }
  clearFails(ip) { this.sql.exec('DELETE FROM fails WHERE ip = ?', ip); }
}

export function londonDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
