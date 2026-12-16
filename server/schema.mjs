export function initializeSchema(db, atomic) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      school TEXT NOT NULL DEFAULT '',
      password TEXT NOT NULL,
      recovery TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspaces (
      account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      version INTEGER NOT NULL DEFAULT 0,
      payload TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS reading_runs (
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      id TEXT NOT NULL,
      code TEXT NOT NULL,
      payload TEXT NOT NULL,
      PRIMARY KEY(account_id, id)
    );
    CREATE INDEX IF NOT EXISTS reading_student_idx ON reading_runs(account_id, code);
    CREATE TABLE IF NOT EXISTS access_sessions (
      token TEXT PRIMARY KEY,
      account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      reading_id TEXT,
      FOREIGN KEY(account_id, reading_id) REFERENCES reading_runs(account_id, id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS access_account_idx ON access_sessions(account_id);
    CREATE TABLE IF NOT EXISTS join_codes (
      code TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      reading_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      FOREIGN KEY(account_id, reading_id) REFERENCES reading_runs(account_id, id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS limits (
      key TEXT PRIMARY KEY,
      expires_at INTEGER NOT NULL,
      used INTEGER NOT NULL
    );
  `)
  atomic(() => {
    if (!db.prepare("PRAGMA table_info(accounts)").all().some(({ name }) => name === 'school')) {
      db.exec("ALTER TABLE accounts ADD COLUMN school TEXT NOT NULL DEFAULT ''")
    }
  })
}
