/**
 * interfaces/index.js
 * Pure data-shape contracts for the Research Database layer.
 * No runtime enforcement — used as documentation and for IDE support.
 * Designed to be identical whether the backend is SQLite or PostgreSQL.
 *
 * Naming conventions:
 *   Row     — what comes back from the DB (snake_case, all fields present)
 *   Input   — what you pass in to create/update (snake_case, only mutable fields)
 */

// ─── CHANNEL ──────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} ChannelRow
 * @property {number}      id
 * @property {string}      youtube_channel_id
 * @property {string|null} handle
 * @property {string}      title
 * @property {string|null} description
 * @property {string|null} country
 * @property {string|null} language
 * @property {number}      subscribers
 * @property {number}      videos_count
 * @property {number}      views
 * @property {string}      created_at   — ISO 8601
 * @property {string}      updated_at   — ISO 8601
 */

/**
 * @typedef {Object} ChannelInput
 * @property {string}      youtube_channel_id
 * @property {string|null} handle
 * @property {string}      title
 * @property {string|null} description
 * @property {string|null} country
 * @property {string|null} language
 * @property {number}      subscribers
 * @property {number}      videos_count
 * @property {number}      views
 */

// ─── VIDEO ────────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} VideoRow
 * @property {number}      id
 * @property {string}      youtube_video_id
 * @property {number}      channel_id
 * @property {string}      title
 * @property {string|null} description
 * @property {number|null} duration          — seconds
 * @property {string}      published_at      — ISO 8601
 * @property {number}      views
 * @property {number}      likes
 * @property {number}      comments
 * @property {string|null} thumbnail
 * @property {string}      transcript_status — 'none'|'pending'|'done'|'error'
 * @property {string}      created_at
 * @property {string}      updated_at
 */

/**
 * @typedef {Object} VideoInput
 * @property {string}      youtube_video_id
 * @property {number}      channel_id
 * @property {string}      title
 * @property {string|null} description
 * @property {number|null} duration
 * @property {string}      published_at
 * @property {number}      views
 * @property {number}      likes
 * @property {number}      comments
 * @property {string|null} thumbnail
 * @property {string}      [transcript_status]
 */

// ─── RESEARCH SESSION ─────────────────────────────────────────────────────────

/**
 * @typedef {Object} ResearchSessionRow
 * @property {number}      id
 * @property {number}      channel_id
 * @property {string}      started_at
 * @property {string|null} finished_at
 * @property {string}      engine_version
 * @property {string}      genome_version
 * @property {string}      analysis_version
 * @property {number|null} duration_ms
 * @property {string}      status          — 'running'|'done'|'error'
 */

/**
 * @typedef {Object} ResearchSessionInput
 * @property {number}  channel_id
 * @property {string}  engine_version
 * @property {string}  genome_version
 * @property {string}  analysis_version
 */

// ─── STATISTICS ───────────────────────────────────────────────────────────────

/**
 * @typedef {Object} StatisticsRow
 * @property {number}      id
 * @property {number}      session_id
 * @property {number}      avg_views
 * @property {number}      median_views
 * @property {number|null} avg_duration
 * @property {number|null} upload_frequency  — days between uploads
 * @property {number|null} growth_rate       — ratio new/old half avg views
 */

/**
 * @typedef {Object} StatisticsInput
 * @property {number}      session_id
 * @property {number}      avg_views
 * @property {number}      median_views
 * @property {number|null} avg_duration
 * @property {number|null} upload_frequency
 * @property {number|null} growth_rate
 */

// ─── PATTERN ──────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} PatternRow
 * @property {number} id
 * @property {number} session_id
 * @property {string} pattern_type  — e.g. 'title'|'format'|'cadence'|'topic'|'correlation'
 * @property {number} score         — 0–100
 * @property {string} details_json  — serialized PatternDetail
 */

/**
 * @typedef {Object} PatternInput
 * @property {number} session_id
 * @property {string} pattern_type
 * @property {number} score
 * @property {Object} details       — will be JSON.stringify'd
 */

// ─── STRATEGY ─────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} StrategyRow
 * @property {number}      id
 * @property {number}      session_id
 * @property {string}      primary_strategy
 * @property {string|null} secondary_strategy
 * @property {number}      confidence         — 0–100
 */

/**
 * @typedef {Object} StrategyInput
 * @property {number}      session_id
 * @property {string}      primary_strategy
 * @property {string|null} secondary_strategy
 * @property {number}      confidence
 */

// ─── OUTLIER ──────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} OutlierRow
 * @property {number} id
 * @property {number} session_id
 * @property {number} video_id     — FK → videos.id
 * @property {string} reason       — serialized string[]
 * @property {number} score        — view multiplier vs channel avg
 */

/**
 * @typedef {Object} OutlierInput
 * @property {number}   session_id
 * @property {number}   video_id
 * @property {string[]} reasons
 * @property {number}   score
 */

// ─── OPPORTUNITY ──────────────────────────────────────────────────────────────

/**
 * @typedef {Object} OpportunityRow
 * @property {number} id
 * @property {number} session_id
 * @property {string} title
 * @property {string} priority    — 'high'|'medium'|'low'
 * @property {string} reason
 * @property {number} confidence  — 0–100
 */

/**
 * @typedef {Object} OpportunityInput
 * @property {number} session_id
 * @property {string} title
 * @property {string} priority
 * @property {string} reason
 * @property {number} confidence
 */

// ─── GENOME ───────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} GenomeRow
 * @property {number}      id
 * @property {number}      session_id
 * @property {number|null} storytelling        — 0–100
 * @property {number|null} education           — 0–100
 * @property {number|null} humor               — 0–100
 * @property {number|null} conflict            — 0–100
 * @property {number|null} information_density — 0–100
 * @property {string|null} publishing_rhythm   — e.g. 'daily'|'weekly'|'irregular'
 * @property {string|null} title_style         — e.g. 'question'|'numeric'|'statement'
 * @property {string|null} thumbnail_style     — e.g. 'face'|'text'|'object'
 * @property {string|null} video_pace          — 'fast'|'medium'|'slow'
 */

/**
 * @typedef {Object} GenomeInput
 * @property {number}      session_id
 * @property {number|null} storytelling
 * @property {number|null} education
 * @property {number|null} humor
 * @property {number|null} conflict
 * @property {number|null} information_density
 * @property {string|null} publishing_rhythm
 * @property {string|null} title_style
 * @property {string|null} thumbnail_style
 * @property {string|null} video_pace
 */

// ─── REPORT ───────────────────────────────────────────────────────────────────

/**
 * @typedef {Object} ReportRow
 * @property {number} id
 * @property {number} session_id
 * @property {string} json        — full ResearchReport V2 as JSON string
 * @property {string} markdown    — human-readable markdown summary
 * @property {string} created_at
 */

/**
 * @typedef {Object} ReportInput
 * @property {number} session_id
 * @property {Object} json        — will be JSON.stringify'd
 * @property {string} markdown
 */

// ─── REPOSITORY INTERFACES ────────────────────────────────────────────────────

/**
 * Every repository exposes this minimal contract.
 * PostgreSQL adapters will implement the same interface.
 *
 * @interface IRepository
 * @template TRow
 * @template TInput
 *
 * findById(id: number): TRow | null
 * findAll(filter?: Object): TRow[]
 * create(input: TInput): TRow
 * update(id: number, input: Partial<TInput>): TRow | null
 * delete(id: number): boolean
 */

module.exports = {};   // interfaces are JSDoc-only; no runtime exports needed
