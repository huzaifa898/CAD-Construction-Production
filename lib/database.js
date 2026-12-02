'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function initDatabase(dir, seedPath) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(dir, 'private-uploads'), { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(dir, 'public-media'), { recursive: true, mode: 0o755 });
  const file=path.join(dir,'cad.sqlite');
  const db = new DatabaseSync(file);
  try { fs.chmodSync(file,0o600); } catch (_) {}
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS site_content (
      id INTEGER PRIMARY KEY CHECK (id=1), draft TEXT NOT NULL, published TEXT NOT NULL,
      draft_updated_at TEXT NOT NULL, published_at TEXT NOT NULL, published_version INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('administrator','editor')), created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS enquiries (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
      phone TEXT, company TEXT, project_type TEXT NOT NULL, requirement TEXT NOT NULL,
      location TEXT, message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new',
      notification_status TEXT NOT NULL DEFAULT 'pending'
    );
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY, created_at TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL,
      phone TEXT NOT NULL, role TEXT NOT NULL, linkedin TEXT, note TEXT,
      status TEXT NOT NULL DEFAULT 'new', notification_status TEXT NOT NULL DEFAULT 'pending'
    );
    CREATE TABLE IF NOT EXISTS attachments (
      id TEXT PRIMARY KEY, parent_type TEXT NOT NULL CHECK(parent_type IN ('enquiry','application')),
      parent_id TEXT NOT NULL, original_name TEXT NOT NULL, stored_name TEXT NOT NULL,
      mime TEXT NOT NULL, size INTEGER NOT NULL, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS subscribers (
      id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL,
      unsub_token TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'subscribed',
      provider_status TEXT NOT NULL DEFAULT 'local'
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_enquiries_created ON enquiries(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_applications_created ON applications(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at DESC);
  `);
  if(!db.prepare('SELECT id FROM site_content WHERE id=1').get()){
    const content = JSON.parse(fs.readFileSync(seedPath,'utf8'));
    const now = new Date().toISOString();
    db.prepare('INSERT INTO site_content(id,draft,published,draft_updated_at,published_at) VALUES (1,?,?,?,?)')
      .run(JSON.stringify(content),JSON.stringify(content),now,now);
  }
  return db;
}
module.exports={initDatabase};
