// Esquema de la base de datos D1. Se crea automáticamente la primera vez.

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    player1 TEXT NOT NULL,
    player2 TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS leagues (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    season TEXT,
    start_date TEXT,
    days_between INTEGER NOT NULL DEFAULT 7,
    points_win INTEGER NOT NULL DEFAULT 3,
    points_loss INTEGER NOT NULL DEFAULT 0,
    points_loss_set INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS league_teams (
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    PRIMARY KEY (league_id, team_id)
  )`,
  `CREATE TABLE IF NOT EXISTS matches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    league_id INTEGER NOT NULL REFERENCES leagues(id) ON DELETE CASCADE,
    round INTEGER NOT NULL,
    leg INTEGER NOT NULL,
    home_team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    away_team_id INTEGER NOT NULL REFERENCES teams(id) ON DELETE RESTRICT,
    match_date TEXT,
    s1_home INTEGER, s1_away INTEGER,
    s2_home INTEGER, s2_away INTEGER,
    s3_home INTEGER, s3_away INTEGER,
    played INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_matches_league_round ON matches(league_id, round)`,
];

let ready = false;

export async function ensureSchema(db) {
  if (ready) return;
  const row = await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'matches'").first();
  if (!row) {
    await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  } else {
    await migrate(db);
  }
  ready = true;
}

/** Cambios de esquema para bases de datos creadas con versiones anteriores. */
async function migrate(db) {
  const { results } = await db.prepare('PRAGMA table_info(leagues)').all();
  const columns = new Set(results.map((c) => c.name));
  if (!columns.has('points_loss_set')) {
    // Puntos por perder ganando un set (sistema 3-1-0)
    try {
      await db.prepare('ALTER TABLE leagues ADD COLUMN points_loss_set INTEGER NOT NULL DEFAULT 1').run();
    } catch (err) {
      // Otra petición simultánea puede haberla añadido ya
      if (!/duplicate column/i.test(String(err && err.message))) throw err;
    }
  }
}

export async function adminCount(db) {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM admins').first();
  return row.n;
}
