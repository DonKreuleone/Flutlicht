// Datenbank (SQLite, in Node.js eingebaut). Eine Datei im Datenordner, keine Zusatzsoftware nötig.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

export type DB = DatabaseSync;

export const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  pw TEXT NOT NULL,
  salt TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL,
  last INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cloud_saves (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot TEXT NOT NULL,
  rev INTEGER NOT NULL,
  meta TEXT NOT NULL,
  data BLOB NOT NULL,
  device TEXT NOT NULL,
  updated INTEGER NOT NULL,
  PRIMARY KEY (user_id, slot)
);
CREATE TABLE IF NOT EXISTS leagues (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  host TEXT NOT NULL REFERENCES users(id),
  settings TEXT NOT NULL,
  state BLOB NOT NULL,
  rev INTEGER NOT NULL,
  status TEXT NOT NULL,
  deadline INTEGER,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  league_id TEXT NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id),
  club TEXT,
  name TEXT NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  joined INTEGER NOT NULL,
  left_at INTEGER,
  last_seen INTEGER NOT NULL,
  PRIMARY KEY (league_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS members_club ON members(league_id, club) WHERE left_at IS NULL;
CREATE TABLE IF NOT EXISTS actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  league_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rev INTEGER NOT NULL,
  cmd TEXT NOT NULL,
  ok INTEGER NOT NULL,
  ts INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS datasets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  asof TEXT NOT NULL,
  clubs INTEGER NOT NULL,
  players INTEGER NOT NULL,
  data BLOB NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`;

export function openDb(dir: string): DB {
  mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(join(dir, 'flutlicht.db'));
  db.exec(SCHEMA);
  const v = db.prepare("SELECT v FROM meta WHERE k = 'schema'").get() as { v: string } | undefined;
  if (!v) db.prepare("INSERT INTO meta (k, v) VALUES ('schema', '1')").run();
  return db;
}

/** Führt eine Funktion in einer Transaktion aus (alles oder nichts). */
export function tx<T>(db: DB, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
