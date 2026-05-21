import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';

const DB_PATH = process.env.SQLITE_PATH || './data/preferences.db';

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.exec(`
  CREATE TABLE IF NOT EXISTS preferences (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL,
    city TEXT NOT NULL,
    createdAt TEXT NOT NULL
  );
`);

const insertPreference = db.prepare(
  'INSERT INTO preferences (id, email, city, createdAt) VALUES (?, ?, ?, ?)'
);

export async function savePreference({ email, city }) {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  insertPreference.run(id, email, city, createdAt);
  return { id, email, city, createdAt };
}
