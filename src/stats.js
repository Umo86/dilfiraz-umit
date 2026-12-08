// Stores site visits, photo opens/downloads, settings and failed logins.
// A single SQLite-backed Durable Object (included in Cloudflare's free plan).
import { DurableObject } from 'cloudflare:workers';

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS views (ts INTEGER, day TEXT, visitor TEXT, country TEXT, page TEXT);
      CREATE INDEX IF NOT EXISTS views_day ON views(day);
      CREATE TABLE IF NOT EXISTS events (ts INTEGER, day TEXT, kind TEXT, key TEXT, visitor TEXT);
      CREATE INDEX IF NOT EXISTS events_key ON events(key);
      CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS fails (ip TEXT, ts INTEGER);
      CREATE TABLE IF NOT EXISTS names (key TEXT PRIMARY KEY, name TEXT);
    `);
  }

  rows(q, ...args) { return this.sql.exec(q, ...args).toArray(); }
  one(q, ...args) { return this.rows(q, ...args)[0] || {}; }

  view({ day, visitor, country, page }) {
    this.sql.exec('INSERT INTO views VALUES (?, ?, ?, ?, ?)', Date.now(), day, visitor, country || '', page || '/');
  }

  event({ day, kind, key, visitor }) {
    // Count each person once per photo per day, so repeated taps don't inflate numbers
    const dup = this.one('SELECT 1 AS x FROM events WHERE day = ? AND kind = ? AND key = ? AND visitor = ? LIMIT 1', day, kind, key, visitor);
    if (dup.x) return;
    this.sql.exec('INSERT INTO events VALUES (?, ?, ?, ?, ?)', Date.now(), day, kind, key, visitor);
  }

  summary(days = 30) {
    const today = new Date().toISOString().slice(0, 10);
    const since = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10);
    return {
      totalViews: this.one('SELECT COUNT(*) AS n FROM views').n || 0,
      uniqueVisitors: this.one('SELECT COUNT(DISTINCT visitor) AS n FROM views').n || 0,
      todayViews: this.one('SELECT COUNT(*) AS n FROM views WHERE day = ?', today).n || 0,
      todayVisitors: this.one('SELECT COUNT(DISTINCT visitor) AS n FROM views WHERE day = ?', today).n || 0,
      uploadPageViews: this.one("SELECT COUNT(*) AS n FROM views WHERE page = '/upload'").n || 0,
      totalOpens: this.one("SELECT COUNT(*) AS n FROM events WHERE kind = 'open'").n || 0,
      totalDownloads: this.one("SELECT COUNT(*) AS n FROM events WHERE kind = 'download'").n || 0,
      daily: this.rows(
        "SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor) AS visitors FROM views WHERE day >= ? AND page = '/' GROUP BY day ORDER BY day",
        since
      ),
      countries: this.rows(
        "SELECT country, COUNT(DISTINCT visitor) AS visitors FROM views WHERE country != '' GROUP BY country ORDER BY visitors DESC LIMIT 12"
      )
    };
  }

  perKey() {
    return this.rows(
      "SELECT key, SUM(kind = 'open') AS opens, SUM(kind = 'download') AS downloads FROM events GROUP BY key"
    );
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
    return (this.one('SELECT COUNT(*) AS n FROM fails WHERE ip = ?', ip).n || 0) >= 10;
  }
  fail(ip) { this.sql.exec('INSERT INTO fails VALUES (?, ?)', ip, Date.now()); }
  clearFails(ip) { this.sql.exec('DELETE FROM fails WHERE ip = ?', ip); }
}
