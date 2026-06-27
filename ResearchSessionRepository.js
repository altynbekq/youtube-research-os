/**
 * repositories/ResearchSessionRepository.js
 */

const { BaseRepository } = require('./BaseRepository');

class ResearchSessionRepository extends BaseRepository {
  constructor(db) {
    super(db, 'research_sessions');
  }

  /**
   * All sessions for a channel, newest first.
   * @param {number} channelId
   * @returns {import('../interfaces').ResearchSessionRow[]}
   */
  findByChannel(channelId) {
    return this.all(
      `SELECT * FROM research_sessions
       WHERE channel_id = $channel_id
       ORDER BY started_at DESC`,
      { channel_id: channelId }
    );
  }

  /**
   * Latest completed session for a channel.
   * @param {number} channelId
   * @returns {import('../interfaces').ResearchSessionRow|null}
   */
  findLatestDone(channelId) {
    return this.get(
      `SELECT * FROM research_sessions
       WHERE channel_id = $channel_id AND status = 'done'
       ORDER BY started_at DESC
       LIMIT 1`,
      { channel_id: channelId }
    );
  }

  /**
   * Create a new session (status = 'running').
   * @param {import('../interfaces').ResearchSessionInput} input
   * @returns {import('../interfaces').ResearchSessionRow}
   */
  create(input) {
    const ts = this.now();
    const result = this.run(
      `INSERT INTO research_sessions
         (channel_id, started_at, engine_version, genome_version, analysis_version, status)
       VALUES
         ($channel_id, $started_at, $engine_version, $genome_version, $analysis_version, 'running')`,
      {
        channel_id:       input.channel_id,
        started_at:       ts,
        engine_version:   input.engine_version   ?? '0.2',
        genome_version:   input.genome_version   ?? '0.1',
        analysis_version: input.analysis_version ?? '0.2',
      }
    );
    return this.findById(Number(result.lastInsertRowid));
  }

  /**
   * Mark a session as done, recording finish time and duration.
   * @param {number} id
   * @param {number} durationMs
   * @returns {import('../interfaces').ResearchSessionRow|null}
   */
  markDone(id, durationMs) {
    this.run(
      `UPDATE research_sessions
       SET status = 'done', finished_at = $finished_at, duration_ms = $duration_ms
       WHERE id = $id`,
      { id, finished_at: this.now(), duration_ms: durationMs }
    );
    return this.findById(id);
  }

  /**
   * Mark a session as errored.
   * @param {number} id
   * @returns {import('../interfaces').ResearchSessionRow|null}
   */
  markError(id) {
    this.run(
      `UPDATE research_sessions
       SET status = 'error', finished_at = $finished_at
       WHERE id = $id`,
      { id, finished_at: this.now() }
    );
    return this.findById(id);
  }

  /**
   * Sessions with channel info joined, for a history view.
   * @param {{ limit?: number }} [opts]
   * @returns {Array}
   */
  findAllWithChannel({ limit = 50 } = {}) {
    return this.all(
      `SELECT s.*, c.title AS channel_title, c.youtube_channel_id, c.handle
       FROM research_sessions s
       JOIN channels c ON c.id = s.channel_id
       ORDER BY s.started_at DESC
       LIMIT $limit`,
      { limit }
    );
  }

  /**
   * Count sessions per channel.
   * @param {number} channelId
   * @returns {number}
   */
  countByChannel(channelId) {
    const row = this.get(
      `SELECT COUNT(*) AS n FROM research_sessions WHERE channel_id = $channel_id`,
      { channel_id: channelId }
    );
    return row?.n ?? 0;
  }
}

module.exports = { ResearchSessionRepository };
