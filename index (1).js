/**
 * migrations/index.js
 *
 * Ordered migration definitions.
 * Each migration has:
 *   - id:   unique integer, never reused or renumbered
 *   - name: human-readable slug
 *   - up:   array of SQL statements to apply
 *   - down: array of SQL statements to reverse
 *
 * Rules:
 *   - Never modify a migration that has already been applied (change_id would differ).
 *   - Always add new migrations at the end with the next id.
 *   - All FK references use INTEGER for portability with PostgreSQL (BIGINT swap is trivial).
 *   - JSON columns use TEXT — valid in both SQLite and PostgreSQL (use JSONB in PG).
 *   - Timestamps use TEXT ISO-8601 in SQLite; the PG adapter will map to TIMESTAMPTZ.
 */

const MIGRATIONS = [
  // ─────────────────────────────────────────────────────────────────────────
  // 001 — schema_migrations tracking table (must always be first)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 1,
    name: 'create_schema_migrations',
    up: [
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        id          INTEGER PRIMARY KEY,
        name        TEXT    NOT NULL,
        applied_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
      )`,
    ],
    down: [
      `DROP TABLE IF EXISTS schema_migrations`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 002 — channels
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 2,
    name: 'create_channels',
    up: [
      `CREATE TABLE IF NOT EXISTS channels (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        youtube_channel_id  TEXT    NOT NULL UNIQUE,
        handle              TEXT,
        title               TEXT    NOT NULL,
        description         TEXT,
        country             TEXT,
        language            TEXT,
        subscribers         INTEGER NOT NULL DEFAULT 0,
        videos_count        INTEGER NOT NULL DEFAULT 0,
        views               INTEGER NOT NULL DEFAULT 0,
        created_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        updated_at          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_channels_youtube_id ON channels(youtube_channel_id)`,
      `CREATE INDEX IF NOT EXISTS idx_channels_handle     ON channels(handle)`,
    ],
    down: [
      `DROP TABLE IF EXISTS channels`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 003 — videos
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 3,
    name: 'create_videos',
    up: [
      `CREATE TABLE IF NOT EXISTS videos (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        youtube_video_id  TEXT    NOT NULL UNIQUE,
        channel_id        INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
        title             TEXT    NOT NULL,
        description       TEXT,
        duration          INTEGER,                    -- seconds
        published_at      TEXT    NOT NULL,           -- ISO 8601
        views             INTEGER NOT NULL DEFAULT 0,
        likes             INTEGER NOT NULL DEFAULT 0,
        comments          INTEGER NOT NULL DEFAULT 0,
        thumbnail         TEXT,
        transcript_status TEXT    NOT NULL DEFAULT 'none'
                          CHECK (transcript_status IN ('none','pending','done','error')),
        created_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        updated_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_videos_channel_id      ON videos(channel_id)`,
      `CREATE INDEX IF NOT EXISTS idx_videos_youtube_id      ON videos(youtube_video_id)`,
      `CREATE INDEX IF NOT EXISTS idx_videos_published_at    ON videos(published_at)`,
      `CREATE INDEX IF NOT EXISTS idx_videos_views           ON videos(views DESC)`,
    ],
    down: [
      `DROP TABLE IF EXISTS videos`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 004 — research_sessions
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 4,
    name: 'create_research_sessions',
    up: [
      `CREATE TABLE IF NOT EXISTS research_sessions (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        channel_id        INTEGER NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
        started_at        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
        finished_at       TEXT,
        engine_version    TEXT    NOT NULL DEFAULT '0.2',
        genome_version    TEXT    NOT NULL DEFAULT '0.1',
        analysis_version  TEXT    NOT NULL DEFAULT '0.2',
        duration_ms       INTEGER,
        status            TEXT    NOT NULL DEFAULT 'running'
                          CHECK (status IN ('running','done','error'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_channel_id  ON research_sessions(channel_id)`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_started_at  ON research_sessions(started_at)`,
      `CREATE INDEX IF NOT EXISTS idx_sessions_status      ON research_sessions(status)`,
    ],
    down: [
      `DROP TABLE IF EXISTS research_sessions`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 005 — statistics  (one row per session)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 5,
    name: 'create_statistics',
    up: [
      `CREATE TABLE IF NOT EXISTS statistics (
        id                INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id        INTEGER NOT NULL UNIQUE REFERENCES research_sessions(id) ON DELETE CASCADE,
        avg_views         INTEGER NOT NULL DEFAULT 0,
        median_views      INTEGER NOT NULL DEFAULT 0,
        avg_duration      INTEGER,                    -- seconds
        upload_frequency  REAL,                       -- days between uploads
        growth_rate       REAL                        -- ratio: avg(new_half) / avg(old_half)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_statistics_session_id ON statistics(session_id)`,
    ],
    down: [
      `DROP TABLE IF EXISTS statistics`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 006 — patterns  (multiple rows per session)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 6,
    name: 'create_patterns',
    up: [
      `CREATE TABLE IF NOT EXISTS patterns (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id    INTEGER NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
        pattern_type  TEXT    NOT NULL,   -- 'title'|'format'|'cadence'|'topic'|'correlation'
        score         INTEGER NOT NULL DEFAULT 0 CHECK (score BETWEEN 0 AND 100),
        details_json  TEXT    NOT NULL DEFAULT '{}'
      )`,
      `CREATE INDEX IF NOT EXISTS idx_patterns_session_id    ON patterns(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_patterns_pattern_type  ON patterns(pattern_type)`,
    ],
    down: [
      `DROP TABLE IF EXISTS patterns`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 007 — strategies  (one row per session)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 7,
    name: 'create_strategies',
    up: [
      `CREATE TABLE IF NOT EXISTS strategies (
        id                  INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id          INTEGER NOT NULL UNIQUE REFERENCES research_sessions(id) ON DELETE CASCADE,
        primary_strategy    TEXT    NOT NULL,
        secondary_strategy  TEXT,
        confidence          INTEGER NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 100)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_strategies_session_id ON strategies(session_id)`,
    ],
    down: [
      `DROP TABLE IF EXISTS strategies`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 008 — outliers  (multiple rows per session)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 8,
    name: 'create_outliers',
    up: [
      `CREATE TABLE IF NOT EXISTS outliers (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id  INTEGER NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
        video_id    INTEGER NOT NULL REFERENCES videos(id) ON DELETE CASCADE,
        reason      TEXT    NOT NULL DEFAULT '[]',   -- JSON array of strings
        score       REAL    NOT NULL DEFAULT 1.0     -- view multiplier vs channel avg
      )`,
      `CREATE INDEX IF NOT EXISTS idx_outliers_session_id  ON outliers(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_outliers_video_id    ON outliers(video_id)`,
    ],
    down: [
      `DROP TABLE IF EXISTS outliers`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 009 — opportunities  (multiple rows per session)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 9,
    name: 'create_opportunities',
    up: [
      `CREATE TABLE IF NOT EXISTS opportunities (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id  INTEGER NOT NULL REFERENCES research_sessions(id) ON DELETE CASCADE,
        title       TEXT    NOT NULL,
        priority    TEXT    NOT NULL DEFAULT 'medium'
                    CHECK (priority IN ('high','medium','low')),
        reason      TEXT    NOT NULL DEFAULT '',
        confidence  INTEGER NOT NULL DEFAULT 50 CHECK (confidence BETWEEN 0 AND 100)
      )`,
      `CREATE INDEX IF NOT EXISTS idx_opportunities_session_id  ON opportunities(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_opportunities_priority    ON opportunities(priority)`,
    ],
    down: [
      `DROP TABLE IF EXISTS opportunities`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 010 — genomes  (one row per session — Channel DNA)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 10,
    name: 'create_genomes',
    up: [
      `CREATE TABLE IF NOT EXISTS genomes (
        id                    INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id            INTEGER NOT NULL UNIQUE REFERENCES research_sessions(id) ON DELETE CASCADE,
        storytelling          INTEGER CHECK (storytelling BETWEEN 0 AND 100),
        education             INTEGER CHECK (education BETWEEN 0 AND 100),
        humor                 INTEGER CHECK (humor BETWEEN 0 AND 100),
        conflict              INTEGER CHECK (conflict BETWEEN 0 AND 100),
        information_density   INTEGER CHECK (information_density BETWEEN 0 AND 100),
        publishing_rhythm     TEXT,   -- 'daily'|'weekly'|'biweekly'|'monthly'|'irregular'
        title_style           TEXT,   -- 'question'|'numeric'|'statement'|'emoji'|'mixed'
        thumbnail_style       TEXT,   -- 'face'|'text'|'object'|'mixed'
        video_pace            TEXT    -- 'fast'|'medium'|'slow'
      )`,
      `CREATE INDEX IF NOT EXISTS idx_genomes_session_id ON genomes(session_id)`,
    ],
    down: [
      `DROP TABLE IF EXISTS genomes`,
    ],
  },

  // ─────────────────────────────────────────────────────────────────────────
  // 011 — reports  (one row per session — full serialized output)
  // ─────────────────────────────────────────────────────────────────────────
  {
    id: 11,
    name: 'create_reports',
    up: [
      `CREATE TABLE IF NOT EXISTS reports (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id  INTEGER NOT NULL UNIQUE REFERENCES research_sessions(id) ON DELETE CASCADE,
        json        TEXT    NOT NULL DEFAULT '{}',
        markdown    TEXT    NOT NULL DEFAULT '',
        created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
      )`,
      `CREATE INDEX IF NOT EXISTS idx_reports_session_id  ON reports(session_id)`,
      `CREATE INDEX IF NOT EXISTS idx_reports_created_at  ON reports(created_at)`,
    ],
    down: [
      `DROP TABLE IF EXISTS reports`,
    ],
  },
];

module.exports = { MIGRATIONS };
